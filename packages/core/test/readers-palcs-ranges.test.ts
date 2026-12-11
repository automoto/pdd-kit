import "./support/setup.ts";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { readSourceRanges } from "../src/readers/palcs-ranges.ts";

test("pulse-csharp: palcs's own source_range_info.json reads whole, each construct by its module, name and 0-based C# start", async () => {
  const text = await readFile(new URL("./fixtures/pulse-csharp/source_range_info.json", import.meta.url), "utf8");
  const read = readSourceRanges(text);
  assert.deepEqual(read.unread, []);
  assert.deepEqual(read.records.find(entry => entry.construct === "func_Counter_Increment"), { module: "Func_Counter_Increment", construct: "func_Counter_Increment", file: "/project/Counter.cs", line: 64, character: 16 });
  assert.equal(read.records.length, 5);
});

test("pulse-csharp: an entry out of palcs's shape, or text that isn't its list, is unread, never a construct", () => {
  const entry = { module: "Func_A_F", file: "Func_A_F.fst", construct: "func_A_F", source: { file: "A.cs", range: { start: { line: 3, character: 4 }, end: { line: 3, character: 5 } } } };
  const read = readSourceRanges(JSON.stringify([
    entry,
    { ...entry, extra: 1 },
    { ...entry, source: { ...entry.source, range: { start: { line: 1.5, character: 0 }, end: entry.source.range.end } } },
    { ...entry, construct: 7 },
    "Func_A_F",
  ]));
  assert.deepEqual(read.records, [{ module: "Func_A_F", construct: "func_A_F", file: "A.cs", line: 3, character: 4 }]);
  // An entry whose range starts or ends below line or character 0 is unread too: palcs-ranges-rules.ts proves it
  // (entryRead and unreadEntries), and test/palcs-ranges-rules-domain.test.ts checks the edge.
  assert.equal(read.unread.length, 4);
  assert.match(read.unread[0]!, /^source_range_info\.json's entry 1 isn't a construct/);
  assert.deepEqual(readSourceRanges("{}").unread, ["source_range_info.json isn't a list of constructs"]);
  assert.match(readSourceRanges("[{").unread[0]!, /^source_range_info\.json isn't JSON: /);
});
