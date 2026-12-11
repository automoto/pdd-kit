import assert from "node:assert/strict";
import { test } from "node:test";

import { fetchTakesArguments, wrongDigests } from "../src/backends/pinned-download-rules.ts";

// scripts/tools/palcs/fetch.mjs checked its arguments and its download's digests with the code below before those
// rules moved into pinned-download-rules.ts. Each rule is compared with the code it replaced on generated inputs, so
// the script takes the same arguments and keeps the same downloads.

/** A generator of the same values for the same seed (mulberry32), each below `n`. */
function generator(seed: number) {
  let state = seed >>> 0;
  return (n: number) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

/** Hex digits around `length`, now and then with a capital, a letter past f, a space or a newline in them. */
function digits(next: (n: number) => number, length: number): string {
  const size = length - 2 + next(5);
  let text = Array.from({ length: size }, () => "0123456789abcdef"[next(16)]).join("");
  if (size > 0 && next(3) === 0) {
    const at = next(size);
    text = text.slice(0, at) + ["A", "F", "g", " ", "\n", "😀"][next(6)] + text.slice(at + 1);
  }
  return text;
}

test("the argument rule takes the arguments the old check did, on 20,000 generated argument lists", () => {
  const next = generator(20261211);
  const urls = ["https://example.org/a.tar.gz", "https://", "http://example.org/a.tar.gz", "HTTPS://example.org/a", "https:/example.org", " https://example.org", "", "file:///a", "https://😀"];
  for (let run = 0; run < 20_000; run++) {
    const url = next(8) === 0 ? undefined : urls[next(urls.length)];
    const out = [undefined, "", "a.tar.gz", "😀"][next(4)];
    const sha256 = next(8) === 0 ? undefined : digits(next, 64);
    const sha512 = next(3) === 0 ? undefined : next(8) === 0 ? "" : digits(next, 128);
    const old = !(!url?.startsWith("https://") || !out || !/^[0-9a-f]{64}$/.test(sha256 ?? "") || (sha512 !== undefined && !/^[0-9a-f]{128}$/.test(sha512)));
    assert.equal(fetchTakesArguments(url ?? "", out ?? "", sha256 ?? "", sha512 ?? "", sha512 !== undefined), old, JSON.stringify({ url, out, sha256, sha512 }));
  }
});

test("the digest rule names the digests the old filter did, in its order, on 20,000 generated downloads", () => {
  const next = generator(7);
  const pool256 = ["0".repeat(64), "a".repeat(64), "A".repeat(64), ""];
  const pool512 = ["0".repeat(128), "b".repeat(128), "B".repeat(128), ""];
  for (let run = 0; run < 20_000; run++) {
    const found = { sha256: pool256[next(4)]!, sha512: pool512[next(4)]! };
    const sha256 = pool256[next(4)]!;
    const sha512 = next(3) === 0 ? undefined : pool512[next(4)]!;
    const old = ([["sha256", sha256], ["sha512", sha512]] as const).filter(([name, want]) => want !== undefined && found[name] !== want).map(([name]) => name);
    assert.deepEqual(wrongDigests(found.sha256, sha256, found.sha512, sha512 ?? "", sha512 !== undefined), old, JSON.stringify({ found, sha256, sha512 }));
  }
});
