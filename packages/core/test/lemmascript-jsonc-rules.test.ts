import { test } from "node:test";
import assert from "node:assert/strict";

import { closesAfter, closesAfterSpace, commaRule, commentRule, withoutComments, withoutTrailingCommas } from "../src/backends/lemmascript/jsonc-rules.ts";
import { seeded } from "./support/seeded.ts";

// Each tsconfig rule's contract, read as JavaScript, holds on JavaScript's own strings: UTF-16 code units, characters
// outside the BMP and lone surrogates included. The proofs read strings as Unicode characters, which can't hold a lone
// surrogate, so these inputs are checked here rather than proved.

/**
 * `count` words of up to `longest` pieces each, from a fixed seed, so a failure names an input that comes back on the
 * next run.
 */
function words(seed: number, pieces: readonly string[], count: number, longest: number): string[] {
  const next = seeded(seed);
  const out: string[] = [];
  for (let n = 0; n < count; n++) {
    let word = "";
    const length = next(longest + 1);
    for (let k = 0; k < length; k++) word += pieces[next(pieces.length)];
    out.push(word);
  }
  return out;
}

const edges = ["\u{1F600}", "\uD800", "\uDFFF", "\uDFFF\uD800", "e\u0301", "\u00a0", "\u2028", "\ufeff"];

test("the comment, trailing comma and closing rules keep their contracts on texts with strings, escapes, comments, astral characters and lone surrogates", () => {
  const texts = words(17, ["\"", "\\", "/", "*", "//", "/*", "*/", "\n", "\r", "\t", " ", ",", "}", "]", "{", "[", "a", "1", ...edges], 3000, 14);
  let refused = 0;
  for (const text of [...texts, "", "\"", "\\", "/", "/*", "*/", "//", "/*/", "\"\\", ",", ",}", ", ]"]) {
    const label = JSON.stringify(text);
    const stripped = withoutComments(text);
    const rule = commentRule(text, 0, 0);
    assert.equal(stripped.ok, rule.ok, label);
    assert.equal(stripped.text, rule.text, label);
    if (!stripped.ok) refused++;
    assert.equal(withoutTrailingCommas(text), commaRule(text, 0, 0), label);
    for (let at = 0; at <= text.length + 1; at++) assert.equal(closesAfter(text, at), closesAfterSpace(text, at), label);
  }
  assert.ok(refused > 50, `the inputs leave ${refused} block comments open`);
});
