import { test } from "node:test";
import assert from "node:assert/strict";

import {
  canState, declaresName, endsWithOne, firstPlace, holdsOne, hostedTail, isLastPart, isMissingTest, isTestsFile,
  isUnknownTest, nextPlace, spotBlankLineEndsReading, spotCodeLineStopsReading, spotCommentsReadUpward,
  spotFirstLineUnmarked, spotMarkedByAttribute, spotMarkedByBlockComment, spotMarkedByLineComment,
  spotMarkerInCodeUnread, startsWithOne,
} from "./plan-test-rules.ts";

// pdd_spot: a test's name is the part of a module's declaration after its last dot.
//@ ensures \result === true
export function spotLastPartAfterDot(): boolean {
  return isLastPart("Loans.spot_renew", "spot_renew");
}

// pdd_spot: a dotted name is never the part after the last dot.
//@ ensures \result === false
export function spotDottedNameNotLastPart(): boolean {
  return isLastPart("Loans.spot_renew", "Loans.spot_renew");
}

// pdd_refute: dotted_name_is_last_part
//@ skip
//@ ensures \result === true
export function refuteDottedNameNotLastPart(): boolean {
  return isLastPart("Loans.spot_renew", "Loans.spot_renew");
}

// pdd_spot: a line comment starts with one of the comment syntax's marks.
//@ ensures \result === true
export function spotStartsWithMark(): boolean {
  return startsWithOne("// pdd_spot: renews", ["#[", "//"]);
}

// pdd_spot: a mark longer than the line never ends it.
//@ ensures \result === false
export function spotMarkLongerThanLine(): boolean {
  return endsWithOne("/", ["*/"]);
}

// pdd_spot: an attribute holds the refuted test's marker.
//@ ensures \result === true
export function spotHoldsMarker(): boolean {
  return holdsOne("#[cfg(pdd_refute = \"renews twice\")]", ["pdd_spot", "pdd_refute"]);
}

// pdd_refute: comments_read_downward
//@ skip
//@ ensures \result === "// a// b"
export function refuteCommentsReadUpward(): string {
  return spotCommentsReadUpward();
}

// pdd_spot: a declaration in a module matches the test a scenario names by the part of its name after the last dot.
//@ ensures \result === true
export function spotDeclaredByLastPart(): boolean {
  return declaresName(["Loans.spot_renew"], "spot_renew");
}

// pdd_spot: a declaration whose name only ends the same way does not.
//@ ensures \result === false
export function spotNotDeclaredBySuffix(): boolean {
  return declaresName(["prespot_renew"], "spot_renew");
}

// pdd_refute: suffix_declares_test
//@ skip
//@ ensures \result === true
export function refuteNotDeclaredBySuffix(): boolean {
  return declaresName(["prespot_renew"], "spot_renew");
}

// pdd_spot: nor does a middle part of a dotted name.
//@ ensures \result === false
export function spotNotDeclaredByMiddlePart(): boolean {
  return declaresName(["Loans.spot_renew.inner"], "spot_renew");
}

// pdd_spot: a proved scenario that names a test no file declares is reported.
//@ ensures \result === true
export function spotUnknownTestReported(): boolean {
  const declared: string[][] = [["spot_other"], []];
  return isUnknownTest(["test", "proved", "spot_renew"], ["proved", "checked", "refuted"], ["spot_renew"], declared);
}

// pdd_refute: unknown_test_passes
//@ skip
//@ ensures \result === false
export function refuteUnknownTestReported(): boolean {
  const declared: string[][] = [["spot_other"], []];
  return isUnknownTest(["test", "proved", "spot_renew"], ["proved", "checked", "refuted"], ["spot_renew"], declared);
}

// pdd_spot: a planned scenario may name a test still to be written.
//@ ensures \result === false
export function spotPlannedTestNotReported(): boolean {
  const declared: string[][] = [["spot_other"]];
  return isUnknownTest(["test", "planned", "spot_renew"], ["proved", "checked", "refuted"], ["spot_renew"], declared);
}

// pdd_refute: planned_test_reported
//@ skip
//@ ensures \result === true
export function refutePlannedTestNotReported(): boolean {
  const declared: string[][] = [["spot_other"]];
  return isUnknownTest(["test", "planned", "spot_renew"], ["proved", "checked", "refuted"], ["spot_renew"], declared);
}

