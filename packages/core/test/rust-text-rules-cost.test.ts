import assert from "node:assert/strict";
import { test } from "node:test";

import { rawStringEnd } from "../src/backends/verus/rust-text-rules.ts";

// How much of the source rawStringEnd reads, counted by a proxy over its code points. This lives outside
// rust-text-rules.test.ts, one of the unit's files, whose accessor check refuses a proxy anywhere in them.

/**
 * `chars` behind a proxy that counts each read of an element, and the count so far. It answers only what rawStringEnd and
 * `slice` read: an element, by a numeric key, `length` and `slice`. Every other key, `constructor` among them, reads as
 * undefined, so `slice` makes a plain array, and no key is read that the LemmaScript backend's program-wide check of
 * element reads would take for `constructor`.
 */
function counted(chars: string[]): { chars: string[]; reads: () => number } {
  let reads = 0;
  const proxy = new Proxy(chars, {
    get(target, key) {
      if (typeof key !== "string") return undefined;
      if (/^(?:0|[1-9][0-9]*)$/.test(key)) {
        reads++;
        return target[Number(key)];
      }
      return key === "length" ? target.length : key === "slice" ? target.slice : undefined;
    },
  });
  return { chars: proxy, reads: () => reads };
}

test("a raw string with a wide delimiter is read in one pass: its #s are read only after a quote", () => {
  // The body is all #s with no quote, so a scan that read the run of #s anywhere but after a quote, even one that stopped
  // at the first code point that isn't one, would read up to 250 of them at each code point of the body: millions.
  const source = counted(Array.from("r" + "#".repeat(250) + "\"" + "#".repeat(20_000) + "\"" + "#".repeat(250) + ";"));
  assert.equal(rawStringEnd(source.chars, 0), 20_503);
  assert.ok(source.reads() < 2 * 20_504, `${source.reads()} reads of 20,504 code points`);
});
