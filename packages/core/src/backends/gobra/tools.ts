import { UsageError, type ToolHelp } from "../tool-help.ts";
import type { BackendTool } from "../types.ts";
import { gobraReport } from "./report.ts";

const reportHelp: ToolHelp = {
  summary: "Runs Gobra on Go files and reports diagnostics, stats.json members, and markers.",
  usage: "pdd-kit tool gobra report <file.go>…",
  details: [
    "Runs the pinned Gobra with --overflow, --noassumeInjectivityOnInhale, --checkConsistency, and --gobraDirectory, then prints Gobra diagnostics, stats.json member status (VERIFIED, FAILED, TRUSTED, ABSTRACT, UNVERIFIED), soundness findings, and assumption markers.",
  ],
  arguments: [
    { term: "<file.go>…", description: "One or more Go or Gobra source files to check." },
  ],
  options: [],
  exitCodes: [
    { term: "0", description: "Ran Gobra and printed the report (or PROBLEM/UNSOUND diagnostics)." },
    { term: "1", description: "Gobra or Z3 is not installed, or the run could not start." },
    { term: "2", description: "No files were given, or an option was not recognized." },
  ],
  example: "pdd-kit tool gobra report pkg/arith/arith.go",
  expectedOutput: "$ java ... -jar gobra.jar ...\nexit 0\nGobra reported 0 errors.\nGobra stats.json members:\n  VERIFIED   arith.SafeMidpoint(int, int) (FunctionDeclaration)\nNo environment variable that changes Gobra is set.",
};

const report: BackendTool = {
  describe: reportHelp.summary,
  help: reportHelp,
  async run(args, signal) {
    const unknown = args.find(arg => arg.startsWith("-"));
    if (unknown) throw new UsageError(`pdd-kit tool gobra report has no option ${unknown}.`);
    if (!args.length) throw new UsageError("Name the Go files to check: pdd-kit tool gobra report <file.go>…");
    return gobraReport(args, process.cwd(), signal);
  },
};

/** Optional commands for the Gobra backend: prints findings for agents to read; never a verdict. */
export const gobraTools = {
  report,
} as const satisfies Readonly<Record<string, BackendTool>>;
