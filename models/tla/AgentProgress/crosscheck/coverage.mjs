import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnProgramSync, thisNode } from "../../../../packages/core/src/program-launch.ts";
import { makeRunFolder, readReports, removeRunFolder } from "../../McpRoots/crosscheck/coverage.mjs";

const run = makeRunFolder();
try {
  const result = spawnProgramSync(thisNode, [join(import.meta.dirname, "replay.mjs")], {
    env: { ...process.env, NODE_V8_COVERAGE: run.folder }, encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  const reports = readReports(run);
  let executed = 0;
  let total = 0;
  for (const [file, entry] of [["agent-cli.ts", "runAgentProgress"], ["agent-progress.ts", "statusLine"]]) {
    const path = resolve(import.meta.dirname, "../../../../packages/core/src/progress", file);
    const script = reports.flatMap(report => report.result).find(s => s.url === pathToFileURL(path).href &&
      s.functions.some(fn => fn.functionName === entry && fn.ranges[0].count > 0));
    assert(script, `No replay coverage for ${file}`);
    const ranges = script.functions.flatMap(fn => fn.ranges);
    const missed = [];
    let start = 0;
    for (const [i, text] of readFileSync(path, "utf8").split("\n").entries()) {
      const offset = start + text.search(/\S/);
      start += text.length + 1;
      if (!text.trim() || /^\s*(\/\*|\*|\/\/)/.test(text)) continue;
      const containing = ranges.filter(r => r.startOffset <= offset && offset < r.endOffset);
      const innermost = containing.sort((a, b) => (a.endOffset - a.startOffset) - (b.endOffset - b.startOffset))[0];
      total++;
      if (innermost?.count > 0) executed++;
      else missed.push(i + 1);
    }
    console.log(`${file} not covered: ${missed.join(", ")}`);
  }
  console.log(`${executed} of ${total} nonblank, noncomment lines, V8 range at the first nonspace character`);
  console.log(100 * executed / total);
} finally {
  removeRunFolder(run);
}
