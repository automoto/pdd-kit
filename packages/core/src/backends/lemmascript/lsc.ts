/**
 * Running `lsc`, LemmaScript's CLI, pinned at the version pdd-kit's setup installs, and reading what it reports. `lsc`
 * is a translator nothing here takes on trust: `lsc check` is only a `lake build` with an exit code (and with no `lake`
 * on the path it exits 1 with no message), so a reader runs `lake` and Lean's audit itself and uses `lsc` for what only it
 * can say: the translation, its refusals and what it read from the TypeScript.
 */
import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, isAbsolute, join, resolve } from "node:path";
import { Type, type Static } from "typebox";
import { Check, Errors } from "typebox/value";

import { processFailure, runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import { installRemedy, pinnedToolHome, ToolInstallStop, type PinnedTool } from "../install.ts";
import { absolutePathFolders } from "../path-program.ts";
import { systemProgramLine } from "../system.ts";
import { lscHome, lscHomeSource, lscPackage, lscPackageScript } from "./lsc-package.ts";
import { lscPin, lscTsMorph } from "./pins.ts";

export { lscPin, lscTsMorph };

/**
 * `lsc`'s environment: no Dafny run log under .lemmascript/, which pdd-kit never reads, no LEMMASCRIPT, and a PATH of `launcher` first, a
 * folder whose `lsc` runs the pinned entry, so the `lsc` lsc starts by name (claimcheck's `lsc extract`) is the pinned
 * one too, then only PATH's absolute folders, so anything else it runs never comes from a relative or empty entry, which
 * names the folder it runs in.
 */
const lscEnv = (launcher: string): NodeJS.ProcessEnv => {
  const env: NodeJS.ProcessEnv = { ...process.env, LSC_RUN_LOG: "false" };
  const folders = [launcher, ...absolutePathFolders(env)].join(delimiter);
  // Windows reads PATH in any case, so it keeps the spelling it has; elsewhere PATH is the one by that exact name. Either
  // way, every other spelling goes, so the child sees one PATH alone.
  const key = process.platform === "win32" ? Object.keys(env).find(name => name.toUpperCase() === "PATH") ?? "PATH" : "PATH";
  for (const name of Object.keys(env)) if (name !== key && name.toUpperCase() === "PATH") delete env[name];
  env[key] = folders;
  // LEMMASCRIPT points claimcheck's `lsc extract` at a LemmaScript checkout's sources instead of lsc: never handed on.
  for (const name of Object.keys(env)) if (name.toUpperCase() === "LEMMASCRIPT") delete env[name];
  return env;
};

export type LscRun = {
  command: string;
  ok: boolean;
  stdout: string;
  stderr: string;
  /** Why it failed in lsc's own words: its `ERROR:` lines, else how the process ended. Empty when it succeeded. */
  why: string;
  /** Every `WARNING:` line it printed, with the prefix removed, on either stream. A run that warned is not one to rely on: lsc still exits 0 and generates Lean that proves. */
  warnings: string[];
};

/** `lsc`'s own message for a failed run: the `ERROR:` lines it printed, which are what a refused construct says. */
function lscReason(stderr: string, stdout: string, fallback: string): string {
  const errors = `${stderr}\n${stdout}`.split("\n").map(line => line.trim()).filter(line => line.startsWith("ERROR:"));
  return errors.length ? errors.map(line => line.slice("ERROR:".length).trim()).join("; ") : fallback;
}

/** The text of each `WARNING:` line in what `lsc` printed. lsc prints its soundness warnings, such as `===` on non-primitive operands, to standard error and still exits 0. */
export function lscWarnings(stderr: string, stdout: string): string[] {
  return `${stderr}\n${stdout}`.split("\n").map(line => line.trim()).filter(line => line.startsWith("WARNING:")).map(line => line.slice("WARNING:".length).trim());
}

/**
 * Runs `lsc <args>` in `cwd`, bounded by `timeoutMs` only when given: a translation or a check has no wall-clock limit.
 * The `lsc` is the pinned package's entry in pdd-kit's own install of it (`lscHome`, read by `lscPackage`), run with this
 * Node.js: the package the soundness checks read, whatever `lsc` PATH holds. One that isn't installed there is a failed
 * run that says so, never a throw, so a caller can report it.
 */
export async function runLsc(args: readonly string[], cwd: string, signal: AbortSignal, timeoutMs?: number): Promise<LscRun> {
  const command = ["lsc", ...args];
  // claimcheck starts `lsc extract` by name (midspiral/lemmascript-claimcheck#1). On Windows that lookup takes only an
  // lsc.com or lsc.exe, never the launcher below, so it would find whatever later folder on PATH holds one: it doesn't
  // run there.
  if (process.platform === "win32" && args[0] === "claimcheck") return { command: command.join(" "), ok: false, stdout: "", stderr: "", why: "on Windows, claimcheck's own lsc extract can't be bound to the pinned lsc, so pdd-kit doesn't run it", warnings: [] };
  let entry: string;
  try {
    entry = lscPackage(lscPin.version, lscHome()).entry;
  } catch (error) {
    return { command: command.join(" "), ok: false, stdout: "", stderr: "", why: `could not start: ${error instanceof Error ? error.message : String(error)}`, warnings: [] };
  }
  // A launcher of the validated entry for this run alone, never the package's own node_modules/.bin, which nothing
  // checked and which, missing, would leave the lookup to the next folder on PATH.
  // It goes on PATH absolute, which no PATH separator splits: a relative or split entry would name another folder.
  const made = await mkdtemp(join(tmpdir(), "pdd-kit-lsc-"));
  const launcher = resolve(made);
  let result: Awaited<ReturnType<typeof runProcess>>;
  try {
    if (launcher.includes(delimiter)) return { command: command.join(" "), ok: false, stdout: "", stderr: "", why: `could not start: the temporary folder ${dirname(launcher)} holds PATH's separator, so no launcher of the pinned lsc can go on PATH`, warnings: [] };
    await writeFile(join(made, "lsc"), `#!/bin/sh\nexec ${shellQuote(process.execPath)} ${shellQuote(entry)} "$@"\n`, { mode: 0o755 });
    result = await runProcess([process.execPath, entry, ...args], { cwd, timeoutMs, signal, env: lscEnv(launcher) });
  } finally {
    await rm(made, { recursive: true, force: true });
  }
  const failure = processFailure(result, timeoutMs);
  return {
    command: command.join(" "),
    ok: failure === undefined,
    stdout: result.stdout,
    stderr: result.stderr,
    why: failure === undefined ? "" : lscReason(result.stderr, result.stdout, failure),
    warnings: lscWarnings(result.stderr, result.stdout),
  };
}

/** npm's arguments that install the pinned lemmascript package into the folder it runs in. */
const npmInstallArgs = ["install", "--prefix", ".", "--no-save", "--no-audit", "--no-fund", `lemmascript@${lscPin.version}`];

/**
 * The command pdd-kit's own install of the pinned lsc runs on `platform`: `npm`, except on Windows. There npm is a .cmd
 * file, which a program started without a shell can't run, so it is npm's own JavaScript beside the running Node.js,
 * `node_modules/npm/bin/npm-cli.js` in `execPath`'s folder, where Node's Windows installs keep it, run with that Node.js.
 * When that file isn't there it throws ToolInstallStop, naming the path it looked for.
 */
export function lscInstallCommand(platform: NodeJS.Platform = process.platform, execPath = process.execPath): { argv: string[] } {
  if (platform !== "win32") return { argv: ["npm", ...npmInstallArgs] };
  const npm = join(dirname(execPath), "node_modules", "npm", "bin", "npm-cli.js");
  if (!existsSync(npm)) throw new ToolInstallStop(lscTool.tool, lscTool.version, `${lscTool.tool} ${lscTool.version} isn't installed, and pdd-kit can't install it: on Windows it runs npm's own ${npm}, beside the Node.js that runs it, and that file isn't there. ${installRemedy(lscTool, platform)}`);
  return { argv: [execPath, npm, ...npmInstallArgs] };
}

/** The pinned `lsc` as pdd-kit installs it for itself: the lemmascript npm package in a folder of its own. */
export const lscTool: PinnedTool = {
  tool: "lemmascript",
  version: lscPin.version,
  // Installed only as `lscPackage` takes it, the package every run of lsc and every check read, so a folder it refuses is
  // installed again rather than taken.
  installed: async dir => {
    try {
      lscPackage(lscPin.version, dir);
      return true;
    } catch {
      return false;
    }
  },
  install: () => [lscInstallCommand()],
  hosts: ["registry.npmjs.org"],
  relocatable: true,
};


export const lscInstallLines: readonly string[] = [
  systemProgramLine,
  // The folder as Node.js finds it, as lscHome does (lscHomeSource): absolute, so cd looks nothing up in CDPATH, and
  // with no `.` or `..` left, so mkdir and cd, which follow a link before a `..` differently, reach the one folder.
  `lsc_home="$(node -e ${shellQuote(`process.stdout.write(${lscHomeSource})`)})"`,
  'case "$(system_run uname -s)" in MINGW* | MSYS* | CYGWIN*) lsc_home="$(system_run cygpath -u -- "$lsc_home")" ;; esac',
  'mkdir -p -- "$lsc_home"',
  'cd -- "$lsc_home"',
  ["npm", ...npmInstallArgs].join(" "),
];

/**
 * Shell lines, after `absolutePathLines`, that make `lsc` in the lines after them a shell function running the pinned
 * package pdd-kit installs (`lscHome`) by its entry, with Node.js: `node -e` finds the folder and checks the package as
 * `lscPackage` does (`lscPackageScript`) and names the entry, so no `lsc` PATH holds is ever run. They stop when the
 * package isn't there as pdd-kit installs it.
 */
export const pinnedLscLines: readonly string[] = [
  `lsc_entry="$(node -e ${shellQuote(lscPackageScript)})" || exit 1`,
  'lsc() { node "$lsc_entry" "$@"; }',
];

/**
 * Installs the pinned lemmascript package in pdd-kit's tools folder (`lscHome`, see `pinnedToolHome`) when it isn't there.
 * An `lsc` on PATH, whatever its version, is never used. An install that fails throws ToolInstallStop.
 */
export async function pinnedLsc(signal: AbortSignal): Promise<void> {
  await pinnedToolHome(lscTool, signal);
}

const clauses = Type.Array(Type.String());
/** What `lsc extract <file.ts>` reports and the audit reads: the functions lsc takes into its model with their clauses, and its externs. */
export const lscReportSchema = Type.Object({
  functions: Type.Array(Type.Object({
    name: Type.String(),
    line: Type.Number(),
    params: Type.Array(Type.Object({ name: Type.String(), tsType: Type.String() })),
    returnType: Type.String(),
    /** The parameters as written, one per TypeScript parameter, with the text of each default; absent from a report that predates it. */
    tsParams: Type.Optional(Type.Array(Type.Object({ kind: Type.String(), binds: Type.Array(Type.String()), defaults: Type.Optional(Type.Record(Type.String(), Type.String())) }))),
    requires: clauses,
    ensures: clauses,
    contract: clauses,
  })),
  externs: Type.Array(Type.Object({
    qualified: Type.String(),
    requires: clauses,
    ensures: clauses,
  })),
});
export type LscReport = Static<typeof lscReportSchema>;

/** `lsc extract`'s Raw IR for `file`: lsc's own account of which functions and clauses it read. It writes nothing. */
export async function lscExtract(file: string, cwd: string, signal: AbortSignal): Promise<{ report: LscReport; warnings: string[] } | { problem: string }> {
  const run = await runLsc(["extract", file], cwd, signal);
  if (!run.ok) return { problem: `${run.command} failed: ${run.why}` };
  let parsed: unknown;
  try {
    parsed = JSON.parse(run.stdout);
  } catch {
    return { problem: `${run.command} printed no JSON` };
  }
  if (!Check(lscReportSchema, parsed)) return { problem: `${run.command} printed a report this pdd-kit can't read: ${[...Errors(lscReportSchema, parsed)].map(error => `${error.instancePath || "/"} ${error.message}`).slice(0, 3).join("; ")}` };
  return { report: parsed, warnings: run.warnings };
}

export type Generated = {
  /** `lsc gen --backend=lean` failed: its message, which is what a refused construct says. */
  refused?: string;
  /** The files `gen` wrote, by absolute path, as it wrote them. */
  files: Map<string, string>;
  /** What each of those files held before, by absolute path; absent for a file `gen` created. */
  before: Map<string, string>;
  /** The `WARNING:` lines `gen` printed. */
  warnings: string[];
};

/** The `*.lean` files beside `file` and what each holds, by absolute path. */
async function leanBeside(file: string): Promise<Map<string, string>> {
  const dir = dirname(file);
  const found = new Map<string, string>();
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (entry.isFile() && entry.name.endsWith(".lean")) found.set(join(dir, entry.name), await readFile(join(dir, entry.name), "utf8"));
  }
  return found;
}

