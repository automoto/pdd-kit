import assert from "node:assert/strict";
import { test } from "node:test";

import {
  commentsAbove, commentSyntax, declaresName, endsWithOne, holdsOne, hostedTail, isLastPart, isMarkedAbove, isMissingTest, lastPart,
  startsWithOne,
} from "../src/plans/plan-test-rules.ts";

// The proofs of plan-test-rules.ts read a string as Unicode characters, and Node reads it as UTF-16 code units. The rules
// compare whole strings, prefixes, suffixes and substrings, so the two readings answer the same; Lean has no character
// for an unpaired surrogate, so text that holds one is checked here.

test("node agrees with each rule's contract on characters outside the Basic Multilingual Plane, lone surrogates and long comments", () => {
  // Each contract restated in plain JavaScript over UTF-16 strings, where the proof reads Unicode characters.
  const lastPartOf = (full: string, name: string) => !name.includes(".") && (full === name || full.endsWith(`.${name}`));
  const texts = ["", ".", "..", "a.b", "a..b", "spot_\u{1F600}", "\u{1F600}.spot_a", "\uD83D", "\uDE00.x", "x.\uD83D", "\uD83D.\uDE00",
    "/*\uD83D", "\uDE00*/", "// \u{1F600}", "*)", "-/", "\\*", "#![x]", "@[simp]", "(* \uDE00"];
  const syntax = commentSyntax();
  const marks = [...syntax.opens, ...syntax.closes, ...syntax.lineStarts, "\uD83D", "\u{1F600}", ""];
  for (const full of texts) {
    assert.equal(lastPartOf(full, lastPart(full)), true, JSON.stringify(full));
    assert.equal(lastPart(full), full.split(".").at(-1), JSON.stringify(full));
    for (const name of texts) {
      assert.equal(isLastPart(full, name), lastPartOf(full, name), JSON.stringify([full, name]));
      assert.equal(declaresName([full], name), full === name || lastPartOf(full, name), JSON.stringify([full, name]));
      assert.equal(isMissingTest(true, full, lastPart(full), [name]), !(name === full || lastPartOf(full, name)), JSON.stringify([full, name]));
    }
    for (const mark of marks) {
      assert.equal(startsWithOne(full, [mark]), full.startsWith(mark), JSON.stringify([full, mark]));
      assert.equal(endsWithOne(full, [mark]), full.endsWith(mark), JSON.stringify([full, mark]));
      assert.equal(holdsOne(full, [mark]), full.includes(mark), JSON.stringify([full, mark]));
    }
  }
  for (const line of texts) {
    for (const above of texts) {
      const lines = [above, line, "fn renews() {}"];
      assert.equal(isMarkedAbove(lines, 2, ["\uD83D", "pdd_spot"], syntax), holdsOne(commentsAbove(lines, 2, false, syntax), ["\uD83D", "pdd_spot"]), JSON.stringify(lines));
    }
  }
  assert.equal(hostedTail(["main", "\u{1F600}", "loans.rs"], new Set(["\u{1F600}/loans.rs"])), 1);
  assert.equal(hostedTail(["main", "\uD83D", "loans.rs"], new Set(["loans.rs"])), 2);
  // A comment of a million lines is read in a loop, never by recursion.
  const comment = [...Array.from({ length: 1_000_000 }, () => "// line"), "/// pdd_spot: renews", "fn renews() {}"];
  assert.equal(isMarkedAbove(comment, comment.length - 1, ["pdd_spot"], syntax), true);
});
