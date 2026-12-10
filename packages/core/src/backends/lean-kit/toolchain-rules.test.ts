import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotBareRelease,
  spotChannel,
  spotDatedNightly,
  spotDropsOverride,
  spotDropsPath,
  spotDropsToolchainVariable,
  spotElanEmpty,
  spotElanHome,
  spotFirstPath,
  spotKeepsLongerName,
  spotKeepsOtherVariable,
  spotLeanProgram,
  spotLeanSysroot,
  spotNamesPinnedToolchain,
  spotNoPath,
  spotOverrideLeanOff,
  spotPathAloneWhenEmpty,
  spotPathFirstOnPosix,
  spotPathFirstOnWindows,
  spotPathKeepsSpelling,
  spotRcWithoutNumber,
  spotReleaseCandidate,
  spotTaggedRelease,
  spotTwoParts,
  toolchainParts,
} from "./toolchain-rules.ts";

// Most spot functions sit in toolchain-rules.ts, beside the helpers their rules' contracts name: lsc writes an imported
// function's contract into this module with those helpers unqualified and without their module, so it can't build
// here. The parts rule's contract names no helper, so its spots are here, and Lean proves them from that contract
// alone. Each refuted spot below claims a wrong answer and must not prove: the parts rule's call the rule itself, and
// the others call a spot function and claim against its proved contract.

// pdd_spot: a toolchain splits at its first colon, and the version keeps every later one.
//@ ensures \result === "v4.34.0:x"
export function spotSplitsAtFirstColon(): string {
  return toolchainParts("leanprover/lean4:v4.34.0:x").version;
}

// pdd_spot: a toolchain with no colon is Lean's own repository.
//@ ensures \result === "leanprover"
export function spotNoColonIsLean(): string {
  return toolchainParts("v4.34.0").owner;
}

// pdd_spot: a fork's owner is its own.
//@ ensures \result === "myfork"
export function spotForkOwner(): string {
  return toolchainParts("myfork/lean4:v4.34.0").owner;
}

// pdd_spot: a repository with two slashes is no toolchain.
//@ ensures \result === false
export function spotTwoSlashes(): boolean {
  return toolchainParts("a/b/c:v4.34.0").ok;
}

// pdd_spot: a repository with no slash is no toolchain.
//@ ensures \result === false
export function spotNoSlash(): boolean {
  return toolchainParts("lean4:v4.34.0").ok;
}

// pdd_spot: the parts rule splits around one slash even when the owner and the name are empty; the caller refuses them as folder names.
//@ ensures \result === true
export function spotEmptyOwnerSplits(): boolean {
  return toolchainParts("/:v4.34.0").ok;
}

// pdd_spot: a colon that starts the name splits there too, and the version is everything after it.
//@ ensures \result === "v4.34.0"
export function spotVersionAfterLeadingColon(): string {
  return toolchainParts(":v4.34.0").version;
}

// pdd_spot: a colon that starts the name leaves an empty repository, which is no owner and name around a slash.
//@ ensures \result === false
export function spotLeadingColonNoRepository(): boolean {
  return toolchainParts(":v4.34.0").ok;
}

// pdd_refute: leading_colon_read_as_a_repository
//@ skip
//@ ensures \result === true
export function refuteLeadingColonNoRepository(): boolean {
  return toolchainParts(":v4.34.0").ok;
}

// pdd_refute: other_variable_dropped
//@ skip
//@ ensures \result === false
export function refuteKeepsOtherVariable(): boolean {
  return spotKeepsOtherVariable();
}

// pdd_refute: override_kept
//@ skip
//@ ensures \result === true
export function refuteDropsOverride(): boolean {
  return spotDropsOverride();
}

// pdd_refute: inherited_toolchain_kept
//@ skip
//@ ensures \result === true
export function refuteDropsToolchainVariable(): boolean {
  return spotDropsToolchainVariable();
}

// pdd_refute: inherited_path_kept_beside_the_new_one
//@ skip
//@ ensures \result === true
export function refuteDropsPath(): boolean {
  return spotDropsPath();
}

