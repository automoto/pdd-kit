import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotClosingLeadingZero,
  spotClosingNoCount,
  spotClosingNoName,
  spotClosingOneError,
  spotClosingOneWarning,
  spotClosingTrailingText,
  spotClosingWithWarnings,
  spotDriftCount,
  spotDriftForm,
  spotDriftSame,
  spotErrorCode,
  spotErrorPlain,
  spotNotErrors,
  spotRunCountShort,
  spotRunCouldNot,
  spotRunCounted,
  spotRunDeadline,
  spotRunExitZero,
  spotRunNoClosing,
  spotRunSignalled,
  spotRunTruncated,
  spotRunTwoClosings,
} from "./account-run-rules.ts";

// The spot functions sit in account-run-rules.ts, beside the readers their contracts name. Each refuted spot below claims
// a wrong answer from a spot function's proved contract, and must not prove.

test("the spots hold in Node", () => {
  assert.equal(spotClosingOneError(), 1);
  assert.equal(spotClosingWithWarnings(), 12);
  assert.equal(spotClosingOneWarning(), 2);
  assert.equal(spotClosingLeadingZero(), 2);
  assert.equal(spotClosingTrailingText(), -1);
  assert.equal(spotClosingNoName(), -1);
  assert.equal(spotClosingNoCount(), -1);
  assert.equal(spotErrorPlain(), true);
  assert.equal(spotErrorCode(), true);
  assert.equal(spotNotErrors(), false);
  assert.equal(spotRunExitZero(), 0);
  assert.equal(spotRunCounted(), 0);
  assert.equal(spotRunCountShort(), 5);
  assert.equal(spotRunTwoClosings(), 5);
  assert.equal(spotRunNoClosing(), 5);
  assert.equal(spotRunTruncated(), 4);
  assert.equal(spotRunSignalled(), 3);
  assert.equal(spotRunDeadline(), 2);
  assert.equal(spotRunCouldNot(), 1);
  assert.equal(spotDriftSame(), 0);
  assert.equal(spotDriftCount(), true);
  assert.equal(spotDriftForm(), true);
});

// pdd_refute: closing_one_error_uncounted
//@ skip
//@ ensures \result === -1
export function refuteClosingOneError(): number {
  return spotClosingOneError();
}

// pdd_refute: closing_counts_warnings
//@ skip
//@ ensures \result === 3
export function refuteClosingWithWarnings(): number {
  return spotClosingWithWarnings();
}

// pdd_refute: closing_one_warning_refused
//@ skip
//@ ensures \result === -1
export function refuteClosingOneWarning(): number {
  return spotClosingOneWarning();
}

// pdd_refute: closing_trailing_text_counted
//@ skip
//@ ensures \result === 2
export function refuteClosingTrailingText(): number {
  return spotClosingTrailingText();
}

// pdd_refute: closing_no_name_counted
//@ skip
//@ ensures \result === 1
export function refuteClosingNoName(): number {
  return spotClosingNoName();
}

// pdd_refute: error_code_refused
//@ skip
//@ ensures \result === false
export function refuteErrorCode(): boolean {
  return spotErrorCode();
}

// pdd_refute: not_errors_counted
//@ skip
//@ ensures \result === true
export function refuteNotErrors(): boolean {
  return spotNotErrors();
}

// pdd_refute: counted_run_cut
//@ skip
//@ ensures \result === 5
export function refuteRunCounted(): number {
  return spotRunCounted();
}

// pdd_refute: short_count_accepted
//@ skip
//@ ensures \result === 0
export function refuteRunCountShort(): number {
  return spotRunCountShort();
}

// pdd_refute: two_closings_accepted
//@ skip
//@ ensures \result === 0
export function refuteRunTwoClosings(): number {
  return spotRunTwoClosings();
}

// pdd_refute: truncated_run_accepted
//@ skip
//@ ensures \result === 0
export function refuteRunTruncated(): number {
  return spotRunTruncated();
}

// pdd_refute: deadline_after_signal
//@ skip
//@ ensures \result === 3
export function refuteRunDeadline(): number {
  return spotRunDeadline();
}

// pdd_refute: same_logs_drifted
//@ skip
//@ ensures \result === 1
export function refuteDriftSame(): number {
  return spotDriftSame();
}

// pdd_refute: drifted_form_unnamed
//@ skip
//@ ensures \result === false
export function refuteDriftForm(): boolean {
  return spotDriftForm();
}
