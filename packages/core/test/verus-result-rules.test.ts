import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { describeResults, jsonObjects } from "../src/backends/verus/tools.ts";
import {
  bracketDepth,
  bracketsFrom,
  describeReports,
  functionLine,
  functionResults,
  innerAttributeLines,
  jsonLines,
  jsonLinesFrom,
  jsonObjectTexts,
  movedLinesFrom,
  objectTextsFrom,
  reportLinesFrom,
  type FunctionEntry,
  type ReportSummary,
} from "../src/backends/verus/verus-result-rules.ts";

// The proofs of verus-result-rules.ts read a text as Unicode characters, and Node reads it as UTF-16 code units. Each
// rule tests a text only against ASCII characters, cuts it only at an ASCII character and returns no position in it, so
// the two readings agree on every well-formed text, astral characters included. Lean has no character for a lone
// surrogate, so these tests run each contract as Node reads it, restated in JavaScript, on texts with astral characters,
// lone surrogates and surrogates out of order. The last tests go through the callers' unproved parts, JSON.parse, the
// report's header and order, and the line split and trim, against the code the rules replaced.

/** A fixed-seed generator, so a failure names an input that comes back on every run. */
function generator(seed: number) {
  let state = seed;
  const next = (n: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % n;
  };
  const text = (pieces: readonly string[], most: number) => {
    let out = "";
    for (let k = next(most + 1); k > 0; k--) out += pieces[next(pieces.length)]!;
    return out;
  };
  return { next, pick: <T,>(items: readonly T[]) => items[next(items.length)]!, text };
}

const unicode = ["\u{1F600}", "\uD83D", "\uDE00", "\uDE00\uD83D", "é", "e\u0301", "\u2028", "\uFEFF"];
const nothing = "Verus printed no verification results: either it didn't run (cargo found the crate fresh), the package sets no `verify = true` under [package.metadata.verus], or the run failed before verifying. Read the output below.";

test("each reader keeps its contract in Node on astral characters and lone surrogates: the loop answers as the reading it is proved equal to", () => {
  const { next, pick, text } = generator(7);
  const json = ["{", "}", "\"", "\\", "a", ":", "\n", "{\"x\":1}", "\"}\"", ...unicode];
  const output = ["{", "a", "\n", "\r", " {", "x{", ...unicode];
  const brackets = ["[", "]", "(", "a", "#![", ...unicode];
  const lines = ["", "//! doc", "// plain", "/// outer", "/*! open", "close */", "#![allow(", "x)]", "#![[", "]]", "fn f() {}", "//! \uD83D", "#![doc = \"\uDE00\"]", "#![x(\u{1F600}", "\u{1F600})]", "/*! \uDE00 */"];
  for (let n = 0; n < 1500; n++) {
    const t = text(json, 20);
    assert.deepEqual(jsonObjectTexts(t), objectTextsFrom(t, 0, 0, false, 0, []), JSON.stringify(t));
    const o = text(output, 14);
    assert.deepEqual(jsonLines(o), jsonLinesFrom(o, 0, 0, []), JSON.stringify(o));
    const line = text(brackets, 12);
    for (const depth of [0, 2, -1, 0.5]) assert.equal(bracketDepth(line, depth), bracketsFrom(line, 0, depth), JSON.stringify([line, depth]));
    const file = Array.from({ length: next(8) }, () => pick(lines));
    assert.deepEqual(innerAttributeLines(file), movedLinesFrom(file, 0, 0, 0, []), JSON.stringify(file));
  }
});

test("the function verdicts keep their contracts in Node on names with astral characters and lone surrogates", () => {
  const { next, pick } = generator(11);
  const names = ["f", "g", "", ...unicode];
  for (let n = 0; n < 1500; n++) {
    const entries: FunctionEntry[] = Array.from({ length: next(9) }, () => ({ name: pick(names), success: next(3) > 0 }));
    const results = functionResults(entries);
    assert.ok(entries.every(entry => results.some(result => result.name === entry.name)), JSON.stringify(entries));
    assert.ok(results.every(result => entries.some(entry => entry.name === result.name)), JSON.stringify(entries));
    assert.equal(new Set(results.map(result => result.name)).size, results.length, JSON.stringify(entries));
    for (const result of results) assert.equal(result.verified, entries.every(entry => entry.name !== result.name || entry.success), JSON.stringify(entries));
  }
});

test("the report lines keep their contracts in Node on headers and names with astral characters and lone surrogates", () => {
  const { next, pick } = generator(13);
  const words = ["h", "", ...unicode];
  assert.deepEqual(describeReports([]), [nothing]);
  for (let n = 0; n < 500; n++) {
    const reports: ReportSummary[] = Array.from({ length: 1 + next(3) }, () => ({
      header: pick(words),
      functions: Array.from({ length: next(4) }, () => ({ name: pick(words), verified: next(2) === 0 })),
    }));
    const lines = describeReports(reports);
    assert.deepEqual(lines, reportLinesFrom(reports, 0, []), JSON.stringify(reports));
    assert.equal(lines[0], `result 1: ${reports[0]!.header}`, JSON.stringify(reports));
    for (const result of reports[0]!.functions) assert.equal(functionLine(result), `${result.verified ? "  verified " : "  FAILED   "}${result.name}`);
  }
});

