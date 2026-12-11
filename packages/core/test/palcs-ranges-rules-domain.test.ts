import assert from "node:assert/strict";
import { test } from "node:test";

import { readSourceRanges } from "../src/readers/palcs-ranges.ts";

/**
 * readers/palcs-ranges.ts decided inline which entries of source_range_info.json were constructs before
 * palcs-ranges-rules.ts decided it. These tests run that reader as it was beside today's, on Node's values, and expect the
 * same records and the same unread lines every time: the value domain at its edges (0, -1, -0, the largest safe integer,
 * the first unsafe one, a fraction, text where a number belongs), and entries of every other shape.
 */

/** readers/palcs-ranges.ts's readSourceRanges as it was, with its inline decisions. */
function readSourceRangesAsItWas(text: string): { records: { module: string; construct: string; file: string; line: number; character: number }[]; unread: string[] } {
  const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
  const hasExactly = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
  const isPosition = (value: unknown): value is { line: number; character: number } =>
    isObject(value) && hasExactly(value, ["line", "character"]) && Number.isSafeInteger(value.line) && Number.isSafeInteger(value.character) && (value.line as number) >= 0 && (value.character as number) >= 0;
  const constructOf = (entry: unknown) => {
    if (!isObject(entry) || !hasExactly(entry, ["module", "file", "construct", "source"])) return undefined;
    const { module, file, construct, source } = entry;
    if (typeof module !== "string" || typeof file !== "string" || typeof construct !== "string" || !isObject(source) || !hasExactly(source, ["file", "range"])) return undefined;
    const { range } = source;
    if (typeof source.file !== "string" || !isObject(range) || !hasExactly(range, ["start", "end"]) || !isPosition(range.start) || !isPosition(range.end)) return undefined;
    return { module, construct, file: source.file, line: range.start.line, character: range.start.character };
  };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { records: [], unread: [`source_range_info.json isn't JSON: ${error instanceof Error ? error.message : String(error)}`] };
  }
  if (!Array.isArray(value)) return { records: [], unread: ["source_range_info.json isn't a list of constructs"] };
  const records: { module: string; construct: string; file: string; line: number; character: number }[] = [];
  const unread: string[] = [];
  value.forEach((entry, at) => {
    const read = constructOf(entry);
    if (read === undefined) unread.push(`source_range_info.json's entry ${at} isn't a construct and its C# span: ${JSON.stringify(entry).slice(0, 200)}`);
    else records.push(read);
  });
  return { records, unread };
}

/** A small seeded generator, so a failure names the case that fails. */
function generator(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The numbers a position's line or character can be written as: the domain's edges, and a few ordinary ones. */
const numbers = ["0", "-1", "-0", "1", "7", "4095", String(Number.MAX_SAFE_INTEGER), "9007199254740992", "1.5", "-2", "1e3", "\"3\"", "null"];
const texts = ["\"M\"", "\"\"", "\"Pay\"", "\"é😀\"", "\"\\u0000\"", "3", "null"];

test("the reader reads every entry as it did before its decisions were proved, on 120,000 generated lists", () => {
  const next = generator(89);
  const pick = <T>(from: readonly T[]) => from[Math.floor(next() * from.length)]!;
  for (let run = 0; run < 120_000; run++) {
    const entries: string[] = [];
    const count = Math.floor(next() * 5);
    for (let k = 0; k < count; k++) {
      const position = () => {
        if (next() < 0.05) return pick(["[]", "{}", "3", "{\"line\":0}", "{\"line\":0,\"character\":0,\"x\":1}"]);
        return `{"line":${next() < 0.6 ? pick(["0", "1", "7"]) : pick(numbers)},"character":${next() < 0.6 ? pick(["0", "2"]) : pick(numbers)}}`;
      };
      const range = next() < 0.05 ? pick(["[]", "{}", "{\"start\":{\"line\":0,\"character\":0}}"]) : `{"start":${position()},"end":${position()}}`;
      const source = next() < 0.05 ? pick(["[]", "\"src\"", "{\"file\":\"a.cs\"}"]) : `{"file":${next() < 0.9 ? "\"Pay.cs\"" : pick(texts)},"range":${range}}`;
      const fields = [`"module":${next() < 0.9 ? "\"M\"" : pick(texts)}`, `"file":${next() < 0.9 ? "\"out.fst\"" : pick(texts)}`, `"construct":${next() < 0.9 ? "\"Pay\"" : pick(texts)}`, `"source":${source}`];
      if (next() < 0.05) fields.pop();
      if (next() < 0.05) fields.push("\"extra\":1");
      entries.push(next() < 0.03 ? pick(["null", "[]", "\"entry\"", "7"]) : `{${fields.join(",")}}`);
    }
    const text = next() < 0.02 ? pick(["{}", "\"x\"", "[", "", "null"]) : `[${entries.join(",")}]`;
    assert.deepEqual(readSourceRanges(text), readSourceRangesAsItWas(text), text);
  }
});

test("a position at line 0 and character 0, or at the largest safe integer, is read; one at -1, a fraction or an unsafe integer is not", () => {
  const entry = (line: string, character: string) => `{"module":"M","file":"out.fst","construct":"Pay","source":{"file":"Pay.cs","range":{"start":{"line":${line},"character":${character}},"end":{"line":${line},"character":${character}}}}}`;
  for (const [line, character, read] of [["0", "0", true], [String(Number.MAX_SAFE_INTEGER), "0", true], ["-0", "0", true], ["-1", "0", false], ["0", "-1", false], ["1.5", "0", false], ["9007199254740992", "0", false]] as const) {
    const result = readSourceRanges(`[${entry(line, character)}]`);
    assert.deepEqual([result.records.length, result.unread.length], read ? [1, 0] : [0, 1], `${line} ${character}`);
  }
});
