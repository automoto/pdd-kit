import { test } from "node:test";
import assert from "node:assert/strict";
import { nullFile } from "./null-file.ts";

// pdd_spot: on Windows the empty file is NUL.
//@ ensures \result === "NUL"
export function spotWindowsNul(): string {
  return nullFile("win32");
}
test("spotWindowsNul", () => assert.equal(spotWindowsNul(), "NUL"));

// pdd_refute: windows_gets_dev_null
//@ skip
//@ ensures \result === "/dev/null"
export function refuteWindowsNul(): string {
  return nullFile("win32");
}

// pdd_spot: on Linux the empty file is /dev/null.
//@ ensures \result === "/dev/null"
export function spotLinuxDevNull(): string {
  return nullFile("linux");
}
test("spotLinuxDevNull", () => assert.equal(spotLinuxDevNull(), "/dev/null"));

// pdd_refute: linux_gets_nul
//@ skip
//@ ensures \result === "NUL"
export function refuteLinuxDevNull(): string {
  return nullFile("linux");
}