// pdd_refute: longer_name_dropped
//@ skip
//@ ensures \result === false
export function refuteKeepsLongerName(): boolean {
  return spotKeepsLongerName();
}

// pdd_refute: toolchain_bin_after_path
//@ skip
//@ ensures \result === "C:\\Windows;C:\\lean\\bin"
export function refutePathFirstOnWindows(): string {
  return spotPathFirstOnWindows();
}

// pdd_refute: empty_path_joined
//@ skip
//@ ensures \result === "/lean/bin:"
export function refutePathAloneWhenEmpty(): string {
  return spotPathAloneWhenEmpty();
}

// pdd_refute: path_spelling_changed
//@ skip
//@ ensures \result === "PATH"
export function refutePathKeepsSpelling(): string {
  return spotPathKeepsSpelling();
}

// pdd_refute: default_toolchain_named
//@ skip
//@ ensures \result === "stable"
export function refuteNamesPinnedToolchain(): string {
  return spotNamesPinnedToolchain();
}

// pdd_refute: lake_picks_its_own_lean
//@ skip
//@ ensures \result === "true"
export function refuteOverrideLeanOff(): string {
  return spotOverrideLeanOff();
}

// pdd_refute: last_path_taken
//@ skip
//@ ensures \result === 2
export function refuteFirstPath(): number {
  return spotFirstPath();
}

// pdd_refute: missing_path_found_first
//@ skip
//@ ensures \result === 0
export function refuteNoPath(): number {
  return spotNoPath();
}

// pdd_refute: bare_release_kept_bare
//@ skip
//@ ensures \result === "4.20.0"
export function refuteBareRelease(): string {
  return spotBareRelease();
}

// pdd_refute: release_candidate_kept_bare
//@ skip
//@ ensures \result === "4.20.0-rc2"
export function refuteReleaseCandidate(): string {
  return spotReleaseCandidate();
}

// pdd_refute: tagged_release_tagged_twice
//@ skip
//@ ensures \result === "vv4.34.0"
export function refuteTaggedRelease(): string {
  return spotTaggedRelease();
}

// pdd_refute: two_parts_read_as_release
//@ skip
//@ ensures \result === "v4.20"
export function refuteTwoParts(): string {
  return spotTwoParts();
}

// pdd_refute: rc_without_number_read_as_release
//@ skip
//@ ensures \result === "v4.20.0-rc"
export function refuteRcWithoutNumber(): string {
  return spotRcWithoutNumber();
}

// pdd_refute: channel_read_as_toolchain
//@ skip
//@ ensures \result === true
export function refuteChannel(): boolean {
  return spotChannel();
}

// pdd_refute: dated_nightly_read_as_channel
//@ skip
//@ ensures \result === false
export function refuteDatedNightly(): boolean {
  return spotDatedNightly();
}

// pdd_refute: split_at_last_colon
//@ skip
//@ ensures \result === "x"
export function refuteSplitsAtFirstColon(): string {
  return toolchainParts("leanprover/lean4:v4.34.0:x").version;
}

// pdd_refute: no_colon_names_no_owner
//@ skip
//@ ensures \result === ""
export function refuteNoColonIsLean(): string {
  return toolchainParts("v4.34.0").owner;
}

// pdd_refute: fork_read_as_lean
//@ skip
//@ ensures \result === "leanprover"
export function refuteForkOwner(): string {
  return toolchainParts("myfork/lean4:v4.34.0").owner;
}

// pdd_refute: two_slashes_accepted
//@ skip
//@ ensures \result === true
export function refuteTwoSlashes(): boolean {
  return toolchainParts("a/b/c:v4.34.0").ok;
}

// pdd_refute: no_slash_accepted
//@ skip
//@ ensures \result === true
export function refuteNoSlash(): boolean {
  return toolchainParts("lean4:v4.34.0").ok;
}

// pdd_refute: toolchain_bin_after_posix_path
//@ skip
//@ ensures \result === "/usr/bin:/bin:/lean/bin"
export function refutePathFirstOnPosix(): string {
  return spotPathFirstOnPosix();
}

// pdd_refute: elan_home_dropped
//@ skip
//@ ensures \result === ""
export function refuteElanHome(): string {
  return spotElanHome();
}

