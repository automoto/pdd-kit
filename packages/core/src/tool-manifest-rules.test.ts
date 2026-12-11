import { test } from "node:test";
import assert from "node:assert/strict";

import { eachOnce, isCommit, isToolsTag, missingParts, unlisted, wrongSums } from "./tool-manifest-rules.ts";

// pdd_spot: a day's tool set tag is a tools tag.
//@ ensures \result === true
export function spotDailyToolsTag(): boolean {
  return isToolsTag("tools-2026.12.11");
}
test("spotDailyToolsTag", () => assert.equal(spotDailyToolsTag(), true));

// pdd_spot: a day's second run, with a dot and its number, is a tools tag.
//@ ensures \result === true
export function spotRunToolsTag(): boolean {
  return isToolsTag("tools-2026.12.11.2");
}
test("spotRunToolsTag", () => assert.equal(spotRunToolsTag(), true));

// pdd_spot: a tag that ends in a dot with no run number is no tools tag.
//@ ensures \result === false
export function spotTagDotWithoutRun(): boolean {
  return isToolsTag("tools-2026.12.11.");
}
test("spotTagDotWithoutRun", () => assert.equal(spotTagDotWithoutRun(), false));

// pdd_refute: tag_dot_without_run_taken
//@ skip
//@ ensures \result === true
export function refuteTagDotWithoutRun(): boolean {
  return isToolsTag("tools-2026.12.11.");
}

// pdd_spot: a one-digit month is no tools tag.
//@ ensures \result === false
export function spotTagOneDigitMonth(): boolean {
  return isToolsTag("tools-2026.1.11");
}
test("spotTagOneDigitMonth", () => assert.equal(spotTagOneDigitMonth(), false));

// pdd_refute: tag_one_digit_month_taken
//@ skip
//@ ensures \result === true
export function refuteTagOneDigitMonth(): boolean {
  return isToolsTag("tools-2026.1.11");
}

// pdd_spot: a tag with anything after its day but a dot and digits is no tools tag.
//@ ensures \result === false
export function spotTagTrailingLetter(): boolean {
  return isToolsTag("tools-2026.12.11x");
}
test("spotTagTrailingLetter", () => assert.equal(spotTagTrailingLetter(), false));

// pdd_refute: tag_trailing_letter_taken
//@ skip
//@ ensures \result === true
export function refuteTagTrailingLetter(): boolean {
  return isToolsTag("tools-2026.12.11x");
}

// pdd_spot: a release tag of pdd-kit itself is no tools tag.
//@ ensures \result === false
export function spotReleaseTagNotTools(): boolean {
  return isToolsTag("v2026.12.11");
}
test("spotReleaseTagNotTools", () => assert.equal(spotReleaseTagNotTools(), false));

// pdd_spot: a commit's full name, 40 lowercase hex digits, is a commit.
//@ ensures \result === true
export function spotManifestCommit(): boolean {
  return isCommit("0123456789abcdef0123456789abcdef01234567");
}
test("spotManifestCommit", () => assert.equal(spotManifestCommit(), true));

// pdd_spot: a commit's name in uppercase hex is refused.
//@ ensures \result === false
export function spotManifestCommitUpper(): boolean {
  return isCommit("A123456789abcdef0123456789abcdef01234567");
}
test("spotManifestCommitUpper", () => assert.equal(spotManifestCommitUpper(), false));

// pdd_refute: manifest_commit_upper_taken
//@ skip
//@ ensures \result === true
export function refuteManifestCommitUpper(): boolean {
  return isCommit("A123456789abcdef0123456789abcdef01234567");
}

// pdd_spot: a commit's short name, 39 hex digits, is refused.
//@ ensures \result === false
export function spotManifestCommitShort(): boolean {
  return isCommit("0123456789abcdef0123456789abcdef0123456");
}
test("spotManifestCommitShort", () => assert.equal(spotManifestCommitShort(), false));

// pdd_refute: manifest_commit_short_taken
//@ skip
//@ ensures \result === true
export function refuteManifestCommitShort(): boolean {
  return isCommit("0123456789abcdef0123456789abcdef0123456");
}

// pdd_spot: the inventory's archives the set lacks are reported, and the one it has is not.
//@ ensures \result === true
export function spotUnlistedMissing(): boolean {
  const missing = unlisted(["lean 4 linux-x64", "lean 4 win32-x64", "pal 1 linux-x64"], ["lean 4 win32-x64"]);
  return missing.includes("lean 4 linux-x64") && missing.includes("pal 1 linux-x64") && !missing.includes("lean 4 win32-x64");
}
test("spotUnlistedMissing", () => assert.equal(spotUnlistedMissing(), true));

// pdd_refute: present_archive_reported
//@ skip
//@ ensures \result === true
export function refutePresentArchiveReported(): boolean {
  return unlisted(["lean 4 linux-x64", "lean 4 win32-x64"], ["lean 4 win32-x64"]).includes("lean 4 win32-x64");
}

// pdd_spot: an archive named twice, as a tool's parts are, is reported once.
//@ ensures \result === 1
export function spotUnlistedOnce(): number {
  return unlisted(["verus 1 linux-x64", "verus 1 linux-x64"], []).length;
}
test("spotUnlistedOnce", () => assert.equal(spotUnlistedOnce(), 1));

// pdd_refute: unlisted_reported_twice
//@ skip
//@ ensures \result === 2
export function refuteUnlistedReportedTwice(): number {
  return unlisted(["verus 1 linux-x64", "verus 1 linux-x64"], []).length;
}

// pdd_spot: nothing is reported when every name is in the other list.
//@ ensures \result === 0
export function spotUnlistedNone(): number {
  return unlisted(["tla2tools 1 (every platform)"], ["apalache 2 (every platform)", "tla2tools 1 (every platform)"]).length;
}
test("spotUnlistedNone", () => assert.equal(spotUnlistedNone(), 0));

