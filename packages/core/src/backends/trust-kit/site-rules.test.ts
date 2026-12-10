import assert from "node:assert/strict";
import { test } from "node:test";

import {
  anchorIndex, commentOnlyLine, isSpace, isTrustedText, quotedEnd, siteOrder, siteStanding, skipSpaces, spaceChars,
  spotAdjacentQuotes, spotBacktickSpansLines, spotBlankLine, spotBlockFromFileStart, spotBlockOverComments, spotCodeLine,
  spotCommentOnlyLine, spotEscapedQuote, spotEvenBackslashes, spotFirstLine, spotLineEnds, spotLiteralAfterStart,
  spotLiteralAtEnd, spotLiteralEnds, spotLiteralPastEnd, spotNoBlock, spotSingleQuoteLiteral, spotTrustedBlockComment,
  spotTrustedLowercase, spotTrustedNoColon, spotTrustedNoReason, spotTrustedNotFirst, spotTrustedReason,
  spotTrustedSpacing, spotTrustedTabs, spotUnclosedLiteral, strayComments, strayInSource,
} from "./site-rules.ts";

// The core's SPOTs, run in Node.
test("spotBlockOverComments", () => assert.equal(spotBlockOverComments(), 2));
test("spotBlockFromFileStart", () => assert.equal(spotBlockFromFileStart(), 1));
test("spotNoBlock", () => assert.equal(spotNoBlock(), 3));
test("spotFirstLine", () => assert.equal(spotFirstLine(), 1));

// pdd_spot: of three anchors, the site sits at the first whose block holds a TRUSTED comment, the second.
//@ ensures \result === 1
export function spotFirstTrustedAnchor(): number {
  return anchorIndex([0, 2, 1]);
}
test("spotFirstTrustedAnchor", () => assert.equal(spotFirstTrustedAnchor(), 1));

// pdd_spot: when no anchor's block holds a TRUSTED comment, the site sits at its first anchor.
//@ ensures \result === 0
export function spotNoTrustedAnchor(): number {
  return anchorIndex([0, 0]);
}
test("spotNoTrustedAnchor", () => assert.equal(spotNoTrustedAnchor(), 0));

// pdd_spot: a site with one anchor sits at it, whatever its block holds.
//@ ensures \result === 0
export function spotOneAnchor(): number {
  return anchorIndex([0]);
}
test("spotOneAnchor", () => assert.equal(spotOneAnchor(), 0));

// pdd_spot: of two anchors whose blocks each hold one TRUSTED comment, the site sits at the first.
//@ ensures \result === 0
export function spotFirstOfTwoTrusted(): number {
  return anchorIndex([1, 1]);
}
test("spotFirstOfTwoTrusted", () => assert.equal(spotFirstOfTwoTrusted(), 0));

// pdd_spot: a block holding one TRUSTED comment is enough: past an anchor whose block holds none, the site sits at the second.
//@ ensures \result === 1
export function spotSecondAnchorOneComment(): number {
  return anchorIndex([0, 1]);
}
test("spotSecondAnchorOneComment", () => assert.equal(spotSecondAnchorOneComment(), 1));

// pdd_spot: a required site comes before an optional one, whatever their lines.
//@ ensures \result === 0 - 1
export function spotRequiredFirst(): number {
  return siteOrder(false, 9, true, 2);
}
test("spotRequiredFirst", () => assert.equal(spotRequiredFirst(), -1));

// pdd_spot: an optional site comes after a required one, whatever their lines.
//@ ensures \result === 1
export function spotOptionalAfterRequired(): number {
  return siteOrder(true, 2, false, 9);
}
test("spotOptionalAfterRequired", () => assert.equal(spotOptionalAfterRequired(), 1));

// pdd_spot: two optional sites take their lines' order.
//@ ensures \result === 0 - 2
export function spotSameKindByLine(): number {
  return siteOrder(true, 3, true, 5);
}
test("spotSameKindByLine", () => assert.equal(spotSameKindByLine(), -2));

// pdd_spot: two sites sharing a block with one TRUSTED comment: the first is justified and the second, required, is MISSING.
//@ ensures \result === true
export function spotOneCommentTwoSites(): boolean {
  return siteStanding(0, false, 1) === "justified" && siteStanding(1, false, 1) === "MISSING";
}
test("spotOneCommentTwoSites", () => assert.equal(spotOneCommentTwoSites(), true));

// pdd_spot: an optional site past the block's TRUSTED comments needs none.
//@ ensures \result === "unclaimed"
export function spotOptionalNeedsNone(): string {
  return siteStanding(1, true, 1);
}
test("spotOptionalNeedsNone", () => assert.equal(spotOptionalNeedsNone(), "unclaimed"));

