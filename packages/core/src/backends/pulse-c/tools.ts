import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, realpath, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve, sep } from "node:path";

import { runProcess, shellQuote, tail } from "../../workflows/lib/processes.ts";
import { describeFStarOutput, fstarEnvironmentNotes, pulseLibraries, scanFStarSource } from "../fstar-kit/index.ts";
import { UsageError, type ToolHelp } from "../tool-help.ts";
import type { BackendGate, BackendTool } from "../types.ts";
import { justifiedLine } from "../../trust/ledger.ts";
import { trustGateTool, trustTool } from "../trust-kit/tools.ts";
import { cMarkers } from "./markers.ts";
import { releaseBin, releaseChecksums } from "./archives.ts";
import { requireBuilt, requireStarted } from "../programs.ts";
import { diagnosticLine, palErrors, palHome, palPaths, palPin, runPal, survey } from "./pal.ts";
import { sha256Tree } from "../../../scripts/sha256-tree.mjs";
import { fstarPin } from "./toolchain.ts";
import { printedPath, printedTail } from "../../workflows/lib/printed-path.ts";

const cArguments = (args: readonly string[], cwd: string) => args.filter(argument => !argument.startsWith("--")).map(file => resolve(cwd, file));

const surveyHelp: ToolHelp = {
  summary: "Surveys C files with PAL (non-permissive) and lists constructs it can't verify in place.",
  usage: "pdd-kit tool pulse-c survey <file.c>…",
  details: [
    "Runs the installed PAL without --palow-permissive and reports every construct its front end or Palow translator refuses. An empty refusal list means the files can be annotated in place; otherwise rewrite the unit in Pulse and extract with KaRaMeL.",
  ],
  arguments: [
    { term: "<file.c>…", description: "One or more C source files to survey." },
  ],
  options: [],
  exitCodes: [
    { term: "0", description: "Ran PAL and printed the survey (or PROBLEM diagnostics)." },
    { term: "1", description: "PAL isn't built (run pdd-setup), or the run couldn't complete." },
    { term: "2", description: "An argument or option was missing, or wasn't recognized." },
  ],
  example: "pdd-kit tool pulse-c survey src/ring.c",
  expectedOutput: "$ pal ...\nPAL reports nothing it can't annotate: the code can be verified in place.",
};

const surveyTool: BackendTool = {
  describe: surveyHelp.summary,
  help: surveyHelp,
  async run(args, signal) {
    const cwd = process.cwd();
    const files = cArguments(args, cwd);
    if (!files.length) throw new UsageError("Name the C files to survey: pdd-kit tool pulse-c survey <file.c>…");
    const pal = palPaths(palHome(cwd)).pal;
    const fix = `Run pdd-setup, which installs PAL at ${palPin.version}.`;
    await requireBuilt("PAL", pal, fix);
    const result = await survey(files, cwd, signal);
    requireStarted("PAL", pal, result.startError, fix);
    const out = [`$ ${result.command || "pal …"}`];
    if (result.problems.length) out.push(...result.problems.map(problem => `PROBLEM ${problem}`));
    out.push(result.lines.length ? `PAL can't annotate in place:\n${result.lines.map(line => `  ${line}`).join("\n")}` : result.problems.length ? "No survey result: PAL didn't run to completion." : "PAL reports nothing it can't annotate: the code can be verified in place.");
    if (result.passErrors.length && !result.lines.length) out.push(`Without annotations its later passes report ${result.passErrors.length} type error(s) on the code as it stands, usually annotations the unit still needs (a pointer that is indexed needs _array); annotate, then run report:\n${result.passErrors.map(line => `  ${line}`).join("\n")}`);
    return out.join("\n");
  },
};

/** F*'s flags for one module: its libraries from their checked files, PAL's own and the generated modules searched, every escape hatch reported as JSON. */
const fstarFlags = (home: string, out: string) => [
  "--cache_checked_modules", "--cache_dir", join(out, "cache"), "--already_cached", pulseLibraries.join(","),
  "--include", palPaths(home).library, "--include", palPaths(home).libraryCache, "--include", out, "--report_assumes", "warn", "--message_format", "json",
];

const reportHelp: ToolHelp = {
  summary: "Runs PAL and F* on C files and reports diagnostics, verification status, and escapes.",
  usage: "pdd-kit tool pulse-c report <file.c>…",
  details: [
    "Translates each C file with PAL (non-permissive), verifies every generated .fsti and .fst module with F*, and lists PAL errors, F* escape hatches and admitted tactic goals, raw Pulse or macro markers in C, and environment variables that affect F*.",
  ],
  arguments: [
    { term: "<file.c>…", description: "One or more C source files to check." },
  ],
  options: [],
  exitCodes: [
    { term: "0", description: "Ran PAL and F* and printed the report (or PROBLEM diagnostics)." },
    { term: "1", description: "PAL isn't built (run pdd-setup), or the run couldn't complete." },
    { term: "2", description: "An argument or option was missing, or wasn't recognized." },
  ],
  example: "pdd-kit tool pulse-c report src/ring.c",
  expectedOutput: "$ pal ...\nexit 0\nPAL reports no error.\n$ fstar.exe ...\nexit 0\nNo environment variable that changes what F* checks is set.",
};

