import { test } from "node:test";
import assert from "node:assert/strict";
import {
  boldLabelText, groupKindOf, groupLabelOf, isRefutedTestName, isTestNameText, mergeUnread, namesContracts, planVerdict,
  sectionReferenceOf,
} from "./plan-verdict-rules.ts";

// pdd_spot: a name a contract calls that the Glossary doesn't explain fails the plan.
//@ ensures \result === "fails"
export function spotUnexplainedNameFails(): string {
  return planVerdict(1, 0, 0, true);
}
test("spotUnexplainedNameFails", () => assert.equal(spotUnexplainedNameFails(), "fails"));

// pdd_spot: a shape or test problem fails the plan, even with a contract it couldn't read.
//@ ensures \result === "fails"
export function spotProblemFailsEvenUnread(): string {
  return planVerdict(0, 2, 1, false);
}
test("spotProblemFailsEvenUnread", () => assert.equal(spotProblemFailsEvenUnread(), "fails"));

// pdd_spot: a contract it couldn't read leaves the plan unchecked.
//@ ensures \result === "unchecked"
export function spotUnreadContractUnchecked(): string {
  return planVerdict(0, 0, 1, true);
}
test("spotUnreadContractUnchecked", () => assert.equal(spotUnreadContractUnchecked(), "unchecked"));

// pdd_spot: tests it couldn't read leave the plan unchecked.
//@ ensures \result === "unchecked"
export function spotUnreadTestsUnchecked(): string {
  return planVerdict(0, 0, 0, false);
}
test("spotUnreadTestsUnchecked", () => assert.equal(spotUnreadTestsUnchecked(), "unchecked"));

// pdd_spot: a plan with no problem, whose every contract and test was read, passes.
//@ ensures \result === "passes"
export function spotAllReadPasses(): string {
  return planVerdict(0, 0, 0, true);
}
test("spotAllReadPasses", () => assert.equal(spotAllReadPasses(), "passes"));

// pdd_spot: a contract the second check also couldn't read is named once, with the first check's reason.
//@ ensures \result === 1
export function spotSharedContractNamedOnce(): number {
  return mergeUnread([{ contracts: "rust", reason: "first" }], [{ contracts: "rust", reason: "second" }]).length;
}
test("spotSharedContractNamedOnce", () => assert.equal(spotSharedContractNamedOnce(), 1));

// pdd_spot: a contract only the second check couldn't read is named.
//@ ensures \result === true
export function spotSecondCheckContractNamed(): boolean {
  const merged = mergeUnread([{ contracts: "rust", reason: "first" }], [{ contracts: "c", reason: "second" }]);
  return namesContracts(merged, merged.length, "c");
}
test("spotSecondCheckContractNamed", () => assert.equal(spotSecondCheckContractNamed(), true));

// pdd_spot: a contract the second check names twice keeps the first reason it gave.
//@ ensures \result === "earlier"
export function spotFirstReasonKept(): string {
  return mergeUnread([], [{ contracts: "c", reason: "earlier" }, { contracts: "c", reason: "later" }])[0]!.reason;
}
test("spotFirstReasonKept", () => assert.equal(spotFirstReasonKept(), "earlier"));

// pdd_spot: contracts only the second check couldn't read are added in the order it named them.
//@ ensures \result === "b"
export function spotNewContractsInOrder(): string {
  return mergeUnread([{ contracts: "a", reason: "r" }], [{ contracts: "b", reason: "r" }, { contracts: "c", reason: "r" }, { contracts: "b", reason: "r" }])[1]!.contracts;
}
test("spotNewContractsInOrder", () => assert.equal(spotNewContractsInOrder(), "b"));

// pdd_spot: the bold label Tests reads as Tests.
//@ ensures \result === "Tests"
export function spotBoldTests(): string {
  return boldLabelText("**Tests**");
}
test("spotBoldTests", () => assert.equal(spotBoldTests(), "Tests"));

// pdd_spot: a colon inside the bold is dropped.
//@ ensures \result === "Formal spec"
export function spotColonInsideDropped(): string {
  return boldLabelText("**Formal spec:**");
}
test("spotColonInsideDropped", () => assert.equal(spotColonInsideDropped(), "Formal spec"));

// pdd_spot: a colon after the bold is allowed.
//@ ensures \result === "Formal models"
export function spotColonAfterAllowed(): string {
  return boldLabelText("**Formal models**:");
}
test("spotColonAfterAllowed", () => assert.equal(spotColonAfterAllowed(), "Formal models"));

