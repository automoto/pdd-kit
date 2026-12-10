import { test } from "node:test";
import assert from "node:assert/strict";
import { allFolderChars, allLowerHexDigits, isFolderChar, isFolderName, isFullCommit, isLetterOrDigit, isLinkEntry, isLowerHexDigit, isPinnedCheckout } from "./source-rules.ts";

// pdd_spot: the character after 9 is no letter or digit.
//@ ensures \result === false
export function spotLetterAfterNine(): boolean {
  return isLetterOrDigit(":");
}

// pdd_spot: two characters are not one letter.
//@ ensures \result === false
export function spotLetterTwoChars(): boolean {
  return isLetterOrDigit("ab");
}

// pdd_spot: an uppercase A is a letter.
//@ ensures \result === true
export function spotLetterUpperA(): boolean {
  return isLetterOrDigit("A");
}

// pdd_refute: upper_a_refused
//@ skip
//@ ensures \result === false
export function refuteLetterUpperA(): boolean {
  return isLetterOrDigit("A");
}

// pdd_spot: a lowercase z is a letter.
//@ ensures \result === true
export function spotLetterLowerZ(): boolean {
  return isLetterOrDigit("z");
}

// pdd_refute: lower_z_refused
//@ skip
//@ ensures \result === false
export function refuteLetterLowerZ(): boolean {
  return isLetterOrDigit("z");
}

// pdd_spot: an uppercase Z is a letter.
//@ ensures \result === true
export function spotLetterUpperZ(): boolean {
  return isLetterOrDigit("Z");
}

// pdd_spot: a 9 is a digit.
//@ ensures \result === true
export function spotLetterDigitNine(): boolean {
  return isLetterOrDigit("9");
}

// pdd_spot: an underscore is one character of a folder name.
//@ ensures \result === true
export function spotFolderCharUnderscore(): boolean {
  return isFolderChar("_");
}

// pdd_spot: a plus is one character of a folder name.
//@ ensures \result === true
export function spotFolderCharPlus(): boolean {
  return isFolderChar("+");
}

// pdd_spot: a backslash is not.
//@ ensures \result === false
export function spotFolderCharBackslash(): boolean {
  return isFolderChar("\\");
}

// pdd_spot: every character of a version is a folder name character.
//@ ensures \result === true
export function spotAllFolderChars(): boolean {
  return allFolderChars("0.2026.10.04.426d8b0");
}

// pdd_spot: a slash anywhere breaks it.
//@ ensures \result === false
export function spotAllFolderCharsSlash(): boolean {
  return allFolderChars("lean/v4");
}

// pdd_spot: a version is a folder name.
//@ ensures \result === true
export function spotFolderNameVersion(): boolean {
  return isFolderName("v4.34.0");
}

// pdd_refute: version_refused
//@ skip
//@ ensures \result === false
export function refuteFolderNameVersion(): boolean {
  return isFolderName("v4.34.0");
}

// pdd_spot: a name with pluses and a hyphen is a folder name.
//@ ensures \result === true
export function spotFolderNamePlus(): boolean {
  return isFolderName("pal-c++");
}

// pdd_spot: a name starting with an uppercase letter is a folder name.
//@ ensures \result === true
export function spotFolderNameUpperStart(): boolean {
  return isFolderName("Lean4");
}

// pdd_refute: upper_start_refused
//@ skip
//@ ensures \result === false
export function refuteFolderNameUpperStart(): boolean {
  return isFolderName("Lean4");
}

// pdd_spot: a name starting with a digit is a folder name.
//@ ensures \result === true
export function spotFolderNameDigitStart(): boolean {
  return isFolderName("0.2026.10.04");
}

// pdd_spot: a name with an underscore is a folder name.
//@ ensures \result === true
export function spotFolderNameUnderscore(): boolean {
  return isFolderName("lean_v4");
}

// pdd_refute: underscore_refused
//@ skip
//@ ensures \result === false
export function refuteFolderNameUnderscore(): boolean {
  return isFolderName("lean_v4");
}

// pdd_spot: the empty name is no folder name.
//@ ensures \result === false
export function spotFolderNameEmpty(): boolean {
  return isFolderName("");
}

// pdd_refute: empty_accepted
//@ skip
//@ ensures \result === true
export function refuteFolderNameEmpty(): boolean {
  return isFolderName("");
}

// pdd_spot: two dots are no folder name.
//@ ensures \result === false
export function spotFolderNameDotDot(): boolean {
  return isFolderName("..");
}

