import assert from "node:assert/strict";
import { test } from "node:test";

import { endRecordAt, entrySpans, exact, hexNumber, hexOf, u16, u32, u64, zip64End } from "../src/zip-read-rules.ts";

// The proofs of zip-read-rules.ts read every number as a whole number, with no bound. zip-read.mjs gives the rules
// bytes as a Buffer holds them, the integers 0 to 255, and offsets and sizes in the file, which Node gives below 2^53.
// A 64-bit field is taken only when `exact` says it is below 2^53, and the rules compare a sum of such numbers only
// with another one, which Node decides as the proof does even when the sum itself passes 2^53. These tests check the
// field readers against Buffer's own, and each rule's answer in Node against its clause computed on BigInt, at 2^53's
// edge.

/** A seeded stream of numbers in [0, 1), so a failure names inputs a rerun finds again. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const top = 2 ** 53 - 1;

test("the field readers read what Buffer reads, 0 past the bytes, and a 64-bit field only below 2^53 as exact", () => {
  const next = seeded(82);
  const edges = [0x00, 0x01, 0x7f, 0x80, 0xfe, 0xff];
  for (let round = 0; round < 3000; round++) {
    const length = Math.floor(next() * 14);
    const buffer = Buffer.from(Array.from({ length }, () => (next() < 0.5 ? edges[Math.floor(next() * edges.length)]! : Math.floor(next() * 256))));
    const bytes = [...buffer];
    for (let i = 0; i <= length + 1; i++) {
      assert.equal(u16(bytes, i), i + 2 <= length ? buffer.readUInt16LE(i) : 0, `u16 ${buffer.toString("hex")} at ${i}`);
      assert.equal(u32(bytes, i), i + 4 <= length ? buffer.readUInt32LE(i) : 0, `u32 ${buffer.toString("hex")} at ${i}`);
      if (i + 8 > length) continue;
      const wide = buffer.readBigUInt64LE(i);
      assert.equal(exact(bytes, i), wide < 2n ** 53n, `exact ${buffer.toString("hex")} at ${i}`);
      if (exact(bytes, i)) assert.equal(BigInt(u64(bytes, i)), wide, `u64 ${buffer.toString("hex")} at ${i}`);
    }
  }
  const highest = Buffer.alloc(8);
  highest.writeBigUInt64LE(2n ** 53n - 1n);
  assert.ok(exact([...highest], 0));
  assert.equal(u64([...highest], 0), top);
  highest.writeBigUInt64LE(2n ** 53n);
  assert.ok(!exact([...highest], 0));
});

const le = (value: bigint, width: number) => {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64LE(value);
  return [...buffer.subarray(0, width)];
};

const near = [0, 1, 46, 2 ** 32 - 1, 2 ** 32, 2 ** 52, top - 2 ** 32, top - 100, top - 1, top];

test("the end record's directory ends where it starts, in Node as on BigInt, with the tail near 2^53", () => {
  for (const tailStart of near) {
    for (const start of [0, 1, 2 ** 31, 2 ** 32 - 2]) {
      for (const size of [0, 1, 2 ** 31, 2 ** 32 - 2]) {
        const tail = [80, 75, 5, 6, 0, 0, 0, 0, 1, 0, 1, 0, ...le(BigInt(size), 4), ...le(BigInt(start), 4), 0, 0];
        const place = endRecordAt(tail, 0, tailStart);
        assert.equal(place.ok, BigInt(start) + BigInt(size) === BigInt(tailStart), `start ${start}, size ${size}, tail at ${tailStart}`);
      }
    }
  }
});

test("a ZIP64 end record is read in Node as its clause reads it on BigInt, its values and offsets near 2^53", () => {
  for (const recordAt of near) {
    for (const start of near) {
      for (const size of near) {
        for (const recordSize of [44, 45]) {
          const locatorAt = recordAt + 12 + recordSize;
          if (locatorAt > top) continue;
          const record = [80, 75, 6, 6, ...le(BigInt(recordSize), 8), 45, 3, 45, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...le(2n, 8), ...le(2n, 8), ...le(BigInt(size), 8), ...le(BigInt(start), 8)];
          const place = zip64End(record, recordAt, locatorAt, 65535, 4294967295, 4294967295);
          const clause = BigInt(recordAt) + 12n + BigInt(recordSize) === BigInt(locatorAt) && BigInt(start) + BigInt(size) === BigInt(recordAt);
          assert.equal(place.ok, clause, `record at ${recordAt}, start ${start}, size ${size}`);
          if (place.ok) assert.deepEqual([place.count, place.start, place.size], [2, start, size]);
        }
      }
    }
  }
});

test("entries' bytes are placed in Node as their clause places them on BigInt, offsets and sizes near 2^53", () => {
  // Two entries, each a 30-byte local header with a 1-byte name and no extra field, then its data.
  const header = [80, 75, 3, 4, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
  const headers = [...header, ...header];
  for (const first of near) {
    for (const second of near) {
      for (const size of near) {
        for (const directoryStart of [top - 1, top]) {
          const spans = entrySpans([first, second], [size, size], headers, directoryStart);
          const [a, b, s, end] = [BigInt(first), BigInt(second), BigInt(size), BigInt(directoryStart)];
          const clause = a + 31n + s <= end && b + 31n + s <= end && a + 31n + s <= b;
          assert.equal(spans.ok, clause, `entries at ${first} and ${second}, ${size} bytes each, directory at ${directoryStart}`);
          if (spans.ok) assert.deepEqual(spans.data, [first + 31, second + 31]);
        }
      }
    }
  }
});

test("the examples' hex reads every byte, and each number up to 2^53, as Node reads the same hex", () => {
  const every = Buffer.from(Array.from({ length: 256 }, (_, byte) => byte));
  assert.deepEqual(hexOf(every.toString("hex")), [...every]);
  for (const value of [0, 1, 9, 10, 15, 16, 255, 256, 65535, 4294967295, top]) assert.equal(hexNumber(value.toString(16)), value, value.toString(16));
});

