import { readFileSync } from "node:fs";
import { lstat, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { Value } from "typebox/value";

import { resolveProjectRoot } from "../project-root.ts";
import { astGrepParams, astGrepTool, globBase, runAstGrep, ToolError, type AstGrepParams } from "../tools/ast-grep.ts";
import { insideFolder, negotiateVersion } from "./protocol-rules.ts";
import { codexFolder, progressReader, statusLineUri, statusResource, statusText, statusTool, statusTree } from "./status-line.ts";
import { printedPath } from "../workflows/lib/printed-path.ts";

/**
 * `pdd-kit mcp`: a Model Context Protocol server on stdin and stdout that serves `ast_grep` to an agent that has no
 * extension API, with the parameters and text the native tool has, and PDD Kit's status line to Codex's footer.
 *
 * Hand-written rather than built on the MCP SDK: it serves two tools and one resource over one transport, so it needs
 * initialize and version negotiation, ping, tools/list, tools/call, resources/list and resources/read, cancellation and
 * roots, and nothing the SDK's 10 MB of schema, telemetry and HTTP code adds to every agent session's startup. The SDK's
 * own client checks it in the tests.
 */

/** The protocol versions this server speaks, newest first: a client asking for one gets it, any other gets the newest. */
export const protocolVersions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05", "2024-10-07"] as const;

const serverVersion: string = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;

/**
 * How long the server waits for the client's answer to roots/list. A tool call waits for it that long at most; after
 * that the request is forgotten, and an answer that comes later changes nothing.
 */
const rootsWaitMs = 5_000;

const urlScheme = /^[a-z][a-z\d+.-]*:\/\//i;

const errorCodes = { parse: -32700, invalidRequest: -32600, methodNotFound: -32601, invalidParams: -32602 } as const;

type Id = string | number;
type Message = { jsonrpc?: unknown; id?: Id | null; method?: unknown; params?: any; result?: any; error?: any };
type Response = { jsonrpc: "2.0"; id: Id | null } & ({ result: unknown } | { error: { code: number; message: string } });

const ok = (id: Id, result: unknown): Response => ({ jsonrpc: "2.0", id, result });
const failure = (id: Id | null, code: number, message: string): Response => ({ jsonrpc: "2.0", id, error: { code, message } });
const toolFailure = (id: Id, text: string): Response => ok(id, { content: [{ type: "text", text }], isError: true });

const isId = (value: unknown): value is Id => typeof value === "string" || (typeof value === "number" && Number.isInteger(value));

/** Whether `folder` is `parent` or inside it. */
const isWithin = (folder: string, parent: string) => {
  const path = relative(parent, folder);
  return insideFolder(path, isAbsolute(path));
};

/**
 * The folder a call searches from when the server knows no project folder: the project root of its first absolute path,
 * so the result names files relative to it. A relative path has nothing to resolve from; a URL is refused later, as
 * everywhere.
 */
async function folderOfAbsolutePaths(paths: readonly string[], fallback: string): Promise<string> {
  const entries = paths.map(path => path.trim());
  const relativePath = entries.find(path => !isAbsolute(path) && !urlScheme.test(path));
  if (relativePath !== undefined) {
    throw new ToolError(`ast_grep can't resolve the relative path "${printedPath(relativePath)}": the agent started PDD Kit's MCP server in its plugin folder and named no project folder. Pass absolute paths.`);
  }
  const first = entries.find(path => isAbsolute(path));
  return first === undefined ? fallback : resolveProjectRoot(dirname(first));
}

/** The client's `file:` roots as local folders; a root that isn't a local file URL is left out, with a line on stderr. */
function rootFolders(result: any, log: (line: string) => void): string[] {
  const folders: string[] = [];
  for (const entry of Array.isArray(result?.roots) ? result.roots : []) {
    if (typeof entry?.uri !== "string" || !entry.uri.startsWith("file:")) continue;
    try {
      folders.push(fileURLToPath(entry.uri));
    } catch (error) {
      log(`leaving out the root ${entry.uri}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return folders;
}

/**
 * The real path of `path`, through every link of the part of it that exists: a path that doesn't exist is its nearest
 * existing entry's real path with the rest appended. Undefined when that entry's real path can't be read: a link whose
 * target doesn't exist, a link that loops, or a folder that can't be read.
 */
async function realPathOf(path: string): Promise<string | undefined> {
  const rest: string[] = [];
  let current = path;
  for (;;) {
    try {
      await lstat(current);
      break;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if ((code !== "ENOENT" && code !== "ENOTDIR") || dirname(current) === current) return undefined;
      rest.unshift(basename(current));
      current = dirname(current);
    }
  }
  return realpath(current).then(real => join(real, ...rest), () => undefined);
}

/**
 * The first of `paths` that leads outside every folder of `fence`, resolved from `base` (which collapses `..` before any
 * link is followed), through symbolic links as far as the path exists, and to its walked folder when it is a glob. A
 * path whose real path can't be read counts as outside. A URL is left to the tool, which refuses it.
 */
async function pathOutside(paths: readonly string[], base: string, fence: readonly string[]): Promise<string | undefined> {
  for (const entry of paths) {
    const path = entry.trim();
    if (path === "" || urlScheme.test(path)) continue;
    const real = await realPathOf(globBase(resolve(base, path)));
    if (real === undefined || !fence.some(folder => isWithin(real, folder))) return path;
  }
  return undefined;
}

export interface McpServerOptions {
  /** The folder relative paths resolve from until the client names a root. */
  cwd: string;
  /**
   * The folder of the plugin the agent started this server from (the PLUGIN_ROOT agents set for plugin servers). A
   * server started there, with no root named, is not in any project, so relative paths are refused.
   */
  pluginRoot?: string;
  input?: NodeJS.ReadableStream;
  output?: NodeJS.WritableStream;
  /** Where diagnostics go: never stdout, which carries only the protocol. */
  log?: (line: string) => void;
}

/**
 * Serves MCP on `input` and `output`, one JSON-RPC message a line, until `input` ends and the calls already made have
 * answered. When the client declares the roots capability, every `ast_grep` call stays inside the local folders it lists
 * as roots, relative paths resolve from the first, and a client that lists none may search nothing. A client without the
 * capability gets relative paths resolved from `cwd`, unless `cwd` is in `pluginRoot`.
 */
export async function runMcpServer({
  cwd,
  pluginRoot = process.env.PLUGIN_ROOT || undefined,
  input = process.stdin,
  output = process.stdout,
  log = line => void process.stderr.write(`pdd-kit mcp: ${line}\n`),
}: McpServerOptions): Promise<void> {
  const send = (message: unknown) => void output.write(`${JSON.stringify(message)}\n`);
  let initialized = false;
  let clientCapabilities: { roots?: unknown } = {};
  // Both by their real paths: the working folder is real, and the agent may name its plugin folder through a link.
  const real = (path: string) => realpath(path).catch(() => path);
  const started = pluginRoot !== undefined && isWithin(await real(cwd), await real(pluginRoot)) ? undefined : cwd;
  let workspace = started;
  /**
   * The real paths of the client's roots, which every call stays inside. Undefined for a client without the roots
   * capability, which gets no fence; empty for one that has listed no local folder yet, which may search nothing.
   */
  let fence: string[] | undefined;
  let roots: Promise<void> | undefined;
  let rootsAsked = 0;
  let nextRequest = 0;
  const awaitingClient = new Map<Id, { resolve: (result: any) => void; reject: (error: Error) => void }>();
  const running = new Map<Id, AbortController>();
  const handling = new Set<Promise<void>>();
  const progressOf = progressReader(log);

  /** Sends a request to the client and settles with its answer, or rejects when none comes within `waitMs`. */
  const ask = (method: string, params: unknown, waitMs: number): Promise<any> => {
    const id = `pdd-kit-${++nextRequest}`;
    const answer = new Promise((resolve, reject) => {
      const expiry = setTimeout(() => {
        awaitingClient.delete(id);
        reject(new Error(`no answer within ${waitMs / 1000} seconds`));
      }, waitMs);
      expiry.unref();
      const settle = (settled: () => void) => {
        clearTimeout(expiry);
        settled();
      };
      awaitingClient.set(id, { resolve: result => settle(() => resolve(result)), reject: error => settle(() => reject(error)) });
    });
    send({ jsonrpc: "2.0", id, method, params });
    return answer;
  };

  /**
   * Asks the client for its roots again, and grants nothing until it answers: the roots it listed before may be the ones
   * it withdrew. Only the answer to the latest request counts, so a late answer to an earlier one can't bring back the
   * roots it replaced. A root whose folder can't be resolved is left out; an answer with no usable folder, or none within
   * `rootsWaitMs`, grants nothing to search.
   */
  const refreshRoots = () => {
    const asked = ++rootsAsked;
    fence = [];
    roots = ask("roots/list", {}, rootsWaitMs).then(
      async result => {
        const usable: Array<{ folder: string; real: string }> = [];
        for (const folder of rootFolders(result, log)) {
          try {
            usable.push({ folder, real: await realpath(folder) });
          } catch (error) {
            log(`leaving out the root ${folder}: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
        if (asked !== rootsAsked) return;
        fence = usable.map(root => root.real);
        workspace = usable[0]?.folder ?? started;
      },
      (error: Error) => {
        if (asked === rootsAsked) log(`the client didn't list its roots (${error.message}); ast_grep searches nothing until it does`);
      },
    );
  };

  /**
   * Runs `check` against the client's latest roots: the fence it gets is undefined for a client without the roots
   * capability, and empty for one that has listed no local folder. It waits for the latest roots request's answer first,
   * and checks again when a roots request began while it ran, since that request withdrew the roots it checked against.
   */
  async function withLatestRoots<T>(check: (fenced: string[] | undefined) => Promise<T>): Promise<T> {
    if (clientCapabilities.roots && !roots) refreshRoots();
    for (;;) {
      const pending = roots;
      if (pending) await pending;
      // Waiting for the latest roots request means waiting again when a newer one replaced it meanwhile.
      if (pending !== roots) continue;
      const asked = rootsAsked;
      const result = await check(fence);
      if (asked === rootsAsked) return result;
    }
  }

  /** Both the folder and its progress file are literal paths, not ast_grep search patterns. */
  const progressIn = (folderOf: () => string | undefined) => !initialized ? undefined : withLatestRoots(async fenced => {
    const folder = folderOf();
    if (folder === undefined || fenced?.length === 0) return undefined;
    return progressOf(folder, async path => {
      if (fenced === undefined) return true;
      const real = await realPathOf(resolve(path));
      return real !== undefined && fenced.some(root => isWithin(real, root));
    });
  });

  /** The status line of the workspace: the client's first root, else the folder the server started in outside a plugin. */
  async function statusCall(id: Id): Promise<Response> {
    return ok(id, { content: [{ type: "text", text: statusText(await progressIn(() => workspace)) }] });
  }

  /**
   * The status line as the one resource Codex accepts, for the thread's project folder, else the workspace. It never
   * answers with an error, which would stop Codex reading until the person picks the line again; another resource is
   * simply not there.
   */
  async function readResource(id: Id, params: any): Promise<Response> {
    if (params?.uri !== statusLineUri) return ok(id, { contents: [] });
    const thread = codexFolder(params);
    const view = await progressIn(() => thread ?? workspace);
    return ok(id, { contents: [{ uri: statusLineUri, mimeType: "application/json", text: JSON.stringify(statusTree(view)) }] });
  }

  async function callTool(id: Id, params: any): Promise<Response | undefined> {
    if (params?.name === statusTool.name) return statusCall(id);
    if (params?.name !== astGrepTool.name) return failure(id, errorCodes.invalidParams, `Unknown tool: ${String(params?.name)}`);
    const args = params.arguments ?? {};
    if (!Value.Check(astGrepParams, args)) {
      const problems = [...Value.Errors(astGrepParams, args)].map(error => `${error.instancePath || "arguments"} ${error.message}`);
      return toolFailure(id, `ast_grep got invalid arguments: ${problems.join("; ")}`);
    }
    const controller = new AbortController();
    running.set(id, controller);
    const refused = (text: string) => controller.signal.aborted ? undefined : toolFailure(id, text);
    try {
      const call = args as AstGrepParams;
      const admitted = await withLatestRoots(async fenced => {
        if (fenced?.length === 0) return { refusal: "ast_grep has no folder it may search: the agent supports MCP roots but hasn't shared a local folder as one." };
        const base = workspace ?? await folderOfAbsolutePaths(call.paths, cwd);
        const outside = fenced && await pathOutside(call.paths, base, fenced);
        if (fenced && outside !== undefined) {
          return { refusal: `ast_grep searches only inside the folders the agent shared as its roots (${fenced.join(", ")}), and "${outside}" is outside them.` };
        }
        return { fenced, base };
      });
      if (admitted.refusal !== undefined) return refused(admitted.refusal);
      const { fenced, base } = admitted;
      const result = await runAstGrep(call, { cwd: base, signal: controller.signal, ...fenced ? { roots: fenced } : {} });
      return controller.signal.aborted ? undefined : ok(id, { content: result.content });
    } catch (error) {
      if (controller.signal.aborted) return undefined;
      if (!(error instanceof ToolError)) log(`ast_grep failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
      return toolFailure(id, error instanceof Error ? error.message : String(error));
    } finally {
      running.delete(id);
    }
  }

  async function handle(message: Message): Promise<Response | undefined> {
    if (typeof message !== "object" || message === null || Array.isArray(message) || message.jsonrpc !== "2.0") {
      return failure(isId(message?.id) ? message.id : null, errorCodes.invalidRequest, "Invalid Request: expected a JSON-RPC 2.0 message");
    }
    if (message.method === undefined) {
      const waiting = isId(message.id) ? awaitingClient.get(message.id) : undefined;
      if (waiting && isId(message.id)) {
        awaitingClient.delete(message.id);
        if (message.error) waiting.reject(new Error(String(message.error.message ?? "error")));
        else waiting.resolve(message.result);
      }
      return undefined;
    }
    if (typeof message.method !== "string") return failure(isId(message.id) ? message.id : null, errorCodes.invalidRequest, "Invalid Request: method must be a string");
    if (message.id === undefined) {
      if (message.method === "notifications/initialized" && clientCapabilities.roots) refreshRoots();
      if (message.method === "notifications/roots/list_changed" && clientCapabilities.roots) refreshRoots();
      if (message.method === "notifications/cancelled" && isId(message.params?.requestId)) running.get(message.params.requestId)?.abort();
      return undefined;
    }
    if (!isId(message.id)) return failure(null, errorCodes.invalidRequest, "Invalid Request: id must be a string or an integer");
    const id = message.id;
    switch (message.method) {
      case "initialize": {
        if (initialized) return failure(id, errorCodes.invalidRequest, "Invalid Request: the session is already initialized; start a new session to initialize again");
        initialized = true;
        clientCapabilities = message.params?.capabilities ?? {};
        fence = clientCapabilities.roots ? [] : undefined;
        const requested = message.params?.protocolVersion;
        return ok(id, {
          protocolVersion: typeof requested === "string" ? negotiateVersion(protocolVersions, requested) : protocolVersions[0],
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: "pdd-kit", title: "PDD Kit", version: serverVersion },
          instructions: [astGrepTool.promptSnippet, ...astGrepTool.promptGuidelines].join("\n"),
        });
      }
      case "ping":
        return ok(id, {});
      case "tools/list":
        return ok(id, {
          tools: [{
            name: astGrepTool.name,
            title: astGrepTool.label,
            description: astGrepTool.description,
            inputSchema: astGrepTool.parameters,
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
          }, statusTool],
        });
      case "tools/call":
        return callTool(id, message.params);
      case "resources/list":
        return ok(id, { resources: [statusResource] });
      case "resources/templates/list":
        return ok(id, { resourceTemplates: [] });
      case "resources/read":
        return readResource(id, message.params);
      default:
        return failure(id, errorCodes.methodNotFound, `Method not found: ${message.method}`);
    }
  }

  async function receive(line: string): Promise<void> {
    if (line.trim() === "") return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      send(failure(null, errorCodes.parse, "Parse error: each line must be one JSON-RPC message"));
      return;
    }
    if (!Array.isArray(parsed)) {
      const response = await handle(parsed as Message);
      if (response) send(response);
      return;
    }
    if (parsed.length === 0) {
      send(failure(null, errorCodes.invalidRequest, "Invalid Request: empty batch"));
      return;
    }
    const responses = (await Promise.all(parsed.map(message => handle(message as Message)))).filter(response => response !== undefined);
    if (responses.length > 0) send(responses);
  }

  const lines = createInterface({ input, crlfDelay: Infinity, terminal: false });
  for await (const line of lines) {
    const handled = receive(line).finally(() => handling.delete(handled));
    handling.add(handled);
  }
  for (const waiting of awaitingClient.values()) waiting.reject(new Error("the client closed the connection"));
  await Promise.allSettled([...handling]);
}