// pdd_spot: two TRUSTED comments above one site leave one STRAY, and one comment above one or two sites leaves none.
//@ ensures \result === true
export function spotStrays(): boolean {
  return strayComments(1, 2) === 1 && strayComments(2, 1) === 0 && strayComments(1, 1) === 0;
}
test("spotStrays", () => assert.equal(spotStrays(), true));

// pdd_spot: an unclaimed TRUSTED comment is a STRAY in a source the run owns, and not in one it doesn't.
//@ ensures \result === true
export function spotStrayOnlyWhereOwned(): boolean {
  return strayInSource(true, true, false) && !strayInSource(false, true, false);
}
test("spotStrayOnlyWhereOwned", () => assert.equal(spotStrayOnlyWhereOwned(), true));

// pdd_spot: in a source the run owns, a comment that isn't TRUSTED is no STRAY.
//@ ensures \result === false
export function spotUntrustedNotStray(): boolean {
  return strayInSource(true, false, false);
}
test("spotUntrustedNotStray", () => assert.equal(spotUntrustedNotStray(), false));

// pdd_spot: in a source the run owns, a TRUSTED comment a site claimed is no STRAY.
//@ ensures \result === false
export function spotClaimedNotStray(): boolean {
  return strayInSource(true, true, true);
}
test("spotClaimedNotStray", () => assert.equal(spotClaimedNotStray(), false));
test("spotLiteralEnds", () => assert.equal(spotLiteralEnds(), 4));
test("spotUnclosedLiteral", () => assert.equal(spotUnclosedLiteral(), 4));
test("spotEscapedQuote", () => assert.equal(spotEscapedQuote(), 4));
test("spotEvenBackslashes", () => assert.equal(spotEvenBackslashes(), 4));
test("spotAdjacentQuotes", () => assert.equal(spotAdjacentQuotes(), 2));
test("spotLineEnds", () => assert.equal(spotLineEnds(), 3));
test("spotBacktickSpansLines", () => assert.equal(spotBacktickSpansLines(), 3));
test("spotLiteralAtEnd", () => assert.equal(spotLiteralAtEnd(), 1));
test("spotLiteralPastEnd", () => assert.equal(spotLiteralPastEnd(), 0));
test("spotSingleQuoteLiteral", () => assert.equal(spotSingleQuoteLiteral(), 3));
test("spotLiteralAfterStart", () => assert.equal(spotLiteralAfterStart(), 5));

test("the proved spots in the core hold as Node runs them", () => {
  assert.equal(spotTrustedReason(), true);
  assert.equal(spotTrustedSpacing(), true);
  assert.equal(spotTrustedTabs(), true);
  assert.equal(spotTrustedNoReason(), false);
  assert.equal(spotTrustedLowercase(), false);
  assert.equal(spotTrustedBlockComment(), false);
  assert.equal(spotTrustedNoColon(), false);
  assert.equal(spotTrustedNotFirst(), false);
  assert.equal(spotCommentOnlyLine(), true);
  assert.equal(spotBlankLine(), false);
  assert.equal(spotCodeLine(), false);
});

// Each refuted spot claims a wrong answer and must not prove.

// pdd_refute: block_crosses_a_blank_line
//@ skip
//@ ensures \result === 1
export function refuteBlockCrossesBlank(): number {
  return spotNoBlock();
}

// pdd_refute: later_anchor_preferred
//@ skip
//@ ensures \result === 1
export function refuteLaterAnchor(): number {
  return anchorIndex([1, 1]);
}

// pdd_refute: optional_site_before_required
//@ skip
//@ ensures \result < 0
export function refuteOptionalFirst(): number {
  return siteOrder(true, 1, false, 9);
}

// pdd_refute: one_comment_covers_two_sites
//@ skip
//@ ensures \result === "justified"
export function refuteOneCommentTwoSites(): string {
  return siteStanding(1, false, 1);
}

// pdd_refute: extra_comment_not_stray
//@ skip
//@ ensures \result === 0
export function refuteExtraCommentNotStray(): number {
  return strayComments(1, 2);
}

// pdd_refute: stray_in_unowned_source
//@ skip
//@ ensures \result === true
export function refuteStrayUnowned(): boolean {
  return strayInSource(false, true, false);
}

// pdd_refute: literal_runs_past_its_close
//@ skip
//@ ensures \result === 8
export function refuteLiteralPastClose(): number {
  return spotLiteralEnds();
}

// pdd_refute: trusted_without_reason
//@ skip
//@ ensures \result === true
export function refuteTrustedWithoutReason(): boolean {
  return spotTrustedNoReason();
}

// pdd_refute: trusted_word_not_first
//@ skip
//@ ensures \result === true
export function refuteTrustedNotFirst(): boolean {
  return spotTrustedNotFirst();
}

