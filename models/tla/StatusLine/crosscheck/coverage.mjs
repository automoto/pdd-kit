import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { spawnProgramSync, thisNode } from "../../../../packages/core/src/program-launch.ts";
import { makeRunFolder, readReports, removeRunFolder } from "../../McpRoots/crosscheck/coverage.mjs";

const run = makeRunFolder();
try {
  const replay = spawnProgramSync(thisNode, [join(import.meta.dirname, "replay.mjs")], {
    env: { ...process.env, NODE_V8_COVERAGE: run.folder }, encoding: "utf8",
  });
  assert.equal(replay.status, 0, replay.stderr);
  const file = resolve(import.meta.dirname, "../../../../packages/setup/src/status-line.ts");
  const script = readReports(run).flatMap(report => report.result).find(s => s.url === pathToFileURL(file).href &&
    ["offerStatusLine", "restoreStatusLine"].every(name => s.functions.some(fn => fn.functionName === name && fn.ranges[0].count > 0)));
  assert(script, "No status-line.ts coverage from the replay");
  const ranges = script.functions.flatMap(fn => fn.ranges).sort((a, b) => (a.endOffset - a.startOffset) - (b.endOffset - b.startOffset));
  const missed = [];
  let total = 0;
  let start = 0;
  for (const [index, line] of readFileSync(file, "utf8").split("\n").entries()) {
    const offset = start + line.search(/\S/);
    start += line.length + 1;
    if (!line.trim() || /^\s*(\/\*|\*|\/\/)/.test(line)) continue;
    const inner = ranges.find(range => range.startOffset <= offset && offset < range.endOffset);
    total++;
    if (!inner?.count) missed.push(index + 1);
  }
  console.log(`status-line.ts: ${total - missed.length} of ${total} nonblank, noncomment lines, V8 range at the first nonspace character; missed: ${missed.join(", ")}`);
  console.log(100 * (total - missed.length) / total);
} finally {
  removeRunFolder(run);
}
