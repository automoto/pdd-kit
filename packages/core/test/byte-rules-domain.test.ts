import assert from "node:assert/strict";
import { test } from "node:test";

import { blankBytes, textOfBytes, type ByteOffset } from "../src/tools/ast-grep.ts";
import { blankedBytes, byteSpan, byteWindow, compareBytes } from "../src/tools/byte-rules.ts";

// The proofs of byte-rules.ts read every number and bigint as an integer. byteWindow, byteSpan and compareBytes take
// bigints, which Node reads exactly as Lean does, ±2 ** 60 and 2 ** 53 + 1 included. blankedBytes takes numbers, which
// ast-grep.ts only ever gives it as a buffer's bytes, the integers 0 to 255. These tests run each contract, restated in
// JavaScript, in Node on such values; check that the window textOfBytes reads is the one `Buffer.subarray` took from the
// same offsets before byteWindow; and check that each span blankBytes blanks holds exactly the bytes the loop it
// replaced did: those of the range inside the buffer, with an offset as `Number` read it. blankBytes keeps the text's
// byte count only when each range starts and ends between characters, as the native search's matches do.

const implies = (premise: boolean, conclusion: boolean) => !premise || conclusion;
const huge = 2n ** 60n;
const offsets = [0n, 1n, 2n, 3n, 5n, 9n, 10n, 11n, 12n, 255n, -1n, -2n, -5n, -10n, -11n, -255n, huge, -huge, 2n ** 53n + 1n];

/** byteWindow's contract, clause by clause, as its //@ ensures state it, after the bounds byteWindow_inside_buffer proves. */
function windowClauses(length: bigint, start: bigint, end: bigint, from: bigint, to: bigint): boolean[] {
  return [
    0n <= from && from <= to && to <= length,
    implies(0n <= start && start <= length, from === start),
    implies(start > length, from === length),
    implies(start < 0n && length + start >= 0n, from === length + start),
    implies(start < 0n && length + start < 0n, from === 0n),
    implies(0n <= end && end <= length && end >= from, to === end),
    implies(end > length, to === length),
    implies(end < 0n && length + end >= from, to === length + end),
    implies(0n <= end && end < from, to === from),
    implies(end < 0n && length + end < from, to === from),
  ];
}

test("byteWindow keeps its contract and takes the bytes Buffer.subarray took from the same offsets", () => {
  for (const length of [0, 1, 5, 10, 255]) {
    const buffer = Buffer.from(Array.from({ length }, (_, at) => at));
    for (const start of offsets) {
      for (const end of offsets) {
        const { from, to } = byteWindow(BigInt(length), start, end);
        const inputs = `length ${length}, start ${start}, end ${end}`;
        windowClauses(BigInt(length), start, end, from, to).forEach((holds, clause) => assert.ok(holds, `clause ${clause + 1}: ${inputs}`));
        assert.deepEqual([...buffer.subarray(Number(from), Number(to))], [...buffer.subarray(Number(start), Number(end))], inputs);
      }
    }
  }
});

test("compareBytes keeps its contract in Node on bigint offsets, past 2 ** 53 included", () => {
  for (const a of offsets) {
    for (const b of offsets) {
      const order = compareBytes(a, b);
      assert.ok(implies(a < b, order === -1) && implies(a === b, order === 0) && implies(a > b, order === 1), `${a} ${b}`);
    }
  }
  assert.equal(compareBytes(2n ** 53n + 1n, 2n ** 53n), 1);
});

/** byteSpan's contract, clause by clause, as its //@ ensures state it, after the bounds byteSpan_keeps_range proves. */
function spanClauses(length: bigint, start: bigint, end: bigint, from: bigint, to: bigint): boolean[] {
  return [
    0n <= from && from <= to && to <= length,
    implies(0n <= start && start <= length, from === start),
    implies(start < 0n, from === 0n),
    implies(start > length, from === length),
    implies(0n <= end && end <= length && end >= from, to === end),
    implies(end > length, to === length),
    implies(end < from, to === from),
  ];
}

test("byteSpan keeps its contract, and holds exactly the bytes the replaced loop blanked: the range's, inside the buffer", () => {
  for (const length of [0, 1, 5, 10, 255]) {
    for (const start of offsets) {
      for (const end of offsets) {
        const { from, to } = byteSpan(BigInt(length), start, end);
        const inputs = `length ${length}, start ${start}, end ${end}`;
        spanClauses(BigInt(length), start, end, from, to).forEach((holds, clause) => assert.ok(holds, `clause ${clause + 1}: ${inputs}`));
        // The loop went from Number(start) up to Number(end), and changed only the bytes it met inside the buffer.
        const loop = Array.from({ length }, (_, at) => at).filter(at => Number(start) <= at && at < Number(end));
        const span = Array.from({ length: Number(to - from) }, (_, at) => Number(from) + at);
        assert.deepEqual(span, loop, inputs);
      }
    }
  }
});

test("blankedBytes keeps its contract in Node on every byte value", () => {
  const bytes = Array.from({ length: 256 }, (_, at) => at);
  const blanked = blankedBytes(bytes);
  assert.equal(blanked.length, bytes.length);
  bytes.forEach((byte, at) => assert.equal(blanked[at], byte === 10 || byte === 13 ? byte : 32, `byte ${byte}`));
  assert.deepEqual(bytes, Array.from({ length: 256 }, (_, at) => at));
});

const offset = (count: number) => BigInt(count) as ByteOffset;

test("textOfBytes reads a string's or a byte view's UTF-8 bytes, from a start up to an end or the last byte", () => {
  assert.equal(textOfBytes("héllo", offset(1), offset(3)), "é");
  assert.equal(textOfBytes("héllo", offset(3)), "llo");
  assert.equal(textOfBytes("héllo", offset(3), offset(200)), "llo");
  const file = new Uint8Array([...Buffer.from("xx𝔘yy", "utf8")]).subarray(2);
  assert.equal(textOfBytes(file, offset(0), offset(4)), "𝔘");
  assert.equal(textOfBytes(file, offset(4)), "yy");
});

test("blankBytes keeps every byte's offset and every line break of the text", () => {
  const text = "é/* ü\r\n𝔘 */x";
  const blanked = blankBytes(text, [[offset(2), offset(16)]]);
  assert.equal(Buffer.byteLength(blanked, "utf8"), Buffer.byteLength(text, "utf8"));
  assert.equal(blanked, "é     \r\n       x");
  assert.equal(textOfBytes(blanked, offset(16)), "x");
});

test("blankBytes blanks a range longer than 1 MiB in pieces, keeping its line breaks and the bytes after it", () => {
  const inside = "x".repeat(2 ** 20);
  const text = `/*${inside}\r\n*/b`;
  const blanked = blankBytes(text, [[offset(0), offset(2 ** 20 + 6)]]);
  assert.equal(blanked, `${" ".repeat(2 ** 20 + 2)}\r\n  b`);
  assert.equal(blankBytes(text, []), text);
});

test("blankBytes blanks overlapping ranges, and ranges past the text, as the loop it replaced did", () => {
  assert.equal(blankBytes("ab\ncd", [[offset(0), offset(4)], [offset(1), offset(100)]]), "  \n  ");
  assert.equal(blankBytes("abc", [[offset(2), offset(1)], [offset(5), offset(9)]]), "abc");
});

test("blankBytes decodes the bytes left of a character a range splits as U+FFFD, so only whole characters keep offsets", () => {
  assert.equal(blankBytes("éX", [[offset(0), offset(1)]]), " \uFFFDX");
  assert.equal(blankBytes("éX", [[offset(0), offset(2)]]), "  X");
});
