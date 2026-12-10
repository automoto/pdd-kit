import assert from "node:assert/strict";
import { test } from "node:test";

import { ruleNames, spotDangling, spotDanglingBackslash, spotEscapedBlank, spotNoDangling, spotPlainName, spotTwoNames, spotWindowsPathKept, unescapeName } from "./depfile-names.ts";

// The spot functions sit in depfile-names.ts, beside the helpers their contracts name. Each refuted spot below claims a
// wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: windows_backslashes_stripped
//@ skip
//@ ensures \result === "C:UsersRUNNER~1a.c"
export function refuteWindowsBackslashesStripped(): string {
  return spotWindowsPathKept();
}

// pdd_refute: escaped_blank_splits
//@ skip
//@ ensures \result === 3
export function refuteEscapedBlankSplits(): number {
  const names = spotEscapedBlank();
  return names.length;
}

// pdd_refute: final_backslash_kept_in_name
//@ skip
//@ ensures \result === false
export function refuteFinalBackslashKept(): boolean {
  return spotDanglingBackslash();
}

// pdd_refute: dangling_without_backslash
//@ skip
//@ ensures \result === true
export function refuteDanglingWithoutBackslash(): boolean {
  return spotNoDangling();
}

test("spotWindowsPathKept", () => assert.equal(spotWindowsPathKept(), "C:\\Users\\RUNNER~1\\a.c"));
test("spotPlainName", () => assert.equal(spotPlainName(), "inc/b.h"));
test("spotNoDangling", () => assert.equal(spotNoDangling(), false));
test("spotDangling", () => { const read = spotDangling(); assert.deepEqual({ names: read.names, dangling: read.dangling }, { names: ["a.c"], dangling: true }); });
test("spotDanglingBackslash", () => assert.equal(spotDanglingBackslash(), true));
test("spotTwoNames", () => assert.deepEqual(spotTwoNames(), ["a.c", "b.h"]));
test("spotEscapedBlank", () => assert.deepEqual(spotEscapedBlank(), ["my\\ file.h", "x.h"]));

test("a rule's names are the runs between the blanks no backslash escapes, and each reads back with Make's escapes undone", () => {
  const split = (rule: string) => { const read = ruleNames(rule); return { names: read.names, dangling: read.dangling }; };
  assert.deepEqual(split(" a.c pal.h \tinc/b.h"), { names: ["a.c", "pal.h", "inc/b.h"], dangling: false });
  assert.deepEqual(split(" my\\ file.h odd\\#name.h cost$$.h \\\\\\ spaced\\\\x.h"), { names: ["my\\ file.h", "odd\\#name.h", "cost$$.h", "\\\\\\ spaced\\\\x.h"], dangling: false });
  assert.deepEqual(["my\\ file.h", "odd\\#name.h", "cost$$.h", "\\\\\\ spaced\\\\x.h", "odd\\\\", "tab\\\tname.h"].map(unescapeName), ["my file.h", "odd#name.h", "cost$.h", "\\ spaced\\\\x.h", "odd\\", "tab\tname.h"]);
  assert.deepEqual(split(" a.c \\"), { names: ["a.c"], dangling: true });
  assert.deepEqual(split(""), { names: [], dangling: false });
  // Where each name sits, and which characters a backslash escapes: "\\\\" escapes its second backslash, never the blank after.
  assert.deepEqual(ruleNames("a\\\\ b\\ c"), { names: ["a\\\\", "b\\ c"], spans: [{ start: 0, end: 3 }, { start: 4, end: 8 }], escapes: [false, false, true, false, false, false, true, false], dangling: false });
});

test("a name in astral characters or with a lone surrogate reads back as written", () => {
  assert.equal(unescapeName("😀\\dir\\a.h"), "😀\\dir\\a.h");
  assert.equal(unescapeName("a\ud800b.h"), "a\ud800b.h");
  assert.deepEqual(ruleNames("😀.h \\😀.h \ud800.h").names, ["😀.h", "\\😀.h", "\ud800.h"]);
});