// pdd_refute: dot_dot_accepted
//@ skip
//@ ensures \result === true
export function refuteFolderNameDotDot(): boolean {
  return isFolderName("..");
}

// pdd_spot: two dots inside a name break it.
//@ ensures \result === false
export function spotFolderNameInnerDots(): boolean {
  return isFolderName("x..y");
}

// pdd_refute: inner_dots_accepted
//@ skip
//@ ensures \result === true
export function refuteFolderNameInnerDots(): boolean {
  return isFolderName("x..y");
}

// pdd_spot: a leading dot is no folder name.
//@ ensures \result === false
export function spotFolderNameHidden(): boolean {
  return isFolderName(".hidden");
}

// pdd_spot: a path is no folder name.
//@ ensures \result === false
export function spotFolderNamePath(): boolean {
  return isFolderName("a/b");
}

// pdd_refute: path_accepted
//@ skip
//@ ensures \result === true
export function refuteFolderNamePath(): boolean {
  return isFolderName("a/b");
}

// pdd_spot: a backslash path is no folder name.
//@ ensures \result === false
export function spotFolderNameBackslash(): boolean {
  return isFolderName("a\\b");
}

// pdd_spot: f is a lowercase hexadecimal digit.
//@ ensures \result === true
export function spotHexDigitF(): boolean {
  return isLowerHexDigit("f");
}

// pdd_spot: g is not.
//@ ensures \result === false
export function spotHexDigitG(): boolean {
  return isLowerHexDigit("g");
}

// pdd_spot: an uppercase A is not.
//@ ensures \result === false
export function spotHexDigitUpper(): boolean {
  return isLowerHexDigit("A");
}

// pdd_spot: every character of a short id is a lowercase hexadecimal digit.
//@ ensures \result === true
export function spotAllHexDigits(): boolean {
  return allLowerHexDigits("426d8b0");
}

// pdd_spot: a commit id is a full commit.
//@ ensures \result === true
export function spotFullCommit(): boolean {
  return isFullCommit("0123456789abcdef0123456789abcdef01234567");
}

// pdd_refute: full_commit_refused
//@ skip
//@ ensures \result === false
export function refuteFullCommit(): boolean {
  return isFullCommit("0123456789abcdef0123456789abcdef01234567");
}

// pdd_spot: 39 digits are no full commit.
//@ ensures \result === false
export function spotFullCommitShort(): boolean {
  return isFullCommit("0123456789abcdef0123456789abcdef0123456");
}

// pdd_refute: short_commit_accepted
//@ skip
//@ ensures \result === true
export function refuteFullCommitShort(): boolean {
  return isFullCommit("0123456789abcdef0123456789abcdef0123456");
}

// pdd_spot: 41 digits are no full commit.
//@ ensures \result === false
export function spotFullCommitLong(): boolean {
  return isFullCommit("0123456789abcdef0123456789abcdef012345678");
}

// pdd_refute: long_commit_accepted
//@ skip
//@ ensures \result === true
export function refuteFullCommitLong(): boolean {
  return isFullCommit("0123456789abcdef0123456789abcdef012345678");
}

// pdd_spot: an uppercase commit id is no full commit.
//@ ensures \result === false
export function spotFullCommitUpper(): boolean {
  return isFullCommit("0123456789ABCDEF0123456789abcdef01234567");
}

// pdd_spot: a branch's HEAD is no full commit.
//@ ensures \result === false
export function spotFullCommitBranch(): boolean {
  return isFullCommit("ref: refs/heads/main");
}

// pdd_spot: HEAD at the pinned commit with the pinned origin is the pinned checkout.
//@ ensures \result === true
export function spotPinnedCheckout(): boolean {
  return isPinnedCheckout("0123456789abcdef0123456789abcdef01234567", true, "0123456789abcdef0123456789abcdef01234567", "https://example.org/tool.git", "https://example.org/tool.git");
}

// pdd_refute: pinned_checkout_refused
//@ skip
//@ ensures \result === false
export function refutePinnedCheckout(): boolean {
  return isPinnedCheckout("0123456789abcdef0123456789abcdef01234567", true, "0123456789abcdef0123456789abcdef01234567", "https://example.org/tool.git", "https://example.org/tool.git");
}

// pdd_spot: HEAD at another commit than the pinned one is not.
//@ ensures \result === false
export function spotPinnedCheckoutOtherCommit(): boolean {
  return isPinnedCheckout("1123456789abcdef0123456789abcdef01234567", true, "0123456789abcdef0123456789abcdef01234567", "https://example.org/tool.git", "https://example.org/tool.git");
}

