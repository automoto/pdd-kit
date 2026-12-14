import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { runProcess, shellQuote, tail } from "../../workflows/lib/processes.ts";
import { printedTail } from "../../workflows/lib/printed-path.ts";
import { describeFStarOutput, fstarEnvironmentNotes, pulseLibraries, scanFStarSource } from "../fstar-kit/index.ts";
import { UsageError, type ToolHelp } from "../tool-help.ts";
import type { BackendGate, BackendTool } from "../types.ts";
import { justifiedLine } from "../../trust/ledger.ts";
import { trustGateTool, trustTool } from "../trust-kit/tools.ts";
import { dotnetSdk } from "./dotnet.ts";
import { ilCallees, palDefinedIn } from "./il.ts";
import { csharpMarkers } from "./markers.ts";
import { palcsHome, palcsLine, runPalcs } from "./palcs.ts";
import { palcsPaths } from "./setup.ts";
import { requireBuilt, requireStarted } from "../programs.ts";
import { printedText } from "../../workflows/lib/printed-path.ts";

const csharpArguments = (args: readonly string[], cwd: string) => args.filter(argument => !argument.startsWith("--")).map(file => resolve(cwd, file));

const reportHelp: ToolHelp = {
  summary: "Runs palcs and F* on C# files and reports diagnostics, verification status, and escapes.",
  usage: "pdd-kit tool pulse-csharp report <file.cs>…",
  details: [
    "Translates each C# file with palcs, verifies every generated module with pal-csharp's F*, and lists palcs diagnostics (including PALCS0900 and PALCS0902), F* escape hatches and admitted tactic goals, trust markers or preprocessor conditionals in C#, and F* environment variables.",
  ],
  arguments: [
    { term: "<file.cs>…", description: "One or more C# source files to check." },
  ],
  options: [],
  exitCodes: [
    { term: "0", description: "Ran palcs and F* and printed the report (or PROBLEM diagnostics)." },
    { term: "1", description: "The installation lacks palcs, or the run failed." },
    { term: "2", description: "An argument or option was missing, or wasn't recognized." },
  ],
  example: "pdd-kit tool pulse-csharp report src/Ledger.cs",
  expectedOutput: "$ palcs ...\nexit 0\npalcs reports no diagnostic.\n$ fstar.exe ...\nexit 0\nNo environment variable that changes what F* checks is set.",
};

