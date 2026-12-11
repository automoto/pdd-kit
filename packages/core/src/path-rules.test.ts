import { test } from "node:test";
import assert from "node:assert/strict";

import {
  fromRelative,
  spotAbsoluteOutside,
  spotBackslashNameOnPosix,
  spotBackslashParentOnWindows,
  spotDotDotNameInside,
  spotFolderItself,
  spotParentItselfOutside,
  spotParentOutside,
  spotPosixPath,
  spotWindowsSeparator,
} from "./path-rules.ts";

// The spot functions sit in path-rules.ts, beside the helper fromRelative's contract names: lsc 0.6.6 writes an
// imported function's contract into this module without that helper, so it can't build here. Each refuted spot below
// claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: folder_itself_shows_empty
//@ skip
//@ ensures \result === ""
export function refuteFolderItselfEmpty(): string | undefined {
  return spotFolderItself();
}

// pdd_refute: windows_separator_kept
//@ skip
//@ ensures \result === "src\\a.ts"
export function refuteWindowsSeparatorKept(): string | undefined {
  return spotWindowsSeparator();
}

// pdd_refute: parent_shown_inside
//@ skip
//@ ensures \result === "../a.ts"
export function refuteParentShownInside(): string | undefined {
  return spotParentOutside();
}

// pdd_refute: dot_dot_name_outside
//@ skip
//@ ensures \result === undefined
export function refuteDotDotNameOutside(): string | undefined {
  return spotDotDotNameInside();
}

// pdd_refute: backslash_name_outside_on_posix
//@ skip
//@ ensures \result === undefined
export function refuteBackslashNameOutsideOnPosix(): string | undefined {
  return spotBackslashNameOnPosix();
}

// pdd_refute: backslash_parent_inside_on_windows
//@ skip
//@ ensures \result === "../a.c"
export function refuteBackslashParentInsideOnWindows(): string | undefined {
  return spotBackslashParentOnWindows();
}

test("spotFolderItself", () => assert.equal(spotFolderItself(), "."));
test("spotPosixPath", () => assert.equal(spotPosixPath(), "src/a.ts"));
test("spotWindowsSeparator", () => assert.equal(spotWindowsSeparator(), "src/a.ts"));
test("spotDotDotNameInside", () => assert.equal(spotDotDotNameInside(), "..cache/a"));
test("spotParentOutside", () => assert.equal(spotParentOutside(), undefined));
test("spotParentItselfOutside", () => assert.equal(spotParentItselfOutside(), undefined));
test("spotAbsoluteOutside", () => assert.equal(spotAbsoluteOutside(), undefined));
test("spotBackslashNameOnPosix", () => assert.equal(spotBackslashNameOnPosix(), "..\\a.c"));
test("spotBackslashParentOnWindows", () => assert.equal(spotBackslashParentOnWindows(), undefined));

// The proof reads a string as Unicode characters, and Node reads it as UTF-16 code units. The two agree on a well-formed
// string whose separator is "/" or "\", the two that path.sep can be. A lone surrogate has no reading in the proof, so
// this test samples Node's answer on such paths, and on characters outside the BMP, against the contract's meaning: "."
// for "", nothing for a path that is absolute or whose first name up to the separator is "..", and otherwise each
// separator written as "/". It says nothing about which names a
// file system accepts.
test("fromRelative answers as its contract reads in Node, on paths with characters outside the BMP and lone surrogates", () => {
  const parts = ["", ".", "..", "a", "..cache", "\u{1F600}", "\uD800", "\uDC00", "e\u0301", "C:"];
  const seen = new Set<string>();
  for (const separator of ["/", "\\"]) {
    for (const a of parts) for (const b of parts) for (const joint of ["/", "\\", ""]) {
      const path = a + joint + b;
      if (seen.has(`${separator}\0${path}`)) continue;
      seen.add(`${separator}\0${path}`);
      for (const isAbsolute of [false, true]) {
        const outside = isAbsolute || path === ".." || path.slice(0, 3) === ".." + separator;
        const meant = path === "" ? "." : outside ? undefined : path.split(separator).join("/");
        assert.equal(fromRelative(path, isAbsolute, separator), meant, `${JSON.stringify(path)} with ${JSON.stringify(separator)}`);
      }
    }
  }
  assert.ok(seen.size > 300);
});
