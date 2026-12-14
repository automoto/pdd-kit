import { randomBytes, randomUUID } from "node:crypto";
import { accessSync, closeSync, constants, existsSync, fstatSync, lstatSync, openSync, readSync, statSync } from "node:fs";
import { lstat, mkdir, open as openFile, readFile, rename, rm, rmdir, stat, writeFile, type FileHandle } from "node:fs/promises";
import { delimiter, dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { BUILD_COMMAND, loadNativeBinding } from "@githubnext/pdd-kit-natives/binding";

import { processFailure, runProcess, shellQuote, type ProcessOptions, type ProcessResult } from "../workflows/lib/processes.ts";
import { commandProgram, invocation, launchArgs, programAt, programEnvironment, spawnProgramSync, type ResolvedProgram } from "../program-launch.ts";
import { posixSh, shProgram } from "./sh.ts";
import { buildHere, hostPlatform, platformsText } from "./system.ts";
import { isMarkFor, isPlainName, markLine } from "./tool-mark.ts";
import { toolsHome } from "./tools-home.ts";
import { artifactSource } from "./artifact-source.ts";
import { installAction, publishInstall } from "./verifier-access-rules.ts";
import type { Command } from "./types.ts";
import { jobRecordOf, takeover, type JobRecord } from "./install-lock-rules.ts";
import { glibcAllows, glibcAtLeast, installRemedy as remedyText, isOneFolder, isPortableName } from "./install-rules.ts";
import { printedPath, printedTail } from "../workflows/lib/printed-path.ts";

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

export { toolsHome };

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
 * githubnext/pdd-kit tools release: its files are downloaded with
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
  return remedyText(tool.tool, tool.version, [...tool.hosts], tool.remedy !== undefined, tool.remedy ?? "", platform === "win32");
}

/** Whether the agent session runs offline (ATOMIC_OFFLINE or PI_OFFLINE is set), so pdd-kit downloads nothing. */
export function sessionOffline(env: NodeJS.ProcessEnv): boolean {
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
  const first = ldd === undefined ? "" : spawnProgramSync(programAt(ldd), ["--version"], { encoding: "utf8" }).stdout?.split("\n")[0] ?? "";
  return /GLIBC|GNU libc/.test(first) ? /(\d+\.\d+)\s*$/.exec(first)?.[1] : undefined;
}

/**
 * The archives of `tool` for this platform, from its table, and the commands that download each, check its SHA-256 and
 * unpack it into the folder the command runs in. A platform the table has no archive for, and a Linux older than the
 * glibc an archive needs, throw ToolInstallStop.
 */