const report: BackendTool = {
  describe: reportHelp.summary,
  help: reportHelp,
  async run(args, signal) {
    const cwd = process.cwd();
    const home = palcsHome(cwd);
    const files = csharpArguments(args, cwd);
    if (!files.length) throw new UsageError("Name the C# files to check: pdd-kit tool pulse-csharp report <file.cs>…");
    const fix = "Run pdd-kit tool pulse-csharp install to install the pinned palcs archive.";
    await requireBuilt("palcs", palcsPaths(home).palcsDll, fix, false);
    const out = await mkdtemp(join(tmpdir(), "pdd-kit-pulse-csharp-report-"));
    const lines: string[] = [];
    try {
      const palcs = await runPalcs(home, files, out, cwd, signal);
      requireStarted("palcs's dotnet", palcs.program, palcs.startError, fix);
      lines.push(`$ ${palcs.command}`, `exit ${palcs.exitCode ?? "none"}`, ...palcs.problems.map(problem => `PROBLEM ${problem}`));
      lines.push(palcs.diagnostics.length ? "palcs diagnostics:" : "palcs reports no diagnostic.", ...palcs.diagnostics.map(diagnostic => `  ${printedText(diagnostic.severity.toUpperCase())} ${palcsLine(diagnostic, cwd)}`));
      for (const file of files) lines.push(...csharpMarkers(await readFile(file, "utf8").catch(() => "")).map(marker => `C# ${file.replace(`${cwd}/`, "")}:${marker.line}: ${marker.marker}: ${marker.text}`));
      const paths = palcsPaths(home);
      for (const name of palcs.modules) {
        const argv = [paths.fstar, "--smt", paths.z3, "--cache_checked_modules", "--cache_dir", join(out, "cache"), "--already_cached", ["Prims", "FStar", "Pulse", "Pulse.Main", ...pulseLibraries.slice(2)].join(","), "--include", paths.library, "--include", paths.libraryCache, "--include", out, "--report_assumes", "warn", "--message_format", "json", name];
        // F*'s output is read as F* prints it with no locale of the user's, as every tool output pdd-kit reads is.
        const run = await runProcess(["sh", "-c", 'exec "$@" 2>&1', "sh", ...argv], { cwd: out, signal, env: { ...process.env, LC_ALL: "C" } });
        lines.push(`$ ${argv.map(shellQuote).join(" ")}`, `exit ${run.exit_code ?? "none"}${run.timed_out ? ", timed out" : ""}`, ...describeFStarOutput(run.stdout));
        if (run.exit_code !== 0) lines.push("--- last output ---", printedTail(tail(run.stdout, 1_500)));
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

const ilHelp: ToolHelp = {
  summary: "Checks compiled C# IL for leftover PalLang calls and .csproj files defining PAL in production.",
  usage: "pdd-kit tool pulse-csharp il <file.cs>…",
  details: [
    "Compiles the C# files as a stock library without PAL defined, lists every non-[Spec]/non-[Lemma] method body whose IL still calls into PalLang, and lists nearby .csproj files whose DefineConstants include PAL.",
    "The stock build is pdd-kit's own project, so it builds with the .NET SDK pdd-kit pins and no other; the nearby projects are evaluated with the SDK each one's own global.json selects, which the output names.",
  ],
  arguments: [
    { term: "<file.cs>…", description: "One or more C# source files to compile and inspect." },
  ],
  options: [],
  exitCodes: [
    { term: "0", description: "Built the assembly and printed IL and DefineConstants findings (or build diagnostics)." },
    { term: "1", description: "dotnet isn't on PATH, or the run couldn't complete. Without the pinned .NET SDK, the output says how to install it." },
    { term: "2", description: "An argument or option was missing, or wasn't recognized." },
  ],
  example: "pdd-kit tool pulse-csharp il src/Ledger.cs",
  expectedOutput: [
    "The stock build (PAL undefined, DefineConstants=TRACE) leaves no PalLang callee",
    "in a method body outside [Spec] and [Lemma].",
    "--- DefineConstants of the projects around the files",
    "Ledger.csproj (Release): DefineConstants = TRACE",
  ].join("\n"),
};

const il: BackendTool = {
  describe: ilHelp.summary,
  help: ilHelp,
  async run(args, signal) {
    const cwd = process.cwd();
    const files = csharpArguments(args, cwd);
    if (!files.length) throw new UsageError("Name the C# files to build: pdd-kit tool pulse-csharp il <file.cs>…");
    await dotnetSdk();
    const home = palcsHome(cwd);
    return [...await ilCallees(files, palcsPaths(home).annotations, signal), "--- DefineConstants of the projects around the files", ...await palDefinedIn(cwd, files, signal)].join("\n");
  },
};

const trustHelp: ToolHelp = {
  summary: "Runs the pulse-csharp trust gate over palcs outputs, F* messages, and Release MSBuild.",
  usage: "pdd-kit tool pulse-csharp trust --out <dir> --palcs <dir> [options] <file.cs>…",
  details: [
    "Checks that palcs reported no errors, [Admit] (PALCS0900), or Pal.Assume (PALCS0902), F* verified every module without unauthorized escapes, every trusted attribute and Pal.InlinePulse carries `// TRUSTED: <why>` (with no stray TRUSTED comments), and every non-ghost member matches the project's Release build while ghost members are erased. Each member pal-csharp must verify (a method, constructor, operator, property or indexer with a body, or a lambda palcs lifts) needs a function in a module F* verified with no error or escape, at the C# start palcs records for it; a member pal-csharp's rules exempt is printed as EXEMPT. Prints `trust account: justified` only when every check passes.",
  ],
  arguments: [
    { term: "<file.cs>…", description: "One or more verified C# source files to audit." },
  ],
  options: [
    { term: "--out <dir>", description: "Required. Directory holding palcs outputs, palcs.ir, and F* .messages files." },
    { term: "--palcs <dir>", description: "Required. Path to the pinned pal-csharp installation." },
    { term: "--project <file.csproj>", description: "Optional. Target .csproj evaluated by dotnet msbuild. Default: the nearest .csproj in a parent directory of the first file." },
    { term: "--root <dir>", description: "Repository root used to resolve relative paths. Default: Git top level, else the current directory." },
  ],
  exitCodes: [
    { term: "0", description: "Trust gate passed (`trust account: justified`)." },
    { term: "1", description: "One or more trust checks failed." },
    { term: "2", description: "An argument or option was missing or invalid." },
  ],
  example: [
    "pdd-kit tool pulse-csharp trust --out /tmp/palcs-out \\",
    "  --palcs \"$PDD_KIT_PALCS_HOME\" src/Ledger.cs",
  ].join("\n"),
  expectedOutput: `assumptions: 0\n${justifiedLine}`,
};

const trust = trustTool("pulse-csharp", trustHelp);

/** Optional commands for the pulse-csharp backend: each prints what it finds, never a verdict, except trust and trust-gate, the prove command's gate and the writer of CI's. */
export const pulseCsharpTools = { report, il, trust, "trust-gate": trustGateTool("pulse-csharp") } satisfies Record<string, BackendTool | BackendGate>;
