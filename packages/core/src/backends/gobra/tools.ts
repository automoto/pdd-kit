import { justifiedLine } from "../../trust/ledger.ts";
import { UsageError, type ToolHelp } from "../tool-help.ts";
import { trustGateTool, trustTool } from "../trust-kit/tools.ts";
import type { BackendGate, BackendTool } from "../types.ts";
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

const trustHelp: ToolHelp = {
  summary: "Runs Gobra's trust gate over Go sources, stats.json, build parity, and SPOTs.",
  usage: "pdd-kit tool gobra trust [options] <file.go>…",
  details: [
    "Refuses known Gobra soundness hazards (##(...) CLI directives, outline(...), backend[...], float32/float64, cgo, unsafe, assume, inhale), requires // TRUSTED: <why> directly above every //@ trusted item, bodyless Go declaration, and domain axiom (with no stray TRUSTED comments), checks that Gobra's stats.json verifies every declared function and positive // pdd_spot cleanly, checks go list -json and go build parity, and requires sibling *_refute_*.go files (tagged //go:build pdd_refute_<name>) to fail verification. Prints `trust account: justified` only when every check passes.",
  ],
  arguments: [
    { term: "<file.go>…", description: "One or more Go or Gobra source files to audit." },
  ],
  options: [
    { term: "--stats <stats.json>", description: "Optional. Use a pre-generated Gobra stats.json file instead of running Gobra again." },
    { term: "--log <gobra.log>", description: "Optional. Inspect Gobra stdout/stderr saved beside --stats." },
    { term: "--no-build", description: "Optional. Skip go list -json and go build package parity checks." },
    { term: "--no-refute", description: "Optional. Skip checking sibling *_refute_*.go files." },
    { term: "--root <dir>", description: "Repository root used to resolve relative paths. Default: Git top level, else the current directory." },
  ],
  exitCodes: [
    { term: "0", description: "Trust gate passed (`trust account: justified`)." },
    { term: "1", description: "One or more trust checks failed." },
    { term: "2", description: "An argument or option was missing or invalid." },
  ],
  example: "pdd-kit tool gobra trust pkg/arith/arith.go pkg/arith/arith_spots_test.go",
  expectedOutput: `verified   arith.SafeMidpoint(int, int)  (FunctionDeclaration)\n${justifiedLine}`,
};

const trust = trustTool("gobra", trustHelp);

/** Optional commands for the Gobra backend: report prints findings; trust and trust-gate enforce the trust account. */
export const gobraTools = {
  report,
  trust,
  "trust-gate": trustGateTool("gobra"),
} as const satisfies Readonly<Record<string, BackendTool | BackendGate>>;
