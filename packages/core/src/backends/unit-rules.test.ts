import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotAnchorCut,
  spotAnchorWithoutSecondL,
  spotAstralWidth,
  spotBareColonKept,
  spotCapitalAKept,
  spotCapitalOfTwoCharacters,
  spotColonJoinedRange,
  spotContestNotTest,
  spotDashFirstKept,
  spotDeepestFolder,
  spotDotTestName,
  spotDriveColonKept,
  spotFirstOfEqualFolders,
  spotLeadingDigit,
  spotLineRangeCut,
  spotModuleWords,
  spotNameFirst,
  spotNoFileMentioned,
  spotNonAsciiSplits,
  spotNoWord,
  spotOneLineAnchorCut,
  spotOpenAnchorKept,
  spotPlanOrder,
  spotSlashesNoFolder,
  spotSpecFolderNotTest,
  spotSpecName,
  spotTestFolderFirst,
  spotTestName,
  spotTestPrefix,
  spotTestsFolder,
  spotTestsFolderNamed,
  spotTestSuffix,
  spotTestWithoutExtension,
  spotTrailingDotNotTest,
  spotWholeFolderNames,
  spotZeroInRange,
} from "./unit-rules.ts";

// The spot functions sit in unit-rules.ts, beside the helpers their contracts name: lsc 0.6.6 writes an imported
// function's contract into this module with those helpers unqualified and without their module, so it can't build here.
// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: line_range_kept
//@ skip
//@ ensures \result === "src/a.c:18-27"
export function refuteLineRangeKept(): string {
  return spotLineRangeCut();
}

// pdd_refute: anchor_kept
//@ skip
//@ ensures \result === "src/a.c#L18-L27"
export function refuteAnchorKept(): string {
  return spotAnchorCut();
}

// pdd_refute: first_colon_cuts
//@ skip
//@ ensures \result === "C"
export function refuteFirstColonCuts(): string {
  return spotDriveColonKept();
}

// pdd_refute: bare_colon_cut
//@ skip
//@ ensures \result === "src/a.c"
export function refuteBareColonCut(): string {
  return spotBareColonKept();
}

// pdd_refute: colon_joined_range_kept
//@ skip
//@ ensures \result === "src/a.c:3:4"
export function refuteColonJoinedRangeKept(): string {
  return spotColonJoinedRange();
}

// pdd_refute: dash_first_range_cut
//@ skip
//@ ensures \result === "src/a.c"
export function refuteDashFirstRangeCut(): string {
  return spotDashFirstKept();
}

// pdd_refute: one_line_anchor_kept
//@ skip
//@ ensures \result === "src/a.c#L5"
export function refuteOneLineAnchorKept(): string {
  return spotOneLineAnchorCut();
}

// pdd_refute: anchor_without_second_l_kept
//@ skip
//@ ensures \result === "src/a.c#L18-27"
export function refuteAnchorWithoutSecondLKept(): string {
  return spotAnchorWithoutSecondL();
}

// pdd_refute: open_anchor_cut
//@ skip
//@ ensures \result === "src/a.c"
export function refuteOpenAnchorCut(): string {
  return spotOpenAnchorKept();
}

// pdd_refute: test_folder_first_missed
//@ skip
//@ ensures \result === false
export function refuteTestFolderFirstMissed(): boolean {
  return spotTestFolderFirst();
}

// pdd_refute: tests_folder_missed_by_name
//@ skip
//@ ensures \result === false
export function refuteTestsFolderNamedMissed(): boolean {
  return spotTestsFolderNamed();
}

// pdd_refute: test_prefix_missed
//@ skip
//@ ensures \result === false
export function refuteTestPrefixMissed(): boolean {
  return spotTestPrefix();
}

// pdd_refute: test_suffix_missed
//@ skip
//@ ensures \result === false
export function refuteTestSuffixMissed(): boolean {
  return spotTestSuffix();
}

// pdd_refute: spec_name_missed
//@ skip
//@ ensures \result === false
export function refuteSpecNameMissed(): boolean {
  return spotSpecName();
}

// pdd_refute: dot_test_name_missed
//@ skip
//@ ensures \result === false
export function refuteDotTestNameMissed(): boolean {
  return spotDotTestName();
}

// pdd_refute: trailing_dot_is_test
//@ skip
//@ ensures \result === true
export function refuteTrailingDotIsTest(): boolean {
  return spotTrailingDotNotTest();
}

// pdd_refute: zero_ends_range
//@ skip
//@ ensures \result === "src/a.c:10"
export function refuteZeroEndsRange(): string {
  return spotZeroInRange();
}

// pdd_refute: capital_a_dropped
//@ skip
//@ ensures \result === "ToZ"
export function refuteCapitalADropped(): string {
  return spotCapitalAKept();
}

// pdd_refute: two_characters_capitalized
//@ skip
//@ ensures \result === "Ab"
export function refuteTwoCharactersCapitalized(): string {
  return spotCapitalOfTwoCharacters();
}

// pdd_refute: tests_folder_missed
//@ skip
//@ ensures \result === false
export function refuteTestsFolderMissed(): boolean {
  return spotTestsFolder();
}

// pdd_refute: spec_folder_is_test
//@ skip
//@ ensures \result === true
export function refuteSpecFolderIsTest(): boolean {
  return spotSpecFolderNotTest();
}

// pdd_refute: test_name_missed
//@ skip
//@ ensures \result === false
export function refuteTestNameMissed(): boolean {
  return spotTestName();
}

// pdd_refute: test_without_extension_is_test
//@ skip
//@ ensures \result === true
export function refuteTestWithoutExtension(): boolean {
  return spotTestWithoutExtension();
}

