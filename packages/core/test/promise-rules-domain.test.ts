import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { bestIndex, commentCut } from "../src/plans/promise-rules.ts";

// The promise rules as Node runs them, on values the proofs read another way. Node counts a line in UTF-16 code units,
// so an astral character takes two and a lone surrogate is one, and commentCut's offsets count those units; the text
// they cut and the block a line leaves open must still be the ones the regular expressions it replaced gave. Word
// counts are doubles, exact only below 2^53.

/** Every UTF-16 code unit a regular expression's \s takes, the white space promise-comments.ts reads lines with. */
const spaces = Array.from({ length: 0x10000 }, (_, unit) => String.fromCharCode(unit)).filter(character => /\s/.test(character)).join("");

/** A trimmed line's comment text and the block it leaves open, as the regular expressions commentCut replaced read it. */
function cutBefore(trimmed: string, style: number, closer: string): { text: string | undefined; closer: string } {
  if (closer) {
    const close = trimmed.indexOf(closer);
    if (close >= 0) return { text: trimmed.slice(0, close).replace(/^\*\s?/, "").trim(), closer: "" };
    return { text: trimmed.replace(/^\*\s?/, "").trim(), closer };
  }
  if (style === 1) {
    if (/^\/\/@\s*contract\b/.test(trimmed)) return { text: trimmed.replace(/^\/\/@\s*contract\b/, "").trim(), closer: "" };
    if (trimmed.startsWith("//@")) return { text: undefined, closer: "" };
    if (trimmed.startsWith("//")) return { text: trimmed.replace(/^\/\/+!?/, "").trim(), closer: "" };
    if (trimmed.startsWith("/*")) {
      const rest = trimmed.replace(/^\/\*+/, "");
      if (rest.includes("*/")) return { text: rest.slice(0, rest.indexOf("*/")).trim(), closer: "" };
      return { text: rest.trim(), closer: "*/" };
    }
  }
  if (style === 2) {
    if (trimmed.startsWith("\\*")) return { text: trimmed.replace(/^\\\*+/, "").trim(), closer: "" };
    if (trimmed.startsWith("(*")) {
      const rest = trimmed.replace(/^\(\*+/, "");
      if (rest.includes("*)")) return { text: rest.slice(0, rest.indexOf("*)")).trim(), closer: "" };
      return { text: rest.trim(), closer: "*)" };
    }
  }
  return { text: undefined, closer: "" };
}

test("the comment rule cuts the text and leaves open the block the regular expressions did, astral characters and lone surrogates included", () => {
  // Each line opens with a comment mark or none, and goes on with marks, words and white space of every kind.
  const marks = ["", "//", "///", "//!", "//@", "/*", "/**", "(*", "(**", "\\*", "\\**", "*", "*/", "*)", "-/"];
  const pieces = ["/", "//", "@", "!", " contract", "contract", "contracts", "/*", "*/", "*", "(*", "*)", "\\*", "-/", "x", " ", "\u00a0",
    "\u2028", "\ufeff", "😀", "\uD83D", "\uDE00", "é"];
  let seed = 23;
  const next = (below: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * below);
  };
  let compared = 0;
  for (let round = 0; round < 20000; round++) {
    const trimmed = (marks[next(marks.length)]! + Array.from({ length: next(6) }, () => pieces[next(pieces.length)]!).join("")).trim();
    const style = next(3);
    const closer = ["", "*/", "*)", "-/"][next(4)]!;
    const cut = commentCut(trimmed, style, closer, spaces);
    const text = cut.comment ? trimmed.slice(cut.start, cut.end).trim() : undefined;
    assert.deepEqual({ text, closer: cut.closer }, cutBefore(trimmed, style, closer), JSON.stringify({ trimmed, style, closer }));
    compared++;
  }
  assert.equal(compared, 20000);
});

test("an astral character before a block's closer moves the closer's offset by its two code units, and the text stays whole", () => {
  const cut = commentCut("* 😀 */", 1, "*/", spaces);
  assert.deepEqual(cut, { comment: true, start: 1, end: 5, closer: "" });
  assert.equal("* 😀 */".slice(cut.start, cut.end).trim(), "😀");
});

test("shares of words just below 2^26 are compared exactly, and in the order the division they replaced gave", () => {
  // 67108862 of 67108863 against 67108861 of 67108862: the cross products differ by one and stay below 2^53.
  assert.equal(bestIndex([67108861, 67108862], [67108862, 67108863]), 1);
  assert.ok(67108862 / 67108863 > 67108861 / 67108862);
  assert.ok(67108862 * 67108863 < 2 ** 53);
  // Equal shares keep the first candidate, as equal quotients did.
  assert.equal(bestIndex([1, 33554431], [2, 67108862]), 0);
  assert.equal(1 / 2, 33554431 / 67108862);
});