// pdd_spot: a checked scenario whose test some file declares, as part of a dotted name, is not reported.
//@ ensures \result === false
export function spotDeclaredTestNotReported(): boolean {
  const declared: string[][] = [[], ["Loans.spot_renew"]];
  return isUnknownTest(["checked"], ["proved", "checked", "refuted"], ["spot_renew"], declared);
}

// pdd_refute: declared_test_reported
//@ skip
//@ ensures \result === true
export function refuteDeclaredTestNotReported(): boolean {
  const declared: string[][] = [[], ["Loans.spot_renew"]];
  return isUnknownTest(["checked"], ["proved", "checked", "refuted"], ["spot_renew"], declared);
}

// pdd_spot: a scenario that names two tests is not looked up.
//@ ensures \result === false
export function spotTwoNamesNotReported(): boolean {
  return isUnknownTest(["refuted"], ["proved", "checked", "refuted"], ["spot_a", "spot_b"], []);
}

// pdd_spot: a linked file is one of the unit's tests files, whatever it declares.
//@ ensures \result === true
export function spotLinkedTestsFile(): boolean {
  return isTestsFile(true, [], ["spot_renew"], []);
}

// pdd_spot: so is a file that declares a test a scenario names.
//@ ensures \result === true
export function spotDeclaringTestsFile(): boolean {
  return isTestsFile(false, ["helper", "Loans.spot_renew"], ["spot_renew"], ["helper"]);
}

// pdd_spot: a file neither linked nor declaring a named test is not.
//@ ensures \result === false
export function spotOtherFileNotTestsFile(): boolean {
  return isTestsFile(false, ["spot_other"], ["spot_renew"], []);
}

// pdd_spot: nor is a file that declares a named test only by a name a linked file declares too, as another unit's may.
//@ ensures \result === false
export function spotLinkedNameNotTestsFile(): boolean {
  return isTestsFile(false, ["spot_renew", "spot_other"], ["spot_renew"], ["Loans.spot_renew"]);
}

// pdd_refute: shared_name_makes_tests_file
//@ skip
//@ ensures \result === true
export function refuteLinkedNameNotTestsFile(): boolean {
  return isTestsFile(false, ["spot_renew", "spot_other"], ["spot_renew"], ["Loans.spot_renew"]);
}

// pdd_refute: unrelated_file_is_tests_file
//@ skip
//@ ensures \result === true
export function refuteOtherFileNotTestsFile(): boolean {
  return isTestsFile(false, ["spot_other"], ["spot_renew"], []);
}

// pdd_spot: a test no scenario names is reported.
//@ ensures \result === true
export function spotMissingTestReported(): boolean {
  const scenarioTests = ["spot_renew"];
  return isMissingTest(true, "spot_other", "spot_other", scenarioTests);
}

// pdd_refute: unnamed_test_passes
//@ skip
//@ ensures \result === false
export function refuteMissingTestReported(): boolean {
  const scenarioTests = ["spot_renew"];
  return isMissingTest(true, "spot_other", "spot_other", scenarioTests);
}

// pdd_spot: a test a scenario names by the part of its name after the last dot is not.
//@ ensures \result === false
export function spotNamedByLastPartNotMissing(): boolean {
  const scenarioTests = ["spot_renew"];
  return isMissingTest(true, "Loans.spot_renew", "spot_renew", scenarioTests);
}

// pdd_refute: test_named_by_last_part_reported
//@ skip
//@ ensures \result === true
export function refuteNamedByLastPartNotMissing(): boolean {
  const scenarioTests = ["spot_renew"];
  return isMissingTest(true, "Loans.spot_renew", "spot_renew", scenarioTests);
}

// pdd_spot: a declaration that is no test is never reported.
//@ ensures \result === false
export function spotHelperNotMissing(): boolean {
  const scenarioTests: string[] = [];
  return isMissingTest(false, "helper", "helper", scenarioTests);
}

// pdd_refute: marked_declaration_unmarked
//@ skip
//@ ensures \result === false
export function refuteMarkedByLineComment(): boolean {
  return spotMarkedByLineComment();
}

// pdd_refute: marker_read_past_blank_line
//@ skip
//@ ensures \result === true
export function refuteBlankLineEndsReading(): boolean {
  return spotBlankLineEndsReading();
}

// pdd_refute: marker_in_code_read
//@ skip
//@ ensures \result === true
export function refuteMarkerInCodeUnread(): boolean {
  return spotMarkerInCodeUnread();
}

