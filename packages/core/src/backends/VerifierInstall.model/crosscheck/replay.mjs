import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execProgramSync, thisNode } from "../../../program-launch.ts";
import { parseTlcOutput } from "../../tla/output.ts";
import { ensureTlaTools } from "../../tla/pins.ts";
import { runTlc } from "../../tla/tlc.ts";

function tla(value) {
  if (Array.isArray(value)) return `<<${value.map(tla).join(", ")}>>`;
  if (typeof value === "object") return `[${Object.entries(value).map(([key, v]) => `${key} |-> ${tla(v)}`).join(", ")}]`;
  return typeof value === "boolean" ? String(value).toUpperCase() : JSON.stringify(value);
}

const cases = Number(process.env.PDD_CASES ?? 100);
assert.ok(Number.isSafeInteger(cases) && cases >= 0);
const here = import.meta.dirname;
const cwd = mkdtempSync(join(tmpdir(), "verifier-install-traces-"));
try {
  process.env.ATOMIC_OFFLINE = "1";
  const signal = AbortSignal.timeout(120_000);
  const tools = await ensureTlaTools(signal);
  const data = execProgramSync(thisNode, [join(here, "record.mjs"), tools.jar], {
    cwd, encoding: "utf8", env: {
      PATH: cwd, HOME: cwd, TMPDIR: cwd, PDD_SEED: process.env.PDD_SEED ?? "1", PDD_CASES: String(cases),
      NODE_V8_COVERAGE: process.env.NODE_V8_COVERAGE,
    },
  });
  const { logs, edges } = JSON.parse(data);
  assert.ok(edges > 0 && logs.length === cases + edges);
  copyFileSync(join(here, "..", "VerifierInstall.tla"), join(cwd, "VerifierInstall.tla"));
  copyFileSync(join(here, "TraceVerifierInstall.tla"), join(cwd, "TraceVerifierInstall.tla"));
  writeFileSync(join(cwd, "Replay.tla"), `---- MODULE Replay ----\nEXTENDS TraceVerifierInstall\nLogs == ${tla(logs)}\n====\n`);
  const config = "CONSTANTS MaxParts = 3 Traces <- Logs\nSPECIFICATION TraceSpec\nINVARIANT Agreement\nPROPERTY AllCompleted\nCHECK_DEADLOCK TRUE\n";
  writeFileSync(join(cwd, "Replay.cfg"), config);
  const run = await runTlc("Replay.tla", { ...tools, cwd, signal, args: ["-workers", "1"] });
  const result = parseTlcOutput(run.output, { ...run, config });
  if (run.exitCode === 150 || run.exitCode === 151) {
    process.stderr.write(run.output);
    process.exitCode = 125;
  } else {
    if (result.kind !== "pass") throw new Error(run.output);
    assert.ok(run.output.includes(`Finished computing initial states: ${logs.length} distinct states generated`), run.output);
    console.log(JSON.stringify({ cases, edge_cases: edges, replayed: logs.length, disagreements: 0, examples: [] }));
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
