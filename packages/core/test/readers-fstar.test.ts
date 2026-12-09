import "./support/setup.ts";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { fstarPin } from "../src/backends/pulse-c/toolchain.ts";
import { readFStarOutput, type FStarRecord } from "../src/readers/fstar.ts";

const corpus = fileURLToPath(new URL("./fixtures/readers/fstar/", import.meta.url));
const manifest = JSON.parse(await readFile(join(corpus, "manifest.json"), "utf8")) as { fstar: { version: string; commit: string }; outputs: { file: string; source: string }[] };

/** What a record says, in a line, so a test compares what F* said and not how it is held. */
const summary = (record: FStarRecord) => record.kind === "issue" ? `${record.issue.level} ${record.issue.number ?? "-"} ${record.issue.file ?? "-"}:${record.issue.line}`
  : record.kind === "verified" ? `verified ${record.iface ? "interface" : "module"} ${record.module}` : `errors ${record.count}`;

test("readers: the F* corpus is what the pinned F* printed, so a new pin fails here until the corpus is written again", () => {
  assert.deepEqual(manifest.fstar, { version: fstarPin.version, commit: fstarPin.commit }, "write the corpus again with node tests/fixtures/readers/fstar/generate.ts and the pinned F* on PATH");
});

test("readers: every line the pinned F* printed for each fixture reads, as the issue, module or count F* meant", async () => {
  const expected: Record<string, string[]> = {
    "Good.fst": ["verified module Good", "errors 0"],
    "Bad.fst": ["Error 19 Bad.fst:2", "verified module Bad", "errors 1"],
    "Escape.fst": ["Warning 335 Escape.fst:3", "Warning 335 Escape.fst:3", "verified module Escape", "errors 0"],
    "Iface.fsti": ["verified interface Iface", "errors 0"],
    "Iface.fst": ["verified interface Iface", "verified module Iface", "errors 0"],
  };
  for (const { file, source } of manifest.outputs) {
    const read = readFStarOutput(await readFile(join(corpus, file), "utf8"));
    assert.deepEqual(read.unread, [], file);
    assert.deepEqual(read.records.map(summary).sort(), [...expected[source]!].sort(), file);
  }
});

const place = (line: number) => ({ file_name: "M.fst", start_pos: { line, col: 0 }, end_pos: { line, col: 4 } });
const issue = (fields: Record<string, unknown>) => JSON.stringify({ msg: ["Assertion failed"], level: "Error", range: { def: place(3), use: place(5) }, number: 19, ctx: [], ...fields });

test("readers: an F* issue reads only in F*'s own shape, so a line shaped any other way is unread, never taken as no issue", () => {
  assert.deepEqual(readFStarOutput(issue({})).records, [{ kind: "issue", issue: { level: "Error", number: 19, text: "Assertion failed", file: "M.fst", line: 5 } }]);
  assert.deepEqual(readFStarOutput(issue({ range: null, number: null, level: "Info" })).records, [{ kind: "issue", issue: { level: "Info", number: undefined, text: "Assertion failed", file: undefined, line: 0 } }]);
  const bad = [
    "{not json",
    issue({ level: "Fatal" }),
    issue({ number: 1.5 }),
    issue({ msg: "Assertion failed" }),
    issue({ range: { use: place(5) } }),
    issue({ range: { def: place(3), use: { file_name: "M.fst", start_pos: { line: 1 } } } }),
    issue({ extra: true }),
    JSON.stringify({ msg: ["x"], level: "Error", range: null, number: 1 }),
    "  {\"msg\":[]}",
    "Fatal error: exception Stack_overflow",
    "Verified module:",
    "Verified module: M (12 milliseconds)",
    "2 error was reported (see above)",
    "1 errors were reported (see above)",
    "0 errors were reported (see above)",
    "02 errors were reported (see above)",
    "1234567890123456 errors were reported (see above)",
  ];
  for (const line of bad) assert.deepEqual(readFStarOutput(`${line}\nVerified module: M\n`), { records: [{ kind: "verified", module: "M", iface: false }], unread: [line] }, line);
});

test("readers: F*'s own lines read as what it verified and how many errors it reported, a Windows line end included", () => {
  assert.deepEqual(readFStarOutput("Verified i'face (or impl+i'face): Func_pay\r\nVerified module: Func_pay\r\n3 errors were reported (see above)\r\n\r\n").records, [
    { kind: "verified", module: "Func_pay", iface: true },
    { kind: "verified", module: "Func_pay", iface: false },
    { kind: "errors", count: 3 },
  ]);
});
