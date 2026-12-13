import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnProgramSync, thisNode } from "../../../../packages/core/src/program-launch.ts";
import { makeRunFolder, readReports, removeRunFolder } from "../../McpRoots/crosscheck/coverage.mjs";

// Count whole functions, including branches outside the one-call model.
const regions = [
  ["status-line.ts", "const isObject =", "export async function offerStatusLine("],
  ["programs.ts", "export function realPathAsStored(", "export function danglingTarget("],
  ["agents.ts", "const openCodeEntry =", "function removeOpenCodePlugin("],
  ...["claude", "copilot", "droid"].map(id => ["agents.ts", "    statusLine: {", "      setting: (", "    },", id]),
  ["agents.ts", "    install(_program, machine)", "    uninstall(_program, machine)", "    },", "opencode"],
];

function measure(reports, file, first, last, closing = "}", agent) {
  const path = resolve(import.meta.dirname, "../../../../packages/setup/src", file);
  const lines = readFileSync(path, "utf8").split("\n");
  const anchor = agent ? lines.indexOf(`    id: "${agent}",`) : 0;
  assert.ok(anchor >= 0, `Missing ${agent}`);
  const start = lines.findIndex((line, index) => index >= anchor && line.startsWith(first));
  const final = lines.findIndex((line, index) => index > start && line.startsWith(last));
  const end = lines.findIndex((line, index) => index > final && line === closing);
  assert.ok(start >= 0 && final > start && end > final, `Missing coverage region ${file}: ${first} to ${last}`);
  if (agent) assert.ok(end < lines.indexOf("  },", anchor), `Coverage region escaped ${agent}`);
  const scripts = reports.flatMap(report => report.result).filter(script => script.url === pathToFileURL(path).href);
  assert.equal(scripts.length, 1, `Expected one replay of ${file}`);
  const ranges = scripts[0].functions.flatMap(fn => fn.ranges).sort((a, b) => (a.endOffset - a.startOffset) - (b.endOffset - b.startOffset));
  const missed = [];
  let total = 0;
  let at = 0;
  for (let i = 0; i <= end; i++) {
    const line = lines[i];
    const offset = at + line.search(/\S/);
    at += line.length + 1;
    if (i < start || !line.trim() || /^\s*(\/\*|\*|\/\/|type |\| \{)/.test(line)) continue;
    const inner = ranges.find(r => r.startOffset <= offset && offset < r.endOffset);
    total++;
    if (!inner?.count) missed.push(i + 1);
  }
  console.log(`${file}:${start + 1}-${end + 1}: ${total - missed.length} of ${total} lines; missed ${missed.join(", ") || "none"}`);
  return { total, hits: total - missed.length };
}

const run = makeRunFolder();
try {
  const replay = spawnProgramSync(thisNode, [join(import.meta.dirname, "replay.mjs")], {
    env: { ...process.env, NODE_V8_COVERAGE: run.folder }, encoding: "utf8",
  });
  assert.equal(replay.status, 0, replay.stderr);
  const reports = readReports(run);
  let hits = 0, total = 0;
  for (const region of regions) {
    const result = measure(reports, ...region);
    hits += result.hits;
    total += result.total;
  }
  console.log(`${hits} of ${total} lines, innermost V8 range at the first nonspace character`);
  console.log(100 * hits / total);
} finally {
  removeRunFolder(run);
}
