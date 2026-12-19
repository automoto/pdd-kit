import assert from "node:assert/strict";
import { test } from "node:test";
import { milestoneLabel, milestoneShortName, statusMarkOf } from "./marks.ts";

// The contracts of marks.ts name only their parameters, so these spots hold through them alone.

// pdd_spot: In ASCII the current step is marked [>].
//@ ensures \result === "[>]"
export function spotAsciiNow(): string {
  return statusMarkOf("now", true);
}

// pdd_spot: In Unicode a stopped step is marked ✗.
//@ ensures \result === "✗"
export function spotUnicodeStopped(): string {
  return statusMarkOf("stopped", false);
}

// pdd_spot: The sixth milestone is the code and its proof.
//@ ensures \result === "code+proof"
export function spotSixthMilestone(): string {
  return milestoneShortName(5);
}

// pdd_spot: Past the eighth milestone there is no name.
//@ ensures \result === ""
export function spotPastTheLast(): string {
  return milestoneShortName(8);
}

// pdd_spot: In Unicode a done step is marked ✓.
//@ ensures \result === "✓"
export function spotUnicodeDone(): string {
  return statusMarkOf("done", false);
}

// pdd_spot: In ASCII a step still to do is marked [ ].
//@ ensures \result === "[ ]"
export function spotAsciiToDo(): string {
  return statusMarkOf("to-do", true);
}

// pdd_spot: The first milestone's label asks what it should do, and how to check it.
//@ ensures \result === "What it should do, and how to check it"
export function spotFirstLabel(): string {
  return milestoneLabel(0);
}

// pdd_spot: The seventh milestone's label is the proof passing security testing.
//@ ensures \result === "Proof passes security testing"
export function spotSeventhLabel(): string {
  return milestoneLabel(6);
}

// pdd_spot: Past the eighth milestone there is no label.
//@ ensures \result === ""
export function spotLabelPastTheLast(): string {
  return milestoneLabel(8);
}

// pdd_spot: Before the first milestone there is no label.
//@ ensures \result === ""
export function spotLabelBeforeTheFirst(): string {
  const before = -1;
  return milestoneLabel(before);
}

test("spotAsciiNow", () => assert.equal(spotAsciiNow(), "[>]"));
test("spotUnicodeStopped", () => assert.equal(spotUnicodeStopped(), "✗"));
test("spotSixthMilestone", () => assert.equal(spotSixthMilestone(), "code+proof"));
test("spotPastTheLast", () => assert.equal(spotPastTheLast(), ""));
test("spotUnicodeDone", () => assert.equal(spotUnicodeDone(), "✓"));
test("spotAsciiToDo", () => assert.equal(spotAsciiToDo(), "[ ]"));
test("spotFirstLabel", () => assert.equal(spotFirstLabel(), "What it should do, and how to check it"));
test("spotSeventhLabel", () => assert.equal(spotSeventhLabel(), "Proof passes security testing"));
test("spotLabelPastTheLast", () => assert.equal(spotLabelPastTheLast(), ""));
test("spotLabelBeforeTheFirst", () => assert.equal(spotLabelBeforeTheFirst(), ""));

// pdd_refute: ascii_keeps_unicode_marks
//@ skip
//@ ensures \result === "●"
export function refuteAsciiNow(): string {
  return statusMarkOf("now", true);
}

// pdd_refute: milestones_counted_from_one
//@ skip
//@ ensures \result === "security"
export function refuteSixthMilestone(): string {
  return milestoneShortName(5);
}

// pdd_refute: done_marked_as_now
//@ skip
//@ ensures \result === "●"
export function refuteUnicodeDone(): string {
  return statusMarkOf("done", false);
}

// pdd_refute: ascii_to_do_is_crossed
//@ skip
//@ ensures \result === "[x]"
export function refuteAsciiToDo(): string {
  return statusMarkOf("to-do", true);
}

// pdd_refute: labels_counted_from_one
//@ skip
//@ ensures \result === "Contracts written and checked"
export function refuteFirstLabel(): string {
  return milestoneLabel(0);
}

// pdd_refute: seventh_label_is_the_code
//@ skip
//@ ensures \result === "Code and its proof"
export function refuteSeventhLabel(): string {
  return milestoneLabel(6);
}

// pdd_refute: labels_wrap_past_the_last
//@ skip
//@ ensures \result === "What it should do, and how to check it"
export function refuteLabelPastTheLast(): string {
  return milestoneLabel(8);
}