// pdd_refute: blank_line_comment_only
//@ skip
//@ ensures \result === true
export function refuteBlankCommentOnly(): boolean {
  return spotBlankLine();
}

// pdd_refute: escaped_quote_closes
//@ skip
//@ ensures \result === 3
export function refuteEscapedQuoteCloses(): number {
  return spotEscapedQuote();
}

test("isSpace is JavaScript's own white space, as \\s and trim read it, on every UTF-16 code unit and outside the Basic Multilingual Plane", () => {
  for (let unit = 0; unit < 0x10000; unit++) {
    const c = String.fromCharCode(unit);
    assert.equal(isSpace(c), /^\s$/.test(c), `U+${unit.toString(16)}`);
    assert.equal(isSpace(c), c.trim() === "", `U+${unit.toString(16)}`);
  }
  assert.equal(isSpace("\u{1F600}"), false);
  assert.equal(isSpace(""), false);
  // The same 25 code points, in the same order, as site-rules.spec.lean's spaceChars_points reads the Lean translation.
  assert.deepEqual([...spaceChars()].map(c => c.codePointAt(0)), [
    32, 9, 10, 13, 11, 12, 160, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8232, 8233, 8239, 8287, 12288, 65279,
  ]);
});

test("node agrees with the text rules' contracts on lone surrogates and characters outside the Basic Multilingual Plane", () => {
  const space = (text: string, k: number) => isSpace(text.slice(k, k + 1));
  const range = (n: number) => [...Array(n).keys()];
  const pieces = ["", " ", "\u00a0", "x", "/", "//", "TRUSTED:", "\\", "\"", "`", "\n", "\uD800", "\uDC00", "\u{1F600}"];
  const texts = new Set<string>();
  for (const a of pieces) for (const b of pieces) for (const c of pieces) texts.add(a + b + c);
  for (const text of texts) {
    for (const from of range(text.length + 1)) {
      const end = skipSpaces(text, from);
      assert.ok(end >= from && end <= text.length && range(end).every(k => k < from || space(text, k)) && (end === text.length || !space(text, end)), JSON.stringify([text, from]));
    }
    for (const line of pieces) {
      const expected = range(text.length).every(k => space(text, k)) && range(line.length).some(k => !space(line, k));
      assert.equal(commentOnlyLine(text, line), expected, JSON.stringify([text, line]));
    }
    const trusted = range(text.length).some(s => range(s).every(k => space(text, k)) && text.slice(s, s + 2) === "//" && range(text.length + 1).some(w =>
      w >= s + 2 && range(w).every(k => k < s + 2 || space(text, k)) && text.slice(w, w + 8) === "TRUSTED:" && range(text.length).some(r => r >= w + 8 && !space(text, r))));
    assert.equal(isTrustedText(text), trusted, JSON.stringify(text));
    for (const at of range(text.length + 1)) {
      for (const quote of ["\"", "'", "`"]) {
        const end = quotedEnd(text, at, quote);
        const closes = (k: number) => text.slice(k, k + 1) === quote || (quote !== "`" && text.slice(k, k + 1) === "\n");
        const runStart = (k: number) => { let j = k; while (j > at + 1 && text.slice(j - 1, j) === "\\") j--; return j; };
        const even = (k: number) => (k - runStart(k)) % 2 === 0;
        assert.ok(end <= text.length, JSON.stringify([text, at, quote]));
        assert.ok(end === text.length || (end >= at + 2 && closes(end - 1) && even(end - 1)), JSON.stringify([text, at, quote]));
        assert.ok(range(Math.max(end - 1, 0)).every(k => k <= at || !closes(k) || !even(k)), JSON.stringify([text, at, quote]));
      }
    }
  }
});

test("the group rules answer by their contracts on numbers the proof's integers don't include, wherever their requires hold", () => {
  const numbers = [Number.NaN, -0, 0.5, 1.5, -1, Infinity, -Infinity, 2 ** 53 + 2];
  const counts = numbers.filter(n => n >= 0);
  for (const n of numbers) {
    for (const m of numbers) {
      assert.ok(Object.is(siteOrder(true, m, true, n), m - n) && Object.is(siteOrder(false, m, false, n), m - n), String([m, n]));
      assert.ok(siteOrder(false, m, true, n) < 0 && siteOrder(true, m, false, n) > 0, String([m, n]));
    }
  }
  for (const n of counts) for (const m of counts) {
    for (const optional of [false, true]) {
      const standing = siteStanding(m, optional, n);
      assert.ok((standing === "justified") === m < n && (standing === "MISSING") === (m >= n && !optional), String([m, optional, n]));
    }
    const stray = strayComments(m, n);
    assert.ok(stray >= 0 && (n <= m ? stray === 0 : stray + m === n), String([m, n]));
  }
});
