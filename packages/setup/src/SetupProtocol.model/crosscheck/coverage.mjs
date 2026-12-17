// The share of the setup protocol's lines that the replay's runs execute: runSetup; uninstall's pass over the agents,
// with its saves of setup's record; kiroHolder, isSetupPldb and ampPldb; Kiro CLI's and Amp's install and uninstall; and
// readState, saveState and writeState. Uninstall's removal of the installer's copy and --purge's removals are left out,
// as the model leaves them to the copy plan's and removal rules' own proofs. It records the replay's runs again
// (PDD_RECORD_ONLY) with NODE_V8_COVERAGE set to a private run folder, which McpRoots' coverage.mjs makes, reads and
// removes, and prints the percentage last.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { makeRunFolder, readReports, removeRunFolder } from "../../../../core/src/mcp/McpRoots.model/crosscheck/coverage.mjs";

const root = resolve(import.meta.dirname, "../../../../..");

/** Each range: a file, the start of its first line, and its last line, the first from there that is exactly so. */
const ranges = [
  ["packages/setup/src/index.ts", "export async function runSetup(", "}"],
  ["packages/setup/src/uninstall.ts", "  const state = readState(machine);", "  save();"],
  ["packages/setup/src/agents.ts", "function kiroHolder(", "}"],
  ["packages/setup/src/agents.ts", "const isSetupPldb = ", "  (server as { url: unknown }).url === pldbUrl;"],
  ["packages/setup/src/agents.ts", "function ampPldb(", "}"],
  ["packages/setup/src/agents.ts", "    id: \"kiro\",", "  },"],
  ["packages/setup/src/agents.ts", "    id: \"amp\",", "  },"],
  ["packages/setup/src/machine.ts", "export function readState(", "}"],
  ["packages/setup/src/machine.ts", "export function saveState(", "}"],
  ["packages/setup/src/machine.ts", "export function writeState(", "}"],
];

/** Each range's lines of code, and whether any run executed it, by the innermost V8 range at its first character. */
function lineCoverage(reports, [file, first, last]) {
  const path = join(root, file);
  const url = pathToFileURL(path).href;
  const lines = readFileSync(path, "utf8").split("\n");
  const start = lines.findIndex(line => line.startsWith(first));
  const end = lines.findIndex((line, index) => index > start && line === last);
  if (start < 0 || end < 0) throw new Error(`${file} has no range from ${JSON.stringify(first)} to ${JSON.stringify(last)}`);
  const offsets = [];
  for (let index = 0, at = 0; index < lines.length; at += lines[index].length + 1, index++) offsets.push(at);
  const runs = reports.flatMap(report => report.result.filter(script => script.url === url).map(script => script.functions.flatMap(fn => fn.ranges)));
  const countAt = (ranges, offset) => {
    let best;
    for (const range of ranges) {
      if (range.startOffset <= offset && offset < range.endOffset && (!best || range.endOffset - range.startOffset <= best.endOffset - best.startOffset)) best = range;
    }
    return best?.count ?? 0;
  };
  const missed = [];
  let counted = 0;
  for (let index = start; index <= end; index++) {
    const line = lines[index];
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/**")) continue;
    counted++;
    const offset = offsets[index] + line.length - line.trimStart().length;
    if (!runs.some(ranges => countAt(ranges, offset) > 0)) missed.push(index + 1);
  }
  return { file, start: start + 1, end: end + 1, lines: counted, missed };
}

const run = makeRunFolder();
try {
  // The coverage is of runs recorded now, never of saved ones, so PDD_RECORDED is left out of the replay's environment.
  const env = { ...process.env, PDD_RECORD_ONLY: "1", NODE_V8_COVERAGE: run.folder };
  delete env.PDD_RECORDED;
  const recorded = spawnSync(process.execPath, [join(import.meta.dirname, "replay.mjs")], { cwd: import.meta.dirname, env, stdio: ["ignore", "ignore", "inherit"] });
  if (recorded.status !== 0) throw new Error(`replay.mjs exited ${recorded.status ?? recorded.signal} while recording for coverage`);
  const reports = readReports(run);
  let lines = 0;
  let missed = 0;
  for (const range of ranges) {
    const result = lineCoverage(reports, range);
    lines += result.lines;
    missed += result.missed.length;
    console.log(`${result.file} lines ${result.start}-${result.end}: ${result.lines - result.missed.length} of ${result.lines} executed; missed: ${result.missed.join(", ") || "none"}`);
  }
  console.log(`${((100 * (lines - missed)) / lines).toFixed(1)}%`);
} finally {
  removeRunFolder(run);
}
