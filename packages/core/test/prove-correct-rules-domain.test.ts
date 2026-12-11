import assert from "node:assert/strict";
import { test } from "node:test";

import { hasProveCorrect, isNameChar, isSpace } from "../src/backends/lemmascript/prove-correct-rules.ts";
import { seeded } from "./support/seeded.ts";

// lemmascript/prove-correct-rules.ts decides what tools.ts's hasProveCorrect decided with a regular expression. This
// test holds it to that expression, kept whole below, on every code unit where one character decides, and on proof
// texts and names drawn from a fixed seed: names with the characters a regular expression gives a meaning to, $, names
// that start others, astral characters and lone surrogates, and prove_correct inside longer words.

/** Every character a regular expression gives a meaning to, escaped, so `name` matches only itself. */
const literal = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** tools.ts's hasProveCorrect before prove-correct-rules.ts. */
const oldHasProveCorrect = (proof: string, name: string) => new RegExp(`prove_correct\\s+${literal(name)}(?![\\w$])`).test(proof);

/** Every UTF-16 code unit, lone surrogates included. */
const codeUnits = Array.from({ length: 0x10000 }, (_, unit) => String.fromCharCode(unit));

test("isSpace is \\s and isNameChar is [\\w$], on every code unit", () => {
  for (const unit of codeUnits) {
    assert.equal(isSpace(unit), /^\s$/.test(unit), JSON.stringify(unit));
    assert.equal(isNameChar(unit), /^[\w$]$/.test(unit), JSON.stringify(unit));
  }
  assert.equal(isSpace(""), false);
  assert.equal(isNameChar(""), false);
});

test("hasProveCorrect decides as the regular expression did, with every code unit as the space, and after the name", () => {
  for (const unit of codeUnits) {
    for (const proof of [`prove_correct${unit}clamp by`, `prove_correct ${unit}clamp`, `prove_correct clamp${unit}`, `prove_correct clamp${unit}x`, `${unit}prove_correct clamp`]) {
      assert.equal(hasProveCorrect(proof, "clamp"), oldHasProveCorrect(proof, "clamp"), JSON.stringify(proof));
    }
  }
});

test("hasProveCorrect decides as the regular expression did on proof texts and names from a fixed seed", () => {
  const draw = seeded(107);
  const names = ["clamp", "clampy", "c", "Ring.push", "RingXpush", "get$", "get", "a+b", "a+b$", "x*", "(a)", "[a]", "a\\b", "^a", "a|b", "a?", "{a}", "", "é", "😀", "\ud800", "a.b.c", "$"];
  const spaces = [" ", "  ", "\n", "\t", "\u00a0", "\u2028", "\ufeff", "\u3000", "", "\u200b"];
  const pieces = ["prove_correct", "xprove_correct", "prove_correc", " by", "\n", "x", "$", "_", "😀", "\udc00", ".", "--", "y"];
  let stated = 0;
  for (let k = 0; k < 100_000; k++) {
    const name = names[draw(names.length)]!;
    const text = Array.from({ length: 1 + draw(6) }, () => {
      const kind = draw(3);
      if (kind === 0) return `prove_correct${Array.from({ length: draw(3) }, () => spaces[draw(spaces.length)]!).join("")}${names[draw(names.length)]!}`;
      return pieces[draw(pieces.length)]!;
    }).join("");
    const old = oldHasProveCorrect(text, name);
    assert.equal(hasProveCorrect(text, name), old, JSON.stringify({ text, name }));
    if (old) stated++;
  }
  assert.ok(stated > 2_000, `only ${stated} texts state it`);
});