function artifactInstall(tool: PinnedTool, table: ArtifactTable): Command[] {
  const here = platformOf();
  const build = table.signIn ? here : buildHere(Object.keys(table.files), here);
  const row = build === undefined ? undefined : table.files[build as Platform];
  if (row === undefined) {
    const there = Object.keys(table.files);
    throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed, and pdd-kit has no build of it for this platform, ${here}: it installs it on ${platformsText(there)}. Check this unit on ${there.length === 1 ? "that platform" : "one of those platforms"}.`);
  }
  const parts: readonly Artifact[] = Array.isArray(row) ? row : [row as Artifact];
  if (!parts.length || parts.some(part => !artifactSource(table.base + part.file, table.signIn))) {
    throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} has no valid archive source for ${here}. Nothing was installed.`);
  }
  const floors = parts.flatMap(part => part.glibc === undefined ? [] : [part.glibc]);
  if (process.platform === "linux" && floors.length > 0) {
    const host = hostGlibc();
    if (!glibcAllows(host !== undefined, host ?? "", floors)) {
      // The floor the stop names: the highest of the parts', which the machine's glibc would have to reach.
      const floor = floors.reduce((a, b) => glibcAtLeast(a, b) ? a : b);
      throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed, and its build for ${here} needs glibc ${floor} or later, and this machine has ${host === undefined ? "no glibc pdd-kit can find" : `glibc ${host}`}: check this unit on a Linux with glibc ${floor} or later.`);
    }
  }
  return parts.map(part => ({ argv: [process.execPath, artifactInstaller, `${table.base}${part.file}`, part.sha256, part.into, ".", ...table.signIn === undefined ? [] : [table.signIn]] }));
}

/**
 * The folder holding `tool` at its pinned version in `toolsHome()`, installing it there first when it isn't: a copy a
 * previous run installed is reused. A tool whose name or version isn't plain (see plainTool), isn't one path component
 * (see isOneFolder) or isn't of the portable-name syntax (see isPortableName), a platform the tool has no
 * archive for, and an offline session (ATOMIC_OFFLINE or PI_OFFLINE set) install nothing. An install that fails, or
 * that finishes without the tool, throws ToolInstallStop. It leaves no empty folder it made behind, which would hide a
 * copy installed later. Installs of one tool at one version take turns, by the lock `takeInstallLock` takes: one that
 * waited for its turn uses the copy installed meanwhile. Each of its commands is done only once every process it
 * started has ended, so nothing writes the tool's folder once its install has gone on, finished it or removed it.
 */
export async function pinnedToolHome(tool: PinnedTool, signal: AbortSignal): Promise<string> {
  if (!plainTool(tool)) {
    throw new ToolInstallStop(tool.tool, tool.version, `${JSON.stringify(tool.tool)} ${JSON.stringify(tool.version)}: PDD Kit marks the folders it installs only for a tool name and version of printable ASCII without " or \\, so it can tell them as its own later: nothing was installed.`);
  }
  if (!isOneFolder(tool.tool) || !isOneFolder(tool.version)) {
    throw new ToolInstallStop(tool.tool, tool.version, `${JSON.stringify(tool.tool)} ${JSON.stringify(tool.version)}: PDD Kit installs a tool only into <tools home>/<tool>/<version>, so its name and version must each name one folder: not empty, . or .., and without / or \\: nothing was installed.`);
  }
  if (!isPortableName(tool.tool) || !isPortableName(tool.version)) {
    throw new ToolInstallStop(tool.tool, tool.version, `${JSON.stringify(tool.tool)} ${JSON.stringify(tool.version)}: PDD Kit installs a tool only under a name and version of lowercase ASCII letters, digits, . _ - and + only, not ending in ., and not a Windows device name such as con or nul, with or without an extension: nothing was installed.`);
  }
  const dir = join(toolsHome(), tool.tool, tool.version);
  const action = installAction(await usable(tool, dir, signal), sessionOffline(process.env));
  if (action === "reuse") return dir;
  const table = tool.artifacts?.();
  const unpack = table === undefined ? [] : artifactInstall(tool, table);
  if (action === "offline") {
    throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed in ${printedPath(dir)}, and this session is offline (ATOMIC_OFFLINE or PI_OFFLINE is set), so pdd-kit downloads nothing: ${tool.remedy ? "run this again online" : "install it with pdd-setup, or run online"}.`);
  }
  const made = await missingFolders(dirname(dir));
  // The folders a first install makes on the way to the tool's are the person's own: no one else reads or writes them.
  await mkdir(dirname(dir), { recursive: true, mode: 0o700 });
  let lock: InstallLock | undefined;
  let target: string | undefined;
  let installed = false;
  try {
    const taken = await takeInstallLock(tool, signal, () => usable(tool, dir, signal));
    // The install that held the lock before this one installed the tool, while this one waited.
    if (taken === "installed") {
      installed = true;
      return dir;
    }
    lock = taken;
    // ... or just before this one took the lock.
    if (await usable(tool, dir, signal)) {
      installed = true;
      return dir;
    }
    // A record that can't be read says nothing of whose the folder is, or whether its install finished: nothing is
    // touched.
    const record = tool.relocatable ? "none" : await installRecord(tool);
    if (record === "unknown") {
      throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed: its install record ${printedPath(installRecordPath(tool))} can't be read or holds what no PDD Kit install writes, so this install can't tell whether ${printedPath(dir)} is PDD Kit's, and it stopped. Remove that file, and the folder too if PDD Kit made it, then run this again.`);
    }
    target = tool.relocatable ? `${dir}.installing-${randomBytes(6).toString("hex")}` : dir;
    let fresh = (await mkdir(target, { recursive: true })) !== undefined;
    if (!fresh && record !== "none" && record.owned && !record.finished) {
      // A pdd-kit install of it that stopped before it finished, now gone: this one starts again from an empty folder.
      // The old one is renamed away whole first, so no one finds it part removed, and without its record.
      const away = `${target}.unfinished-${randomBytes(6).toString("hex")}`;
      await rename(target, away);
      await rm(away, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
      fresh = (await mkdir(target, { recursive: true })) !== undefined;
    }
    // The folder is PDD Kit's when this install made it, or when it holds PDD Kit's mark for the tool or its record of
    // installing it. A repair of it in place takes the mark away first, so an uninstall that listed the folder meanwhile
    // keeps the repaired tool, and marks it anew. A folder that was there before without either may hold someone's own
    // files, and stays unmarked.
    const mark = join(target, toolMark);
    const owned = fresh || await isToolMark(mark, tool) || (record !== "none" && record.owned);
    if (!fresh && owned) await rm(mark, { force: true });
    // A tool that builds in place is unfinished from here until its install passes its check again.
    if (!tool.relocatable) await writeInstallRecord(tool, owned, false);
    const timeoutMs = tool.timeoutMs ?? defaultInstallTimeoutMs;
    const how = installRemedy(tool, process.platform);
    let completedParts = 0;
    for (const [index, command] of [...unpack, ...tool.install(target)].entries()) {
      const { result, ended } = await lock.run(command.argv, { cwd: command.cwd ? resolve(target, command.cwd) : target, timeoutMs, signal, env: { ...process.env, ...tool.env?.(target) } });
      const failure = processFailure(result, timeoutMs) ?? (ended ? undefined : `exited, and a process it started still ran after ${timeoutMs} ms`);
      if (failure !== undefined) {
        throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed, and installing it into ${printedPath(dir)} failed: \`${command.argv.map(shellQuote).join(" ")}\` ${failure}. ${how}`);
      }
      if (index < unpack.length) completedParts++;
    }
    if (!publishInstall(table !== undefined, unpack.length, completedParts, await tool.installed(target, signal))) throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed, and its install into ${printedPath(dir)} finished without it. ${how}`);
    lock.check();
    // `pdd-kit uninstall --purge` removes a tool's folder whole by this mark.
    if (owned) await writeFile(mark, markLine(tool.tool, tool.version, randomUUID()));
    if (tool.relocatable) await moveInto(tool, target, dir, signal);
    else await writeInstallRecord(tool, owned, true);
    installed = true;
    return dir;
  } finally {
    // A staging folder stays while a process a command started may still write it, and when it can't be removed, as
    // one a dead install left: no install takes it for the tool, and the lock is given back all the same.
    if (tool.relocatable && target !== undefined && lock?.quiet) await rm(target, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
    await lock?.release();
    if (!installed) {
      for (const folder of made) if (!await removeEmptyFolder(folder)) break;
    }
  }
}

/** The script pdd-setup runs an install command through when the command names the tool it installs (`Command.lock`). */
const installLockScript = fileURLToPath(new URL("../../scripts/install-lock.mjs", import.meta.url));

/**
 * `command` as pdd-setup runs it: when it names the pinned tool it installs, through `scripts/install-lock.mjs`, which
 * runs it holding that tool's install lock ({@link runUnderInstallLock}); else as it is.
 */
export function setupCommand(command: Command): Command {
  if (command.lock === undefined) return command;
  return { ...command, argv: ["node", installLockScript, command.lock.tool, command.lock.version, "--", ...command.argv] };
}

/**
 * Runs `argv` in this process's folder while holding the install lock of `tool` at `version`, the lock pdd-kit's own
 * install of that tool takes, and waits as that install does for what the command leaves running. Its output is passed
 * on as printedTail prints it, so a control it writes can't drive the terminal; the result is its exit status. It stops
 * with ToolInstallStop, whatever the command's status, when `tool` or `version` isn't a portable name (see
 * isPortableName), as a tool pdd-kit installs must be, when `signal` ends the command or the wait for what it started,
 * and when the lock file was removed or replaced while it ran.
 */
export async function runUnderInstallLock(tool: string, version: string, argv: readonly string[], signal: AbortSignal): Promise<number> {
  // Both name the lock's folder and file under the tools folder, as they name the tool's own folder (pinnedToolHome).
  // A portable name has no separator and doesn't end in `.`, so it names one file there, and on Windows no device.
  if (!isPortableName(tool) || !isPortableName(version)) {
    throw new ToolInstallStop(tool, version, `${JSON.stringify(tool)} ${JSON.stringify(version)}: an install lock is named only by a tool name and version of lowercase ASCII letters, digits, . _ - and + only, not ending in ., and not a Windows device name such as con or nul, with or without an extension.`);
  }
  const pin: PinnedTool = { tool, version, installed: async () => false, install: () => [], hosts: [], relocatable: true };
  const lock = await takeInstallLock(pin, signal, async () => false);
  if (lock === "installed") return 0;
  const stopped = () => new ToolInstallStop(tool, version, `${tool} ${version}'s install was stopped (${signal.reason instanceof Error ? signal.reason.message : String(signal.reason)}) before it and what it started had ended, so it isn't known to be done. Run it again.`);
  try {
    let ran: Awaited<ReturnType<InstallLock["run"]>>;
    try {
      ran = await lock.run(argv, { cwd: process.cwd(), signal, env: process.env, maxStderrChars: 1_000_000 });
    } catch (error) {
      if (signal.aborted) throw stopped();
      throw error;
    }
    const { result, ended } = ran;
    process.stdout.write(printedTail(result.stdout));
    process.stderr.write(printedTail(result.stderr));
    if (result.error !== undefined) process.stderr.write(`${argv[0]} didn't run: ${result.error}\n`);
    if (signal.aborted || !ended) throw stopped();
    lock.check();
    return result.exit_code ?? 1;
  } finally {
    await lock.release();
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
 * The folder of PDD Kit's own records of `tool`'s installs, `<tools>/.pdd-kit/<tool>`: its install lock and its install
 * record. Not the tool's own folder, nor beside it: a failed install leaves no folder of the tool's behind, which on a
 * Chopin Planner's disk, kept across image rebuilds, would hide the copy a later image carries.
 */
const recordsFolder = (tool: Pick<PinnedTool, "tool">) => join(toolsHome(), ".pdd-kit", tool.tool);

/**
 * The record an install of a tool that builds in place keeps, `<version>.install.json` in `recordsFolder`: the tool, its
 * version, whether the folder is PDD Kit's, and when the install finished, written once the tool passed its check
 * there. Not in the tool's folder, so that folder is empty when the install's first command, such as a `git clone` into
 * it, runs. The folder is used only with a finished record, so a folder an install is still building, or one an
 * install that failed or died left, is never taken for the tool; and a PDD Kit folder an install left unfinished is
 * installed again from empty.
 */
const installRecordPath = (tool: Pick<PinnedTool, "tool" | "version">) => join(recordsFolder(tool), `${tool.version}.install.json`);

/**
 * What the record file at `file` holds: its text; `"none"` only when nothing at all has that name; and `"unknown"`
 * when the name is something else than a file, a link or a folder included, or the file can't be read.
 */
async function readRecord(file: string): Promise<{ kind: "none" } | { kind: "unknown" } | { kind: "text"; text: string }> {
  // Opened once, and checked and read through that one handle, so nothing can be put in its place between them; and
  // without waiting, as opening a FIFO with no writer would, before it is known to be a file.
  let handle: FileHandle;
  try {
    handle = await openFile(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") return { kind: "unknown" };
    // Windows opens through a link: a link to nothing has the name too.
    return lstat(file).then(() => ({ kind: "unknown" as const }), (missing: NodeJS.ErrnoException) => ({ kind: missing.code === "ENOENT" ? "none" as const : "unknown" as const }));
  }
  try {
    const opened = await handle.stat({ bigint: true });
    const named = await lstat(file, { bigint: true }).catch(() => undefined);
    // A file, and the one at the name, not one a link led to.
    if (!opened.isFile() || named === undefined || !named.isFile() || named.dev !== opened.dev || named.ino !== opened.ino) return { kind: "unknown" };
    return { kind: "text", text: await handle.readFile("utf8") };
  } catch {
    return { kind: "unknown" };
  } finally {
    await handle.close();
  }
}

/**
 * The install record of `tool`, as an install writes it: `"none"` when there is no record, and `"unknown"` when it
 * can't be read, or holds anything else, another tool's or version's included.
 */
async function installRecord(tool: PinnedTool): Promise<"none" | "unknown" | { owned: boolean; finished: boolean }> {
  const read = await readRecord(installRecordPath(tool));
  if (read.kind !== "text") return read.kind;
  let parsed: unknown;
  try {
    parsed = JSON.parse(read.text);
  } catch {
    return "unknown";
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return "unknown";
  const record = parsed as { tool?: unknown; version?: unknown; owned?: unknown; finished?: unknown };
  const finished = record.finished === null || (typeof record.finished === "string" && !Number.isNaN(Date.parse(record.finished)));
  if (record.tool !== tool.tool || record.version !== tool.version || typeof record.owned !== "boolean" || !finished) return "unknown";
  return { owned: record.owned, finished: record.finished !== null };
}

/** Writes the install record of `tool`, whole: it is written beside its place and renamed into it. */
async function writeInstallRecord(tool: PinnedTool, owned: boolean, finished: boolean): Promise<void> {
  await mkdir(recordsFolder(tool), { recursive: true, mode: 0o700 });
  const next = `${installRecordPath(tool)}.${randomUUID()}`;
  await writeFile(next, `${JSON.stringify({ tool: tool.tool, version: tool.version, owned, finished: finished ? new Date().toISOString() : null })}\n`, { flag: "wx" });
  await replaceFile(next, installRecordPath(tool));
}

/**
 * Renames the file `from` over the file `to`, so a reader finds the old one or the new one whole. Windows refuses to
 * replace a file while another process has it open, as an install waiting for the lock does when it reads a record, so
 * on Windows a refusal is tried again for a while.
 */
async function replaceFile(from: string, to: string, signal?: AbortSignal): Promise<void> {
  const again = process.platform === "win32" ? ["EPERM", "EACCES", "EBUSY"] : [];
  for (const wait of [...emptyFolderWaitsMs, undefined]) {
    const error = await rename(from, to).then(() => undefined, (failure: NodeJS.ErrnoException) => failure);
    if (error === undefined) return;
    if (wait === undefined || !again.includes(error.code ?? "")) throw error;
    await sleep(wait, undefined, { signal });
  }
}

/**
 * Whether `dir` holds `tool` ready to use: the tool's own check passes there, and, for a tool that builds in place, its
 * install record, read after the check, says its install finished, so a check that passed on a half-built folder is
 * never taken. An install writes the record before it changes the folder. A folder with no record at all is one no
 * install of this PDD Kit touched, one an earlier PDD Kit installed or someone built: it is used when its check passes,
 * as it always was.
 */
async function usable(tool: PinnedTool, dir: string, signal: AbortSignal): Promise<boolean> {
  if (!await tool.installed(dir, signal)) return false;
  if (tool.relocatable) return true;
  // Only a record that isn't there says no install of this PDD Kit touched the folder; one that can't be read says
  // nothing, and the folder isn't taken.
  const record = await installRecord(tool);
  return record === "none" || (record !== "unknown" && record.finished);
}

/** How often an install waiting for the lock tries it again, and looks whether the tool was installed meanwhile. */
const lockRetryMs = 250;
/** How often an install looks again whether a process one of its commands started still runs. */
const settleRetryMs = 50;
/** How long an install waits for the processes it ended, or its signal or a command's timeout killed, to be gone. */
const stopGraceMs = 5_000;
/** How long an install that took the lock on Windows waits for the processes of the job it ended to be gone. */
const jobEndWaitMs = 30_000;

/** The lock of installing one tool at one version, as the install holding it uses it. */
type InstallLock = {
  /**
   * Runs `argv` as `runProcess` does, under the lock, then waits until no process it started runs any more: for at most
   * `options.timeoutMs` from its start, and until `options.signal` ends the wait. Then, on Windows, it ends what still
   * runs. `ended` says whether all of it ended by itself.
   */
  run(argv: readonly string[], options: Omit<ProcessOptions, "inherit" | "gate">): Promise<{ result: ProcessResult; ended: boolean }>;
  /** Whether no process a command of this install started runs any more: false once one outlived its command's wait. */
  readonly quiet: boolean;
  /** Stops with ToolInstallStop when the lock file was removed or replaced since the lock was taken. */
  check(): void;
  /** Gives the lock back. */
  release(): Promise<void>;
};

/**
 * What a command run under the lock on Windows starts as: Node, which waits for one line on its stdin, which the install
 * sends once Node is in the install's job, and only then starts the command, `verbatim file …args` after `--`, with the
 * rest of its stdin, and exits with its status; without that line it exits 97 and starts nothing. The gate is Node, not
 * Git for Windows' sh, which globs an argument such as git's sparse pattern `/*` and rewrites one that looks like a
 * POSIX path: the command starts as the install would start it itself.
 */
const jobGate = [
  'const { readSync } = require("node:fs");',
  'const { spawnSync } = require("node:child_process");',
  "const byte = Buffer.alloc(1);",
  'const read = () => { try { return readSync(0, byte, 0, 1, null); } catch (error) { if (error.code === "EOF") return 0; throw error; } };',
  "do { if (read() === 0) process.exit(97); } while (byte[0] !== 10);",
  "const [verbatim, file, ...args] = process.argv.slice(1);",
  'const run = spawnSync(file, args, { stdio: "inherit", windowsHide: true, windowsVerbatimArguments: verbatim === "1" });',
  'if (run.error) { console.error(`${file} wasn\'t started: ${run.error.message}`); process.exit(127); }',
  "process.exit(run.status ?? 1);",
].join("\n");

/**
 * The gate of a command whose program only a shell's search finds, such as npm's `npm.cmd` and shell shim: Git for
 * Windows' sh, with every argument excluded from its rewriting of paths (`MSYS2_ARG_CONV_EXCL`).
 */
const shGate = 'IFS= read -r _gate || exit 97; exec "$@"';

/**
 * The file `jobGate` starts for `program` on Windows. `sh` and `posixSh`, the names pdd-kit's install commands give the
 * shell, are Git for Windows' sh by its full path (`shProgram`), which PATH may not name when it holds only Git's `cmd`
 * folder; any other program is the file `commandProgram` finds, as `runProcess` finds one. Undefined when there is none,
 * such as for npm, whose `npm.cmd` and shell shim only a shell's search finds.
 */
function gateFile(program: string, sh: string | undefined, cwd: string, env: NodeJS.ProcessEnv): ResolvedProgram | undefined {
  if (program === "sh" || program === posixSh) return sh === undefined ? undefined : programAt(sh);
  return commandProgram(program, cwd, env);
}

/**
 * What an install's command `argv` starts as on Windows, behind the gate that waits for the install's job, and the
 * environment it starts in: `jobGate`, which starts `file`, the program `gateFile` found, as the door would, an `sh -c`
 * script to the sh pdd-kit selects in its environment as `launchArgs` gives it, which the gate's Node passes on whole,
 * since Git for Windows' sh cuts a script on its command line at 8,191 characters; or, for one only a shell finds, `sh`,
 * Git for Windows' sh, with every argument excluded from its rewriting of paths.
 */
export function gatedCommand(argv: readonly string[], file: ResolvedProgram | undefined, sh: string | undefined, env: NodeJS.ProcessEnv, platform: NodeJS.Platform = process.platform, exists?: (path: string) => boolean): { argv: string[]; env: NodeJS.ProcessEnv } {
  if (file === undefined) return { argv: [sh!, "-c", shGate, "sh", ...argv], env: { ...env, MSYS2_ARG_CONV_EXCL: "*" } };
  const launch = launchArgs(file, argv.slice(1), programEnvironment(env, platform), platform, exists);
  const started = invocation(file, launch.args, launch.env, platform);
  return { argv: [process.execPath, "-e", jobGate, "--", started.verbatim ? "1" : "0", started.file, ...started.args], env: launch.env };
}

/**
 * Takes the lock of installing `tool`: an exclusive lock, which the system holds, on the file `<version>.lock` in
 * `recordsFolder`, made when it isn't there and never removed or moved, since another install may be waiting on it.
 * While another install holds it, this one tries it again every lockRetryMs, and returns `"installed"` as soon as
 * `installed` says the tool is ready, which the holder makes so last. When `signal` ends the wait, it stops with
 * ToolInstallStop.
 *
 * What a command started may run on after the command ends: the install goes on only once that has ended, as far as
 * the lock sees it. On Linux and macOS each command gets, as its descriptor 3, a descriptor of `<version>.running` in
 * `recordsFolder`, which the install holds an exclusive `flock` lock on, a lock of the open file: so does everything it
 * starts that keeps that descriptor (one that closes it is not seen). Once a command ends, the install closes its own
 * descriptor and takes that lock again on a new one, which it can only once none of them runs. An install that takes the lock of a killed one takes
 * that lock first, so it waits for what the killed one started. On Windows each command starts held (`jobGate`) until
 * it is in a job object named for the lock file, which lets no process leave it; once the command ends, the install
 * waits until no process is in the job. Every install opens that job before it tries the lock, and holds it while it
 * waits: the system kills every process in the job once no install holds it, and an install that takes the lock ends
 * every process still in the job, what a killed install started, and waits until none is, before it goes on. Over NFS,
 * Linux takes `flock` as a lock of the process alone, so what a command started doesn't hold it.
 */
async function takeInstallLock(tool: PinnedTool, signal: AbortSignal, installed: () => Promise<boolean>): Promise<InstallLock | "installed"> {
  let native: Awaited<ReturnType<typeof loadNativeBinding>>;
  try {
    native = await loadNativeBinding();
  } catch (error) {
    throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed: installs of a tool take turns through PDD Kit's native module, and this platform has no native module; build it with ${BUILD_COMMAND}. ${(error as Error).message}`);
  }
  const windows = process.platform === "win32";
  const sh = windows ? shProgram() : undefined;
  // Windows: this process's session, which a job's name belongs to.
  const session = windows ? native.installSession() : 0;
  const folder = recordsFolder(tool);
  const path = join(folder, `${tool.version}.lock`);
  const running = join(folder, `${tool.version}.running`);
  const jobRecord = join(folder, `${tool.version}.job`);
  const open = async (file: string) => {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    return openSync(file, constants.O_RDWR | constants.O_CREAT | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0), 0o600);
  };
  // The file a descriptor names is the one at `file`: none removed or put in its place since it was opened, which
  // would let another install lock another file of that name at once.
  const atPath = (fd: number, file: string) => {
    const [opened, named] = [fstatSync(fd, { bigint: true }), lstatSync(file, { bigint: true, throwIfNoEntry: false })];
    return named !== undefined && named.isFile() && opened.dev === named.dev && opened.ino === named.ino;
  };
  /** Windows: how the name of a job an install of the lock file `fd` names begins: that file's volume and file id. */
  const jobPrefix = (fd: number) => {
    const { dev, ino } = fstatSync(fd, { bigint: true });
    return `Local\\pdd-kit-install-${dev.toString(16)}-${ino.toString(16)}-`;
  };
  /**
   * Windows: the job of the install that holds the lock, or last held it while what its commands started could still
   * run, and that install's session, from `<version>.job` in `recordsFolder`: `<session> <job name>`, as jobRecordOf
   * reads it. Kind 0 when the file isn't there or is empty, as an install leaves it once its commands' processes all
   * ended; kind 1 when it can't be read, or holds anything else.
   */
  const recordedJob = async (): Promise<JobRecord> => {
    const read = await readRecord(jobRecord);
    // Only the form an install writes, byte for byte: a session number Windows can have, a job name of the form an
    // install makes, and a newline. Whose job it is, the prefix of its name says, which takeover compares.
    return read.kind === "text" ? jobRecordOf(read.text) : { kind: read.kind === "none" ? 0 : 1, session: 0, name: "" };
  };
  // Windows: the recorded job, which an install holds open while it waits, so that it isn't ended if its install is
  // killed meanwhile: the install that takes the lock next ends its processes and waits until none runs. It is only
  // ever found, never made, so a job held is that install's. And the job this install makes for its own commands once
  // it holds the lock.
  let held: { name: string; id: number } | undefined;
  let job: { name: string; id: number } | undefined;
  const closeHeld = () => {
    if (held !== undefined) native.installJobClose(held.id);
    held = undefined;
  };
  const closeJob = () => {
    if (job !== undefined) native.installJobClose(job.id);
    job = undefined;
  };
  let fd = -1;
  try {
    for (;;) {
      fd = await open(path);
      if (windows) {
        const recorded = await recordedJob();
        if (recorded.kind === 2 && recorded.session === session && recorded.name.startsWith(jobPrefix(fd)) && held?.name !== recorded.name) {
          closeHeld();
          const found = native.installJobFind(recorded.name);
          if (found !== null) held = { name: recorded.name, id: found };
        }
      }
      if (native.installLockTry(fd) && atPath(fd, path)) break;
      closeSync(fd);
      fd = -1;
      if (await installed()) {
        closeHeld();
        return "installed";
      }
      if (signal.aborted) {
        throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed: another install of it holds its lock ${printedPath(path)}, and this one stopped waiting for it. Run this again once that install has finished.`);
      }
      await sleep(lockRetryMs, undefined, { signal }).catch(() => undefined);
    }
  } catch (error) {
    if (fd >= 0) closeSync(fd);
    closeHeld();
    throw error;
  }

  // Linux and macOS: the descriptor of `running` this install holds the lock of, and gives each command; -1 while a
  // process a command started may hold it.
  let writers = -1;
  const none = windows ? async () => native.installJobActive(job!.id) === 0 : async () => {
    if (writers >= 0) {
      const held = writers;
      writers = -1;
      closeSync(held);
    }
    const next = await open(running);
    let taken = false;
    try {
      taken = native.installLockTry(next) && atPath(next, running);
    } finally {
      if (!taken) closeSync(next);
    }
    if (taken) writers = next;
    return taken;
  };
  /**
   * Ends what a command started, on Windows: every process in the job. Elsewhere nothing: what a command started is
   * known only by the descriptor it keeps, and a process group, once its leader has exited, may be another's.
   */
  const end = () => {
    if (job !== undefined) native.installJobTerminate(job.id);
  };
  /**
   * Waits until no process a command started runs: `"ended"`; or, once `deadline` passes or `waitSignal` ends the
   * wait, ends what it can each time it looks, so a process started meanwhile ends too, and waits `grace` more:
   * `"stopped"` when all of it is gone then, and `"running"` when not.
   */
  const settle = async (deadline: number, waitSignal: AbortSignal, grace = stopGraceMs): Promise<"ended" | "stopped" | "running"> => {
    for (let stopped: number | undefined; ;) {
      if (await none()) return stopped === undefined ? "ended" : "stopped";
      const now = Date.now();
      if (stopped === undefined && (waitSignal.aborted || now >= deadline)) stopped = now;
      if (stopped !== undefined) {
        if (now - stopped >= grace) return "running";
        end();
      }
      await sleep(settleRetryMs);
    }
  };
  /** Windows: ends each process of the job `held`, again each time it looks, and says whether none was left within jobEndWaitMs. */
  const endHeld = async () => {
    for (const until = Date.now() + jobEndWaitMs; ; await sleep(settleRetryMs)) {
      native.installJobTerminate(held!.id);
      if (native.installJobActive(held!.id) === 0) return true;
      if (Date.now() >= until) return false;
    }
  };
  /** Writes `text` as `file`, whole: into a new file beside it, renamed into place, so no link at its name is followed. */
  const record = async (file: string, text: string) => {
    const next = `${file}.${randomUUID()}`;
    await writeFile(next, text, { flag: "wx" });
    await replaceFile(next, file);
  };
  /** Says, on stderr, what this install found of an earlier one. */
  const note = (text: string) => process.stderr.write(`${tool.tool} ${tool.version}: ${text}\n`);
  let quiet = false;
  // Every step runs, so the lock file is closed whatever failed before it; the first failure is thrown then.
  const release = async () => {
    let failure: { error: unknown } | undefined;
    for (const step of [() => quiet || end(), async () => job !== undefined && quiet && await record(jobRecord, ""), closeJob, closeHeld, () => writers >= 0 && closeSync(writers), () => closeSync(fd)]) {
      try {
        await step();
      } catch (error) {
        failure ??= { error };
      }
    }
    writers = -1;
    if (failure !== undefined) throw failure.error;
  };
  let elsewhere: number | undefined;
  let unknown = false;
  try {
    if (!windows) {
      // What a killed install that held the lock started and still runs, holding `running`: waited for until it ends,
      // or `signal` stops the wait.
      quiet = await settle(Number.POSITIVE_INFINITY, signal, 0) !== "running";
    } else {
      // The job an install that held the lock recorded, with what its commands started that may still run. A record
      // that names no job of this lock file is one no install of it wrote. takeover decides; ending a same-session
      // job's processes and waiting for them is done here.
      const recorded = await recordedJob();
      const prefix = jobPrefix(fd);
      // Windows is asked whether the session of a job of this lock file's is live only when it is another session.
      const live = recorded.kind === 2 && recorded.name.startsWith(prefix) && recorded.session !== session && native.installSessionLive(recorded.session);
      const decision = takeover(recorded, prefix, session, live);
      if (decision === 2) {
        unknown = true;
      } else if (decision === 3) {
        elsewhere = recorded.session;
      } else {
        quiet = true;
        if (decision === 1) {
          // A job this install held open while it waited, or that another waiting install holds, is that install's own:
          // its processes are ended, and waited for, at most jobEndWaitMs. A job no process held any more ended when its
          // last handle closed, and the system ended its processes then.
          let there = held?.name === recorded.name;
          if (!there) {
            closeHeld();
            const found = native.installJobFind(recorded.name);
            if (found !== null) held = { name: recorded.name, id: found };
            there = found !== null;
          }
          if (there) {
            quiet = await endHeld();
            if (quiet) note("an earlier install of it stopped while processes it started could still run; this install ended them, and waited until none ran.");
          } else {
            note("an earlier install of it stopped while processes it started could still run; no install had their job open any more, so Windows ended them when its last handle closed.");
          }
          closeHeld();
        }
        if (quiet) {
          // The job of this install's own commands: a new one, of a name no other has.
          const name = `${jobPrefix(fd)}${randomBytes(8).toString("hex")}`;
          const made = native.installJobOpen(name);
          if (made.existed) {
            // Not a job this install made: its commands never run in one another process holds.
            native.installJobClose(made.id);
            throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed: the new job ${name} its commands were to run in was there already, held by another process, so this install stopped. Run this again.`);
          }
          job = { name, id: made.id };
          await record(jobRecord, `${session} ${name}\n`);
        }
      }
    }
  } catch (error) {
    await release();
    throw error;
  }
  if (unknown) {
    await release();
    throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed: ${printedPath(jobRecord)}, the record of the job an earlier install of it ran its commands in, can't be read or holds what no PDD Kit install writes, so this install can't tell whether what that install started still runs, and it stopped. Once nothing of it runs, remove that file, then run this again.`);
  }
  if (elsewhere !== undefined) {
    await release();
    throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed: an earlier install of it, in Windows session ${elsewhere}, stopped while processes it started could still run there, and an install in this session can't see them. Run this again in that session, or once that session has ended.`);
  }
  if (!quiet) {
    await release();
    throw new ToolInstallStop(tool.tool, tool.version, windows
      ? `${tool.tool} ${tool.version} isn't installed: a process an earlier install of it started still ran ${jobEndWaitMs / 1000} s after this one ended it, so this one stopped. Run this again once it has ended.`
      : `${tool.tool} ${tool.version} isn't installed: a process an earlier install of it started still runs and holds ${printedPath(running)}, and this one stopped waiting for it to end. Run this again once it has ended; \`lsof ${printedPath(running)}\` names it.`);
  }
  const check = () => {
    if (!atPath(fd, path)) {
      throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed: its lock file ${printedPath(path)} was removed or replaced while this install ran, so another install may run beside it, and this one stopped. Run this again.`);
    }
  };
  const gate = async (pid: number) => {
    try {
      native.installJobAssign(job!.id, pid);
    } catch (error) {
      throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed: a command of its install couldn't be put where the install can end it, so it was stopped before it ran. ${(error as Error).message}`);
    }
  };
  return {
    async run(argv, options) {
      check();
      const start = Date.now();
      let settled: Awaited<ReturnType<typeof settle>>;
      let result: ProcessResult;
      // Until the wait after it says otherwise, what the command starts may write the folder.
      quiet = false;
      try {
        // On Windows a command always starts behind a gate that waits for the job: Node starting the command's program by
        // its file, or, for one only a shell finds, sh; with neither, it doesn't start at all.
        const file = windows ? gateFile(argv[0]!, sh, options.cwd, options.env ?? process.env) : undefined;
        if (windows && file === undefined && sh === undefined) {
          throw new ToolInstallStop(tool.tool, tool.version, `${tool.tool} ${tool.version} isn't installed: its command ${argv[0]} is no program file PATH names, and Git for Windows' sh, whose search would look for it, isn't here, so it didn't start. Install Git for Windows, or put ${argv[0]} on PATH, then run this again.`);
        }
        // The gate starts the command as the door would: its program file, or cmd.exe for a .cmd file, and Windows' quoting.
        const command = windows ? gatedCommand(argv, file, sh, options.env ?? process.env) : { argv: [...argv], env: options.env };
        result = await runProcess(command.argv, { ...options, env: command.env, ...windows ? { gate } : { inherit: [writers] } });
      } finally {
        settled = await settle(options.timeoutMs === undefined ? Number.POSITIVE_INFINITY : start + options.timeoutMs, options.signal);
        quiet = settled !== "running";
      }
      return { result, ended: settled === "ended" };
    },
    get quiet() {
      return quiet;
    },
    check,
    release,
  };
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
  await replaceFile(dir, stale, signal).catch((error: NodeJS.ErrnoException) => {
    signal.throwIfAborted();
    if (error.code !== "ENOENT") throw error;
  });
  try {
    await replaceFile(target, dir, signal).catch(async (error: unknown) => {
      signal.throwIfAborted();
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

/** Whether `a` and `b` are one folder that is there: the same device and inode, whatever links or spellings name it. */
async function sameFolder(a: string, b: string): Promise<boolean> {
  const [first, second] = await Promise.all([a, b].map(path => stat(path, { bigint: true }).catch(() => undefined)));
  return first !== undefined && second !== undefined && first.dev === second.dev && first.ino === second.ino;
}

/**
 * Whether `home` is a git checkout of `commit` (its HEAD detached at it, as a setup install leaves it) with `binary` built
 * and executable; or, with `executable` false, built as a file another program runs, such as a .NET assembly dotnet runs.
 */
export function isBuiltCheckout(home: string, commit: string, binary: string, executable = true): boolean {
  try {
    if (!lstatSync(join(home, ".git")).isDirectory() || !statSync(binary).isFile()) return false;
    if (executable) accessSync(binary, constants.X_OK);
    const head = join(home, ".git", "HEAD");
    const fd = openSync(head, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      const opened = fstatSync(fd, { bigint: true });
      const named = lstatSync(head, { bigint: true });
      if (!opened.isFile() || !named.isFile() || opened.dev !== named.dev || opened.ino !== named.ino) return false;
      const bytes = Buffer.alloc(commit.length + 2);
      if (opened.size > bytes.length) return false;
      const length = readSync(fd, bytes);
      return BigInt(length) === opened.size && bytes.toString("utf8", 0, length).trimEnd() === commit;
    } finally {
      closeSync(fd);
    }
  } catch {
    return false;
  }
}

/**
 * The checkout a translator's commands use, at its pinned commit: `home` when it already is one, otherwise the copy
 * pdd-kit installs in its tools folder with the backend's own setup commands (which install into `variable`), named in
 * `variable` from then on so this process's commands and sessions use it.
 */
export async function pinnedCheckout(home: string, variable: string, tool: PinnedTool, binary: (home: string) => string, signal: AbortSignal, executable = true): Promise<string> {
  // pdd-kit's own copy is taken only through pinnedToolHome, which never takes one whose install isn't finished: also
  // when `home` names it through a link or another spelling of its path.
  if (!await sameFolder(home, join(toolsHome(), tool.tool, tool.version)) && isBuiltCheckout(home, tool.version, binary(home), executable)) return home;
  const installed = await pinnedToolHome(tool, signal);
  process.env[variable] = installed;
  return installed;
}
