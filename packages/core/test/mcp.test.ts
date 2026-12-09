import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { after, afterEach, describe, test } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

import { astGrepTool, runAstGrep } from "../src/index.ts";
import { protocolVersions } from "../src/mcp/server.ts";
import { needsNativeAddon } from "../../../tests/support/native-addon.ts";

const pddKit = resolve(import.meta.dirname, "..", "bin", "pdd-kit.mjs");
const scratch = mkdtempSync(join(tmpdir(), "pdd-kit-mcp-"));
const project = join(scratch, "project");
const elsewhere = join(scratch, "elsewhere");
for (const folder of [project, elsewhere]) mkdirSync(folder);
writeFileSync(join(project, "lib.rs"), "pub fn add(a: u32, b: u32) -> u32 { a + b }\nfn helper() {}\n");
writeFileSync(join(elsewhere, "secret.rs"), "pub fn secret() -> u32 { 1 }\n");
after(() => rmSync(scratch, { recursive: true, force: true }));

const addPattern = { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: ["lib.rs"] };
/** A link to a folder: a junction on Windows, which needs no privilege to make. */
const folderLink = process.platform === "win32" ? "junction" : "dir";
const noFolderShared = "ast_grep has no folder it may search: the agent supports MCP roots but hasn't shared a local folder as one.";

/** An MCP client from the official SDK, connected to `pdd-kit mcp` started in `cwd`, optionally declaring roots. */
type Roots = string[] | ((asked: number) => Promise<string[]>);

/** `roots` lists folders (or URLs) as the client's roots; as a function, it answers the server's `asked`th request. */
async function connect(cwd: string, { roots, env }: { roots?: Roots; env?: Record<string, string> } = {}): Promise<Client> {
  const client = new Client({ name: "pdd-kit-test", version: "1.0.0" }, roots ? { capabilities: { roots: { listChanged: true } } } : {});
  let asked = 0;
  // A folder becomes its file: URL; anything else, such as an https: root, is sent as it is. A Windows path's drive
  // letter isn't a URL scheme.
  const uri = (root: string) => isAbsolute(root) ? pathToFileURL(root).href : root;
  if (roots) client.setRequestHandler("roots/list", async () => ({ roots: (typeof roots === "function" ? await roots(++asked) : roots).map(root => ({ uri: uri(root) })) }));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [pddKit, "mcp"], cwd, stderr: "pipe", ...env ? { env: { PATH: process.env.PATH ?? "", ...env } } : {} }));
  return client;
}

const text = (result: Awaited<ReturnType<Client["callTool"]>>) => (result.content as Array<{ text: string }>)[0]?.text ?? "";

/** `pdd-kit mcp` with raw stdin and stdout, for what the SDK client hides: every line it writes, and what it leaves out. */
const running = new Set<ReturnType<typeof spawn>>();
afterEach(() => {
  for (const child of running) child.kill();
  running.clear();
});

function rawServer(cwd: string) {
  const child = spawn(process.execPath, [pddKit, "mcp"], { cwd, stdio: ["pipe", "pipe", "pipe"] });
  running.add(child);
  const lines: string[] = [];
  const waiting: Array<{ id: unknown; resolve: (message: any) => void }> = [];
  createInterface({ input: child.stdout }).on("line", line => {
    lines.push(line);
    const message = JSON.parse(line);
    const index = message.method === undefined ? waiting.findIndex(entry => entry.id === message.id) : -1;
    if (index >= 0) waiting.splice(index, 1)[0]!.resolve(message);
  });
  return {
    lines,
    send: (...messages: unknown[]) => void child.stdin.write(messages.map(message => `${JSON.stringify(message)}\n`).join("")),
    reply: (id: unknown) => new Promise<any>(resolve => {
      const answered = lines.map(line => JSON.parse(line)).find(message => message.id === id && message.method === undefined);
      if (answered) resolve(answered);
      else waiting.push({ id, resolve });
    }),
    close: () => new Promise<number | null>(resolve => {
      child.on("close", code => {
        running.delete(child);
        resolve(code);
      });
      child.stdin.end();
    }),
  };
}

