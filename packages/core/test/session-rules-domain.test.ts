import assert from "node:assert/strict";
import { test } from "node:test";

import { sessionFolders, verusZ3Setting } from "../src/session-rules.ts";

// The proof reads strings as Unicode characters, Node as UTF-16 code units. These rules only pass strings through and
// compare one with "", so the two readings agree on every well-formed string. A lone surrogate has no Lean string, so
// for those the contract is checked here, as Node runs it.
const texts = ["", "/opt/pdd-kit/bin", " /a b/ ", "😀", "a\uD83D\uDE00b", "\uD800", "\uDFFF", "\uDC00\uD800", "é", "e\u0301"];

test("sessionFolders meets its contract on astral characters, lone surrogates and both spellings of é", () => {
  for (const hasVerus of [true, false]) {
    for (const hasLsc of [true, false]) {
      for (const verusFolder of texts) {
        for (const lscFolder of texts) {
          for (const binFolder of texts) {
            const folders = sessionFolders(hasVerus, verusFolder, hasLsc, lscFolder, binFolder);
            assert.deepEqual(folders, [...hasVerus ? [verusFolder] : [], ...hasLsc ? [lscFolder] : [], binFolder]);
          }
        }
      }
    }
  }
});

test("verusZ3Setting meets its contract on astral characters, lone surrogates and both spellings of é", () => {
  for (const hasVerus of [true, false]) {
    for (const z3Exists of [true, false]) {
      for (const current of texts) {
        for (const z3 of texts) {
          const named = hasVerus && z3Exists && current === "";
          assert.equal(verusZ3Setting(hasVerus, z3Exists, current, z3), named ? z3 : "");
        }
      }
    }
  }
});

test("a VERUS_Z3_PATH holding only a lone surrogate counts as set", () => {
  assert.equal(verusZ3Setting(true, true, "\uD800", "/v/z3"), "");
});