// pdd_spot: a colon alone in the bold is the label's text.
//@ ensures \result === ":"
export function spotColonAloneKept(): string {
  return boldLabelText("**:**");
}
test("spotColonAloneKept", () => assert.equal(spotColonAloneKept(), ":"));

// pdd_spot: a colon alone in the bold, with a colon after the bold, is the label's text.
//@ ensures \result === ":"
export function spotColonAloneThenColon(): string {
  return boldLabelText("**:**:");
}
test("spotColonAloneThenColon", () => assert.equal(spotColonAloneThenColon(), ":"));

// pdd_spot: a paragraph with no bold is no label.
//@ ensures \result === ""
export function spotPlainTextNoLabel(): string {
  return boldLabelText("Tests");
}
test("spotPlainTextNoLabel", () => assert.equal(spotPlainTextNoLabel(), ""));

// pdd_spot: a bold text holding a * is no label.
//@ ensures \result === ""
export function spotStarInsideNoLabel(): string {
  return boldLabelText("**Te*sts**");
}
test("spotStarInsideNoLabel", () => assert.equal(spotStarInsideNoLabel(), ""));

// pdd_spot: text after the bold is no label.
//@ ensures \result === ""
export function spotTextAfterBoldNoLabel(): string {
  return boldLabelText("**Tests** of the rule");
}
test("spotTextAfterBoldNoLabel", () => assert.equal(spotTextAfterBoldNoLabel(), ""));

// pdd_spot: a bold that never closes is no label.
//@ ensures \result === ""
export function spotUnclosedBoldNoLabel(): string {
  return boldLabelText("**Tests");
}
test("spotUnclosedBoldNoLabel", () => assert.equal(spotUnclosedBoldNoLabel(), ""));

// pdd_spot: Formal models opens a model group.
//@ ensures \result === "model"
export function spotFormalModelsKind(): string {
  return groupKindOf("Formal models");
}
test("spotFormalModelsKind", () => assert.equal(spotFormalModelsKind(), "model"));

// pdd_spot: tests in lower case opens no group.
//@ ensures \result === ""
export function spotLowerTestsNoKind(): string {
  return groupKindOf("tests");
}
test("spotLowerTestsNoKind", () => assert.equal(spotLowerTestsNoKind(), ""));

// pdd_spot: a spec group holding two specs is labeled Formal specs.
//@ ensures \result === "Formal specs"
export function spotTwoSpecsLabel(): string {
  return groupLabelOf("spec", 2);
}
test("spotTwoSpecsLabel", () => assert.equal(spotTwoSpecsLabel(), "Formal specs"));

// pdd_spot: a model group holding one model is labeled Formal model.
//@ ensures \result === "Formal model"
export function spotOneModelLabel(): string {
  return groupLabelOf("model", 1);
}
test("spotOneModelLabel", () => assert.equal(spotOneModelLabel(), "Formal model"));

// pdd_spot: a tests group is labeled Tests whatever it holds.
//@ ensures \result === "Tests"
export function spotTestsLabel(): string {
  return groupLabelOf("tests", 5);
}
test("spotTestsLabel", () => assert.equal(spotTestsLabel(), "Tests"));

// pdd_spot: a numbered heading is named by its § number.
//@ ensures \result === "§2.1 Entrypoint"
export function spotNumberedHeading(): string {
  return sectionReferenceOf("2.1 Entrypoint");
}
test("spotNumberedHeading", () => assert.equal(spotNumberedHeading(), "§2.1 Entrypoint"));

// pdd_spot: any other heading is named in double quotes.
//@ ensures \result === "\"Summary\""
export function spotOtherHeadingQuoted(): string {
  return sectionReferenceOf("Summary");
}
test("spotOtherHeadingQuoted", () => assert.equal(spotOtherHeadingQuoted(), "\"Summary\""));

// pdd_spot: an empty heading is named in double quotes.
//@ ensures \result === "\"\""
export function spotEmptyHeadingQuoted(): string {
  return sectionReferenceOf("");
}
test("spotEmptyHeadingQuoted", () => assert.equal(spotEmptyHeadingQuoted(), "\"\""));

// pdd_spot: refuted_ starts a claim the checker must refuse.
//@ ensures \result === true
export function spotRefutedName(): boolean {
  return isRefutedTestName("refuted_customer_runs_sql");
}
test("spotRefutedName", () => assert.equal(spotRefutedName(), true));