// pdd_refute: lean_from_path
//@ skip
//@ ensures \result === "lean"
export function refuteLeanProgram(): string {
  return spotLeanProgram();
}

// pdd_refute: sysroot_is_the_bin_folder
//@ skip
//@ ensures \result === "/lean/bin"
export function refuteLeanSysroot(): string {
  return spotLeanSysroot();
}

// pdd_refute: empty_parts_refused_by_the_split
//@ skip
//@ ensures \result === false
export function refuteEmptyOwnerSplits(): boolean {
  return toolchainParts("/:v4.34.0").ok;
}

// pdd_refute: leading_colon_kept_in_version
//@ skip
//@ ensures \result === ":v4.34.0"
export function refuteVersionAfterLeadingColon(): string {
  return toolchainParts(":v4.34.0").version;
}

test("spotKeepsOtherVariable", () => assert.equal(spotKeepsOtherVariable(), true));
test("spotDropsOverride", () => assert.equal(spotDropsOverride(), false));
test("spotDropsToolchainVariable", () => assert.equal(spotDropsToolchainVariable(), false));
test("spotDropsPath", () => assert.equal(spotDropsPath(), false));
test("spotKeepsLongerName", () => assert.equal(spotKeepsLongerName(), true));
test("spotPathFirstOnWindows", () => assert.equal(spotPathFirstOnWindows(), "C:\\lean\\bin;C:\\Windows"));
test("spotPathAloneWhenEmpty", () => assert.equal(spotPathAloneWhenEmpty(), "/lean/bin"));
test("spotPathKeepsSpelling", () => assert.equal(spotPathKeepsSpelling(), "Path"));
test("spotNamesPinnedToolchain", () => assert.equal(spotNamesPinnedToolchain(), "leanprover/lean4:v4.34.0"));
test("spotOverrideLeanOff", () => assert.equal(spotOverrideLeanOff(), "false"));
test("spotElanEmpty", () => assert.equal(spotElanEmpty(), ""));
test("spotFirstPath", () => assert.equal(spotFirstPath(), 1));
test("spotNoPath", () => assert.equal(spotNoPath(), 2));
test("spotBareRelease", () => assert.equal(spotBareRelease(), "v4.20.0"));
test("spotReleaseCandidate", () => assert.equal(spotReleaseCandidate(), "v4.20.0-rc2"));
test("spotTaggedRelease", () => assert.equal(spotTaggedRelease(), "v4.34.0"));
test("spotTwoParts", () => assert.equal(spotTwoParts(), "4.20"));
test("spotRcWithoutNumber", () => assert.equal(spotRcWithoutNumber(), "4.20.0-rc"));
test("spotChannel", () => assert.equal(spotChannel(), false));
test("spotDatedNightly", () => assert.equal(spotDatedNightly(), true));
test("spotSplitsAtFirstColon", () => assert.equal(spotSplitsAtFirstColon(), "v4.34.0:x"));
test("spotNoColonIsLean", () => assert.equal(spotNoColonIsLean(), "leanprover"));
test("spotForkOwner", () => assert.equal(spotForkOwner(), "myfork"));
test("spotTwoSlashes", () => assert.equal(spotTwoSlashes(), false));
test("spotNoSlash", () => assert.equal(spotNoSlash(), false));
test("spotPathFirstOnPosix", () => assert.equal(spotPathFirstOnPosix(), "/lean/bin:/usr/bin:/bin"));
test("spotElanHome", () => assert.equal(spotElanHome(), "/elan"));
test("spotLeanProgram", () => assert.equal(spotLeanProgram(), "/lean/bin/lean"));
test("spotLeanSysroot", () => assert.equal(spotLeanSysroot(), "/lean"));
test("spotEmptyOwnerSplits", () => assert.equal(spotEmptyOwnerSplits(), true));
test("spotVersionAfterLeadingColon", () => assert.equal(spotVersionAfterLeadingColon(), "v4.34.0"));
test("spotLeadingColonNoRepository", () => assert.equal(spotLeadingColonNoRepository(), false));