// pdd_refute: contest_is_test
//@ skip
//@ ensures \result === true
export function refuteContestIsTest(): boolean {
  return spotContestNotTest();
}

// pdd_refute: phrase_order_wins
//@ skip
//@ ensures \result === 1
export function refutePhraseOrderWins(): number {
  return spotPlanOrder();
}

// pdd_refute: unmentioned_file_named
//@ skip
//@ ensures \result === 0
export function refuteUnmentionedFileNamed(): number {
  return spotNoFileMentioned();
}

// pdd_refute: file_before_name
//@ skip
//@ ensures \result === 2
export function refuteFileBeforeName(): number {
  return spotNameFirst();
}

// pdd_refute: shallow_folder_wins
//@ skip
//@ ensures \result === 0
export function refuteShallowFolderWins(): number {
  return spotDeepestFolder();
}

// pdd_refute: partial_folder_name_matches
//@ skip
//@ ensures \result === 0
export function refutePartialFolderNameMatches(): number {
  return spotWholeFolderNames();
}

// pdd_refute: last_of_equal_folders_wins
//@ skip
//@ ensures \result === 1
export function refuteLastOfEqualFoldersWins(): number {
  return spotFirstOfEqualFolders();
}

// pdd_refute: astral_key_counted_as_one
//@ skip
//@ ensures \result === 1
export function refuteAstralKeyCountedAsOne(): number {
  return spotAstralWidth();
}

// pdd_refute: slashes_name_a_folder
//@ skip
//@ ensures \result === 0
export function refuteSlashesNameAFolder(): number {
  return spotSlashesNoFolder();
}

// pdd_refute: first_word_lowercase
//@ skip
//@ ensures \result === "sendAChatMessage"
export function refuteFirstWordLowercase(): string {
  return spotModuleWords();
}

// pdd_refute: leading_digit_kept
//@ skip
//@ ensures \result === "2pcCommit"
export function refuteLeadingDigitKept(): string {
  return spotLeadingDigit();
}

// pdd_refute: no_word_empty
//@ skip
//@ ensures \result === ""
export function refuteNoWordEmpty(): string {
  return spotNoWord();
}

// pdd_refute: non_ascii_letter_kept
//@ skip
//@ ensures \result === "CaféAuLait"
export function refuteNonAsciiLetterKept(): string {
  return spotNonAsciiSplits();
}

test("spotLineRangeCut", () => assert.equal(spotLineRangeCut(), "src/a.c"));
test("spotAnchorCut", () => assert.equal(spotAnchorCut(), "src/a.c"));
test("spotDriveColonKept", () => assert.equal(spotDriveColonKept(), "C:/a.c"));
test("spotBareColonKept", () => assert.equal(spotBareColonKept(), "src/a.c:"));
test("spotColonJoinedRange", () => assert.equal(spotColonJoinedRange(), "src/a.c"));
test("spotDashFirstKept", () => assert.equal(spotDashFirstKept(), "src/a.c:-3"));
test("spotOneLineAnchorCut", () => assert.equal(spotOneLineAnchorCut(), "src/a.c"));
test("spotAnchorWithoutSecondL", () => assert.equal(spotAnchorWithoutSecondL(), "src/a.c"));
test("spotOpenAnchorKept", () => assert.equal(spotOpenAnchorKept(), "src/a.c#L18-"));
test("spotTestFolderFirst", () => assert.equal(spotTestFolderFirst(), true));
test("spotTestsFolderNamed", () => assert.equal(spotTestsFolderNamed(), true));
test("spotTestPrefix", () => assert.equal(spotTestPrefix(), true));
test("spotTestSuffix", () => assert.equal(spotTestSuffix(), true));
test("spotSpecName", () => assert.equal(spotSpecName(), true));
test("spotDotTestName", () => assert.equal(spotDotTestName(), true));
test("spotTrailingDotNotTest", () => assert.equal(spotTrailingDotNotTest(), false));
test("spotZeroInRange", () => assert.equal(spotZeroInRange(), "src/a.c"));
test("spotCapitalAKept", () => assert.equal(spotCapitalAKept(), "AToZ"));
test("spotCapitalOfTwoCharacters", () => assert.equal(spotCapitalOfTwoCharacters(), "ab"));
test("spotTestsFolder", () => assert.equal(spotTestsFolder(), true));
test("spotSpecFolderNotTest", () => assert.equal(spotSpecFolderNotTest(), false));
test("spotTestName", () => assert.equal(spotTestName(), true));
test("spotTestWithoutExtension", () => assert.equal(spotTestWithoutExtension(), false));
test("spotContestNotTest", () => assert.equal(spotContestNotTest(), false));
test("spotPlanOrder", () => assert.equal(spotPlanOrder(), 0));
test("spotNoFileMentioned", () => assert.equal(spotNoFileMentioned(), -1));
test("spotNameFirst", () => assert.equal(spotNameFirst(), 0));
test("spotDeepestFolder", () => assert.equal(spotDeepestFolder(), 1));
test("spotWholeFolderNames", () => assert.equal(spotWholeFolderNames(), 1));
test("spotFirstOfEqualFolders", () => assert.equal(spotFirstOfEqualFolders(), 0));
test("spotAstralWidth", () => assert.equal(spotAstralWidth(), 0));
test("spotSlashesNoFolder", () => assert.equal(spotSlashesNoFolder(), -1));
test("spotModuleWords", () => assert.equal(spotModuleWords(), "SendAChatMessage"));
test("spotLeadingDigit", () => assert.equal(spotLeadingDigit(), "U2pcCommit"));
test("spotNoWord", () => assert.equal(spotNoWord(), "Unit"));
test("spotNonAsciiSplits", () => assert.equal(spotNonAsciiSplits(), "CafAuLait"));
