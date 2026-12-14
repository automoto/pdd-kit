import { existsSync, lstatSync } from "node:fs";
import { homedir } from "node:os";
import { basename, delimiter, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { lscPackage } from "./backends/lemmascript/lsc-package.ts";
import { lscPin } from "./backends/lemmascript/pins.ts";
import { absolutePathFolders, programOnPath, qualified } from "./backends/path-program.ts";
import { archivedRust } from "./backends/verus/account.ts";
import { userPinnedVerus, verusToolchain } from "./backends/verus/bundle.ts";
import { verusRust } from "./backends/verus/release.ts";
import { leavesFolder } from "./leaves-folder.ts";
import { programAt, resolveProgram, spawnProgramSync } from "./program-launch.ts";
import { sessionFolders, verusZ3Setting } from "./session-rules.ts";
import { printedPath } from "./workflows/lib/printed-path.ts";
import { realPathAsStored } from "./workflows/lib/repository-paths.ts";
import { powershellPathLine, powershellQuote, shPathLine, shQuote } from "./shell-words.ts";

/**
 * The folder of the `pdd-kit` command: `pdd-kit` for sh and Git Bash, `pdd-kit.ps1` for PowerShell, `pdd-kit.cmd` for
 * cmd, each running `pdd-kit.mjs` beside it. An agent puts it first on its shell's PATH so the skills' `pdd-kit tool …`
 * commands run this PDD Kit.
 */
export const pddKitBinDirectory = fileURLToPath(new URL("../bin", import.meta.url));

/**
 * The folder of PDD Kit's `lsc` launchers, which a session puts on PATH for the skills' bare `lsc`: `lsc` for sh and Git
 * Bash, `lsc.ps1` for PowerShell, `lsc.cmd` for cmd, each running `lsc.mjs` beside it, which runs the pinned lsc's
 * checked entry (`lscLaunch`). It holds nothing else, and never the lemmascript install's own `node_modules/.bin`.
 */
export const pinnedLscDirectory = fileURLToPath(new URL("../bin/pinned-lsc", import.meta.url));

/** The variable a session sets to the real path of the lemmascript folder `pinnedLsc` took, which `lscLaunch` holds the tools folder to. */
export const lscHomeVariable = "PDD_KIT_LSC_HOME";

/** What an agent's shell needs to run PDD Kit's commands: folders to put first on its PATH, in order, and variables to set. */
export interface SessionEnvironment {
  pathPrepend: string[];
  env: Record<string, string>;
  /** Why a pinned tool that is in pdd-kit's tools folder isn't on PATH, one plain line each. */
  notes?: string[];
}

export interface SessionEnvironmentOptions {
  /** The session's folder. Nothing of it goes on PATH: a repository can hold programs under any name. */
  cwd: string;
  env?: NodeJS.ProcessEnv;
  home?: string;
}

/** Whether `path` is `folder` or below it, both real paths, by the folder rule (`leavesFolder`). */
function within(folder: string, path: string): boolean {
  const rel = relative(folder, path);
  return rel === "" || !leavesFolder(rel);
}

/** `path` followed through every link, or undefined when it can't be. */
function realOrUndefined(path: string): string | undefined {
  try {
    return realPathAsStored(path);
  } catch {
    return undefined;
  }
}

/**
 * Whether `path` names its folder in full on `platform`, so no folder a command runs in resolves it again: from `/`, or
 * on Windows with its drive (`C:\\`) or its server and share (`\\\\server\\share`), never a rooted path with no drive
 * (`\\tools`) or one relative to a drive's own folder (`C:tools`).
 */
export const fullPath = (path: string, platform: NodeJS.Platform = process.platform) => platform === "win32" ? qualified(path) : path.startsWith("/");

/**
 * `tools` and `tools`/`below`, both full paths, followed one name at a time from the root to the real paths they name.
 * Each step is taken to its stored spelling (`realPathAsStored`) before the next name is checked. No link is followed in
 * the tools folder's own name or below it, nor anywhere inside one of `projects`, real paths, since a repository can
 * supply it: `link` names the first and, when it is inside one, the project. A link above the
 * tools folder and outside every project, such as a system's link to its home folders, is followed. Undefined when a
 * name along it isn't there.
 */
function followedInstall(tools: string, below: readonly string[], projects: readonly string[]): { tools: string; install: string } | { link: string; project?: string } | undefined {
  const names: string[] = [];
  let at = resolve(tools);
  for (; dirname(at) !== at; at = dirname(at)) names.unshift(basename(at));
  let real = realOrUndefined(at);
  let realTools: string | undefined;
  for (const [at, name] of [...names, ...below].entries()) {
    if (real === undefined) return undefined;
    const next = join(real, name);
    let link: boolean;
    try {
      link = lstatSync(next).isSymbolicLink();
    } catch {
      return undefined;
    }
    if (link) {
      const project = projects.find(folder => within(folder, real!));
      if (project !== undefined || at >= names.length - 1) return { link: next, ...project === undefined ? {} : { project } };
    }
    // Every step is taken to its stored spelling before the next is checked, so a folder reached under another case on a
    // volume that ignores case is still seen inside the project it is in.
    real = realOrUndefined(next);
    if (at === names.length - 1) realTools = real;
  }
  return real === undefined || realTools === undefined ? undefined : { tools: realTools, install: real };
}

/** The top of the Git checkout `folder` is in: the nearest folder from it up that holds a `.git`, or undefined. */
function checkoutTop(folder: string): string | undefined {
  for (let at = folder; ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (dirname(at) === at) return undefined;
  }
}

/**
 * Whether the Git checkout at `checkout` tracks a file in `folder`, a real path inside it, as its index lists them: git from
 * PATH's absolute folders, with no GIT_ variable and no file monitor, so nothing but `checkout`'s own repository answers and
 * none of its commands run. A string says why git couldn't tell.
 */
function tracksFilesIn(checkout: string, folder: string, env: NodeJS.ProcessEnv, projects: readonly string[]): boolean | string {
  const clean = { ...Object.fromEntries(Object.entries(env).filter(([name]) => !name.toUpperCase().startsWith("GIT_"))), LC_ALL: "C" };
  // Only PATH's full folders, and of those only the ones outside every project: a git the checkout supplies could answer anything.
  const outside = absolutePathFolders(clean).filter(entry => {
    const real = realOrUndefined(entry) ?? resolve(entry);
    return !projects.some(project => within(project, real));
  });
  const git = resolveProgram("git", { PATH: outside.join(delimiter) });
  const realGit = git === undefined ? undefined : realOrUndefined(git);
  if (git === undefined || realGit === undefined || projects.some(project => within(project, realGit))) return `no folder of PATH outside ${projects.map(printedPath).join(" and ")} holds a git, so whether ${printedPath(checkout)}, a Git checkout that holds the home folder, tracks files in the tools folder ${printedPath(folder)} can't be told. Put a git outside it on PATH`;
  const listed = spawnProgramSync(programAt(realGit), ["--literal-pathspecs", "-c", "core.fsmonitor=false", "-C", checkout, "ls-files", "-z", "--", folder], { env: clean, encoding: "utf8" });
  const failed = `git couldn't list what ${printedPath(checkout)}, a Git checkout that holds the home folder, tracks in the tools folder ${printedPath(folder)}`;
  if (listed.error !== undefined) return `${failed}: ${listed.error.message}`;
  if (listed.status !== 0) return `${failed}: it exited ${listed.status ?? listed.signal} with ${JSON.stringify(listed.stderr.trim())}`;
  // Any output at all is a path git tracks there: whether there is one is all this asks, so nothing reads the listing.
  return listed.stdout.length > 0;
}

/**
 * The pinned lsc that pdd-kit installed in its tools folder, when a shell in `cwd` may run it: `entry`, the file
 * `lscPackage` found in `home`, the real path of its `lemmascript/<version>` folder. The tools folder is
 * PDD_KIT_TOOLS_HOME, which must be a full path (`fullPath`), else `.pdd-kit/tools` in `home`.
 *
 * Each name on the way to the lemmascript folder is checked for a link before anything follows it (`followedInstall`):
 * none in the tools folder's own name or below it, and none inside `cwd` or the Git checkout it is in. Only then are the
 * real paths read, and every other check runs on them: the lemmascript folder stays inside the tools folder; neither is
 * inside `cwd` or that checkout, so a repository's files never run as lsc; `lscPackage` reads the package in that real
 * lemmascript folder, and its entry and ts-morph must lie inside it, so what runs is what was checked. A folder that is
 * the home folder or holds it, as a dotfiles checkout of `~` does, holds every path in the home folder, so for it the
 * check is what it supplies instead: no link on the way, as above, and a checkout may track no file in the tools folder,
 * which a git from a folder of PATH outside it tells (`tracksFilesIn`).
 *
 * Else `problem` says why; undefined when the tools folder holds no lemmascript, as a person who doesn't use LemmaScript
 * has no reason to hear about it.
 */
export function pinnedLsc(env: NodeJS.ProcessEnv, cwd: string, home: string = homedir()): { entry: string; home: string } | { problem: string } | undefined {
  const given = env.PDD_KIT_TOOLS_HOME?.trim();
  const tools = given || join(home, ".pdd-kit", "tools");
  if (!existsSync(join(resolve(cwd, tools), "lemmascript"))) return undefined;
  if (!fullPath(tools)) return { problem: `${given ? "PDD_KIT_TOOLS_HOME" : "the home folder"} is ${printedPath(given || home)}, not a full path, which names another folder depending on where a command runs. Set it to a full path` };
  const folder = join(tools, "lemmascript", lscPin.version);
  const realCwd = realOrUndefined(cwd) ?? resolve(cwd);
  const checkout = checkoutTop(realCwd);
  const projects = [...new Set([realCwd, ...checkout === undefined ? [] : [checkout]])];
  const roleOf = (project: string) => project === realCwd ? "the folder lsc would run in" : "the Git checkout of the folder lsc would run in";
  // Each name is checked for a link before anything follows it; only then do the checks read what it leads to.
  const followed = followedInstall(tools, ["lemmascript", lscPin.version], projects);
  if (followed !== undefined && "link" in followed) return { problem: `${printedPath(followed.link)} is a link${followed.project === undefined ? " in the tools folder's own path" : `, inside ${printedPath(followed.project)}, ${roleOf(followed.project)}`}, and lsc is run through no link there. Install lemmascript ${lscPin.version} in a tools folder that is a folder of its own, with no link in it` };
  if (followed === undefined) return { problem: `lemmascript ${lscPin.version} isn't installed as PDD Kit installs it in ${printedPath(folder)}: the folder isn't there. Install it there with the command PDD Kit's LemmaScript knowledge prints` };
  const { tools: realTools, install: realLsc } = followed;
  if (realLsc === realTools || !within(realTools, realLsc)) return { problem: `${printedPath(folder)} leads to ${printedPath(realLsc)}, outside the tools folder ${printedPath(realTools)}` };
  const realHome = realOrUndefined(home) ?? resolve(home);
  for (const project of projects) {
    if (!within(project, realTools) && !within(project, realLsc)) continue;
    if (!within(project, realHome)) return { problem: `the tools folder ${printedPath(realTools)} is inside ${printedPath(project)}, ${roleOf(project)}, and no file there runs as lsc. Set PDD_KIT_TOOLS_HOME to a full path outside it` };
    // The home folder or a folder that holds it, as a dotfiles checkout of ~ does, holds every path in the home folder,
    // so the check is what it supplies: no link it holds on the way (above), and no file its checkout tracks.
    if (project === checkout) {
      const tracked = tracksFilesIn(checkout, realTools, env, projects);
      if (typeof tracked === "string") return { problem: tracked };
      if (tracked) return { problem: `${checkout}, ${roleOf(checkout)}, tracks files in the tools folder ${realTools}, and no file a repository supplies runs as lsc` };
    }
  }
  let checked: { entry: string; morph: string };
  try {
    checked = lscPackage(lscPin.version, realLsc);
  } catch (error) {
    return { problem: error instanceof Error ? error.message : String(error) };
  }
  if (!within(realLsc, checked.entry) || !within(realLsc, checked.morph)) return { problem: `lscPackage found lsc at ${checked.entry} and ts-morph at ${checked.morph}, not both inside ${realLsc}, the folder its checks ran on` };
  return { entry: checked.entry, home: realLsc };
}

/**
 * What PDD Kit's `lsc` launcher runs in `cwd`: the pinned lsc's checked entry, when `pinnedLsc` takes it now and it is
 * the one this session's `pdd-kit tool env` took, whose folder it set in PDD_KIT_LSC_HOME. Else `problem`, one line:
 * a session whose tools folder changed since, or that never loaded tool env's lines, runs no lsc, never another one.
 */
export function lscLaunch(env: NodeJS.ProcessEnv, cwd: string, home: string = homedir()): { entry: string } | { problem: string } {
  const accepted = env[lscHomeVariable];
  if (!accepted) return { problem: `${lscHomeVariable} isn't set, so this shell didn't load pdd-kit tool env's lines, which name the lsc a session runs. Load them, then run lsc again` };
  const found = pinnedLsc(env, cwd, home);
  if (found === undefined) return { problem: `pdd-kit's tools folder holds no lemmascript now. Install lemmascript ${lscPin.version} there with the command PDD Kit's LemmaScript knowledge prints, then load pdd-kit tool env's lines again` };
  if ("problem" in found) return found;
  if (found.home !== accepted) return { problem: `this session's lsc is the one in ${accepted}, but the tools folder now leads to ${found.home}. Load pdd-kit tool env's lines again` };
  return { entry: found.entry };
}

function sessionVerus(cwd: string, env: NodeJS.ProcessEnv, home: string) {
  const verus = userPinnedVerus(env, home);
  if (!verus || !fullPath(verus)) return {};
  const here = realOrUndefined(cwd) ?? resolve(cwd);
  const project = checkoutTop(here) ?? here;
  const bundle = realOrUndefined(verus);
  if (!bundle || within(project, bundle)) return {};
  if (env.RUSTUP_HOME || env.RUSTUP_TOOLCHAIN || ["cargo", "rustup", "rustc"].some(name => programOnPath(name, env))) return { verus };
  const tools = env.PDD_KIT_TOOLS_HOME?.trim() || join(home, ".pdd-kit", "tools");
  if (!fullPath(tools)) return { verus };
  const dir = join(tools, "rust", verusRust.version);
  const followed = followedInstall(tools, ["rust", verusRust.version], [project]);
  if (!followed || "link" in followed || within(project, followed.install)) return { verus };
  const rust = archivedRust(dir, verusToolchain);
  if (!rust) return { verus };
  for (const folder of [rust.bin, join(rust.env.RUSTUP_HOME, "toolchains", verusToolchain, "bin")]) {
    const real = realOrUndefined(folder);
    if (!real || !within(followed.install, real)) return { verus };
    for (const name of folder === rust.bin ? ["rustup", "cargo", "rustc", "rustdoc"] : ["cargo", "rustc", "rustdoc"]) {
      const file = realOrUndefined(join(folder, process.platform === "win32" ? `${name}.exe` : name));
      if (!file || !within(real, file)) return { verus };
    }
  }
  return { verus, rust };
}

/**
 * The environment an agent session gives its shell: the pinned Verus first when it is installed where only the person
 * writes (pdd-kit's tools folder or `~/.local/verus`; its release bundle holds `verus`, `cargo-verus` and Z3, and the
 * skills run `cargo verus verify` and `verus` directly), with its Z3 named in VERUS_Z3_PATH unless that is set already,
 * so a crate nothing changed in stays fresh between runs; then PDD Kit's `lsc` launchers (`pinnedLscDirectory`), when
 * `pinnedLsc` takes the pinned lsc for the session's folder, with that lsc's folder in PDD_KIT_LSC_HOME, since the skills
 * run `lsc` by name too; then the `pdd-kit` command. It only looks: it installs nothing (pdd-setup does), and never takes
 * a program from the session's folder.
 */
export async function sessionEnvironment({ cwd, env = process.env, home = homedir() }: SessionEnvironmentOptions): Promise<SessionEnvironment> {
  const { verus, rust } = sessionVerus(cwd, env, home);
  const hasVerus = verus !== undefined;
  const z3 = hasVerus ? join(verus, process.platform === "win32" ? "z3.exe" : "z3") : "";
  const current = hasVerus ? env.VERUS_Z3_PATH ?? "" : "";
  const z3Path = verusZ3Setting(hasVerus, hasVerus && current === "" && existsSync(z3), current, z3);
  const lsc = pinnedLsc(env, cwd, home);
  const hasLsc = lsc !== undefined && "entry" in lsc;
  const pathPrepend = sessionFolders(hasVerus, verus ?? "", hasLsc, pinnedLscDirectory, pddKitBinDirectory);
  if (rust) pathPrepend.splice(1, 0, rust.bin);
  return {
    pathPrepend,
    env: { ...rust?.env, ...z3Path === "" ? {} : { VERUS_Z3_PATH: z3Path }, ...hasLsc ? { [lscHomeVariable]: lsc.home } : {} },
    ...lsc !== undefined && "problem" in lsc ? { notes: [`pdd-kit tool env leaves lsc off PATH: ${lsc.problem}`] } : {},
  };
}

/** The shells `pdd-kit tool env` writes for. */
export const environmentShells = ["sh", "powershell"] as const;
export type EnvironmentShell = (typeof environmentShells)[number];

/**
 * `environment` as lines `shell` runs to set it: for sh, `export` lines a POSIX shell, bash or zsh sources (and an
 * agent's session-start environment file takes); for PowerShell, `$env:` assignments. Every value is quoted, so a path
 * with spaces or quotes stays one value, and PATH keeps what it had after the new folders.
 */
export function formatSessionEnvironment({ pathPrepend, env }: SessionEnvironment, shell: EnvironmentShell): string {
  const lines: string[] = [];
  if (shell === "sh") {
    if (pathPrepend.length) lines.push(shPathLine(pathPrepend));
    for (const [name, value] of Object.entries(env)) lines.push(`export ${name}=${shQuote(value)}`);
  } else {
    if (pathPrepend.length) lines.push(powershellPathLine(pathPrepend));
    for (const [name, value] of Object.entries(env)) lines.push(`$env:${name} = ${powershellQuote(value)}`);
  }
  return lines.map(line => `${line}\n`).join("");
}

/** The read-only MCP server of programming-language research papers the skills search (titles, abstracts, citations). */
export const pldbServer = {
  name: "pldb",
  url: "https://pldb.kirancodes.me/mcp",
  description: "Search titles, abstracts and citations of programming-languages research papers (POPL, PLDI, ICFP, OOPSLA, CAV, ITP, CPP and more, 1973 to today); read-only, no sign-in",
} as const;
