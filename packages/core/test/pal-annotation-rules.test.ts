import assert from "node:assert/strict";
import { test } from "node:test";

import {
  anchorNameAt, isAnchorName, palAnnotationAt, palValue, strippedFrom, strippedPlan, type PlainToken,
} from "../src/backends/pulse-c/pal-annotation-rules.ts";

// src/backends/pulse-c/pal-annotation-rules.ts proves its loops equal to its specifications, on text read as Unicode
// characters. These tests check what the proof can't: the same on JavaScript's UTF-16 text, where an astral character
// is two units and a lone surrogate is one, and that the loops don't grow the stack on 200,000 tokens.

const word = (text: string): PlainToken => ({ text, kind: "identifier" });
const literal = (value: string): PlainToken => ({ text: JSON.stringify(value), kind: "string" });
/** Each string literal's value at its index, "" at every other token's, as the caller reads them. */
const valuesOf = (tokens: readonly PlainToken[]) => tokens.map(token => token.kind === "string" ? JSON.parse(token.text) as string : "");

test("the PAL annotation rules give what their contracts say on strings and names outside ASCII, astral characters and lone surrogates included", () => {
  const strings = ["pal-\u{1F600}", "\u{1F600}pal-", "pa\uD800l-", "pal\uDC00-", "pal-\uD800", "\uDBFF\uDFFFpal-assert", "pal-assert\u{1F600}", "p\u0430l-"];
  for (const value of strings) {
    for (const tokens of [[word("annotate"), word("("), literal(value), word(")")], [word("__annotate__"), word("("), literal("pa"), literal(value), word(")")]]) {
      assert.equal(palAnnotationAt(tokens, valuesOf(tokens), 0), palValue(tokens, valuesOf(tokens), 0), JSON.stringify(value));
      const group = [word("__attribute__"), word("("), word("("), ...tokens, word(")"), word(")"), word("x")];
      assert.deepEqual(strippedPlan(group, valuesOf(group)), strippedFrom(group, valuesOf(group), 0), JSON.stringify(value));
    }
  }
  const names = ["__pal_\u{1F600}_anchor_1", "__pal_x_anchor_\u{1F600}", "__pal_x\uD800_anchor_1", "__pal_x_anchor_1\uDC00", "\u{1F600}__pal_x_anchor_1", "__pal_\u00e9_anchor_1", "__pal_x_anchor_\u0661"];
  for (const name of names) {
    assert.equal(anchorNameAt(name), isAnchorName(name), JSON.stringify(name));
    const tokens = [word("["), word("["), word("clang"), word("::"), word("annotate"), word("("), literal("pal-type"), word(")"), word("]"), word("]"), word("void"), word(name), word("("), word("void"), word(")"), word("{"), word("}")];
    assert.deepEqual(strippedPlan(tokens, valuesOf(tokens)), strippedFrom(tokens, valuesOf(tokens), 0), JSON.stringify(name));
  }
});

test("the PAL annotation rules scan 200,000 tokens and a 200,000-character name without growing the stack", () => {
  const long = 200_000;
  const unclosed = [word("__attribute__"), word("("), word("("), word("annotate"), word("(")].concat(Array.from({ length: long }, () => literal("pal-x")), Array.from({ length: long }, () => word("(")));
  assert.equal(strippedPlan(unclosed, valuesOf(unclosed)).length, unclosed.length);
  assert.equal(palAnnotationAt(unclosed, valuesOf(unclosed), 3), "pal-x".repeat(long));
  const anchored = [word("["), word("["), word("clang"), word("::"), word("annotate"), word("("), literal("pal-type"), word(")"), word("]"), word("]"), word("void"), word(`__pal_${"x".repeat(long)}_anchor_${"1".repeat(long)}`), word("("), word("void"), word(")"), word("{"), word("}"), word("int")];
  assert.deepEqual(strippedPlan(anchored, valuesOf(anchored)), [17]);
  const attributes = Array.from({ length: long / 10 }, () => [word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(")"), word(")"), word("x")]).flat();
  assert.deepEqual(strippedPlan(attributes, valuesOf(attributes)), Array.from({ length: long / 10 }, (_, k) => k * 10 + 9));
});