// pdd_spot: Refuted_ with a capital is no claim to refuse.
//@ ensures \result === false
export function spotCapitalRefutedNotRefuted(): boolean {
  return isRefutedTestName("Refuted_customer_runs_sql");
}
test("spotCapitalRefutedNotRefuted", () => assert.equal(spotCapitalRefutedNotRefuted(), false));

// pdd_spot: spot then a capital is a test's name.
//@ ensures \result === true
export function spotCamelSpotName(): boolean {
  return isTestNameText("spotDistance");
}
test("spotCamelSpotName", () => assert.equal(spotCamelSpotName(), true));

// pdd_spot: Spot then a digit is a test's name.
//@ ensures \result === true
export function spotDigitSpotName(): boolean {
  return isTestNameText("Spot9");
}
test("spotDigitSpotName", () => assert.equal(spotDigitSpotName(), true));

// pdd_spot: spot then a lower-case letter is no test's name.
//@ ensures \result === false
export function spotSpotlessNotName(): boolean {
  return isTestNameText("spotless");
}
test("spotSpotlessNotName", () => assert.equal(spotSpotlessNotName(), false));

// pdd_spot: refuted_ and the rest is a test's name.
//@ ensures \result === true
export function spotRefutedTestName(): boolean {
  return isTestNameText("refuted_customer_runs_sql");
}
test("spotRefutedTestName", () => assert.equal(spotRefutedTestName(), true));

// pdd_refute: all_read_stays_unchecked
//@ skip
//@ ensures \result === "unchecked"
export function refuteAllReadStaysUnchecked(): string {
  return planVerdict(0, 0, 0, true);
}

// pdd_refute: unread_contract_passes
//@ skip
//@ ensures \result === "passes"
export function refuteUnreadContractPasses(): string {
  return planVerdict(0, 0, 1, true);
}

// pdd_refute: unread_contract_hides_failure
//@ skip
//@ ensures \result === "unchecked"
export function refuteUnreadContractHidesFailure(): string {
  return planVerdict(1, 0, 1, true);
}

// pdd_refute: shared_contract_named_twice
//@ skip
//@ ensures \result === 2
export function refuteSharedContractNamedTwice(): number {
  return mergeUnread([{ contracts: "rust", reason: "first" }], [{ contracts: "rust", reason: "second" }]).length;
}

// pdd_refute: later_reason_kept
//@ skip
//@ ensures \result === "later"
export function refuteLaterReasonKept(): string {
  const merged = mergeUnread([], [{ contracts: "c", reason: "earlier" }, { contracts: "c", reason: "later" }]);
  return merged.length > 0 ? merged[0]!.reason : "";
}

// pdd_refute: new_contracts_reordered
//@ skip
//@ ensures \result === "c"
export function refuteNewContractsReordered(): string {
  const merged = mergeUnread([{ contracts: "a", reason: "r" }], [{ contracts: "b", reason: "r" }, { contracts: "c", reason: "r" }, { contracts: "b", reason: "r" }]);
  return merged.length > 1 ? merged[1]!.contracts : "";
}

// pdd_refute: unclosed_bold_is_label
//@ skip
//@ ensures \result === "Tests"
export function refuteUnclosedBoldIsLabel(): string {
  return boldLabelText("**Tests");
}

// pdd_refute: colon_inside_kept
//@ skip
//@ ensures \result === "Tests:"
export function refuteColonInsideKept(): string {
  return boldLabelText("**Tests:**");
}

// pdd_refute: star_inside_is_label
//@ skip
//@ ensures \result === "Te*sts"
export function refuteStarInsideIsLabel(): string {
  return boldLabelText("**Te*sts**");
}

// pdd_refute: lower_tests_opens_group
//@ skip
//@ ensures \result === "tests"
export function refuteLowerTestsOpensGroup(): string {
  return groupKindOf("tests");
}

// pdd_refute: one_spec_plural
//@ skip
//@ ensures \result === "Formal specs"
export function refuteOneSpecPlural(): string {
  return groupLabelOf("spec", 1);
}

// pdd_refute: plain_heading_numbered
//@ skip
//@ ensures \result === "§Summary"
export function refutePlainHeadingNumbered(): string {
  return sectionReferenceOf("Summary");
}

// pdd_refute: capital_refuted_refused
//@ skip
//@ ensures \result === true
export function refuteCapitalRefutedRefused(): boolean {
  return isRefutedTestName("Refuted_customer_runs_sql");
}

// pdd_refute: spotless_is_test_name
//@ skip
//@ ensures \result === true
export function refuteSpotlessIsTestName(): boolean {
  return isTestNameText("spotless");
}
