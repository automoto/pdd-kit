import { randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { constants, existsSync } from "node:fs";
import { access, lstat, mkdir, readFile, rename, rm, rmdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { processFailure, runProcess, shellQuote } from "../workflows/lib/processes.ts";
import { buildHere, hostPlatform, platformsText } from "./system.ts";
import { isMarkFor, isPlainName, markLine } from "./tool-mark.ts";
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

/** Whether `tool`'s name and version are ones tool-mark.ts proves the mark for, the only ones pdd-kit installs: printable ASCII without `"` or `\`, as every pin's are. */
const plainTool = (tool: Pick<PinnedTool, "tool" | "version">) => isPlainName(tool.tool) && isPlainName(tool.version);

/**
 * Whether `file` is, byte for byte, the mark an install of `tool` leaves, under an id of lowercase hex and dashes. Only
 * that makes a folder PDD Kit's: never the same record laid out otherwise, with more in it, or inside other text. It is
 * tool-mark.ts's `isMarkFor` on the bytes read as latin1, where each byte is one character of the same code, so the text
 * is the mark exactly when the bytes are its ASCII bytes; a tool that isn't plain has none (see pinnedToolHome). The
 * Verus install script and `pdd-kit uninstall --purge` read a mark the same way.
 */
async function isToolMark(file: string, tool: Pick<PinnedTool, "tool" | "version">): Promise<boolean> {
  const bytes = await lstat(file).then(stat => (stat.isFile() ? readFile(file) : undefined), () => undefined);
  return bytes !== undefined && isMarkFor(bytes.toString("latin1"), tool.tool, tool.version);
}

/**
 * A platform pdd-kit installs tools on, as Node names it: `process.platform` and `process.arch`, joined by a dash, with
 * `-musl` after a Linux one for a Linux whose C library is musl (see system.ts).
 */
export type Platform = "linux-x64" | "linux-arm64" | "linux-x64-musl" | "linux-arm64-musl" | "darwin-arm64" | "darwin-x64" | "win32-x64" | "win32-arm64";

/** This machine's platform as a tool's archives name it (see Platform), whether or not any tool has one for it. */
export const platformOf = (platform: NodeJS.Platform = process.platform, arch: NodeJS.Architecture = process.arch) => hostPlatform(platform, arch);

/**
 * Stops `tool`'s install before any of its commands runs on a platform `needs` (a tool it installs, such as F* for PAL)
 * has no build for: `platforms` are those its pin has one for, as Platform names them. Windows on ARM64 takes an x64
 * build, as the sh lines of the install do (see system.ts's buildHere).
 */
export function requireBuild(tool: Pick<PinnedTool, "tool" | "version">, needs: string, platforms: readonly string[], here: string = platformOf()): void {
  if (buildHere(platforms, here) !== undefined) return;
  throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed: it needs ${needs}, which has no build for this platform, ${here}, so nothing was installed. pdd-kit installs ${needs} on ${platformsText(platforms)}: check this unit on one of those platforms.`);
}

/**
 * A tool's archive for one platform: a zip, its file name under its table's `base`, its SHA-256, checked before anything
 * in it is unpacked, and the folder of the tool's folder that what it holds is unpacked into (`.` for the tool's folder).
 * A Linux build names the oldest glibc its programs run on (`glibc`, such as `2.38`): on an older Linux it installs
 * nothing.
 */
export interface Artifact {
  readonly file: string;
  readonly sha256: string;
  readonly into: string;
  readonly glibc?: string;
}

/**
 * Where a tool's archives are downloaded from, `base` (a URL that ends in `/`), and its archive for each platform pdd-kit
 * installs it on. The rows never name the host, so a mirror changes `base` alone. With `signIn: "github"`, `base` is a
 * GitHub release that only the person's GitHub sign-in can read, such as pdd-kit's own: its files are downloaded with
 * the signed-in gh, as pdd-kit's installer downloads pdd-kit, since a private release's download URL answers 404 even
 * to a signed-in request.
 */
export interface ArtifactTable {
  readonly base: string;
  readonly signIn?: "github";
  /** Each platform's archive, or its parts, every one of them installed into the tool's one folder. */
  readonly files: Readonly<Partial<Record<Platform, Artifact | readonly Artifact[]>>>;
}

/** One backend tool at the version pdd-kit pins, and how to put it in a folder. */
export type PinnedTool = {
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
  timeoutMs?: number;
  /** What to do when the install can't run or fails, when it isn't pdd-setup's to install: the end of the stop message. */
  remedy?: string;
} & ({
  /** The installed folder can be moved: it is installed beside its place and moved in whole, so a failed or concurrent install never leaves a half-made one there. */
  relocatable: true;
  /**
   * The tool's archives, read when an install starts. The archive for this platform is unpacked before the `install`
   * commands run, and a platform it has none for installs nothing. Only a relocatable tool has archives: it is unpacked
   * in a folder of its own beside its place, so nothing it holds lands through a link already there.
   */
  artifacts?(): ArtifactTable;
} | {
  /** The installed folder can't be moved, so it is installed in place. */
  relocatable: false;
  artifacts?: undefined;
});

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

/** pdd-kit's own installer of a tool's archive (scripts/artifact-install.mjs), which needs only Node and curl. */
const artifactInstaller = fileURLToPath(new URL("../../scripts/artifact-install.mjs", import.meta.url));

/**
 * The glibc this Linux machine runs, such as `2.39`: Node's own report of it, else what the system's `ldd --version`
 * says of GNU libc; undefined where there is none, as on a Linux built on musl.
 */
function hostGlibc(): string | undefined {
  const header = (process.report.getReport() as { header?: { glibcVersionRuntime?: string } }).header;
  if (header?.glibcVersionRuntime) return header.glibcVersionRuntime;
  const ldd = ["/usr/bin/ldd", "/bin/ldd"].find(path => existsSync(path));
  const first = ldd === undefined ? "" : spawnSync(ldd, ["--version"], { encoding: "utf8" }).stdout?.split("\n")[0] ?? "";
  return /GLIBC|GNU libc/.test(first) ? /(\d+\.\d+)\s*$/.exec(first)?.[1] : undefined;
}

/** Whether glibc `version` is at least `floor`, each compared a number at a time. */
function glibcAtLeast(version: string, floor: string): boolean {
  const [have, need] = [version, floor].map(text => text.split(".").map(Number));
  for (let index = 0; index < Math.max(have!.length, need!.length); index++) {
    const [a, b] = [have![index] ?? 0, need![index] ?? 0];
    if (a !== b) return a > b;
  }
  return true;
}

/**
 * The archives of `tool` for this platform, from its table, and the commands that download each, check its SHA-256 and
 * unpack it into the folder the command runs in. A platform the table has no archive for, and a Linux older than the
 * glibc an archive needs, throw ToolInstallStop.
 */
function artifactInstall(tool: PinnedTool, table: ArtifactTable): Command[] {
  const here = platformOf();
  // Windows on ARM64 takes an x64 build where there is no ARM64 one, as the sh lines of an install do.
  const build = buildHere(Object.keys(table.files), here);
  const row = build === undefined ? undefined : table.files[build as Platform];
  if (row === undefined) {
    const there = Object.keys(table.files);
    throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed, and pdd-kit has no build of it for this platform, ${here}: it installs it on ${platformsText(there)}. Check this unit on ${there.length === 1 ? "that platform" : "one of those platforms"}.`);
  }
  const parts: readonly Artifact[] = Array.isArray(row) ? row : [row as Artifact];
  const floors = parts.flatMap(part => part.glibc === undefined ? [] : [part.glibc]);
  if (process.platform === "linux" && floors.length > 0) {
    const floor = floors.reduce((a, b) => glibcAtLeast(a, b) ? a : b);
    const host = hostGlibc();
    if (host === undefined || !glibcAtLeast(host, floor)) {
      throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed, and its build for ${here} needs glibc ${floor} or later, and this machine has ${host === undefined ? "no glibc pdd-kit can find" : `glibc ${host}`}: check this unit on a Linux with glibc ${floor} or later.`);
    }
  }
  return parts.map(part => ({ argv: ["node", artifactInstaller, `${table.base}${part.file}`, part.sha256, part.into, ".", ...table.signIn === undefined ? [] : [table.signIn]] }));
}

/**
 * The folder holding `tool` at its pinned version in `toolsHome()`, installing it there first when it isn't: a copy a
 * previous run installed is reused. A tool whose name or version isn't plain (see plainTool), a platform the tool has no
 * archive for, and an offline session (ATOMIC_OFFLINE or PI_OFFLINE set) install nothing. An install that fails, or
 * that finishes without the tool, throws ToolInstallStop. It leaves no empty folder it made behind, which would hide a
 * copy installed later.
 */
export async function pinnedToolHome(tool: PinnedTool, signal: AbortSignal): Promise<string> {
  if (!plainTool(tool)) {
    throw new ToolInstallStop(tool.tool, tool.version, `${JSON.stringify(tool.tool)} ${JSON.stringify(tool.version)}: PDD Kit marks the folders it installs only for a tool name and version of printable ASCII without " or \\, so it can tell them as its own later: nothing was installed.`);
  }
  const dir = join(toolsHome(), tool.tool, tool.version);
  if (await tool.installed(dir, signal)) return dir;
  const table = tool.artifacts?.();
  const unpack = table === undefined ? [] : artifactInstall(tool, table);
  if (sessionOffline(process.env)) {
    throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed in ${dir}, and this session is offline (ATOMIC_OFFLINE or PI_OFFLINE is set), so pdd-kit downloads nothing: ${tool.remedy ? "run this again online" : "install it with pdd-setup, or run online"}.`);
  }
  const made = await missingFolders(dirname(dir));
  // The folders a first install makes on the way to the tool's are the person's own: no one else reads or writes them.
  await mkdir(dirname(dir), { recursive: true, mode: 0o700 });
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
    for (const command of [...unpack, ...tool.install(target)]) {
      const run = await runProcess(command.argv, { cwd: command.cwd ? resolve(target, command.cwd) : target, timeoutMs, signal, env: { ...process.env, ...tool.env?.(target) } });
      const failure = processFailure(run, timeoutMs);
      if (failure !== undefined) {
        throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed, and installing it into ${dir} failed: \`${command.argv.map(shellQuote).join(" ")}\` ${failure}. ${how}`);
      }
    }
    if (!await tool.installed(target, signal)) throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed, and its install into ${dir} finished without it. ${how}`);
    // `pdd-kit uninstall --purge` removes a tool's folder whole by this mark.
    if (owned) await writeFile(mark, markLine(tool.tool, tool.version, randomUUID()));
    if (tool.relocatable) await moveInto(tool, target, dir, signal);
    installed = true;
    return dir;
  } finally {
    if (tool.relocatable) await rm(target, { recursive: true, force: true, maxRetries: 5 });
    if (!installed) {
      for (const folder of made) if (!await removeEmptyFolder(folder)) break;
    }
  }
}

/** The waits, in milliseconds, between tries at removing an empty folder on Windows: about three seconds in all. */
const emptyFolderWaitsMs = [50, 100, 200, 400, 800, 1600];

/**
 * Removes `folder` if it is empty, and says whether it is gone. Windows keeps listing a file or folder that was removed
 * while another process, such as a scanner reading what git just wrote, still holds it, until that process lets go; so on
 * Windows a folder that reads as not empty, busy or locked is tried again for a while. Elsewhere a folder that isn't
 * empty holds something, such as another install's tool, and stays. It never removes anything inside the folder.
 */
async function removeEmptyFolder(folder: string): Promise<boolean> {
  const again = process.platform === "win32" ? ["ENOTEMPTY", "EBUSY", "EPERM"] : [];
  for (const wait of [0, ...emptyFolderWaitsMs]) {
    if (wait > 0) await sleep(wait);
    const error = await rmdir(folder).then(() => undefined, (failure: NodeJS.ErrnoException) => failure);
    if (error === undefined || error.code === "ENOENT") return true;
    if (!again.includes(error.code ?? "")) return false;
  }
  return false;
}

/**
 * The folders from `folder` up that aren't there yet, `folder` first: the ones an install makes, and removes again when
 * it fails. They are named as `folder` is: Windows can name a folder otherwise, by its short name, so a folder `mkdir`
 * names may not begin with `folder`'s own spelling.
 */
async function missingFolders(folder: string): Promise<string[]> {
  const missing: string[] = [];
  for (let at = folder; dirname(at) !== at && !await lstat(at).then(() => true, () => false); at = dirname(at)) missing.push(at);
  return missing;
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