// pdd_refute: other_commit_accepted
//@ skip
//@ ensures \result === true
export function refutePinnedCheckoutOtherCommit(): boolean {
  return isPinnedCheckout("1123456789abcdef0123456789abcdef01234567", true, "0123456789abcdef0123456789abcdef01234567", "https://example.org/tool.git", "https://example.org/tool.git");
}

// pdd_spot: a HEAD of 41 digits is not, even when no commit is pinned.
//@ ensures \result === false
export function spotPinnedCheckoutLong(): boolean {
  return isPinnedCheckout("0123456789abcdef0123456789abcdef012345678", false, "", "https://example.org/tool.git", "https://example.org/tool.git");
}

// pdd_refute: long_head_accepted
//@ skip
//@ ensures \result === true
export function refutePinnedCheckoutLong(): boolean {
  return isPinnedCheckout("0123456789abcdef0123456789abcdef012345678", false, "", "https://example.org/tool.git", "https://example.org/tool.git");
}

// pdd_spot: a source that pins no commit takes any detached HEAD from its repository.
//@ ensures \result === true
export function spotPinnedCheckoutUnpinned(): boolean {
  return isPinnedCheckout("1123456789abcdef0123456789abcdef01234567", false, "", "https://example.org/tool.git", "https://example.org/tool.git");
}

// pdd_spot: a branch's HEAD is not, even when no commit is pinned.
//@ ensures \result === false
export function spotPinnedCheckoutBranch(): boolean {
  return isPinnedCheckout("ref: refs/heads/main", false, "", "https://example.org/tool.git", "https://example.org/tool.git");
}

// pdd_refute: branch_accepted
//@ skip
//@ ensures \result === true
export function refutePinnedCheckoutBranch(): boolean {
  return isPinnedCheckout("ref: refs/heads/main", false, "", "https://example.org/tool.git", "https://example.org/tool.git");
}

// pdd_spot: another repository's checkout of the pinned commit is not.
//@ ensures \result === false
export function spotPinnedCheckoutFork(): boolean {
  return isPinnedCheckout("0123456789abcdef0123456789abcdef01234567", true, "0123456789abcdef0123456789abcdef01234567", "https://example.org/tool-fork.git", "https://example.org/tool.git");
}

// pdd_refute: fork_accepted
//@ skip
//@ ensures \result === true
export function refutePinnedCheckoutFork(): boolean {
  return isPinnedCheckout("0123456789abcdef0123456789abcdef01234567", true, "0123456789abcdef0123456789abcdef01234567", "https://example.org/tool-fork.git", "https://example.org/tool.git");
}

// pdd_spot: a checkout with no origin is not, even beside an empty repository.
//@ ensures \result === false
export function spotPinnedCheckoutNoOrigin(): boolean {
  return isPinnedCheckout("0123456789abcdef0123456789abcdef01234567", false, "", "", "");
}

// pdd_refute: no_origin_accepted
//@ skip
//@ ensures \result === true
export function refutePinnedCheckoutNoOrigin(): boolean {
  return isPinnedCheckout("0123456789abcdef0123456789abcdef01234567", false, "", "", "");
}

// pdd_spot: a symbolic link's tree entry is a link entry.
//@ ensures \result === true
export function spotLinkEntry(): boolean {
  return isLinkEntry("120000 blob 0123456789abcdef0123456789abcdef01234567\ttest/pal.h");
}

// pdd_spot: a plain file's is not.
//@ ensures \result === false
export function spotLinkEntryFile(): boolean {
  return isLinkEntry("100644 blob 0123456789abcdef0123456789abcdef01234567\tsrc/main.rs");
}

// pdd_refute: file_entry_linked
//@ skip
//@ ensures \result === true
export function refuteLinkEntryFile(): boolean {
  return isLinkEntry("100644 blob 0123456789abcdef0123456789abcdef01234567\tsrc/main.rs");
}

// pdd_spot: a mode followed by a tab, not a space, is not a link entry.
//@ ensures \result === false
export function spotLinkEntryTab(): boolean {
  return isLinkEntry("120000\tblob 0123456789abcdef0123456789abcdef01234567\ttest/pal.h");
}

// pdd_refute: tab_entry_linked
//@ skip
//@ ensures \result === true
export function refuteLinkEntryTab(): boolean {
  return isLinkEntry("120000\tblob 0123456789abcdef0123456789abcdef01234567\ttest/pal.h");
}

