import { randomBytes, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { access, lstat, mkdir, readFile, rename, rm, rmdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";

import { processFailure, runProcess, shellQuote } from "../workflows/lib/processes.ts";
import type { Command } from "./types.ts";

/**
 * A backend's tool couldn't be installed at the version pdd-kit pins, so nothing about the unit can be checked. Its
 * message names the tool, the version, what failed and how to fix it; resolution stops on it instead of guessing.
 */
export class ToolInstallStop extends Error {
  override readonly name = "ToolInstallStop";
  readonly tool: string;
  readonly version: string;
  constructor(tool: string, version: string, message: string) {
    super(message);
    this.tool = tool;
    this.version = version;
  }
}

/**
 * Where pdd-kit keeps the backends' tools it installs, one folder per tool and version, shared by every project and run
 * on the machine: PDD_KIT_TOOLS_HOME, else ~/.pdd-kit/tools.
 */
export const toolsHome = (env: NodeJS.ProcessEnv = process.env) => env.PDD_KIT_TOOLS_HOME?.trim() || join(homedir(), ".pdd-kit", "tools");

/**
 * The file a finished install of a tool leaves in the folder it made for the tool, naming the tool, its version, and an
 * id of this install, so the folder a later install makes in its place is told apart.
 */
const toolMark = ".pdd-kit-tool.json";

/** The mark an install of `tool` leaves under `id`: one line, its keys in this order, and a newline. */
const markText = (tool: Pick<PinnedTool, "tool" | "version">, id: string) => `${JSON.stringify({ tool: tool.tool, version: tool.version, id })}\n`;

/**
 * Whether `file` is, byte for byte, the mark an install of `tool` leaves, under an id of lowercase hex and dashes. Only
 * that makes a folder PDD Kit's: never the same record laid out otherwise, with more in it, or inside other text. The
 * Verus install script and `pdd-kit uninstall --purge` read a mark the same way.
 */
async function isToolMark(file: string, tool: Pick<PinnedTool, "tool" | "version">): Promise<boolean> {
  const bytes = await lstat(file).then(stat => (stat.isFile() ? readFile(file) : undefined), () => undefined);
  if (bytes === undefined) return false;
  const id = /^\{"tool":"[^"]*","version":"[^"]*","id":"([0-9a-f-]+)"\}\n$/.exec(bytes.toString("latin1"))?.[1];
  return id !== undefined && bytes.equals(Buffer.from(markText(tool, id)));
}

/** One backend tool at the version pdd-kit pins, and how to put it in a folder. */
export interface PinnedTool {
  tool: string;
  version: string;
  /** Whether `dir` holds this tool at this version, ready to run. */
  installed(dir: string, signal: AbortSignal): Promise<boolean>;
  /** The commands that install it into `dir`, each run in `dir` unless it names a `cwd` (relative to `dir`). */
  install(dir: string): readonly Command[];
  /** Variables the install commands need, such as the folder a setup command installs into. */
  env?(dir: string): NodeJS.ProcessEnv;
  /** The hosts the install downloads from, named in the message when it fails. */
  hosts: readonly string[];
  /** Whether the installed folder can be moved: then it is installed beside its place and moved in whole, so a failed or concurrent install never leaves a half-made one there. */
  relocatable: boolean;
  timeoutMs?: number;
  /** What to do when the install can't run or fails, when it isn't pdd-setup's to install: the end of the stop message. */
  remedy?: string;
}

const defaultInstallTimeoutMs = 60 * 60_000;

/**
 * What a stop for `tool`'s failed install says to do. Its install downloads from its hosts, which the machine's network
 * or sandbox must allow. On Windows, the failure quoted may instead be the tool's own install refusing Windows at its
 * pin: a unit that needs such a tool is checked on Linux.
 */
export function installRemedy(tool: Pick<PinnedTool, "tool" | "version" | "hosts" | "remedy">, platform: NodeJS.Platform): string {
  const network = `Its install downloads from ${tool.hosts.join(", ")}: when a network or sandbox blocks them, allow them; otherwise ${tool.remedy ?? "check the network, or install it with pdd-setup"}. Then run this again.`;
  if (platform !== "win32") return network;
  return `This is Windows, and its install ran here as it is: when what it said is ${tool.tool} ${tool.version} itself not installing on Windows, check this unit on Linux, such as in WSL. ${network}`;
}

/** Whether the agent session runs offline (ATOMIC_OFFLINE or PI_OFFLINE is set), so pdd-kit downloads nothing. */
function sessionOffline(env: NodeJS.ProcessEnv): boolean {
  const value = (env.ATOMIC_OFFLINE ?? env.PI_OFFLINE)?.trim().toLowerCase();
  return value !== undefined && !["", "0", "false", "no", "off"].includes(value);
}

/**
 * The folder holding `tool` at its pinned version in `toolsHome()`, installing it there first when it isn't: a copy a
 * previous run installed is reused. An offline session (ATOMIC_OFFLINE or PI_OFFLINE set) installs nothing. An install
 * that fails, or that finishes without the tool, throws ToolInstallStop. It leaves no empty folder it made behind, which
 * would hide a copy installed later.
 */
export async function pinnedToolHome(tool: PinnedTool, signal: AbortSignal): Promise<string> {
  const dir = join(toolsHome(), tool.tool, tool.version);
  if (await tool.installed(dir, signal)) return dir;
  if (sessionOffline(process.env)) {
    throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed in ${dir}, and this session is offline (ATOMIC_OFFLINE or PI_OFFLINE is set), so pdd-kit downloads nothing: ${tool.remedy ? "run this again online" : "install it with pdd-setup, or run online"}.`);
  }
  const made = await mkdir(dirname(dir), { recursive: true });
  const target = tool.relocatable ? `${dir}.installing-${randomBytes(6).toString("hex")}` : dir;
  const fresh = (await mkdir(target, { recursive: true })) !== undefined;
  // The folder is PDD Kit's when this install made it, or when it holds PDD Kit's mark for the tool. A repair of it in
  // place takes the mark away first, so an uninstall that listed the folder meanwhile keeps the repaired tool, and marks
  // it anew. A folder that was there before without the mark may hold someone's own files, and stays unmarked.
  const mark = join(target, toolMark);
  const owned = fresh || await isToolMark(mark, tool);
  if (!fresh && owned) await rm(mark, { force: true });
  const timeoutMs = tool.timeoutMs ?? defaultInstallTimeoutMs;
  const how = installRemedy(tool, process.platform);
  let installed = false;
  try {
    for (const command of tool.install(target)) {
      const run = await runProcess(command.argv, { cwd: command.cwd ? resolve(target, command.cwd) : target, timeoutMs, signal, env: { ...process.env, ...tool.env?.(target) } });
      const failure = processFailure(run, timeoutMs);
      if (failure !== undefined) {
        throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed, and installing it into ${dir} failed: \`${command.argv.map(shellQuote).join(" ")}\` ${failure}. ${how}`);
      }
    }
    if (!await tool.installed(target, signal)) throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed, and its install into ${dir} finished without it. ${how}`);
    // `pdd-kit uninstall --purge` removes a tool's folder whole by this mark.
    if (owned) await writeFile(mark, markText(tool, randomUUID()));
    if (tool.relocatable) await moveInto(tool, target, dir, signal);
    installed = true;
    return dir;
  } finally {
    if (tool.relocatable) await rm(target, { recursive: true, force: true });
    if (!installed && made !== undefined) {
      for (let folder = dirname(dir); folder.startsWith(made); folder = dirname(folder)) {
        if (!await rmdir(folder).then(() => true, () => false) || folder === made) break;
      }
    }
  }
}

/**
 * Moves a finished install at `target` to `dir`. A concurrent install that put the tool there first wins. A folder there
 * that isn't the tool (another commit, a broken or half-removed copy) is moved aside and removed, so it can't block every
 * later install: renaming a folder over a non-empty one fails on every platform.
 */
async function moveInto(tool: PinnedTool, target: string, dir: string, signal: AbortSignal): Promise<void> {
  const moved = await rename(target, dir).then(() => true, () => false);
  if (moved || await tool.installed(dir, signal)) return;
  const stale = `${dir}.stale-${randomBytes(6).toString("hex")}`;
  await rename(dir, stale).catch(() => undefined);
  try {
    await rename(target, dir).catch(async (error: unknown) => {
      if (!await tool.installed(dir, signal)) throw error;
    });
  } finally {
    await rm(stale, { recursive: true, force: true });
  }
}

/** Puts `dir` first on this process's PATH, so the sessions and commands it starts later run the tool there. */
export function onPath(dir: string) {
  const entries = (process.env.PATH ?? "").split(delimiter).filter(entry => entry && entry !== dir);
  process.env.PATH = [dir, ...entries].join(delimiter);
}

/** Whether `home` is a git checkout of `commit` (its HEAD detached at it, as a setup install leaves it) with `binary` built and executable. */
export async function isBuiltCheckout(home: string, commit: string, binary: string): Promise<boolean> {
  const head = await readFile(join(home, ".git", "HEAD"), "utf8").then(text => text.trim(), () => undefined);
  return head === commit && await access(binary, constants.X_OK).then(() => true, () => false);
}

/**
 * The checkout a translator's commands use, at its pinned commit: `home` when it already is one, otherwise the copy
 * pdd-kit installs in its tools folder with the backend's own setup commands (which install into `variable`), named in
 * `variable` from then on so this process's commands and sessions use it.
 */
export async function pinnedCheckout(home: string, variable: string, tool: PinnedTool, binary: (home: string) => string, signal: AbortSignal): Promise<string> {
  if (await isBuiltCheckout(home, tool.version, binary(home))) return home;
  const installed = await pinnedToolHome(tool, signal);
  process.env[variable] = installed;
  return installed;
}