/**
 * Runs `lsc gen --backend=lean` on the TypeScript file `file`, reads what it generated (the `Generated:` lines name
 * each file) and puts the tree back as it was: a file `gen` created is removed and one it rewrote gets its old content
 * back, so a probe or a drift check never changes the project. `lsc` writes beside the source, in place, and takes its
 * imports from there, which a scratch copy would lose.
 */
export async function generateLean(file: string, cwd: string, signal: AbortSignal): Promise<Generated> {
  const before = await leanBeside(file);
  const run = await runLsc(["gen", "--backend=lean", file], cwd, signal);
  const named = [...run.stdout.matchAll(/^Generated: (.+)$/gm)].map(match => resolve(cwd, match[1]!.trim()));
  const files = new Map<string, string>();
  try {
    for (const path of named) {
      if (!isAbsolute(path)) continue;
      files.set(path, await readFile(path, "utf8").catch(() => ""));
    }
  } finally {
    for (const path of named) {
      const original = before.get(path);
      if (original === undefined) await rm(path, { force: true });
      else await writeFile(path, original);
    }
  }
  return { ...run.ok ? {} : { refused: run.why }, files, before, warnings: run.warnings };
}

/** The generated files whose content differs from what the project holds, or that the project lacks: `lsc gen` reproduces the committed files byte for byte unless someone edited them. */
export function driftOf(generated: Generated): string[] {
  return [...generated.files].filter(([path, content]) => generated.before.get(path) !== content).map(([path]) => basename(path)).sort();
}
