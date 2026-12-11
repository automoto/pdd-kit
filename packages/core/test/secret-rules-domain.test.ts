import assert from "node:assert/strict";
import { test } from "node:test";

import { redactSecrets } from "../src/secret.mjs";

/**
 * The domain of secret-rules.ts's masking: any text and any credential JavaScript can hold, read as UTF-16 code units
 * (0 to 65535), lone surrogates and characters outside the BMP among them, and any mask, the empty one too. This
 * restates the masking rule over plain strings, as `indexOf` finds each occurrence, and checks redactSecrets against
 * it at the domain's edges and on seeded random texts drawn from units that meet there.
 */
function reference(text: string, values: string[], mask: string): string {
  const spans: [number, number][] = [];
  for (const value of values) {
    for (const form of new Set([value, encoded(value)])) {
      if (!form) continue;
      for (let at = text.indexOf(form); at !== -1; at = text.indexOf(form, at + 1)) spans.push([at, at + form.length]);
    }
  }
  let out = "";
  let at = 0;
  let run: [number, number] | undefined;
  for (const [start, end] of spans.sort((a, b) => a[0] - b[0])) {
    if (run && start <= run[1]) {
      run[1] = Math.max(run[1], end);
      continue;
    }
    if (run) out += `${text.slice(at, run[0])}${mask}`, at = run[1];
    run = [start, end];
  }
  if (run) out += `${text.slice(at, run[0])}${mask}`, at = run[1];
  return out + text.slice(at);
}

const edges: [text: string, values: string[], mask: string][] = [
  ["", ["x"], "***"],
  ["x", ["x"], "***"],
  ["aaa", ["aa"], "***"],
  ["abab", ["ab"], "***"],
  ["xaby", ["ab", "by"], "*"],
  ["***", ["*"], "***"],
  ["a\ud800b\ud800", ["\ud800"], "#"],
  ["😀x😀", ["😀"], "-"],
  ["\uffff\u0000\uffff", ["\u0000"], ""],
  ["ab", ["abc"], "***"],
  ["head" + "z".repeat(70_000) + "tail", ["tail", "head"], "[R]"],
];

test("redactSecrets masks each run of a credential's occurrences once, at the edges of the text and units it reads", () => {
  for (const [text, values, mask] of edges) assert.equal(redactSecrets(text, { also: values, mask }), reference(text, values, mask), JSON.stringify([text.slice(0, 20), values, mask]));
});

test("redactSecrets masks as the rule says on seeded random texts of units that meet at the edges", () => {
  const units = ["a", "b", "*", "%", "0", "\ud800", "\udc00", "😀", "\u0000", "\uffff"];
  let seed = 7;
  const next = (n: number) => (seed = (seed * 1103515245 + 12345) >>> 0) % n;
  const word = (length: number) => Array.from({ length }, () => units[next(units.length)]!).join("");
  for (let n = 0; n < 2000; n++) {
    const text = word(next(12));
    const values = Array.from({ length: 1 + next(3) }, () => word(1 + next(3)));
    const mask = ["***", "", "#"][next(3)]!;
    assert.equal(redactSecrets(text, { also: values, mask }), reference(text, values, mask), JSON.stringify([text, values, mask]));
  }
});

/** `value` URL-encoded, as redactSecrets also looks for it; undefined for a value encodeURIComponent refuses. */
function encoded(value: string): string | undefined {
  try {
    return encodeURIComponent(value);
  } catch {
    return undefined;
  }
}
