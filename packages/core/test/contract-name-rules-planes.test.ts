import assert from "node:assert/strict";
import { test } from "node:test";

import { boldTexts, csharpStrings, explained, lemmaScriptClause, palClauses, trimmed, unexplained } from "../src/plans/contract-name-rules.ts";

// Strings with a character outside the Basic Multilingual Plane, or a lone surrogate, are outside the faithful subset
// LemmaScript proves contract-name-rules.ts over, so they are checked here and not in its SPOT file. That file is one of
// the unit's, and lsc reads a `//@` anywhere in it, a string's included.

test("a character outside the plane, or a lone surrogate, is neither whitespace nor a word character, so it cuts nothing", () => {
  assert.equal(trimmed(" \u{1f600}\ud800 "), "\u{1f600}\ud800");
  assert.deepEqual(lemmaScriptClause("//@ ensures\u{1f600} x", "//@ ", ["ensures"]), { read: false, clause: "" });
  assert.deepEqual(lemmaScriptClause("//@ ensures \ud800", "//@ ", ["ensures"]), { read: true, clause: " \ud800" });
  assert.deepEqual(palClauses("\u{1f600}_requires(\udc00)", ["_requires"]), ["\udc00"]);
  assert.deepEqual(csharpStrings("@\"\u{1f600}\" \"\ud800\""), [{ verbatim: true, raw: "\u{1f600}" }, { verbatim: false, raw: "\ud800" }]);
  assert.deepEqual(boldTexts("**\u{1f600}** **\udc00**"), ["\u{1f600}", "\udc00"]);
  assert.equal(explained(["`\u{1f600}f\ud800`"], "f"), true);
  assert.deepEqual(unexplained(["\ud800", "\ud800", "f"], ["`f`"]), [0]);
});
