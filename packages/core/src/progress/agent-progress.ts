/**
 * PDD Kit's progress as the agents with no in-process status API draw it: the command an agent's statusLine setting
 * runs (Claude Code, Copilot CLI, Droid), and a plugin's hook (Gemini CLI and Copilot CLI after each tool; Claude Code,
 * Droid and Codex at session start, for the update notice).
 */
import { createHash } from "node:crypto";
import { lstat } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

import { containedFolder, type ContainedWrites } from "../backends/contained-writes.ts";
import { runProcess } from "../workflows/lib/processes.ts";
import { updateNotice } from "../update-check.ts";
import { emptyRecord, holdingProgressLock, progressFile, progressRoot, stateFolder, writeState } from "./progress-record.ts";
import { openBelow } from "./project-files.ts";
import { progressLine, terminalStyle } from "./render.ts";
import { progressViewAt, statusViewAt } from "./view.ts";

/** The agents whose statusLine setting runs `pdd-kit tool progress status-line`. */
export const statusLineAgents = ["claude", "copilot", "droid"] as const;
export type StatusLineAgent = (typeof statusLineAgents)[number];

/**
 * What a plugin's hook runs it for: Gemini CLI and Copilot CLI after each tool, and `session-start` for the session-start
 * hook that Claude Code, Droid and Codex run, which shows only the update notice.
 */
export const hookAgents = ["gemini", "copilot", "session-start"] as const;
export type HookAgent = (typeof hookAgents)[number];

/** What an agent hands the command it runs: its JSON on stdin, the environment, and the folder the command runs in. */
export interface AgentCall {
  input: Buffer;
  env: NodeJS.ProcessEnv;
  cwd: string;
  platform?: NodeJS.Platform;
  signal?: AbortSignal;
  /** The update notice to show now, if any: updateNotice's unless a test names another. */
  updateNotice?: () => string | undefined;
}

const inputLimit = 1024 * 1024;
const inputWaitMs = 2_000;
const originalTimeoutMs = 4_000;
const shownKeptMs = 7 * 24 * 60 * 60 * 1000;

/**
 * What an agent wrote on `stream`, at most 1 MiB, read until it ends or for 2 seconds: nothing from a terminal, which
 * no agent hands its command. The stream is paused when the read gives up, so an agent that leaves it open doesn't
 * hold the command.
 */
export function readAgentInput(stream: NodeJS.ReadableStream & { isTTY?: boolean }): Promise<Buffer> {
  if (stream.isTTY) return Promise.resolve(Buffer.alloc(0));
  return new Promise(done => {
    const chunks: Buffer[] = [];
    let size = 0;
    const take = (chunk: Buffer | string) => {
      const bytes = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      chunks.push(bytes);
      size += bytes.length;
      if (size >= inputLimit) finish();
    };
    const finish = () => {
      clearTimeout(timer);
      stream.off("data", take);
      stream.off("end", finish);
      stream.off("error", finish);
      stream.pause();
      done(Buffer.concat(chunks).subarray(0, inputLimit));
    };
    const timer = setTimeout(finish, inputWaitMs);
    stream.on("data", take);
    stream.once("end", finish);
    stream.once("error", finish);
  });
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const named = (value: unknown) => typeof value === "string" && value !== "" ? value : undefined;

/** The agent's JSON object, or an empty one for anything else. */
function payloadOf(input: Buffer): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(input.toString("utf8"));
    return isObject(value) ? value : {};
  } catch {
    return {};
  }
}

/** The person's home, as setup finds it: HOME, USERPROFILE on Windows, else the system's. */
const homeOf = (env: NodeJS.ProcessEnv, platform: NodeJS.Platform) => (platform === "win32" ? env.USERPROFILE : env.HOME) || homedir();

/**
 * The status line command the agent had before PDD Kit's, which setup keeps in ~/.pdd-kit/statusline/<agent>.json, or
 * undefined when there is none or it can't be read. A link on the way below the home isn't followed.
 */
async function originalCommand(agent: StatusLineAgent, env: NodeJS.ProcessEnv, platform: NodeJS.Platform): Promise<string | undefined> {
  const home = homeOf(env, platform);
  try {
    const opened = await openBelow(home, join(home, ".pdd-kit", "statusline", `${agent}.json`));
    if (opened.kind !== "file") return undefined;
    try {
      const saved: unknown = JSON.parse(await opened.handle.readFile("utf8"));
      return isObject(saved) ? named(saved.command) : undefined;
    } finally {
      await opened.handle.close();
    }
  } catch {
    return undefined;
  }
}

/**
 * What the agent's own status line command prints, run by bash in `folder` with the agent's stdin for at most 4
 * seconds, its trailing whitespace trimmed; nothing when it fails, runs too long, or on Windows, where cmd.exe can't be
 * given an arbitrary command line through program-launch.ts.
 */
async function originalLine(command: string, folder: string, call: AgentCall, platform: NodeJS.Platform): Promise<string> {
  if (platform === "win32") return "";
  const ran = await runProcess(["bash", "--norc", "--noprofile", "-c", command], {
    cwd: folder, env: call.env, input: call.input.toString("utf8"), timeoutMs: originalTimeoutMs, maxStdoutBytes: 64 * 1024, signal: call.signal ?? new AbortController().signal,
  }).catch(() => undefined);
  return ran === undefined || ran.timed_out || ran.exit_code !== 0 ? "" : ran.stdout.trimEnd();
}

/** The status line's room: two columns less than COLUMNS, which Claude Code sets, when it is a whole number. */
function widthOf(env: NodeJS.ProcessEnv): number | undefined {
  const columns = env.COLUMNS ?? "";
  return /^\d+$/.test(columns) && Number(columns) > 2 ? Number(columns) - 2 : undefined;
}