// pdd_spot: a hosted link whose ref holds a slash still finds its file.
//@ ensures \result === 2
export function spotHostedRefWithSlash(): number {
  const known = new Set<string>();
  known.add("src/loans.rs");
  return hostedTail(["feature", "renewals", "src", "loans.rs"], known);
}

// pdd_refute: ref_part_taken_for_folder
//@ skip
//@ ensures \result === 1
export function refuteHostedRefWithSlash(): number {
  const known = new Set<string>();
  known.add("src/loans.rs");
  return hostedTail(["feature", "renewals", "src", "loans.rs"], known);
}

// pdd_spot: the longest tail that is a repository file wins.
//@ ensures \result === 1
export function spotHostedLongestTail(): number {
  const known = new Set<string>();
  known.add("loans.rs");
  known.add("src/loans.rs");
  return hostedTail(["main", "src", "loans.rs"], known);
}

// pdd_refute: shorter_tail_wins
//@ skip
//@ ensures \result === 2
export function refuteHostedLongestTail(): number {
  const known = new Set<string>();
  known.add("loans.rs");
  known.add("src/loans.rs");
  return hostedTail(["main", "src", "loans.rs"], known);
}

// pdd_spot: the ref's first part is never taken for the file.
//@ ensures \result === 0
export function spotHostedRefNotFile(): number {
  const known = new Set<string>();
  known.add("loans.rs");
  return hostedTail(["loans.rs"], known);
}

// pdd_spot: a link to no repository file names none.
//@ ensures \result === 0
export function spotHostedNoFile(): number {
  const known = new Set<string>();
  known.add("src/loans.rs");
  return hostedTail(["main", "docs", "loans.md"], known);
}

// pdd_spot: a promise comment in code can state an invariant.
//@ ensures \result === true
export function spotPromiseStates(): boolean {
  return canState(false, true, false);
}

// pdd_spot: a plain comment in code cannot.
//@ ensures \result === false
export function spotPlainCommentInCode(): boolean {
  return canState(false, false, false);
}

// pdd_refute: plain_comment_states
//@ skip
//@ ensures \result === true
export function refutePlainCommentInCode(): boolean {
  return canState(false, false, false);
}

// pdd_spot: any comment in a model can.
//@ ensures \result === true
export function spotModelCommentStates(): boolean {
  return canState(true, false, false);
}

// pdd_spot: a note never can.
//@ ensures \result === false
export function spotNoteNeverStates(): boolean {
  return canState(true, true, true);
}

// pdd_refute: note_states
//@ skip
//@ ensures \result === true
export function refuteNoteNeverStates(): boolean {
  return canState(true, true, true);
}

// pdd_spot: a name's first contract with no promise comment is where its question points.
//@ ensures \result === "src/loans.rs:3"
export function spotFirstContractAsked(): string {
  return nextPlace(false, "", false, "src/loans.rs:3");
}

// pdd_spot: a later one doesn't move it.
//@ ensures \result === "src/loans.rs:3"
export function spotLaterContractKeepsPlace(): string {
  return nextPlace(true, "src/loans.rs:3", false, "src/renew.rs:9");
}

// pdd_refute: later_contract_moves_question
//@ skip
//@ ensures \result === "src/renew.rs:9"
export function refuteLaterContractKeepsPlace(): string {
  return nextPlace(true, "src/loans.rs:3", false, "src/renew.rs:9");
}

// pdd_spot: a contract of that name with a promise comment drops the question.
//@ ensures \result === ""
export function spotAnnotatedContractDrops(): string {
  return nextPlace(true, "src/loans.rs:3", true, "src/renew.rs:9");
}

// pdd_refute: annotated_contract_keeps_question
//@ skip
//@ ensures \result === "src/loans.rs:3"
export function refuteAnnotatedContractDrops(): string {
  return nextPlace(true, "src/loans.rs:3", true, "src/renew.rs:9");
}

// pdd_spot: and a dropped question stays dropped.
//@ ensures \result === ""
export function spotDroppedStaysDropped(): string {
  return nextPlace(true, "", false, "src/renew.rs:9");
}

// pdd_refute: dropped_question_returns
//@ skip
//@ ensures \result === "src/renew.rs:9"
export function refuteDroppedStaysDropped(): string {
  return nextPlace(true, "", false, "src/renew.rs:9");
}

// pdd_spot: the question points at the first of the entrypoint's names that is asked about.
//@ ensures \result === "src/loans.rs:3"
export function spotFirstPlace(): string {
  return firstPlace(["", "src/loans.rs:3", "src/renew.rs:9"]);
}

