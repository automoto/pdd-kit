// The share of mutate's run scheduling in packages/core/src/backends/spec-quality-tools.ts that the replay's runs
// execute: its lines from runMutant through the report's write, which hold every step SpecQualityJobs models. It makes
// one private run folder, records the same seeded runs again with replay.mjs (PDD_RECORD_ONLY, with NODE_V8_COVERAGE set
// to that folder in the child's environment), reads the pdd-kit processes' V8 coverage from it, removes it, and prints
// the percentage last. The run folder is McpRoots' (packages/core/src/mcp/McpRoots.model/crosscheck/coverage.mjs), with its checks.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { makeRunFolder, readReports, removeRunFolder } from "../../../mcp/McpRoots.model/crosscheck/coverage.mjs";

/**
 * The environment coverage records in: a fresh recording, so without a PDD_RECORDED the caller's environment names, which
 * would replay saved runs that run no code, and without the PDD_SAVE a replay writes.
 */
export function recordingEnv(env, folder) {
  const { PDD_RECORDED: _saved, PDD_SAVE: _save, ...inherited } = env;
  return { ...inherited, PDD_RECORD_ONLY: "1", NODE_V8_COVERAGE: folder };
}

/** The share of the scheduling's lines that ran, by the innermost V8 range at each line's first character, in any run. */
export function lineCoverage(reports, file) {
  const url = pathToFileURL(file).href;
  const lines = readFileSync(file, "utf8").split("\n");
  const start = lines.findIndex(line => line.trim().startsWith("const runMutant = async ("));
  const end = lines.findIndex((line, index) => index > start && line.trim().startsWith("await writeFile(resolve(out),"));
  if (start === -1 || end === -1) throw new Error(`${file} no longer holds runMutant and the report's write`);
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
  const executed = new Map();
  for (let index = start; index <= end; index++) {
    const line = lines[index];
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/**")) continue;
    const offset = offsets[index] + line.length - line.trimStart().length;
    executed.set(index + 1, runs.some(ranges => countAt(ranges, offset) > 0));
  }
  const missed = [...executed].filter(([, hit]) => !hit).map(([line]) => line);
  return { start: start + 1, end: end + 1, lines: executed.size, missed, percent: (100 * (executed.size - missed.length)) / executed.size };
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, "../../../../../..");
  const run = makeRunFolder();
  try {
    const recorded = spawnSync(process.execPath, [join(import.meta.dirname, "replay.mjs")], {
      cwd: import.meta.dirname,
      env: recordingEnv(process.env, run.folder),
      stdio: ["ignore", "ignore", "inherit"],
    });
    if (recorded.status !== 0) throw new Error(`replay.mjs exited ${recorded.status ?? recorded.signal} while recording for coverage`);
    const result = lineCoverage(readReports(run), join(root, "packages", "core", "src", "backends", "spec-quality-tools.ts"));
    console.log(`mutate's scheduling, lines ${result.start}-${result.end}: ${result.lines - result.missed.length} of ${result.lines} executed; missed: ${result.missed.join(", ") || "none"}`);
    console.log(`${result.percent.toFixed(1)}%`);
  } finally {
    removeRunFolder(run);
  }
}
