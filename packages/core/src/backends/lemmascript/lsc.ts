/**
 * Running `lsc`, LemmaScript's CLI, pinned at the version pdd-kit's setup installs, and reading what it reports. `lsc`
 * is a translator nothing here takes on trust: `lsc check` is only a `lake build` with an exit code (and with no `lake`
 * on the path it exits 1 with no message), so a reader runs `lake` and Lean's audit itself and uses `lsc` for what only it
 * can say: the translation, its refusals and what it read from the TypeScript.
 */
import { constants } from "node:fs";
import { access, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, delimiter, dirname, isAbsolute, join, resolve } from "node:path";
import { Type, type Static } from "typebox";
import { Check, Errors } from "typebox/value";

import { processFailure, runProcess } from "../../workflows/lib/processes.ts";
import { onPath, pinnedToolHome, type PinnedTool } from "../install.ts";
import { absolutePathFolders, programOnPath } from "../path-program.ts";

/** The `lemmascript` npm release the backend is pinned to, and the commits of LemmaScript's tag and of Velvet's `lemma2` branch it needs beside it. */
export const lscPin = {
  version: "0.6.19",
  tag: "v0.6.19",
  commit: "b360450d23a5b82be14dd40a7e6d861cc537b5b0",
  velvetCommit: "22ed7829f4a90e786eed9b193d29fe46e61fe949",
  mathlib: "5ed2965256430c3649e86755f9576b54eca72435",
  lean: "leanprover/lean4:v4.34.0",
} as const;

/** The ts-morph the pinned lsc carries in its package, whose TypeScript compiler the soundness checks read the unit with. */
export const lscTsMorph = "25.0.1";

/**
 * `lsc`'s environment: no Dafny run log under .lemmascript/, which pdd-kit never reads, and a PATH of only its absolute
 * folders, so the `node` its `#!/usr/bin/env node` line looks up, and anything it runs, never comes from a relative or
 * empty entry, which names the folder it runs in.
 */
const lscEnv = (): NodeJS.ProcessEnv => {
  const env: NodeJS.ProcessEnv = { ...process.env, LSC_RUN_LOG: "false" };
  const folders = absolutePathFolders(env).join(delimiter);
  // Windows reads PATH in any case, so it keeps the spelling it has; elsewhere PATH is the one by that exact name. Either
  // way, every other spelling goes, so the child sees one PATH alone.
  const key = process.platform === "win32" ? Object.keys(env).find(name => name.toUpperCase() === "PATH") ?? "PATH" : "PATH";
  for (const name of Object.keys(env)) if (name !== key && name.toUpperCase() === "PATH") delete env[name];
  env[key] = folders;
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
 * The `lsc` is the one in PATH's absolute folders (`programOnPath`), run by its path, the one the soundness checks read
 * with: a relative or empty PATH entry names a folder the command runs in, and is never searched. A missing `lsc` is a
 * failed run that says so, never a throw, so a caller can report it.
 */
export async function runLsc(args: readonly string[], cwd: string, signal: AbortSignal, timeoutMs?: number): Promise<LscRun> {
  const command = ["lsc", ...args];
  const lsc = programOnPath("lsc");
  if (lsc === undefined) return { command: command.join(" "), ok: false, stdout: "", stderr: "", why: "could not start: no lsc is in PATH's absolute folders", warnings: [] };
  const result = await runProcess([lsc, ...args], { cwd, timeoutMs, signal, env: lscEnv() });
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

/** The pinned `lsc` as pdd-kit installs it for itself: the lemmascript npm package in a folder of its own. */
export const lscTool: PinnedTool = {
  tool: "lemmascript",
  version: lscPin.version,
  installed: async dir => {
    const pkg = await readFile(join(dir, "node_modules", "lemmascript", "package.json"), "utf8").catch(() => undefined);
    const bin = await access(join(dir, "node_modules", ".bin", "lsc"), constants.X_OK).then(() => true, () => false);
    try {
      return bin && pkg !== undefined && (JSON.parse(pkg) as { version?: unknown }).version === lscPin.version;
    } catch {
      return false;
    }
  },
  install: () => [{ argv: ["npm", "install", "--prefix", ".", "--no-save", "--no-audit", "--no-fund", `lemmascript@${lscPin.version}`] }],
  hosts: ["registry.npmjs.org"],
  relocatable: true,
};

/**
 * Makes `lsc` on PATH the pinned one: the `lsc` already there when `lsc version` prints the pinned version, otherwise
 * the copy pdd-kit installs in its tools folder (see `pinnedToolHome`), put first on PATH for this process and what it
 * starts. An install that fails throws ToolInstallStop.
 */
export async function pinnedLsc(cwd: string, signal: AbortSignal): Promise<void> {
  const version = await runLsc(["version"], cwd, signal, 60_000);
  if (version.ok && version.stdout.trim() === lscPin.version) return;
  onPath(join(await pinnedToolHome(lscTool, signal), "node_modules", ".bin"));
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
