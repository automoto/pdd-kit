import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFor, platformLabel, platformName, rowFor } from "./platform-rules.ts";

// pdd_spot: an x64 Linux whose C library is musl is named linux-x64-musl.
//@ ensures \result === "linux-x64-musl"
export function spotMuslName(): string {
  return platformName("linux", "x64", true);
}
test("spotMuslName", () => assert.equal(spotMuslName(), "linux-x64-musl"));

// pdd_refute: musl_named_as_glibc
//@ skip
//@ ensures \result === "linux-x64"
export function refuteMuslName(): string {
  return platformName("linux", "x64", true);
}

// pdd_spot: an ARM64 Linux whose C library is glibc is named linux-arm64, with nothing after it.
//@ ensures \result === "linux-arm64"
export function spotGlibcName(): string {
  return platformName("linux", "arm64", false);
}
test("spotGlibcName", () => assert.equal(spotGlibcName(), "linux-arm64"));

// pdd_refute: glibc_named_as_musl
//@ skip
//@ ensures \result === "linux-arm64-musl"
export function refuteGlibcName(): string {
  return platformName("linux", "arm64", false);
}

// pdd_spot: a musl machine takes the pin's musl build, not its glibc one.
//@ ensures \result === "linux-x64-musl"
export function spotMuslTakesMuslBuild(): string {
  return buildFor(["linux-x64", "linux-x64-musl"], "linux-x64-musl").build;
}
test("spotMuslTakesMuslBuild", () => assert.equal(spotMuslTakesMuslBuild(), "linux-x64-musl"));

// pdd_refute: musl_takes_glibc_build
//@ skip
//@ ensures \result === "linux-x64"
export function refuteMuslTakesMuslBuild(): string {
  return buildFor(["linux-x64", "linux-x64-musl"], "linux-x64-musl").build;
}

// pdd_spot: a musl machine takes no build from a pin that has only a glibc one.
//@ ensures \result === false
export function spotMuslRefusesGlibcBuild(): boolean {
  return buildFor(["linux-x64"], "linux-x64-musl").found;
}
test("spotMuslRefusesGlibcBuild", () => assert.equal(spotMuslRefusesGlibcBuild(), false));

// pdd_refute: musl_accepts_glibc_build
//@ skip
//@ ensures \result === true
export function refuteMuslRefusesGlibcBuild(): boolean {
  return buildFor(["linux-x64"], "linux-x64-musl").found;
}

// pdd_spot: an ARM64 Windows takes the x64 build, emulated, from a pin with no ARM64 Windows build.
//@ ensures \result === "win32-x64"
export function spotArmWindowsEmulates(): string {
  return buildFor(["linux-x64", "win32-x64"], "win32-arm64").build;
}
test("spotArmWindowsEmulates", () => assert.equal(spotArmWindowsEmulates(), "win32-x64"));

// pdd_refute: arm_windows_takes_nothing
//@ skip
//@ ensures \result === ""
export function refuteArmWindowsEmulates(): string {
  return buildFor(["linux-x64", "win32-x64"], "win32-arm64").build;
}

// pdd_spot: an ARM64 Windows takes its own build where the pin has one.
//@ ensures \result === "win32-arm64"
export function spotArmWindowsOwnBuild(): string {
  return buildFor(["win32-arm64", "win32-x64"], "win32-arm64").build;
}
test("spotArmWindowsOwnBuild", () => assert.equal(spotArmWindowsOwnBuild(), "win32-arm64"));

// pdd_refute: arm_windows_prefers_x64
//@ skip
//@ ensures \result === "win32-x64"
export function refuteArmWindowsOwnBuild(): string {
  return buildFor(["win32-arm64", "win32-x64"], "win32-arm64").build;
}

// pdd_spot: an ARM64 Mac takes no x64 build: only Windows on ARM64 runs one emulated here.
//@ ensures \result === false
export function spotArmMacRefusesX64(): boolean {
  return buildFor(["darwin-x64"], "darwin-arm64").found;
}
test("spotArmMacRefusesX64", () => assert.equal(spotArmMacRefusesX64(), false));

// pdd_refute: arm_mac_takes_x64
//@ skip
//@ ensures \result === true
export function refuteArmMacRefusesX64(): boolean {
  return buildFor(["darwin-x64"], "darwin-arm64").found;
}