// pdd_spot: a seven-digit mode starting 120000 is not.
//@ ensures \result === false
export function spotLinkEntrySevenDigits(): boolean {
  return isLinkEntry("1200000 blob 0123456789abcdef0123456789abcdef01234567\ttest/pal.h");
}

// pdd_spot: an empty entry is not.
//@ ensures \result === false
export function spotLinkEntryEmpty(): boolean {
  return isLinkEntry("");
}

test("spotLetterAfterNine", () => assert.equal(spotLetterAfterNine(), false));
test("spotLetterTwoChars", () => assert.equal(spotLetterTwoChars(), false));
test("spotFolderCharPlus", () => assert.equal(spotFolderCharPlus(), true));
test("spotFolderCharBackslash", () => assert.equal(spotFolderCharBackslash(), false));
test("spotAllFolderChars", () => assert.equal(spotAllFolderChars(), true));
test("spotAllFolderCharsSlash", () => assert.equal(spotAllFolderCharsSlash(), false));
test("spotFolderNameVersion", () => assert.equal(spotFolderNameVersion(), true));
test("spotFolderNamePlus", () => assert.equal(spotFolderNamePlus(), true));
test("spotFolderNameEmpty", () => assert.equal(spotFolderNameEmpty(), false));
test("spotFolderNameDotDot", () => assert.equal(spotFolderNameDotDot(), false));
test("spotFolderNameInnerDots", () => assert.equal(spotFolderNameInnerDots(), false));
test("spotFolderNameHidden", () => assert.equal(spotFolderNameHidden(), false));
test("spotFolderNamePath", () => assert.equal(spotFolderNamePath(), false));
test("spotFolderNameBackslash", () => assert.equal(spotFolderNameBackslash(), false));
test("spotHexDigitF", () => assert.equal(spotHexDigitF(), true));
test("spotHexDigitG", () => assert.equal(spotHexDigitG(), false));
test("spotHexDigitUpper", () => assert.equal(spotHexDigitUpper(), false));
test("spotAllHexDigits", () => assert.equal(spotAllHexDigits(), true));
test("spotFullCommit", () => assert.equal(spotFullCommit(), true));
test("spotFullCommitShort", () => assert.equal(spotFullCommitShort(), false));
test("spotFullCommitUpper", () => assert.equal(spotFullCommitUpper(), false));
test("spotFullCommitBranch", () => assert.equal(spotFullCommitBranch(), false));
test("spotPinnedCheckout", () => assert.equal(spotPinnedCheckout(), true));
test("spotPinnedCheckoutOtherCommit", () => assert.equal(spotPinnedCheckoutOtherCommit(), false));
test("spotPinnedCheckoutUnpinned", () => assert.equal(spotPinnedCheckoutUnpinned(), true));
test("spotPinnedCheckoutBranch", () => assert.equal(spotPinnedCheckoutBranch(), false));
test("spotPinnedCheckoutFork", () => assert.equal(spotPinnedCheckoutFork(), false));
test("spotPinnedCheckoutNoOrigin", () => assert.equal(spotPinnedCheckoutNoOrigin(), false));
test("spotLinkEntry", () => assert.equal(spotLinkEntry(), true));
test("spotLinkEntryFile", () => assert.equal(spotLinkEntryFile(), false));
test("spotLinkEntryEmpty", () => assert.equal(spotLinkEntryEmpty(), false));
test("spotLetterUpperZ", () => assert.equal(spotLetterUpperZ(), true));
test("spotLetterDigitNine", () => assert.equal(spotLetterDigitNine(), true));
test("spotFolderCharUnderscore", () => assert.equal(spotFolderCharUnderscore(), true));
test("spotFolderNameUpperStart", () => assert.equal(spotFolderNameUpperStart(), true));
test("spotFolderNameDigitStart", () => assert.equal(spotFolderNameDigitStart(), true));
test("spotFolderNameUnderscore", () => assert.equal(spotFolderNameUnderscore(), true));
test("spotFullCommitLong", () => assert.equal(spotFullCommitLong(), false));
test("spotPinnedCheckoutLong", () => assert.equal(spotPinnedCheckoutLong(), false));
test("spotLinkEntryTab", () => assert.equal(spotLinkEntryTab(), false));
test("spotLinkEntrySevenDigits", () => assert.equal(spotLinkEntrySevenDigits(), false));
test("spotLetterUpperA", () => assert.equal(spotLetterUpperA(), true));
test("spotLetterLowerZ", () => assert.equal(spotLetterLowerZ(), true));
