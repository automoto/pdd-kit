import assert from "node:assert/strict";
import { test } from "node:test";

import { sessionFolders, verusZ3Setting } from "./session-rules.ts";

// pdd_spot: with the pinned Verus installed and no checked lsc, Verus's folder comes first and pdd-kit's bin folder second, and nothing else.
//@ ensures \result.length === 2 && \result[0] === "/home/me/.pdd-kit/tools/verus" && \result[1] === "/opt/pdd-kit/bin"
export function spotVerusThenBin(): string[] {
  return sessionFolders(true, "/home/me/.pdd-kit/tools/verus", false, "", "/opt/pdd-kit/bin");
}
test("spotVerusThenBin", () => assert.deepEqual(spotVerusThenBin(), ["/home/me/.pdd-kit/tools/verus", "/opt/pdd-kit/bin"]));

// pdd_spot: without the pinned Verus or a checked lsc, pdd-kit's bin folder is the only folder.
//@ ensures \result.length === 1 && \result[0] === "/opt/pdd-kit/bin"
export function spotBinOnly(): string[] {
  return sessionFolders(false, "", false, "", "/opt/pdd-kit/bin");
}
test("spotBinOnly", () => assert.deepEqual(spotBinOnly(), ["/opt/pdd-kit/bin"]));

// pdd_spot: a folder given while Verus isn't installed or lsc isn't checked, such as the session's own folder, never reaches PATH.
//@ ensures \result.length === 1 && \result[0] === "/opt/pdd-kit/bin"
export function spotFolderWithoutVerusDropped(): string[] {
  return sessionFolders(false, "/work/repo", false, "/work/repo/bin", "/opt/pdd-kit/bin");
}
test("spotFolderWithoutVerusDropped", () => assert.deepEqual(spotFolderWithoutVerusDropped(), ["/opt/pdd-kit/bin"]));

// pdd_spot: with the pinned Verus installed and lsc checked, Verus's folder, then the lsc launcher folder, then pdd-kit's bin folder.
//@ ensures \result.length === 3 && \result[0] === "/home/me/.pdd-kit/tools/verus" && \result[1] === "/opt/pdd-kit/bin/pinned-lsc" && \result[2] === "/opt/pdd-kit/bin"
export function spotVerusThenLscThenBin(): string[] {
  return sessionFolders(true, "/home/me/.pdd-kit/tools/verus", true, "/opt/pdd-kit/bin/pinned-lsc", "/opt/pdd-kit/bin");
}
test("spotVerusThenLscThenBin", () => assert.deepEqual(spotVerusThenLscThenBin(), ["/home/me/.pdd-kit/tools/verus", "/opt/pdd-kit/bin/pinned-lsc", "/opt/pdd-kit/bin"]));

// pdd_spot: with lsc checked and no pinned Verus, the lsc launcher folder comes first and pdd-kit's bin folder second.
//@ ensures \result.length === 2 && \result[0] === "/opt/pdd-kit/bin/pinned-lsc" && \result[1] === "/opt/pdd-kit/bin"
export function spotLscThenBin(): string[] {
  return sessionFolders(false, "/work/repo", true, "/opt/pdd-kit/bin/pinned-lsc", "/opt/pdd-kit/bin");
}
test("spotLscThenBin", () => assert.deepEqual(spotLscThenBin(), ["/opt/pdd-kit/bin/pinned-lsc", "/opt/pdd-kit/bin"]));

// pdd_spot: the pinned Verus's Z3 is named when Verus is installed, its Z3 exists, and VERUS_Z3_PATH is empty.
//@ ensures \result === "/v/z3"
export function spotZ3Named(): string {
  return verusZ3Setting(true, true, "", "/v/z3");
}
test("spotZ3Named", () => assert.equal(spotZ3Named(), "/v/z3"));

// pdd_spot: a VERUS_Z3_PATH the shell already sets is left alone.
//@ ensures \result === ""
export function spotZ3KeepsExisting(): string {
  return verusZ3Setting(true, true, "/usr/bin/z3", "/v/z3");
}
test("spotZ3KeepsExisting", () => assert.equal(spotZ3KeepsExisting(), ""));

// pdd_spot: a Z3 that isn't there is never named.
//@ ensures \result === ""
export function spotZ3Missing(): string {
  return verusZ3Setting(true, false, "", "/v/z3");
}
test("spotZ3Missing", () => assert.equal(spotZ3Missing(), ""));

// pdd_spot: without the pinned Verus, no Z3 is named.
//@ ensures \result === ""
export function spotZ3WithoutVerus(): string {
  return verusZ3Setting(false, true, "", "/v/z3");
}
test("spotZ3WithoutVerus", () => assert.equal(spotZ3WithoutVerus(), ""));

// pdd_refute: bin_folder_before_verus
//@ skip
//@ ensures \result[0] === "/opt/pdd-kit/bin"
export function refuteBinBeforeVerus(): string[] {
  return sessionFolders(true, "/home/me/.pdd-kit/tools/verus", false, "", "/opt/pdd-kit/bin");
}

// pdd_refute: verus_folder_without_verus
//@ skip
//@ ensures \result.length === 2
export function refuteVerusFolderWithoutVerus(): string[] {
  return sessionFolders(false, "/work/repo", false, "", "/opt/pdd-kit/bin");
}

// pdd_refute: third_folder_added
//@ skip
//@ ensures \result.length === 3
export function refuteThirdFolder(): string[] {
  return sessionFolders(true, "/home/me/.pdd-kit/tools/verus", false, "", "/opt/pdd-kit/bin");
}

// pdd_refute: lsc_before_verus
//@ skip
//@ ensures \result[0] === "/opt/pdd-kit/bin/pinned-lsc"
export function refuteLscBeforeVerus(): string[] {
  return sessionFolders(true, "/home/me/.pdd-kit/tools/verus", true, "/opt/pdd-kit/bin/pinned-lsc", "/opt/pdd-kit/bin");
}

// pdd_refute: lsc_folder_without_lsc
//@ skip
//@ ensures \result.length === 2
export function refuteLscFolderWithoutLsc(): string[] {
  return sessionFolders(false, "", false, "/work/repo/bin", "/opt/pdd-kit/bin");
}

// pdd_refute: fourth_folder_added
//@ skip
//@ ensures \result.length === 4
export function refuteFourthFolder(): string[] {
  return sessionFolders(true, "/home/me/.pdd-kit/tools/verus", true, "/opt/pdd-kit/bin/pinned-lsc", "/opt/pdd-kit/bin");
}

// pdd_refute: existing_z3_overridden
//@ skip
//@ ensures \result === "/v/z3"
export function refuteExistingZ3Overridden(): string {
  return verusZ3Setting(true, true, "/usr/bin/z3", "/v/z3");
}

// pdd_refute: missing_z3_named
//@ skip
//@ ensures \result === "/v/z3"
export function refuteMissingZ3Named(): string {
  return verusZ3Setting(true, false, "", "/v/z3");
}

// pdd_refute: z3_named_without_verus
//@ skip
//@ ensures \result === "/v/z3"
export function refuteZ3WithoutVerus(): string {
  return verusZ3Setting(false, true, "", "/v/z3");
}

// pdd_refute: z3_left_unnamed
//@ skip
//@ ensures \result === ""
export function refuteZ3LeftUnnamed(): string {
  return verusZ3Setting(true, true, "", "/v/z3");
}
