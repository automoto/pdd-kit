import assert from "node:assert/strict";
import { test } from "node:test";
import { completeVerifierParts, matchingVerifierBuilds, selectVerifierPins, verifierFiles, type ArchiveFile, type ArchivePin } from "./verifier-selection-rules.ts";

// pdd_spot: A target with an explicit alias keeps the pinned filename and digest.
//@ ensures \result.length === 1
//@ ensures \result[0].file === "a.zip" && \result[0].sha256 === "ab" && \result[0].aliasPlatform === "x"
export function spotAliasPin(): ArchivePin[] {
  return selectVerifierPins([{ tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "a.zip", sha256: "ab", part: 0, parts: 0, glibc: undefined }], "a", "1", "y", ["x", "y"]);
}
test("spotAliasPin", () => assert.deepEqual(spotAliasPin(), [
  { tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "a.zip", sha256: "ab", part: 0, parts: 0, glibc: undefined },
]));

// pdd_spot: An alias requires the source platform in its build record, not the target.
//@ ensures !\result
export function spotWrongAliasBuild(): boolean {
  return matchingVerifierBuilds(
    [{ tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "a.zip", sha256: "ab", part: 0, parts: 0, glibc: undefined }],
    [{ tool: "a", version: "1", platform: "y", part: 0, parts: 0 }]);
}
test("spotWrongAliasBuild", () => assert.equal(spotWrongAliasBuild(), false));

// pdd_spot: Neither a different tool, another version nor a reverse alias supplies the requested archive.
//@ ensures \result.length === 0
export function spotNoImplicitTarget(): ArchivePin[] {
  return selectVerifierPins([
    { tool: "b", version: "1", platform: "x", aliasPlatform: "", file: "b", sha256: "ab", part: 0, parts: 0, glibc: undefined },
    { tool: "a", version: "2", platform: "x", aliasPlatform: "", file: "c", sha256: "cd", part: 0, parts: 0, glibc: undefined },
    { tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "d", sha256: "ef", part: 0, parts: 0, glibc: undefined },
  ], "a", "1", "x", ["x", "y"]);
}
test("spotNoImplicitTarget", () => assert.deepEqual(spotNoImplicitTarget(), []));

// pdd_spot: A portable archive retains its digest on a supported target.
//@ ensures \result.length === 1
//@ ensures \result[0].file === "p.zip" && \result[0].sha256 === "cd"
export function spotPortablePin(): ArchivePin[] {
  return selectVerifierPins([{ tool: "p", version: "1", platform: "", aliasPlatform: "", file: "p.zip", sha256: "cd", part: 0, parts: 0, glibc: undefined }], "p", "1", "y", ["y"]);
}
test("spotPortablePin", () => assert.deepEqual(spotPortablePin(), [
  { tool: "p", version: "1", platform: "", aliasPlatform: "", file: "p.zip", sha256: "cd", part: 0, parts: 0, glibc: undefined },
]));

// pdd_spot: An unsupported target receives no portable archive.
//@ ensures \result.length === 0
export function spotUnsupportedPortable(): ArchivePin[] {
  return selectVerifierPins([{ tool: "p", version: "1", platform: "", aliasPlatform: "", file: "p.zip", sha256: "cd", part: 0, parts: 0, glibc: undefined }], "p", "1", "x", ["y"]);
}
test("spotUnsupportedPortable", () => assert.deepEqual(spotUnsupportedPortable(), []));

// pdd_spot: Both parts in release order form a complete archive.
//@ ensures \result
export function spotCompletePair(): boolean {
  return completeVerifierParts([
    { tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "1", sha256: "ab", part: 1, parts: 2, glibc: undefined },
    { tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "2", sha256: "cd", part: 2, parts: 2, glibc: undefined },
  ]);
}
test("spotCompletePair", () => assert.equal(spotCompletePair(), true));

// pdd_spot: Two parts in reverse order do not form a complete archive.
//@ ensures !\result
export function spotReversedPair(): boolean {
  return completeVerifierParts([
    { tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "2", sha256: "cd", part: 2, parts: 2, glibc: undefined },
    { tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "1", sha256: "ab", part: 1, parts: 2, glibc: undefined },
  ]);
}
test("spotReversedPair", () => assert.equal(spotReversedPair(), false));

// pdd_spot: The first of two parts cannot stand alone.
//@ ensures !\result
export function spotTruncatedRelease(): boolean {
  return completeVerifierParts([{ tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "1", sha256: "ab", part: 1, parts: 2, glibc: undefined }]);
}
test("spotTruncatedRelease", () => assert.equal(spotTruncatedRelease(), false));

// pdd_spot: Matching records for both parts name the pinned source platform.
//@ ensures \result
export function spotAliasRecords(): boolean {
  return matchingVerifierBuilds([
    { tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "1", sha256: "ab", part: 1, parts: 2, glibc: undefined },
    { tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "2", sha256: "cd", part: 2, parts: 2, glibc: undefined },
  ], [
    { tool: "a", version: "1", platform: "x", part: 1, parts: 2 },
    { tool: "a", version: "1", platform: "x", part: 2, parts: 2 },
  ]);
}
test("spotAliasRecords", () => assert.equal(spotAliasRecords(), true));

// pdd_refute: a_target_build_can_replace_its_alias
//@ skip
//@ ensures \result
export function refuteWrongAliasBuild(): boolean {
  return matchingVerifierBuilds(
    [{ tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "a.zip", sha256: "ab", part: 0, parts: 0, glibc: undefined }],
    [{ tool: "a", version: "1", platform: "y", part: 0, parts: 0 }]);
}

// pdd_refute: the_first_part_is_enough
//@ skip
//@ ensures \result
export function refuteTruncatedRelease(): boolean {
  return completeVerifierParts([{ tool: "a", version: "1", platform: "y", aliasPlatform: "x", file: "1", sha256: "ab", part: 1, parts: 2, glibc: undefined }]);
}

// pdd_refute: portable_archives_cover_unsupported_targets
//@ skip
//@ ensures \result.length === 1
export function refuteUnsupportedPortable(): ArchivePin[] {
  return selectVerifierPins([{ tool: "p", version: "1", platform: "", aliasPlatform: "", file: "p.zip", sha256: "cd", part: 0, parts: 0, glibc: undefined }], "p", "1", "x", ["y"]);
}

// pdd_spot: The installer receives both filenames and their own digests in release order.
//@ ensures \result.length === 2
//@ ensures \result[0].file === "one.zip" && \result[0].sha256 === "ab"
//@ ensures \result[1].file === "two.zip" && \result[1].sha256 === "cd"
export function spotArchiveFiles(): ArchiveFile[] {
  return verifierFiles([
    { tool: "a", version: "1", platform: "x", aliasPlatform: "", file: "one.zip", sha256: "ab", part: 1, parts: 2, glibc: "2.31" },
    { tool: "a", version: "1", platform: "x", aliasPlatform: "", file: "two.zip", sha256: "cd", part: 2, parts: 2, glibc: undefined },
  ], "tools");
}
test("spotArchiveFiles", () => assert.deepEqual(spotArchiveFiles(), [
  { file: "one.zip", sha256: "ab", into: "tools", glibc: "2.31" },
  { file: "two.zip", sha256: "cd", into: "tools", glibc: undefined },
]));
