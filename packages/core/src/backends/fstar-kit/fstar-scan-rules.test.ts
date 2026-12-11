import { test } from "node:test";
import assert from "node:assert/strict";

import {
  hasHiddenChar,
  isFenceLine,
  isHiddenChar,
  isIndentedLang,
  isSpace,
  lineOf,
  optionNames,
  spotAdmitIsEscape,
  spotFenceLine,
  spotFieldName,
  spotHarmlessOption,
  spotHiddenChar,
  spotIndentedLang,
  spotLineOf,
  spotLineOfNoFeeds,
  spotNearNameIsNoEscape,
  spotNoBreakSpaceHidden,
  spotOptionAtEnd,
  spotOptionNames,
  spotSingleDash,
  spotSolverOverride,
  spotVerticalTabNotHidden,
} from "./fstar-scan-rules.ts";

// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: near_name_is_escape
//@ skip
//@ ensures \result === true
export function refuteNearNameIsNoEscape(): boolean {
  return spotNearNameIsNoEscape();
}

// pdd_refute: option_at_end_dropped
//@ skip
//@ ensures \result.length === 0
export function refuteOptionAtEnd(): string[] {
  return spotOptionAtEnd();
}

// pdd_refute: single_dash_names_option
//@ skip
//@ ensures \result === ["x"]
export function refuteSingleDash(): string[] {
  return spotSingleDash();
}

// pdd_refute: lang_at_line_start_marked
//@ skip
//@ ensures \result === [true, true]
export function refuteIndentedLang(): boolean[] {
  return spotIndentedLang();
}

// pdd_refute: tab_is_hidden
//@ skip
//@ ensures \result === false
export function refuteHiddenChar(): boolean {
  return spotHiddenChar();
}

// pdd_refute: vertical_tab_hidden
//@ skip
//@ ensures \result === true
export function refuteVerticalTabNotHidden(): boolean {
  return spotVerticalTabNotHidden();
}

// pdd_refute: line_feed_on_next_line
//@ skip
//@ ensures \result === [2, 2, 3]
export function refuteLineOf(): number[] {
  return spotLineOf();
}

// pdd_refute: capitalized_name_is_field
//@ skip
//@ ensures \result === [true, true, false, false, false]
export function refuteFieldName(): boolean[] {
  return spotFieldName();
}

test("each spot's proved answer is what node computes", () => {
  assert.equal(spotAdmitIsEscape(), true);
  assert.equal(spotNearNameIsNoEscape(), false);
  assert.deepEqual(spotSolverOverride(), [true, false]);
  assert.deepEqual(spotHarmlessOption(), [true, false]);
  assert.deepEqual(spotOptionNames(), ["x", "a", "b"]);
  assert.deepEqual(spotOptionAtEnd(), ["lax"]);
  assert.deepEqual(spotSingleDash(), []);
  assert.deepEqual(spotIndentedLang(), [true, false]);
  assert.deepEqual(spotFenceLine(), [true, true, false]);
  assert.equal(spotHiddenChar(), true);
  assert.equal(spotNoBreakSpaceHidden(), true);
  assert.equal(spotVerticalTabNotHidden(), false);
  assert.deepEqual(spotLineOf(), [1, 2, 3]);
  assert.equal(spotLineOfNoFeeds(), 1);
  assert.deepEqual(spotFieldName(), [true, false, false, false, false]);
});

// The proofs read text as code points and numbers as whole numbers; node reads UTF-16 code units. These cases run the
// rules on text only node can hold (lone surrogates, astral characters split into halves) and hold each to the code
// before these rules. Their inputs live inside the test callbacks, which lsc doesn't read.

test("on UTF-16 text node can hold and the proofs can't, the option, line and hidden-character rules read as the code before them did", () => {
  const earlierOptions = (text: string) => {
    const names: string[] = [];
    let k = 0;
    while (k < text.length) {
      if (text.slice(k, k + 2) === "--" && /^\w$/.test(text.slice(k + 2, k + 3))) {
        let e = k + 3;
        while (e < text.length && /^\w$/.test(text.slice(e, e + 1))) e = e + 1;
        names.push(text.slice(k + 2, e));
        k = e;
      } else k = k + 1;
    }
    return names;
  };
  const earlierStart = (line: string) => line.length - line.replace(/^\s+/, "").length;
  const pieces = ["-", "--", "a", "z", "A", "Z", "_", "0", "9", " ", "\t", "\u00a0", "\u202e", "#lang-", "```", "\u{1F600}", "\ud800", "\udfff", "é", "\u2028", "\ufeff", "x"];
  let seed = 11;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * 65536);
  };
  for (let n = 0; n < 4000; n++) {
    let text = "";
    const length = next() % 10;
    for (let k = 0; k < length; k++) text += pieces[next() % pieces.length];
    assert.deepEqual(optionNames(text), earlierOptions(text), JSON.stringify(text));
    const start = earlierStart(text);
    assert.equal(isIndentedLang(text), start > 0 && text.slice(start, start + 6) === "#lang-", JSON.stringify(text));
    assert.equal(isFenceLine(text), text.slice(start, start + 3) === "```", JSON.stringify(text));
    assert.equal(hasHiddenChar(text), [...text].some(c => isHiddenChar(c)), JSON.stringify(text));
  }
  for (let code = 0; code < 65536; code++) {
    const c = String.fromCharCode(code);
    assert.equal(isSpace(c), /\s/.test(c), code.toString(16));
    assert.equal(isHiddenChar(c), /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/.test(c), code.toString(16));
  }
});

test("a position's line is one more than the number of line feeds before it, as a count of them gives it", () => {
  let seed = 5;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * 1000);
  };
  for (let n = 0; n < 2000; n++) {
    const feeds: number[] = [];
    let at = 0;
    for (let k = next() % 8; k > 0; k--) {
      at += 1 + (next() % 5);
      feeds.push(at);
    }
    for (let position = 0; position <= at + 2; position++) assert.equal(lineOf(feeds, position), 1 + feeds.filter(feed => feed < position).length, JSON.stringify([feeds, position]));
  }
});
