// The share of takeInstallLock's lines (packages/core/src/backends/install.ts) that the replay's runs execute: taking
// the lock, the drains, a command's run, giving up and the release. Windows' own lines are left out (the job record,
// the jobs, ending a job's processes and the gates), since the replay runs on POSIX. It records the replay's runs again
// (PDD_RECORD_ONLY) with NODE_V8_COVERAGE set to a private run folder, which McpRoots' coverage.mjs makes, reads and
// removes, and prints the percentage last.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { makeRunFolder, readReports, removeRunFolder } from "../../../mcp/McpRoots.model/crosscheck/coverage.mjs";

const root = resolve(import.meta.dirname, "../../../../../..");

/**
 * Each range: a file, the start of its first line, its last line, the first from there that is exactly so, and the
 * Windows-only parts inside it, each the same way, or one line when it has no last line.
 */
const ranges = [
  ["packages/core/src/backends/install.ts", "async function takeInstallLock(", "}", [
    ["  const jobPrefix = (fd: number) => {", "  };"],
    ["  const recordedJob = async (): Promise<JobRecord> => {", "  };"],
    ["      if (windows) {", "      }"],
    ["  const endHeld = async () => {", "  };"],
    ["  const record = async (file: string, text: string) => {", "  };"],
    ["    } else {", "    }"],
    ["  if (unknown) {", "  }"],
    ["  if (elsewhere !== undefined) {", "  }"],
    ["      ? `${tool.tool} ${tool.version} isn't installed: a process an earlier install of it started still ran ${"],
    ["  const gate = async (pid: number) => {", "  };"],
    ["        if (windows && file === undefined && sh === undefined) {", "        }"],
    ["          : started !== undefined ? [process.execPath, \"-e\", jobGate,"],
    ["          : [sh!, \"-c\", shGate, \"sh\", ...argv];"],
  ]],
];

/** Each range's lines of code, and whether any run executed it, by the innermost V8 range at its first character. */
function lineCoverage(reports, [file, first, last, windowsOnly]) {
  const path = join(root, file);
  const url = pathToFileURL(path).href;
  const lines = readFileSync(path, "utf8").split("\n");
  const start = lines.findIndex(line => line.startsWith(first));
  const end = lines.findIndex((line, index) => index > start && line === last);
  if (start < 0 || end < 0) throw new Error(`${file} has no range from ${JSON.stringify(first)} to ${JSON.stringify(last)}`);
  const left = new Set();
  for (const [from, to] of windowsOnly) {
    const a = lines.findIndex((line, index) => index > start && index < end && line.startsWith(from));
    const b = to === undefined ? a : lines.findIndex((line, index) => index > a && line === to);
    if (a < 0 || b < 0 || b > end) throw new Error(`${file} has no Windows part from ${JSON.stringify(from)} in its range`);
    for (let index = a; index <= b; index++) left.add(index);
  }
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
    if (left.has(index) || trimmed === "" || trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/**")) continue;
    counted++;
    const offset = offsets[index] + line.length - line.trimStart().length;
    if (!runs.some(ranges => countAt(ranges, offset) > 0)) missed.push(index + 1);
  }
  return { file, start: start + 1, end: end + 1, lines: counted, left: left.size, missed };
}

const run = makeRunFolder();
try {
  // The coverage is of runs recorded now, never of saved ones, and saves none.
  const env = { ...process.env, PDD_RECORD_ONLY: "1", NODE_V8_COVERAGE: run.folder };
  delete env.PDD_RECORDED;
  delete env.PDD_SAVE;
  const recorded = spawnSync(process.execPath, [join(import.meta.dirname, "replay.mjs")], { cwd: import.meta.dirname, env, stdio: ["ignore", "ignore", "inherit"] });
  if (recorded.status !== 0) throw new Error(`replay.mjs exited ${recorded.status ?? recorded.signal} while recording for coverage`);
  const reports = readReports(run);
  let lines = 0;
  let missed = 0;
  for (const range of ranges) {
    const result = lineCoverage(reports, range);
    lines += result.lines;
    missed += result.missed.length;
    console.log(`${result.file} lines ${result.start}-${result.end}, ${result.left} of Windows' left out: ${result.lines - result.missed.length} of ${result.lines} executed; missed: ${result.missed.join(", ") || "none"}`);
  }
  console.log(`${((100 * (lines - missed)) / lines).toFixed(1)}%`);
} finally {
  removeRunFolder(run);
}
