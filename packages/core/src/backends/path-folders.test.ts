import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotChildPathNone,
  spotChildPathPosix,
  spotChildPathWindows,
  spotDriveRelative,
  spotDriveSlash,
  spotFolderTrimmed,
  spotPosixFolders,
  spotPosixEmpty,
  spotPosixOneFolder,
  spotPosixRoundTrip,
  spotPosixText,
  spotPosixTrailingColon,
  spotQuotedSemicolon,
  spotRelativeDropped,
  spotServerOnly,
  spotShareEmpty,
  spotShareKept,
  spotTrimmed,
  spotWindowsOrder,
  spotWindowsRoundTrip,
  spotWindowsText,
} from "./path-folders.ts";

// The spot functions sit in path-folders.ts, beside the readers their contracts name: lsc 0.6.6 writes an imported
// function's contract into this module with those readers unqualified and without their module, so it can't build here.
// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: windows_order_reversed
//@ skip
//@ ensures \result === ["D:\\b", "C:\\a"]
export function refuteWindowsOrder(): string[] {
  return spotWindowsOrder();
}

// pdd_refute: quoted_semicolon_splits
//@ skip
//@ ensures \result === ["D:\\x", "C:\\z"]
export function refuteQuotedSemicolon(): string[] {
  return spotQuotedSemicolon();
}

// pdd_refute: relative_entry_taken
//@ skip
//@ ensures \result.length > 0
export function refuteRelativeDropped(): string[] {
  return spotRelativeDropped();
}

// pdd_refute: drive_relative_qualified
//@ skip
//@ ensures \result === true
export function refuteDriveRelative(): boolean {
  return spotDriveRelative();
}

// pdd_refute: server_without_share_qualified
//@ skip
//@ ensures \result === true
export function refuteServerOnly(): boolean {
  return spotServerOnly();
}

// pdd_refute: posix_relative_taken
//@ skip
//@ ensures \result === ["/usr/bin", ".", "/opt/a b "]
export function refutePosixFolders(): string[] {
  return spotPosixFolders();
}

// pdd_refute: windows_round_trip_splits_quoted_folder
//@ skip
//@ ensures \result === ["C:\\a", "D:\\x", "y"]
export function refuteWindowsRoundTrip(): string[] {
  return spotWindowsRoundTrip();
}

test("spotWindowsOrder", () => assert.deepEqual(spotWindowsOrder(), ["C:\\a", "D:\\b"]));
test("spotQuotedSemicolon", () => assert.deepEqual(spotQuotedSemicolon(), ["D:\\x;y", "C:\\z"]));
test("spotRelativeDropped", () => assert.deepEqual(spotRelativeDropped(), []));
test("spotShareKept", () => assert.deepEqual(spotShareKept(), ["\\\\server\\share\\bin"]));
test("spotFolderTrimmed", () => assert.deepEqual(spotFolderTrimmed(), ["C:\\a"]));
test("spotTrimmed", () => assert.equal(spotTrimmed(), "a b"));
test("spotDriveSlash", () => assert.equal(spotDriveSlash(), true));
test("spotDriveRelative", () => assert.equal(spotDriveRelative(), false));
test("spotServerOnly", () => assert.equal(spotServerOnly(), false));
test("spotShareEmpty", () => assert.equal(spotShareEmpty(), false));
test("spotPosixFolders", () => assert.deepEqual(spotPosixFolders(), ["/usr/bin", "/opt/a b "]));
test("spotPosixTrailingColon", () => assert.deepEqual(spotPosixTrailingColon(), ["a", ""]));
test("spotWindowsText", () => assert.equal(spotWindowsText(), "C:\\a;\"D:\\x;y\""));
test("spotWindowsRoundTrip", () => assert.deepEqual(spotWindowsRoundTrip(), ["C:\\a", "D:\\x;y"]));
test("spotPosixText", () => assert.equal(spotPosixText(), "/a:/b"));
test("spotPosixRoundTrip", () => assert.deepEqual(spotPosixRoundTrip(), ["/a", "/b c"]));
test("spotPosixOneFolder", () => assert.deepEqual(spotPosixOneFolder(), ["/a"]));
test("spotPosixEmpty", () => assert.equal(spotPosixEmpty(), ""));

// pdd_refute: relative_entry_handed_on
//@ skip
//@ ensures \result === "C:\\a;tools;\"D:\\x;y\""
export function refuteChildPathWindows(): string {
  return spotChildPathWindows();
}

// pdd_refute: empty_entry_handed_on
//@ skip
//@ ensures \result === "/usr/bin::/opt/a"
export function refuteChildPathPosix(): string {
  return spotChildPathPosix();
}

// pdd_refute: relative_path_handed_on
//@ skip
//@ ensures \result === "bin::."
export function refuteChildPathNone(): string {
  return spotChildPathNone();
}

test("spotChildPathWindows", () => assert.equal(spotChildPathWindows(), "C:\\a;\"D:\\x;y\""));
test("spotChildPathPosix", () => assert.equal(spotChildPathPosix(), "/usr/bin:/opt/a"));
test("spotChildPathNone", () => assert.equal(spotChildPathNone(), ""));