// pdd_refute: listed_archive_reported
//@ skip
//@ ensures \result === 1
export function refuteListedArchiveReported(): number {
  return unlisted(["tla2tools 1 (every platform)"], ["apalache 2 (every platform)", "tla2tools 1 (every platform)"]).length;
}

// pdd_spot: an archive an alias lists for a second platform, the same file as its platform's row, is one line of SHA256SUMS.
//@ ensures \result === 1
export function spotAliasListedOnce(): number {
  return eachOnce(["lean-4-win32-x64.zip", "lean-4-win32-x64.zip"]).length;
}
test("spotAliasListedOnce", () => assert.equal(spotAliasListedOnce(), 1));

// pdd_refute: alias_listed_twice
//@ skip
//@ ensures \result === 2
export function refuteAliasListedTwice(): number {
  return eachOnce(["lean-4-win32-x64.zip", "lean-4-win32-x64.zip"]).length;
}

// pdd_spot: every archive of the set is a line of SHA256SUMS.
//@ ensures \result === true
export function spotEveryArchiveListed(): boolean {
  const files = eachOnce(["lean-4-linux-x64.zip", "lean-4-win32-x64.zip"]);
  return files.includes("lean-4-linux-x64.zip") && files.includes("lean-4-win32-x64.zip");
}
test("spotEveryArchiveListed", () => assert.equal(spotEveryArchiveListed(), true));

// pdd_refute: archive_left_out
//@ skip
//@ ensures \result === false
export function refuteArchiveLeftOut(): boolean {
  return eachOnce(["lean-4-linux-x64.zip", "lean-4-win32-x64.zip"]).includes("lean-4-linux-x64.zip");
}

// pdd_spot: a tool with all of its parts lacks none.
//@ ensures \result === 0
export function spotPartsWhole(): number {
  return missingParts([2, 1, 3], 3).length;
}
test("spotPartsWhole", () => assert.equal(spotPartsWhole(), 0));

// pdd_spot: a tool without its second part lacks exactly that part.
//@ ensures \result === true
export function spotPartMissing(): boolean {
  const missing = missingParts([1, 3], 3);
  return missing.length === 1 && missing.includes(2);
}
test("spotPartMissing", () => assert.equal(spotPartMissing(), true));

// pdd_refute: missing_part_unreported
//@ skip
//@ ensures \result === 0
export function refuteMissingPartUnreported(): number {
  return missingParts([1, 3], 3).length;
}

// pdd_spot: a part past the tool's count doesn't stand in for a part it lacks.
//@ ensures \result === true
export function spotPartPastCount(): boolean {
  const missing = missingParts([1, 4], 2);
  return missing.length === 1 && missing.includes(2);
}
test("spotPartPastCount", () => assert.equal(spotPartPastCount(), true));

// pdd_refute: part_past_count_counted
//@ skip
//@ ensures \result === 0
export function refutePartPastCountCounted(): number {
  return missingParts([1, 4], 2).length;
}

// pdd_spot: a source archive the set holds with its pinned SHA-256 is accepted.
//@ ensures \result === 0
export function spotPinnedSumMatches(): number {
  return wrongSums(["gmp-6.3.0.tar.xz"], ["aa"], ["gmp-6.3.0.tar.xz"], ["aa"]).length;
}
test("spotPinnedSumMatches", () => assert.equal(spotPinnedSumMatches(), 0));

// pdd_spot: a source archive the set holds with another SHA-256 is refused, by its place in the inventory.
//@ ensures \result === true
export function spotPinnedSumDiffers(): boolean {
  const wrong = wrongSums(["jre-sources.tar.gz", "gmp-6.3.0.tar.xz"], ["bb", "aa"], ["gmp-6.3.0.tar.xz", "jre-sources.tar.gz"], ["ab", "bb"]);
  return wrong.length === 1 && wrong.includes(1);
}
test("spotPinnedSumDiffers", () => assert.equal(spotPinnedSumDiffers(), true));

// pdd_refute: other_sum_accepted
//@ skip
//@ ensures \result === 0
export function refuteOtherSumAccepted(): number {
  return wrongSums(["gmp-6.3.0.tar.xz"], ["aa"], ["gmp-6.3.0.tar.xz"], ["ab"]).length;
}

// pdd_spot: a source archive the set lacks has no wrong SHA-256; the inventory check reports it as missing instead.
//@ ensures \result === 0
export function spotAbsentSourceNotWrong(): number {
  return wrongSums(["gmp-6.3.0.tar.xz"], ["aa"], ["jre-sources.tar.gz"], ["ab"]).length;
}
test("spotAbsentSourceNotWrong", () => assert.equal(spotAbsentSourceNotWrong(), 0));

// pdd_spot: the names and SHA-256s are read in step: a name with no SHA-256 beside it, or a SHA-256 or pin with no name, is never a wrong SHA-256.
//@ ensures \result === 0
export function spotSumsReadInStep(): number {
  return wrongSums(["gmp-6.3.0.tar.xz"], ["aa"], ["gmp-6.3.0.tar.xz"], []).length + wrongSums([""], ["aa"], [], ["ab"]).length
    + wrongSums([], ["aa"], [""], ["ab"]).length + wrongSums([""], [], [""], ["ab"]).length;
}
test("spotSumsReadInStep", () => assert.equal(spotSumsReadInStep(), 0));

// pdd_refute: sum_read_out_of_step
//@ skip
//@ ensures \result === 1
export function refuteSumReadOutOfStep(): number {
  return wrongSums(["gmp-6.3.0.tar.xz"], ["aa"], ["gmp-6.3.0.tar.xz"], []).length;
}