/**
 * What an agent's status line shows: the agent's own status line first, when setup kept one, then PDD Kit's line when
 * the project has a progress record, each ending in a newline; nothing when there is neither, except for Droid, which
 * reads no output as a failing status line and says so in its row: Droid gets the line `show` prints with no record.
 * PDD Kit's line is coloured unless NO_COLOR is set or TERM is dumb, has ASCII marks for a dumb terminal or a locale
 * that isn't UTF-8, and fits COLUMNS less two. The project is the folder the agent names on stdin, else the one the
 * command runs in.
 */
export async function statusLine(agent: StatusLineAgent, call: AgentCall): Promise<string> {
  const platform = call.platform ?? process.platform;
  const payload = payloadOf(call.input);
  const workspace = isObject(payload.workspace) ? payload.workspace : {};
  const folder = resolve(call.cwd, named(workspace.project_dir) ?? named(workspace.current_dir) ?? named(payload.cwd) ?? ".");
  const original = await originalCommand(agent, call.env, platform);
  const width = widthOf(call.env);
  const style = terminalStyle(call.env, true);
  const [theirs, ours] = await Promise.all([
    original === undefined ? "" : originalLine(original, folder, call, platform),
    progressRoot(folder).then(root => statusViewAt(root, width, style)).catch(() => undefined),
  ]);
  const shown = [theirs, ours?.line ?? ""].filter(line => line !== "");
  if (shown.length === 0 && agent === "droid") shown.push(progressLine(emptyRecord(), {}, width, style));
  return shown.map(line => `${line}\n`).join("");
}

/** Where the line last shown to one agent's session is kept: its name in the state folder's shown folder. */
const shownName = (agent: HookAgent, session: string) => `${agent}-${createHash("sha256").update(session).digest("hex").slice(0, 16)}`;

/**
 * Keeps `line` as the one last shown under `name`, replacing the file whole, after removing the files there older than
 * a week. False when the project keeps no state folder, so nothing was kept.
 */
async function remember(files: ContainedWrites, root: string, name: string, line: string): Promise<boolean> {
  const folder = join(stateFolder(root), "shown");
  const cutoff = Date.now() - shownKeptMs;
  for (const entry of await files.list(folder) ?? []) {
    if (entry.kind !== "file" || entry.name === name) continue;
    const changed = await lstat(join(folder, entry.name)).then(found => found.mtimeMs, () => undefined);
    if (changed !== undefined && changed < cutoff) await files.remove(join(folder, entry.name));
  }
  return await writeState(root, join("shown", name), line);
}

/**
 * A plan's status line as a chat message: without the bar's cells, which a screen reader reads out one by one and which
 * a message kept in the history doesn't need beside the percentage. A blocked run keeps its mark.
 */
export const chatLine = (line: string): string => line.replace(/^(\S+ PDD \S+(?: \(\d+ of \d+\))?) [▓░]+ /u, "$1 ");

/**
 * The project's status line when it differs from the one last shown to this agent's session, kept as the one shown
 * now; undefined when the project has no record, the line is the same, or it couldn't be kept, so a session's
 * history never fills with one line.
 */
async function changedLine(agent: HookAgent, session: string, folder: string): Promise<string | undefined> {
  const root = await progressRoot(folder);
  const files = await containedFolder(root);
  try {
    if (await files.kind(progressFile(root)) === "missing") return undefined;
    return await holdingProgressLock(files, root, async () => {
      const view = await progressViewAt(root);
      if (view === undefined) return undefined;
      const line = chatLine(view.line);
      const name = shownName(agent, session);
      const shown = await files.read(join(stateFolder(root), "shown", name));
      if (shown?.text === line) return undefined;
      return await remember(files, root, name, line) ? line : undefined;
    });
  } finally {
    files.close();
  }
}

/**
 * What a plugin's hook prints. At session start (`session-start`, for Claude Code, Droid and Codex) only the update
 * notice, as `{"systemMessage":"<notice>"}`, which those agents show the person, else nothing. After each tool, for
 * Gemini CLI and Copilot CLI, the update notice and the plain status line without its bar (chatLine), the line only when
 * it changed in that session: Gemini CLI as `{"systemMessage":"<lines>"}`, else `{}`; Copilot CLI as one line
 * `{"type":"progress","message":"<lines>"}`, else nothing. The session is the stdin's session_id (sessionId for
 * Copilot's own payload), and the project its cwd, else the folder the agent names in GEMINI_PROJECT_DIR or
 * COPILOT_PROJECT_DIR, else the one the hook runs in.
 */
export async function progressHook(agent: HookAgent, call: AgentCall): Promise<string> {
  const notice = (call.updateNotice ?? (() => updateNotice({ env: call.env })))();
  if (agent === "session-start") return notice === undefined ? "" : `${JSON.stringify({ systemMessage: notice })}\n`;
  const payload = payloadOf(call.input);
  const session = typeof payload.session_id === "string" ? payload.session_id : typeof payload.sessionId === "string" ? payload.sessionId : "";
  const projectDir = named(call.env[agent === "gemini" ? "GEMINI_PROJECT_DIR" : "COPILOT_PROJECT_DIR"]);
  const folder = resolve(call.cwd, named(payload.cwd) ?? projectDir ?? ".");
  const line = await changedLine(agent, session, folder).catch(() => undefined);
  const message = [notice, line].filter(text => text !== undefined).join("\n");
  if (agent === "gemini") return `${JSON.stringify(message === "" ? {} : { systemMessage: message })}\n`;
  return message === "" ? "" : `${JSON.stringify({ type: "progress", message })}\n`;
}