test("the output reader reads a long output with no stack to spare", () => {
  const object = `{"verification-results":{"success":true},"pad":"${"x".repeat(1_000_000)}"}`;
  assert.deepEqual(jsonObjectTexts(`noise${object}noise`), [object]);
  assert.equal(jsonObjectTexts("{".repeat(1_000_000)).length, 0);
  assert.equal(jsonLines(`${"{".repeat(1_000_000)}\n`).length, 1);
  assert.equal(innerAttributeLines(Array.from({ length: 200_000 }, () => "//! doc")).length, 200_000);
});

function previousJsonObjects(text: string): unknown[] {
  const objects: unknown[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (char === "\\") index++;
      else if (char === "\"") inString = false;
    } else if (char === "\"" && depth > 0) inString = true;
    else if (char === "{") {
      if (depth++ === 0) start = index;
    } else if (char === "}" && depth > 0 && --depth === 0) {
      try {
        objects.push(JSON.parse(text.slice(start, index + 1)));
      } catch {
        continue;
      }
    }
  }
  return objects;
}

function previousDescribeResults(stdout: string): string[] {
  type VerusJson = {
    "verification-results"?: Record<string, unknown>;
    "times-ms"?: { smt?: { "smt-run-module-times"?: { "function-breakdown"?: { function?: unknown; success?: unknown }[] }[] } };
  };
  const lines: string[] = [];
  const reports = (previousJsonObjects(stdout) as VerusJson[]).filter(object => typeof object["verification-results"] === "object");
  if (!reports.length) return [nothing];
  for (const [index, report] of reports.entries()) {
    const results = report["verification-results"]!;
    lines.push(`result ${index + 1}: success=${results.success} verified=${results.verified} errors=${results.errors} whole-crate=${results["is-verifying-entire-crate"]} vir-error=${results["encountered-vir-error"]}`);
    const functions = new Map<string, boolean>();
    for (const module of report["times-ms"]?.smt?.["smt-run-module-times"] ?? []) {
      for (const entry of module["function-breakdown"] ?? []) {
        if (typeof entry.function === "string") functions.set(entry.function, (functions.get(entry.function) ?? true) && entry.success === true);
      }
    }
    for (const [name, ok] of [...functions].sort(([left], [right]) => left.localeCompare(right))) lines.push(`  ${ok ? "verified" : "FAILED  "} ${name}`);
  }
  return lines;
}

function previousInnerAttributeLines(source: string): number[] {
  const lines = source.split("\n");
  const moved: number[] = [];
  const take = (from: number, to: number) => {
    for (let index = from; index <= to; index++) moved.push(index);
    return to + 1;
  };
  let at = 0;
  while (at < lines.length) {
    const line = lines[at]!.trim();
    if (line === "" || line.startsWith("//") && !line.startsWith("//!") && !line.startsWith("///")) at++;
    else if (line.startsWith("//!")) at = take(at, at);
    else if (line.startsWith("/*!")) {
      let end = at;
      while (end < lines.length - 1 && !lines[end]!.includes("*/")) end++;
      at = take(at, end);
    } else if (line.startsWith("#![")) {
      let depth = 0;
      let end = at;
      for (; end < lines.length; end++) {
        for (const char of lines[end]!) depth += char === "[" ? 1 : char === "]" ? -1 : 0;
        if (depth <= 0) break;
      }
      at = take(at, Math.min(end, lines.length - 1));
    } else break;
  }
  return moved;
}

test("the report tool reads Verus's output as the code it replaced did, through JSON.parse, the headers and the order by name", () => {
  const { next, pick, text } = generator(17);
  const names = ["a::f", "b::g", "é", "e\u0301", "\u{1F600}", "\uD83D", "Z", "z"];
  const report = () => JSON.stringify({
    "verification-results": { success: next(2) === 0, verified: next(5), errors: next(3), "is-verifying-entire-crate": true, "encountered-vir-error": false },
    "times-ms": { smt: { "smt-run-module-times": Array.from({ length: next(3) }, () => ({ "function-breakdown": Array.from({ length: next(4) }, () => ({ function: pick(names), success: next(4) > 0 })) })) } },
  });
  for (let n = 0; n < 300; n++) {
    const stdout = Array.from({ length: next(4) }, () => pick([report(), text(["{", "}", "\"", "x", "\n", ...unicode], 6), "{\"other\":1}"])).join(pick(["\n", "noise", ""]));
    assert.deepEqual(jsonObjects(stdout), previousJsonObjects(stdout), JSON.stringify(stdout));
    assert.deepEqual(describeResults(stdout), previousDescribeResults(stdout), JSON.stringify(stdout));
  }
});

test("the probe moves the lines the code it replaced moved, each line trimmed as before, Unicode spaces and lone surrogates included", () => {
  const { next, pick } = generator(19);
  const lines = ["", "//! doc", "// plain", "/// outer", "/*! open", "close */", "*/", "#![allow(", "x)]", "#![a]", "  #![b]  ", "fn f() {}", " ", "\t//! tab", "\u00a0//! nbsp", "\uFEFF#![bom]", "\u2028/*! ls", "//! \uD83D", "#![x(\u{1F600}", "\u{1F600})]"];
  for (let n = 0; n < 500; n++) {
    const source = Array.from({ length: next(9) }, () => pick(lines)).join("\n");
    const moved = innerAttributeLines(source.split("\n").map(line => line.trim())).flatMap((move, index) => (move ? [index] : []));
    assert.deepEqual(moved, previousInnerAttributeLines(source), JSON.stringify(source));
  }
});
