/**
 * Running `lsc`, LemmaScript's CLI, pinned at the version pdd-kit's setup installs, and reading what it reports. `lsc`
 * is a translator nothing here takes on trust: `lsc check` is only a `lake build` with an exit code (and with no `lake`
 * on the path it exits 1 with no message), so a reader runs `lake` and Lean's audit itself and uses `lsc` for what only it
 * can say: the translation, its refusals and what it read from the TypeScript.
 */
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, join, resolve } from "node:path";
import { Type, type Static } from "typebox";
import { Check, Errors } from "typebox/value";

import { processFailure, runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import { installRemedy, pinnedToolHome, ToolInstallStop, type PinnedTool } from "../install.ts";
import { absolutePathFolders } from "../path-program.ts";
import { verifierTool } from "../verifier-archives.ts";
import { systemProgramLine } from "../system.ts";
import { trustGateFolder } from "../trust-kit/folder.ts";
import { driftedNames } from "./drift-rules.ts";
import { generateLeanWith, lscGenDenied, lscReason, lscWarnings, type Generated } from "./lsc-gen.ts";
import { lscHome, lscHomeSource, lscPackage, lscPackageCheck, lscPackageScript } from "./lsc-package.ts";
import { lscLockFile, lscLockName, lscLockScript } from "./lsc-lock.ts";
import { lscPin, lscTsMorph } from "./pins.ts";
import { printedPath } from "../../workflows/lib/printed-path.ts";

export { lscPin, lscTsMorph };
export { lscGenDenied, lscWarnings, type Generated };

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

/**
 * Runs `lsc <args>` in `cwd`, bounded by `timeoutMs` only when given: a translation or a check has no wall-clock limit.
 * The `lsc` is the pinned package's entry in pdd-kit's own install of it (`lscHome`, read by `lscPackage`), run with this
 * Node.js: the package the soundness checks read, whatever `lsc` PATH holds. One that isn't installed there is a failed
 * run that says so, never a throw, so a caller can report it. With `options.node`, Node.js's own options for the run,
 * it takes no Node.js settings from the environment (NODE_OPTIONS and every other NODE_ variable), so nothing runs
 * before them, loosens them, or writes as Node.js starts or ends; `options.env` adds to its environment.
 */
export async function runLsc(args: readonly string[], cwd: string, signal: AbortSignal, timeoutMs?: number, options: { node?: readonly string[]; env?: Readonly<Record<string, string>> } = {}): Promise<LscRun> {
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
    if (launcher.includes(delimiter)) return { command: command.join(" "), ok: false, stdout: "", stderr: "", why: `could not start: the temporary folder ${printedPath(dirname(launcher))} holds PATH's separator, so no launcher of the pinned lsc can go on PATH`, warnings: [] };
    await writeFile(join(made, "lsc"), `#!/bin/sh\nexec ${shellQuote(process.execPath)} ${shellQuote(entry)} "$@"\n`, { mode: 0o755 });
    const env = options.node === undefined ? lscEnv(launcher) : Object.fromEntries(Object.entries(lscEnv(launcher)).filter(([name]) => !/^NODE_/i.test(name)));
    result = await runProcess([process.execPath, ...options.node ?? [], entry, ...args], { cwd, timeoutMs, signal, env: { ...env, ...options.env } });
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
const npmInstallArgs = ["ci", "--no-audit", "--no-fund"];

/**
 * The command pdd-kit's own install of the pinned lsc runs on `platform`: `npm`, except on Windows. There npm is a .cmd
 * file, which a program started without a shell can't run, so it is npm's own JavaScript beside the running Node.js,
 * `node_modules/npm/bin/npm-cli.js` in `execPath`'s folder, where Node's Windows installs keep it, run with that Node.js.
 * When that file isn't there it throws ToolInstallStop, naming the path it looked for.
 */
export function lscInstallCommand(platform: NodeJS.Platform = process.platform, execPath = process.execPath): { argv: string[] } {
  if (platform !== "win32") return { argv: ["npm", ...npmInstallArgs] };
  const npm = join(dirname(execPath), "node_modules", "npm", "bin", "npm-cli.js");
  if (!existsSync(npm)) throw new ToolInstallStop(lscTool.tool, lscTool.version, `${lscTool.tool} ${lscTool.version} isn't installed, and pdd-kit can't install it: on Windows it runs npm's own ${printedPath(npm)}, beside the Node.js that runs it, and that file isn't there. ${installRemedy(lscTool, platform)}`);
  return { argv: [execPath, npm, ...npmInstallArgs] };
}

/** The pinned `lsc` as pdd-kit installs it for itself: the lemmascript npm package in a folder of its own. */
export const lscTool: PinnedTool = {
  tool: "lemmascript",
  version: lscPin.version,
  // Installed only as `lscPackage` takes it, the package every run of lsc and every check read, the pinned lockfile
  // included, so a folder it refuses is installed again rather than taken.
  installed: async dir => {
    try {
      lscPackage(lscPin.version, dir);
      return true;
    } catch {
      return false;
    }
  },
  // The lockfile and its package.json first, checked against the pin, then `npm ci` installs exactly the tree it names.
  install: () => [{ argv: [process.execPath, "-e", lscLockScript, "--", lscLockFile, "."] }, lscInstallCommand()],
  hosts: ["registry.npmjs.org"],
  relocatable: true,
};

/**
 * A script for `node -e <script> -- <folder>` that makes a new folder beside `folder`, under a name no other folder has
 * (`mkdtemp`, readable by its owner alone, as install.ts makes a tool's folders), and prints its path.
 */
const lscStageScript = [
  'const { mkdirSync, mkdtempSync } = require("node:fs");',
  "const home = process.argv[1];",
  'mkdirSync(require("node:path").dirname(home), { recursive: true, mode: 0o700 });',
  'process.stdout.write(mkdtempSync(home + ".new-"));',
].join("\n");

/**
 * A script for `node -e <script> -- <new> <folder>` that renames the folder `new` to exactly `folder`, as install.ts's
 * moveInto does: when a folder is there, it is renamed aside first. A rename never moves a folder into one that holds
 * anything (an empty one it replaces, as a rename does), so when another install puts its folder at `folder` meanwhile,
 * the rename fails and leaves that one alone. When the new folder can't be put in place, the old one is renamed back, so
 * the old install stays. When something else is there by then, the old one is removed only if every reader takes that
 * one, as the runner's own check (`lscPackageCheck`) says; otherwise it is kept, and said. Nothing is moved unless that
 * check takes the new folder first: `npm ci` can exit 0 and install nothing, as a dry run does. Once the new folder is in place the install has succeeded: an old folder that
 * can't be removed is said, and left.
 */
const lscPublishScript = [
  'const { spawnSync } = require("node:child_process");',
  'const { randomBytes } = require("node:crypto");',
  'const { renameSync, rmSync } = require("node:fs");',
  "const [stage, home] = process.argv.slice(1);",
  // The runner's own check (`lscPackageCheck`) of the package in `folder`.
  `const pinned = folder => spawnSync(process.execPath, ["-e", ${JSON.stringify(lscPackageCheck('require("node:path").resolve(process.argv[1])'))}, "--", folder], { stdio: "ignore" }).status === 0;`,
  // npm ci exiting 0 isn't enough (a dry run does): the new folder must be an install the runner takes.
  'if (!pinned(stage)) { process.stderr.write("npm ci finished, but " + stage + " isn\'t an install of lemmascript ' + lscPin.version + ' the runner takes, so the old install is left as it is.\\n"); process.exit(1); }',
  "try { renameSync(stage, home); } catch {",
  '  const stale = home + ".stale-" + randomBytes(6).toString("hex");',
  "  let aside = false;",
  "  try { renameSync(home, stale); aside = true; } catch {}",
  "  try { renameSync(stage, home); } catch (error) {",
  "    if (aside) {",
  "      try { renameSync(stale, home); } catch {",
  "        if (pinned(home)) rmSync(stale, { recursive: true, force: true });",
  '        else process.stderr.write("Another folder is at " + home + " now, and isn\'t an install of the pin, so the old install is kept, renamed to " + stale + ".\\n");',
  "      }",
  "    }",
  "    throw error;",
  "  }",
  "  try { rmSync(stale, { recursive: true, force: true }); } catch (error) {",
  '    process.stderr.write("The new install is in place, but the old one, renamed to " + stale + ", couldn\'t be removed: " + error.message + ". Remove it when nothing uses it.\\n");',
  "  }",
  "}",
].join("\n");

/**
 * Shell lines that install the pinned lemmascript package where pdd-kit installs it for itself (`lscTool`), from the
 * lockfile at `lock`, a path from the folder they run in. They install in a new folder beside the tools folder's, which
 * they make themselves under a name no other folder has: check the lockfile against the pin, write it and its
 * package.json there, and run `npm ci`. Only when that succeeds do they rename the folder to exactly the tools folder's,
 * so an install that stops part way never leaves the pinned lockfile beside another tree, which every reader of the
 * package would take. They remove no folder they didn't make, but the old install they replace.
 */
function lscInstallLinesFrom(lock: string): readonly string[] {
  return [
    systemProgramLine,
    // The folder as Node.js finds it, as lscHome does (lscHomeSource): absolute, so cd looks nothing up in CDPATH, and
    // with no `.` or `..` left, so Node.js and cd, which follow a link before a `..` differently, reach the one folder.
    `lsc_home="$(node -e ${shellQuote(`process.stdout.write(${lscHomeSource})`)})"`,
    // The lockfile as Node.js spells its path, which it reads after the cd.
    `lsc_lock="$(node -e ${shellQuote('process.stdout.write(require("node:path").resolve(process.argv[1]))')} -- ${shellQuote(lock)})"`,
    // The new folder, made before anything removes it; the shell names it as Node.js does, but on Windows' POSIX layers.
    `lsc_new="$(node -e ${shellQuote(lscStageScript)} -- "$lsc_home")"`,
    'lsc_stage="$lsc_new"',
    'case "$(system_run uname -s)" in MINGW* | MSYS* | CYGWIN*) lsc_stage="$(system_run cygpath -u -- "$lsc_new")" ;; esac',
    'trap \'rm -rf -- "$lsc_stage"\' EXIT',
    'cd -- "$lsc_stage"',
    // Checked against the pin and written there with its package.json, so `npm ci` installs exactly the tree it names.
    `node -e ${shellQuote(lscLockScript)} -- "$lsc_lock" .`,
    ["npm", ...npmInstallArgs].join(" "),
    'cd -- "$lsc_stage/.."',
    `node -e ${shellQuote(lscPublishScript)} -- "$lsc_new" "$lsc_home"`,
  ];
}

/** The install lines CI runs, from the copy of the lockfile the trust gate writes beside it, which a project commits. */
export const lscInstallLines: readonly string[] = lscInstallLinesFrom(`${trustGateFolder}/${lscLockName}`);

/** The install lines setup runs on this machine, from the lockfile this pdd-kit ships, so a project needs no trust gate first. */
export const lscSetupInstallLines: readonly string[] = lscInstallLinesFrom(lscLockFile);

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
  await pinnedToolHome(verifierTool(lscTool.tool, lscPin.version, lscTool.installed, lscTool.installed), signal);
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



/**
 * Runs the pinned `lsc gen --backend=lean` on the TypeScript file `file` from `cwd`, in place, and keeps what it
 * generated without letting it write (lsc-gen.ts, `generateLeanWith`), through {@link runLsc}.
 */
export async function generateLean(file: string, cwd: string, signal: AbortSignal): Promise<Generated> {
  return generateLeanWith((args, options) => runLsc(args, cwd, signal, undefined, options), file, cwd);
}

/** The generated files whose content differs from what the project holds, or that the project lacks: `lsc gen` reproduces the committed files byte for byte unless someone edited them. */
export function driftOf(generated: Generated): string[] {
  return driftedNames([...generated.files].map(([path, text]) => {
    const committedText = generated.before.get(path);
    return { name: basename(path), text, committed: committedText !== undefined, committedText: committedText ?? "" };
  })).sort();
}