// pdd_refute: later_place_chosen
//@ skip
//@ ensures \result === "src/renew.rs:9"
export function refuteFirstPlace(): string {
  return firstPlace(["", "src/loans.rs:3", "src/renew.rs:9"]);
}

// pdd_spot: with no name asked about, there is no question.
//@ ensures \result === ""
export function spotNoPlace(): string {
  return firstPlace(["", ""]);
}

// Each SPOT, run in Node: the eight of the upward reading and the marker rule sit in plan-test-rules.ts.
test("spotCommentsReadUpward", () => assert.equal(spotCommentsReadUpward(), "// b// a"));
test("spotCodeLineStopsReading", () => assert.equal(spotCodeLineStopsReading(), ""));
test("spotMarkedByLineComment", () => assert.equal(spotMarkedByLineComment(), true));
test("spotBlankLineEndsReading", () => assert.equal(spotBlankLineEndsReading(), false));
test("spotMarkedByBlockComment", () => assert.equal(spotMarkedByBlockComment(), true));
test("spotMarkedByAttribute", () => assert.equal(spotMarkedByAttribute(), true));
test("spotMarkerInCodeUnread", () => assert.equal(spotMarkerInCodeUnread(), false));
test("spotFirstLineUnmarked", () => assert.equal(spotFirstLineUnmarked(), false));
test("spotLastPartAfterDot", () => assert.equal(spotLastPartAfterDot(), true));
test("spotDottedNameNotLastPart", () => assert.equal(spotDottedNameNotLastPart(), false));
test("spotStartsWithMark", () => assert.equal(spotStartsWithMark(), true));
test("spotMarkLongerThanLine", () => assert.equal(spotMarkLongerThanLine(), false));
test("spotHoldsMarker", () => assert.equal(spotHoldsMarker(), true));
test("spotDeclaredByLastPart", () => assert.equal(spotDeclaredByLastPart(), true));
test("spotNotDeclaredBySuffix", () => assert.equal(spotNotDeclaredBySuffix(), false));
test("spotNotDeclaredByMiddlePart", () => assert.equal(spotNotDeclaredByMiddlePart(), false));
test("spotUnknownTestReported", () => assert.equal(spotUnknownTestReported(), true));
test("spotPlannedTestNotReported", () => assert.equal(spotPlannedTestNotReported(), false));
test("spotDeclaredTestNotReported", () => assert.equal(spotDeclaredTestNotReported(), false));
test("spotTwoNamesNotReported", () => assert.equal(spotTwoNamesNotReported(), false));
test("spotLinkedTestsFile", () => assert.equal(spotLinkedTestsFile(), true));
test("spotDeclaringTestsFile", () => assert.equal(spotDeclaringTestsFile(), true));
test("spotOtherFileNotTestsFile", () => assert.equal(spotOtherFileNotTestsFile(), false));
test("spotMissingTestReported", () => assert.equal(spotMissingTestReported(), true));
test("spotNamedByLastPartNotMissing", () => assert.equal(spotNamedByLastPartNotMissing(), false));
test("spotHelperNotMissing", () => assert.equal(spotHelperNotMissing(), false));
test("spotHostedRefWithSlash", () => assert.equal(spotHostedRefWithSlash(), 2));
test("spotHostedLongestTail", () => assert.equal(spotHostedLongestTail(), 1));
test("spotHostedRefNotFile", () => assert.equal(spotHostedRefNotFile(), 0));
test("spotHostedNoFile", () => assert.equal(spotHostedNoFile(), 0));
test("spotPromiseStates", () => assert.equal(spotPromiseStates(), true));
test("spotPlainCommentInCode", () => assert.equal(spotPlainCommentInCode(), false));
test("spotModelCommentStates", () => assert.equal(spotModelCommentStates(), true));
test("spotNoteNeverStates", () => assert.equal(spotNoteNeverStates(), false));
test("spotFirstContractAsked", () => assert.equal(spotFirstContractAsked(), "src/loans.rs:3"));
test("spotLaterContractKeepsPlace", () => assert.equal(spotLaterContractKeepsPlace(), "src/loans.rs:3"));
test("spotAnnotatedContractDrops", () => assert.equal(spotAnnotatedContractDrops(), ""));
test("spotDroppedStaysDropped", () => assert.equal(spotDroppedStaysDropped(), ""));
test("spotFirstPlace", () => assert.equal(spotFirstPlace(), "src/loans.rs:3"));
test("spotNoPlace", () => assert.equal(spotNoPlace(), ""));