// pdd_spot: with no ARM64 Windows build, the win32-x64 row also takes an ARM64 Windows.
//@ ensures \result === "MINGW*-ARM64-* | MINGW*-x86_64"
export function spotRowTakesArmWindows(): string {
  return rowFor("win32-x64", "MINGW*-x86_64", "MINGW*-ARM64-*", ["win32-x64"]).patterns;
}
test("spotRowTakesArmWindows", () => assert.equal(spotRowTakesArmWindows(), "MINGW*-ARM64-* | MINGW*-x86_64"));

// pdd_refute: row_leaves_arm_windows_out
//@ skip
//@ ensures \result === "MINGW*-x86_64"
export function refuteRowTakesArmWindows(): string {
  return rowFor("win32-x64", "MINGW*-x86_64", "MINGW*-ARM64-*", ["win32-x64"]).patterns;
}

// pdd_spot: with an ARM64 Windows build in the pin, the win32-x64 row keeps to x64 machines.
//@ ensures \result === "MINGW*-x86_64"
export function spotRowKeepsArmApart(): string {
  return rowFor("win32-x64", "MINGW*-x86_64", "MINGW*-ARM64-*", ["win32-arm64", "win32-x64"]).patterns;
}
test("spotRowKeepsArmApart", () => assert.equal(spotRowKeepsArmApart(), "MINGW*-x86_64"));

// pdd_refute: row_takes_arm_beside_its_own_build
//@ skip
//@ ensures \result === "MINGW*-ARM64-* | MINGW*-x86_64"
export function refuteRowKeepsArmApart(): string {
  return rowFor("win32-x64", "MINGW*-x86_64", "MINGW*-ARM64-*", ["win32-arm64", "win32-x64"]).patterns;
}

// pdd_spot: a platform the pin has no build for has no row.
//@ ensures \result === false
export function spotRowAbsent(): boolean {
  return rowFor("darwin-arm64", "Darwin-arm64", "MINGW*-ARM64-*", ["linux-x64"]).listed;
}
test("spotRowAbsent", () => assert.equal(spotRowAbsent(), false));

// pdd_refute: row_without_build
//@ skip
//@ ensures \result === true
export function refuteRowAbsent(): boolean {
  return rowFor("darwin-arm64", "Darwin-arm64", "MINGW*-ARM64-*", ["linux-x64"]).listed;
}

// pdd_spot: linux-x64 reads as a glibc platform.
//@ ensures \result === "linux-x64 with glibc"
export function spotLabelGlibc(): string {
  return platformLabel("linux-x64");
}
test("spotLabelGlibc", () => assert.equal(spotLabelGlibc(), "linux-x64 with glibc"));

// pdd_refute: glibc_label_left_bare
//@ skip
//@ ensures \result === "linux-x64"
export function refuteLabelGlibc(): string {
  return platformLabel("linux-x64");
}

// pdd_spot: linux-x64-musl reads as its own name, never a glibc platform.
//@ ensures \result === "linux-x64-musl"
export function spotLabelMusl(): string {
  return platformLabel("linux-x64-musl");
}
test("spotLabelMusl", () => assert.equal(spotLabelMusl(), "linux-x64-musl"));

// pdd_refute: musl_label_says_glibc
//@ skip
//@ ensures \result === "linux-x64-musl with glibc"
export function refuteLabelMusl(): string {
  return platformLabel("linux-x64-musl");
}

// pdd_spot: linux- with no arch after it reads as its own name.
//@ ensures \result === "linux-"
export function spotLabelNoArch(): string {
  return platformLabel("linux-");
}
test("spotLabelNoArch", () => assert.equal(spotLabelNoArch(), "linux-"));

// pdd_refute: empty_arch_says_glibc
//@ skip
//@ ensures \result === "linux- with glibc"
export function refuteLabelNoArch(): string {
  return platformLabel("linux-");
}

// pdd_spot: a macOS platform reads as its own name.
//@ ensures \result === "darwin-arm64"
export function spotLabelDarwin(): string {
  return platformLabel("darwin-arm64");
}
test("spotLabelDarwin", () => assert.equal(spotLabelDarwin(), "darwin-arm64"));