const report: BackendTool = {
  describe: reportHelp.summary,
  help: reportHelp,
  async run(args, signal) {
    const cwd = process.cwd();
    const home = palHome(cwd);
    const files = cArguments(args, cwd);
    if (!files.length) throw new UsageError("Name the C files to check: pdd-kit tool pulse-c report <file.c>…");
    const fix = `Run pdd-setup, which installs PAL at ${palPin.version}.`;
    await requireBuilt("PAL", palPaths(home).pal, fix);
    const out = await mkdtemp(join(tmpdir(), "pdd-kit-pulse-c-report-"));
    const lines: string[] = [];
    try {
      const pal = await runPal(home, files, out, { signal });
      requireStarted("PAL", palPaths(home).pal, pal.startError, fix);
      lines.push(`$ ${pal.command}`, `exit ${pal.exitCode ?? "none"}`, ...pal.problems.map(problem => `PROBLEM ${problem}`));
      const errors = palErrors(pal);
      lines.push(errors.length ? `PAL reports ${errors.length} error(s):` : "PAL reports no error.", ...errors.map(error => `  ${diagnosticLine(error, cwd)}`));
      for (const file of files) lines.push(...(cMarkers(await readFile(file, "utf8").catch(() => ""))).map(marker => `C ${file.replace(`${cwd}/`, "")}:${marker.line}: ${marker.marker}: ${marker.text}`));
      const fstar = join(releaseBin() ?? "", "fstar.exe");
      const names = (await readdir(out).catch(() => [] as string[])).filter(name => name.endsWith(".fst") || name.endsWith(".fsti"));
      for (const name of [...names.filter(entry => entry.endsWith(".fsti")).sort(), ...names.filter(entry => entry.endsWith(".fst")).sort()]) {
        const argv = [fstar, ...fstarFlags(home, out), name];
        // F*'s output is read as F* prints it with no locale of the user's, as every tool output pdd-kit reads is.
        const run = await runProcess(["sh", "-c", 'exec "$@" 2>&1', "sh", ...argv], { cwd: out, signal, env: { ...process.env, LC_ALL: "C" } });
        lines.push(`$ ${argv.map(shellQuote).join(" ")}`, `exit ${run.exit_code ?? "none"}${run.timed_out ? ", timed out" : ""}`, ...describeFStarOutput(run.stdout));
        if (run.exit_code !== 0) lines.push(`--- last output ---`, printedTail(tail(run.stdout, 1_500)));
        lines.push(...scanFStarSource(await readFile(join(out, name), "utf8")).map(marker => `generated ${name}:${marker.line}: ${marker.marker}: ${marker.text}`));
      }
      const environment = fstarEnvironmentNotes(process.env);
      lines.push(environment.length ? `Environment that changes what F* checks: ${environment.join(" ")}` : "No environment variable that changes what F* checks is set.");
      return lines.join("\n");
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  },
};

const sha256 = async (path: string) => createHash("sha256").update(await readFile(path)).digest("hex");

/** fstar.exe on `env`'s PATH, the first one there, or undefined when none is. */
async function fstarOnPath(env: NodeJS.ProcessEnv = process.env): Promise<string | undefined> {
  for (const folder of (env.PATH ?? env.Path ?? "").split(delimiter).filter(Boolean)) {
    const candidate = join(folder, "fstar.exe");
    if (await stat(candidate).then(found => found.isFile(), () => false)) return candidate;
  }
  return undefined;
}

const toolchainHelp: ToolHelp = {
  summary: "Verifies that F*, KaRaMeL, and bundled Z3 on PATH match pdd-kit's pinned SHA-256 checksums.",
  usage: "pdd-kit tool pulse-c toolchain",
  details: [
    `Prints the resolved fstar.exe path and version, then compares SHA-256 hashes of bin/fstar.exe, bin/krml, lib/krml, and the bundled Z3 against pdd-kit's pinned ${fstarPin.version} release.`,
  ],
  options: [],
  exitCodes: [
    { term: "0", description: "Checked the toolchain on PATH and printed MATCH, DIFFERENT, or MISSING for each file." },
    { term: "1", description: "An unexpected error occurred while reading the installation." },
    { term: "2", description: "An argument or option was missing, or wasn't recognized." },
  ],
  example: "pdd-kit tool pulse-c toolchain",
  expectedOutput: `fstar.exe ~/.pdd-kit/tools/fstar/bin/fstar.exe\npinned: F* ${fstarPin.version} (commit=${fstarPin.commit}), Z3 ${fstarPin.z3}\nMATCH     bin/fstar.exe sha256 ...\nMATCH     bin/krml sha256 ...`,
};

const toolchain: BackendTool = {
  describe: toolchainHelp.summary,
  help: toolchainHelp,
  async run(_args, signal) {
    const bin = releaseBin();
    const onPath = bin ? join(bin, "fstar.exe") : await fstarOnPath();
    if (!onPath) return "fstar.exe isn't on PATH: run pdd-setup, which installs the pinned F*.";
    const exe = await realpath(onPath);
    const install = dirname(dirname(exe));
    const version = await runProcess([exe, "--version"], { cwd: process.cwd(), timeoutMs: 30_000, signal });
    const lines = [`fstar.exe ${exe}`, ...version.stdout.split("\n").filter(Boolean).slice(0, 3).map(line => `  ${printedTail(line)}`), `pinned: F* ${fstarPin.version} (commit=${fstarPin.commit}), Z3 ${fstarPin.z3}`];
    const compare = async (name: string, read: () => Promise<string>, pinned: string) => {
      try {
        const hash = await read();
        lines.push(`${hash === pinned ? "MATCH    " : "DIFFERENT"} ${name} sha256 ${hash}${hash === pinned ? "" : `, pinned ${pinned}`}`);
      } catch (error) {
        lines.push(`MISSING   ${name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    };
    const pinned = releaseChecksums();
    if (!pinned) return `F* ${fstarPin.version} has no pinned release for this platform.`;
    const z3Program = process.platform === "win32" ? "z3.exe" : "z3";
    await compare("bin/fstar.exe", () => sha256(join(install, "bin", "fstar.exe")), pinned["fstar.exe"]);
    await compare("bin/krml", () => sha256(join(install, "bin", "krml")), pinned.krml);
    await compare("lib/krml", () => sha256Tree(join(install, "lib", "krml")), pinned.krmllib);
    await compare(`lib/fstar/z3-${fstarPin.z3}/bin/${z3Program}`, () => sha256(join(install, "lib", "fstar", `z3-${fstarPin.z3}`, "bin", z3Program)), pinned.z3);
    const z3 = await realpath(join(install, "lib", "fstar", `z3-${fstarPin.z3}`, "bin", z3Program)).catch(() => undefined);
    if (z3 !== undefined && !z3.startsWith(`${install}${sep}`)) lines.push(`NOTE the bundled Z3 resolves to ${printedPath(z3)}, outside the install at ${printedPath(install)}`);
    lines.push("A Z3 that answers unsat to every query verifies a false claim. pdd-kit's canary: a `fn` with `ensures pure False` must be rejected.");
    return lines.join("\n");
  },
};

const trustHelp: ToolHelp = {
  summary: "Runs the pulse-c trust gate over PAL outputs, F* messages, preprocessed C, and compiled objects.",
  usage: "pdd-kit tool pulse-c trust --run <out> <file.c>… [options]",
  details: [
    "Verifies from tool outputs alone that PAL reported no diagnostics, F* verified every module with no unauthorized escapes, preprocessed C matches the build compiler token for token, every proven external function has a single strong definition, and every outside assumption or raw Pulse block carries `// TRUSTED: <why>` with no stray TRUSTED comments. Prints `trust account: justified` only when every check passes.",
  ],
  arguments: [
    { term: "<file.c>…", description: "One or more C source files belonging to the preceding --run <out> directory." },
  ],
  options: [
    { term: "--run <out>", description: "Required, repeatable. Directory holding PAL's generated F*, source_range_info.json, pal.ir, pal.argv, and F* .messages files." },
    { term: "--spec <pal_specs.h>", description: "Repeatable within a --run. Spec header file checked alongside the run's C files." },
    { term: "--spec-out <out>", description: "Optional. PAL output directory for the preceding --spec header." },
    { term: "--whole", description: "If set, checks repository header files as well as the listed C files for stray TRUSTED comments." },
    { term: "--root <dir>", description: "Repository root used to resolve relative paths. Default: Git top level, else the current directory." },
  ],
  exitCodes: [
    { term: "0", description: "Trust gate passed (`trust account: justified`)." },
    { term: "1", description: "One or more trust checks failed." },
    { term: "2", description: "An argument or option was missing or invalid." },
  ],
  example: "pdd-kit tool pulse-c trust --run /tmp/pal-out src/ring.c",
  expectedOutput: `assumptions: 0\n${justifiedLine}`,
};

const trust = trustTool("pulse-c", trustHelp);

/** Optional commands for the pulse-c backend: each prints what it finds, never a verdict, except trust and trust-gate, the prove command's gate and the writer of CI's. */
export const pulseCTools = { survey: surveyTool, report, toolchain, trust, "trust-gate": trustGateTool("pulse-c") } satisfies Record<string, BackendTool | BackendGate>;