describe("pdd-kit mcp", () => {
  test("offers ast_grep with the native tool's name, description and parameters, and its guidance as instructions", async () => {
    const client = await connect(project);
    try {
      const { tools } = await client.listTools();
      assert.equal(tools.length, 1);
      assert.equal(tools[0]?.name, "ast_grep");
      assert.equal(tools[0]?.description, astGrepTool.description);
      assert.deepEqual(tools[0]?.inputSchema, JSON.parse(JSON.stringify(astGrepTool.parameters)));
      assert.equal(tools[0]?.annotations?.readOnlyHint, true);
      assert.equal(client.getServerVersion()?.name, "pdd-kit");
      assert.match(client.getInstructions() ?? "", /Search code structurally with ast_grep before grep/);
    } finally {
      await client.close();
    }
  });

  test("answers a call with the same text the native tool gives", { skip: needsNativeAddon }, async () => {
    const client = await connect(project);
    try {
      const result = await client.callTool({ name: "ast_grep", arguments: addPattern });
      const direct = await runAstGrep(addPattern, { cwd: project });
      assert.equal(result.isError, undefined);
      assert.deepEqual(result.content, direct.content);
      assert.equal(direct.content[0].text, "1 match in 1 file\n[lib.rs]\n*1|pub fn add(a: u32, b: u32) -> u32 { a + b }\nmeta: NAME=add, RET=u32");
    } finally {
      await client.close();
    }
  });

  test("resolves relative paths from the client's root, not the folder the agent started it in", { skip: needsNativeAddon }, async () => {
    const client = await connect(elsewhere, { roots: [project] });
    try {
      const result = await client.callTool({ name: "ast_grep", arguments: addPattern });
      assert.match(text(result), /^1 match in 1 file\n\[lib\.rs\]/);
    } finally {
      await client.close();
    }
  });

  test("keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped", { skip: needsNativeAddon }, async () => {
    const linked = join(project, "linked");
    mkdirSync(linked);
    symlinkSync(join(elsewhere, "secret.rs"), join(linked, "secret.rs"));
    const client = await connect(elsewhere, { roots: [project] });
    try {
      for (const path of [join(elsewhere, "secret.rs"), "../elsewhere/secret.rs", "linked/secret.rs", `${elsewhere}/**/*.rs`]) {
        const refused = await client.callTool({ name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: [path] } });
        assert.equal(refused.isError, true, path);
        assert.match(text(refused), /^ast_grep searches only inside the folders the agent shared as its roots \(.+\), and ".+" is outside them\.$/, path);
      }
      const walked = await client.callTool({ name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: ["linked"] } });
      assert.doesNotMatch(text(walked), /NAME=secret|pub fn secret/, "a link inside a root that leads outside it is not searched");
      assert.match(text(walked), /linked\/secret\.rs: skipped: its real path is outside the allowed roots/);
    } finally {
      await client.close();
      rmSync(linked, { recursive: true, force: true });
    }
  });

  test("searches a folder inside a root whose name starts with `..`, such as `..cache`, and still refuses the root's parent", { skip: needsNativeAddon }, async () => {
    const dotted = join(project, "..cache");
    mkdirSync(dotted);
    writeFileSync(join(dotted, "kept.rs"), "pub fn kept(a: u32) -> u32 { a }\n");
    const client = await connect(elsewhere, { roots: [project] });
    try {
      for (const path of ["..cache", "..cache/kept.rs", join(dotted, "kept.rs")]) {
        const searched = await client.callTool({ name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: [path] } });
        assert.notEqual(searched.isError, true, `${path}: ${text(searched)}`);
        assert.match(text(searched), /\bkept\b/, path);
      }
      for (const path of ["..", "../elsewhere/secret.rs"]) {
        const refused = await client.callTool({ name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: [path] } });
        assert.equal(refused.isError, true, path);
        assert.match(text(refused), /is outside them\.$/, path);
      }
    } finally {
      await client.close();
      rmSync(dotted, { recursive: true, force: true });
    }
  });

  test("searches a missing path inside a root reached through a link the same way as through the root itself", { skip: needsNativeAddon }, async () => {
    const linkedRoot = join(scratch, "project-link");
    symlinkSync(project, linkedRoot, folderLink);
    const client = await connect(elsewhere, { roots: [linkedRoot] });
    try {
      const missing = await client.callTool({ name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: ["missing.rs"] } });
      assert.equal(text(missing), "ast_grep path does not exist: missing.rs");
      const survivor = await client.callTool({ name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: ["missing.rs", "lib.rs"] } });
      assert.notEqual(survivor.isError, true, text(survivor));
      assert.match(text(survivor), /lib\.rs/);
      assert.match(text(survivor), /\badd\b/);
    } finally {
      await client.close();
      rmSync(linkedRoot, { force: true });
    }
  });

  test("refuses a missing path reached through a link that leaves the root, and never reads outside through `..`", { skip: needsNativeAddon }, async () => {
    const outLink = join(project, "out-link");
    symlinkSync(elsewhere, outLink, folderLink);
    writeFileSync(join(scratch, "escape.rs"), "pub fn escaped() -> u32 { 2 }\n");
    const client = await connect(elsewhere, { roots: [project] });
    try {
      const refused = await client.callTool({ name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: ["out-link/missing.rs"] } });
      assert.equal(refused.isError, true, text(refused));
      assert.match(text(refused), /^ast_grep searches only inside the folders the agent shared as its roots \(.+\), and "out-link\/missing\.rs" is outside them\.$/);
      const collapsed = await client.callTool({ name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: ["out-link/../escape.rs"] } });
      assert.doesNotMatch(text(collapsed), /escaped/, "`..` after a link is read lexically, as the root's own escape.rs, so the file outside is never searched");
    } finally {
      await client.close();
      rmSync(outLink, { force: true });
      rmSync(join(scratch, "escape.rs"), { force: true });
    }
  });

  test("refuses a path through a link whose target doesn't exist, outside the root or inside it, since the target could be made outside later", { skip: needsNativeAddon }, async () => {
    const links = { "dangling-out": join(elsewhere, "not-yet"), "dangling-in": join(project, "not-yet") };
    for (const [name, target] of Object.entries(links)) symlinkSync(target, join(project, name), folderLink);
    const client = await connect(elsewhere, { roots: [project] });
    try {
      for (const name of Object.keys(links)) {
        for (const path of [name, `${name}/sub.rs`]) {
          const refused = await client.callTool({ name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: [path] } });
          assert.equal(refused.isError, true, path);
          assert.match(text(refused), /is outside them\.$/, path);
        }
      }
    } finally {
      await client.close();
      for (const name of Object.keys(links)) rmSync(join(project, name), { force: true });
    }
  });

  test("follows a chain of links to its end: inside the root it searches, outside it or dangling it refuses", { skip: needsNativeAddon }, async () => {
    const made: string[] = [];
    const link = (name: string, target: string) => {
      symlinkSync(target, join(project, name), folderLink);
      made.push(join(project, name));
    };
    mkdirSync(join(project, "deep"));
    writeFileSync(join(project, "deep", "lib.rs"), "pub fn deep(a: u32) -> u32 { a }\n");
    made.push(join(project, "deep"));
    link("chain-in-2", join(project, "deep"));
    link("chain-in-1", join(project, "chain-in-2"));
    link("chain-out-2", elsewhere);
    link("chain-out-1", join(project, "chain-out-2"));
    link("chain-dangling-2", join(elsewhere, "not-yet"));
    link("chain-dangling-1", join(project, "chain-dangling-2"));
    const client = await connect(elsewhere, { roots: [project] });
    try {
      const searched = await client.callTool({ name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: ["chain-in-1"] } });
      assert.notEqual(searched.isError, true, text(searched));
      assert.match(text(searched), /\bdeep\b/);
      for (const path of ["chain-out-1", "chain-out-1/missing.rs", "chain-dangling-1", "chain-dangling-1/sub.rs"]) {
        const refused = await client.callTool({ name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: [path] } });
        assert.equal(refused.isError, true, path);
        assert.match(text(refused), /is outside them\.$/, path);
      }
    } finally {
      await client.close();
      for (const path of made.reverse()) rmSync(path, { recursive: true, force: true });
    }
  });

  test("refuses a path through a link that loops", { skip: needsNativeAddon }, async () => {
    const loop = join(project, "loop");
    symlinkSync(loop, loop, folderLink);
    const client = await connect(elsewhere, { roots: [project] });
    try {
      for (const path of ["loop", "loop/missing.rs"]) {
        const refused = await client.callTool({ name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: [path] } });
        assert.equal(refused.isError, true, path);
        assert.match(text(refused), /is outside them\.$/, path);
      }
    } finally {
      await client.close();
      rmSync(loop, { force: true });
    }
  });

  test("leaves out a root that isn't a local file URL, and keeps serving from the others", { skip: needsNativeAddon }, async () => {
    const client = await connect(elsewhere, { roots: ["file://build-server/share", project] });
    try {
      assert.match(text(await client.callTool({ name: "ast_grep", arguments: addPattern })), /^1 match in 1 file\n\[lib\.rs\]/);
    } finally {
      await client.close();
    }
  });

  test("a client with roots that lists no local folder may search nothing, not everything", async () => {
    for (const roots of [[], ["file://build-server/share"], ["https://example.com/repo"]]) {
      const client = await connect(project, { roots });
      try {
        const denied = await client.callTool({ name: "ast_grep", arguments: { ...addPattern, paths: [join(project, "lib.rs")] } });
        assert.equal(denied.isError, true, JSON.stringify(roots));
        assert.equal(text(denied), noFolderShared);
      } finally {
        await client.close();
      }
    }
  });

  test("leaves out a root whose folder doesn't exist, and grants nothing when that was the only one", { skip: needsNativeAddon }, async () => {
    const missing = join(scratch, "missing");
    for (const [roots, granted] of [[[missing, project], true], [[missing], false]] as const) {
      const client = await connect(elsewhere, { roots: [...roots] });
      try {
        const result = await client.callTool({ name: "ast_grep", arguments: addPattern });
        if (granted) assert.match(text(result), /^1 match in 1 file\n\[lib\.rs\]/);
        else assert.equal(text(result), noFolderShared);
      } finally {
        await client.close();
      }
    }
  });

  test("a call whose paths were checked against roots withdrawn meanwhile waits and checks them again", { skip: needsNativeAddon }, async () => {
    const server = rawServer(elsewhere);
    const rootsRequests = () => server.lines.map(line => JSON.parse(line)).filter(message => message.method === "roots/list");
    const until = async (done: () => boolean) => {
      while (!done()) await new Promise(resolve => setTimeout(resolve, 10));
    };
    const answer = (request: { id: unknown }, folder: string) => server.send({ jsonrpc: "2.0", id: request.id, result: { roots: [{ uri: pathToFileURL(folder).href }] } });
    server.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: { roots: { listChanged: true } } } });
    await server.reply(1);
    server.send({ jsonrpc: "2.0", method: "notifications/initialized" });
    await until(() => rootsRequests().length === 1);
    answer(rootsRequests()[0]!, project);
    server.send({ jsonrpc: "2.0", id: 2, method: "ping" });
    await server.reply(2);
    server.send(
      { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "ast_grep", arguments: { ...addPattern, paths: [join(project, "lib.rs")] } } },
      { jsonrpc: "2.0", method: "notifications/roots/list_changed" },
    );
    await until(() => rootsRequests().length === 2);
    answer(rootsRequests()[1]!, elsewhere);
    const result = (await server.reply(3)).result;
    assert.equal(result.isError, true, "checked again against the new roots, the path is outside them");
    assert.match(result.content[0].text, /is outside them\.$/);
    assert.equal(await server.close(), 0);
  });

  test("a late answer to an earlier roots request can't bring back the roots that replaced it", { skip: needsNativeAddon }, async () => {
    let lateAnswerSent!: () => void;
    const lateAnswer = new Promise<void>(resolve => (lateAnswerSent = resolve));
    const client = await connect(elsewhere, {
      roots: async asked => {
        if (asked > 1) return [project];
        await new Promise(resolve => setTimeout(resolve, 300));
        setImmediate(lateAnswerSent);
        return [elsewhere];
      },
    });
    try {
      await client.sendRootsListChanged();
      await lateAnswer;
      await new Promise(resolve => setTimeout(resolve, 100));
      assert.match(text(await client.callTool({ name: "ast_grep", arguments: addPattern })), /^1 match in 1 file\n\[lib\.rs\]/);
      const old = await client.callTool({ name: "ast_grep", arguments: { ...addPattern, paths: [join(elsewhere, "secret.rs")] } });
      assert.equal(old.isError, true, "the replaced root is outside the fence");
    } finally {
      await client.close();
    }
  });

  test("asks for absolute paths when the agent starts it in its plugin folder and names no project", { skip: needsNativeAddon }, async () => {
    const client = await connect(elsewhere, { env: { PLUGIN_ROOT: elsewhere } });
    try {
      const relativeCall = await client.callTool({ name: "ast_grep", arguments: addPattern });
      assert.equal(relativeCall.isError, true);
      assert.equal(text(relativeCall), 'ast_grep can\'t resolve the relative path "lib.rs": the agent started PDD Kit\'s MCP server in its plugin folder and named no project folder. Pass absolute paths.');
      const absoluteCall = await client.callTool({ name: "ast_grep", arguments: { ...addPattern, paths: [join(project, "lib.rs")] } });
      assert.match(text(absoluteCall), /^1 match in 1 file\n\[lib\.rs\]/, "files are named from the project of the first path");
    } finally {
      await client.close();
    }
  });

  test("returns bad arguments and refusals as tool errors the model can read", async () => {
    const client = await connect(project);
    try {
      const invalid = await client.callTool({ name: "ast_grep", arguments: { pat: "fn $NAME() {}" } });
      assert.equal(invalid.isError, true);
      assert.match(text(invalid), /^ast_grep got invalid arguments: arguments must have required properties paths/);
      const url = await client.callTool({ name: "ast_grep", arguments: { pat: "fn", paths: ["https://example.com/a.rs"] } });
      assert.equal(url.isError, true);
      assert.equal(text(url), "ast_grep searches local files, not URLs: https://example.com/a.rs");
      await assert.rejects(client.callTool({ name: "grep", arguments: {} }), /Unknown tool: grep/);
    } finally {
      await client.close();
    }
  });

  test("writes nothing but JSON-RPC to stdout, negotiates the version, and answers ping", async () => {
    const server = rawServer(project);
    server.send({ jsonrpc: "2.0", id: 0, method: "server/discover", params: {} });
    assert.equal((await server.reply(0)).error.code, -32601, "a client that tries discovery first falls back to initialize on method-not-found");
    server.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "raw", version: "1" } } });
    assert.equal((await server.reply(1)).result.protocolVersion, "2025-06-18");
    server.send({ jsonrpc: "2.0", method: "notifications/initialized" });
    server.send({ jsonrpc: "2.0", id: "p", method: "ping" });
    assert.deepEqual((await server.reply("p")).result, {});
    server.send({ jsonrpc: "2.0", id: 3, method: "resources/list" });
    assert.equal((await server.reply(3)).error.code, -32601);
    assert.equal(await server.close(), 0);
    for (const line of server.lines) assert.equal(JSON.parse(line).jsonrpc, "2.0", line);
    const unknown = rawServer(project);
    unknown.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01", capabilities: {} } });
    assert.equal((await unknown.reply(1)).result.protocolVersion, "2025-11-25", "an unknown version gets the newest");
    assert.equal(await unknown.close(), 0);
  });

  test("refuses a second initialize and keeps the session's capabilities and roots", { skip: needsNativeAddon }, async () => {
    const roots = { roots: { listChanged: true } };
    const rootsRequest = async (server: ReturnType<typeof rawServer>, count: number) => {
      while (server.lines.map(line => JSON.parse(line)).filter(message => message.method === "roots/list").length < count) await new Promise(resolve => setTimeout(resolve, 10));
      return server.lines.map(line => JSON.parse(line)).filter(message => message.method === "roots/list")[count - 1];
    };
    const answer = (server: ReturnType<typeof rawServer>, request: { id: unknown }, folders: string[]) =>
      server.send({ jsonrpc: "2.0", id: request.id, result: { roots: folders.map(folder => ({ uri: pathToFileURL(folder).href })) } });
    const call = (id: number) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "ast_grep", arguments: { ...addPattern, paths: [join(project, "lib.rs")] } } });

    const withdrawn = rawServer(project);
    withdrawn.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: roots } });
    await withdrawn.reply(1);
    withdrawn.send({ jsonrpc: "2.0", method: "notifications/initialized" }, { jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {} } });
    assert.equal((await withdrawn.reply(2)).error.code, -32600, "a second initialize, sent while roots/list waits, is refused");
    answer(withdrawn, await rootsRequest(withdrawn, 1), []);
    withdrawn.send(call(3));
    assert.equal((await withdrawn.reply(3)).result.content[0].text, noFolderShared, "the client still has roots, and listed none");
    assert.equal(await withdrawn.close(), 0);

    const repeated = rawServer(project);
    repeated.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: roots } });
    await repeated.reply(1);
    repeated.send({ jsonrpc: "2.0", method: "notifications/initialized" });
    answer(repeated, await rootsRequest(repeated, 1), [project]);
    repeated.send(call(2));
    assert.match((await repeated.reply(2)).result.content[0].text, /^1 match in 1 file/);
    repeated.send({ jsonrpc: "2.0", id: 3, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: roots } });
    assert.equal((await repeated.reply(3)).error.code, -32600, "a second initialize after the roots answer is refused");
    repeated.send(call(4));
    assert.match((await repeated.reply(4)).result.content[0].text, /^1 match in 1 file/, "the roots the client listed still apply");
    assert.equal(await repeated.close(), 0);
    assert.equal(repeated.lines.filter(line => JSON.parse(line).method === "roots/list").length, 1, "no second roots/list request");
  });

  test("lists its protocol versions newest first, none of them empty, so the first is the newest", () => {
    assert.ok(protocolVersions.length > 0, "the server speaks at least one version");
    for (const version of protocolVersions) assert.match(version, /^\d{4}-\d{2}-\d{2}$/);
    for (let index = 1; index < protocolVersions.length; index++) assert.ok(protocolVersions[index - 1]! > protocolVersions[index]!, `${protocolVersions[index - 1]} is newer than ${protocolVersions[index]}`);
  });

  test("answers an initialize whose protocol version isn't a string with its newest version", async () => {
    for (const params of [{ protocolVersion: 20251125, capabilities: {} }, { capabilities: {} }]) {
      const server = rawServer(project);
      server.send({ jsonrpc: "2.0", id: 1, method: "initialize", params });
      assert.equal((await server.reply(1)).result.protocolVersion, protocolVersions[0], JSON.stringify(params));
      assert.equal(await server.close(), 0);
    }
  });

  test("a call waiting for one roots answer searches with the answer to the request that replaced it", { skip: needsNativeAddon }, async () => {
    const server = rawServer(project);
    const rootsRequests = () => server.lines.map(line => JSON.parse(line)).filter(message => message.method === "roots/list");
    const until = async (done: () => boolean) => {
      while (!done()) await new Promise(resolve => setTimeout(resolve, 10));
    };
    const answer = (request: { id: unknown }, folder: string) => server.send({ jsonrpc: "2.0", id: request.id, result: { roots: [{ uri: pathToFileURL(folder).href }] } });
    server.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: { roots: { listChanged: true } } } });
    await server.reply(1);
    server.send({ jsonrpc: "2.0", method: "notifications/initialized" });
    await until(() => rootsRequests().length === 1);
    server.send({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: ["secret.rs"] } } });
    server.send({ jsonrpc: "2.0", method: "notifications/roots/list_changed" });
    await until(() => rootsRequests().length === 2);
    const [first, second] = rootsRequests();
    answer(first, project);
    await new Promise(resolve => setTimeout(resolve, 100));
    answer(second, elsewhere);
    const result = (await server.reply(2)).result;
    assert.match(result.content[0].text, /^1 match in 1 file\n\[secret\.rs\][\s\S]*NAME=secret/, "searched with the new roots, not the old answer");
    assert.equal(await server.close(), 0);
  });

  test("a client with roots that never answers may search nothing, and a late answer grants nothing", { skip: needsNativeAddon }, async () => {
    const server = rawServer(project);
    server.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: { roots: { listChanged: true } } } });
    await server.reply(1);
    server.send({ jsonrpc: "2.0", method: "notifications/initialized" });
    const call = { jsonrpc: "2.0", method: "tools/call", params: { name: "ast_grep", arguments: addPattern } };
    const started = Date.now();
    server.send({ ...call, id: 2 });
    const first = await server.reply(2);
    assert.ok(Date.now() - started >= 4_500, "the call waited for the roots answer");
    assert.equal(first.result.isError, true);
    assert.equal(first.result.content[0].text, noFolderShared);
    const rootsRequest = server.lines.map(line => JSON.parse(line)).find(message => message.method === "roots/list");
    server.send({ jsonrpc: "2.0", id: rootsRequest.id, result: { roots: [{ uri: pathToFileURL(project).href }] } }, { ...call, id: 3 });
    assert.equal((await server.reply(3)).result.content[0].text, noFolderShared, "the expired request's answer granted nothing");
    assert.equal(await server.close(), 0);
  });

  test("drops the answer to a call the client cancelled, and keeps serving", { skip: needsNativeAddon }, async () => {
    writeFileSync(join(project, "many.py"), "value = 1\n".repeat(200_000));
    const server = rawServer(project);
    server.send(
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {} } },
      { jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "ast_grep", arguments: { pat: "1", paths: ["many.py"] } } },
      { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 7, reason: "test" } },
      { jsonrpc: "2.0", id: 8, method: "ping" },
    );
    await server.reply(8);
    assert.equal(await server.close(), 0);
    assert.equal(server.lines.some(line => JSON.parse(line).id === 7), false, "no answer to the cancelled call");
  });

  test("drops the answer to a call cancelled while it waits for the roots, whether the roots then grant nothing or leave its path outside", async () => {
    for (const [granted, path] of [[[], join(project, "lib.rs")], [[project], join(elsewhere, "secret.rs")]] as const) {
      const server = rawServer(project);
      server.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: { roots: { listChanged: true } } } });
      await server.reply(1);
      server.send(
        { jsonrpc: "2.0", method: "notifications/initialized" },
        { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "ast_grep", arguments: { ...addPattern, paths: [path] } } },
        { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 2, reason: "test" } },
      );
      while (!server.lines.some(line => JSON.parse(line).method === "roots/list")) await new Promise(resolve => setTimeout(resolve, 10));
      const request = server.lines.map(line => JSON.parse(line)).find(message => message.method === "roots/list");
      server.send({ jsonrpc: "2.0", id: request.id, result: { roots: granted.map(folder => ({ uri: pathToFileURL(folder).href })) } });
      assert.equal(await server.close(), 0);
      assert.equal(server.lines.some(line => JSON.parse(line).id === 2), false, `no answer to the cancelled call (roots ${JSON.stringify(granted)})`);
    }
  });

  test("finishes the calls already made when the client closes stdin", { skip: needsNativeAddon }, async () => {
    const server = rawServer(project);
    server.send({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "ast_grep", arguments: addPattern } });
    assert.equal(await server.close(), 0);
    const answer = server.lines.map(line => JSON.parse(line)).find(message => message.id === 4);
    assert.match(answer?.result.content[0].text ?? "", /^1 match in 1 file/);
  });
});
