import { test } from "node:test";
import assert from "node:assert/strict";

import { marked, missingSources, needsDone, readyModules } from "./fstar-lib-rules.ts";

// The modules of each example are numbered by their place, as check-fstar-lib.mjs numbers them, a need is `needFrom[e]` on
// `needTo[e]`, and a module is checked, or being checked, when its flag is true. The diamond: A (0) needs nothing, B (1)
// and C (2) each need A, and D (3) needs B and C.

// pdd_spot: a module is marked only by a true flag at its own number, never by a number outside the flags.
//@ ensures \result === true
export function spotMarkedOnlyByItsFlag(): boolean {
  return marked([false, true], 1) && !marked([false, true], 0) && !marked([false, true], 2) && !marked([true], 0 - 1);
}

// pdd_spot: a module whose every need is checked is ready, and one with a need left is not.
//@ ensures \result === true
export function spotNeedsDoneOnlyWhenEveryNeedIs(): boolean {
  return needsDone(3, [1, 2, 3, 3], [0, 0, 1, 2], [true, true, true]) && !needsDone(3, [1, 2, 3, 3], [0, 0, 1, 2], [true, true]);
}

// pdd_spot: in a diamond, only the module that needs nothing is ready at first.
//@ ensures \result === true
export function spotDiamondBaseFirst(): boolean {
  const ready = readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [], []);
  return ready.includes(0) && !ready.includes(1) && !ready.includes(2) && !ready.includes(3);
}

// pdd_spot: once the base is checked, both middles are ready together, and the base is never offered again.
//@ ensures \result === true
export function spotDiamondMiddlesTogether(): boolean {
  const ready = readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true], []);
  return ready.includes(1) && ready.includes(2) && !ready.includes(0) && !ready.includes(3);
}

// pdd_spot: a module being checked is not offered again.
//@ ensures \result === true
export function spotDiamondRunningSkipped(): boolean {
  const ready = readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true], [false, true]);
  return ready.includes(2) && !ready.includes(1) && !ready.includes(3);
}

// pdd_spot: the top waits for both middles.
//@ ensures \result === true
export function spotDiamondTopWaitsOnBoth(): boolean {
  const ready = readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true, true], []);
  return ready.includes(2) && !ready.includes(3);
}

// pdd_spot: the top is ready once both middles are checked, and it is the only one.
//@ ensures \result === true
export function spotDiamondTopLast(): boolean {
  const ready = readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true, true, true], []);
  return ready.includes(3) && !ready.includes(0) && !ready.includes(1) && !ready.includes(2);
}

// pdd_spot: the top is offered once, not twice, when it is the only module ready.
//@ ensures \result === 1
export function spotDiamondTopOfferedOnce(): number {
  return readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true, true, true], []).length;
}

// pdd_spot: a module that needs itself is never ready, so the check stops with it left.
//@ ensures \result === 0
export function spotSelfLoopNeverReady(): number {
  return readyModules(["A"], [0], [0], [], []).length;
}

// pdd_spot: in a cycle of three, none is ready, and a module outside it still is.
//@ ensures \result === true
export function spotCycleOfThreeWaits(): boolean {
  const ready = readyModules(["A", "B", "C", "D"], [0, 1, 2], [1, 2, 0], [], []);
  return ready.includes(3) && !ready.includes(0) && !ready.includes(1) && !ready.includes(2);
}

// pdd_spot: once the module outside the cycle is checked, nothing is ready, so the check stops with the cycle left.
//@ ensures \result === 0
export function spotCycleOfThreeStops(): number {
  return readyModules(["A", "B", "C", "D"], [0, 1, 2], [1, 2, 0], [false, false, false, true], []).length;
}

// pdd_spot: a module whose only need is outside the library, already checked there, has no need here and is ready.
//@ ensures \result === true
export function spotNeedOutsideLibraryReady(): boolean {
  return readyModules(["A"], [], [], [], []).includes(0);
}

// pdd_spot: an empty library has no module to check.
//@ ensures \result === 0
export function spotEmptyLibraryNothingReady(): number {
  return readyModules([], [], [], [], []).length;
}

// pdd_spot: a file F* gave no rule for is refused by name, and the files it gave a rule for are not.
//@ ensures \result === true
export function spotMissingSourceRefused(): boolean {
  const missing = missingSources(["A.fst", "A.fsti", "B.fst"], ["A.fst", "B.fst"]);
  return missing.includes("A.fsti") && !missing.includes("A.fst") && !missing.includes("B.fst");
}

// pdd_spot: when F* gives every file a rule, none is missing.
//@ ensures \result === 0
export function spotEveryFileRuled(): number {
  return missingSources(["A.fst", "A.fsti"], ["A.fsti", "A.fst"]).length;
}

// pdd_refute: number_past_flags_marked
//@ skip
//@ ensures \result === true
export function refuteNumberPastFlagsMarked(): boolean {
  return marked([true], 1);
}

// pdd_refute: diamond_top_ready_first
//@ skip
//@ ensures \result === true
export function refuteDiamondTopReadyFirst(): boolean {
  return readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [], []).includes(3);
}

// pdd_refute: top_ready_with_one_middle
//@ skip
//@ ensures \result === true
export function refuteTopReadyWithOneMiddle(): boolean {
  return readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true, true], []).includes(3);
}

// pdd_refute: ready_module_offered_twice
//@ skip
//@ ensures \result === 2
export function refuteReadyModuleOfferedTwice(): number {
  return readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true, true, true], []).length;
}

// pdd_refute: checked_module_offered_again
//@ skip
//@ ensures \result === true
export function refuteCheckedModuleOfferedAgain(): boolean {
  return readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true], []).includes(0);
}

// pdd_refute: running_module_offered_again
//@ skip
//@ ensures \result === true
export function refuteRunningModuleOfferedAgain(): boolean {
  return readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true], [false, true]).includes(1);
}

// pdd_refute: self_loop_ready
//@ skip
//@ ensures \result === true
export function refuteSelfLoopReady(): boolean {
  return readyModules(["A"], [0], [0], [], []).includes(0);
}

// pdd_refute: cycle_module_ready
//@ skip
//@ ensures \result === true
export function refuteCycleModuleReady(): boolean {
  return readyModules(["A", "B", "C", "D"], [0, 1, 2], [1, 2, 0], [false, false, false, true], []).includes(0);
}

// pdd_refute: missing_source_accepted
//@ skip
//@ ensures \result === false
export function refuteMissingSourceAccepted(): boolean {
  return missingSources(["A.fst", "A.fsti", "B.fst"], ["A.fst", "B.fst"]).includes("A.fsti");
}

// pdd_refute: ruled_source_refused
//@ skip
//@ ensures \result === true
export function refuteRuledSourceRefused(): boolean {
  return missingSources(["A.fst", "A.fsti", "B.fst"], ["A.fst", "B.fst"]).includes("A.fst");
}

test("spotMarkedOnlyByItsFlag", () => assert.equal(spotMarkedOnlyByItsFlag(), true));
test("spotNeedsDoneOnlyWhenEveryNeedIs", () => assert.equal(spotNeedsDoneOnlyWhenEveryNeedIs(), true));
test("spotDiamondBaseFirst", () => assert.equal(spotDiamondBaseFirst(), true));
test("spotDiamondMiddlesTogether", () => assert.equal(spotDiamondMiddlesTogether(), true));
test("spotDiamondRunningSkipped", () => assert.equal(spotDiamondRunningSkipped(), true));
test("spotDiamondTopWaitsOnBoth", () => assert.equal(spotDiamondTopWaitsOnBoth(), true));
test("spotDiamondTopLast", () => assert.equal(spotDiamondTopLast(), true));
test("spotDiamondTopOfferedOnce", () => assert.equal(spotDiamondTopOfferedOnce(), 1));
test("spotSelfLoopNeverReady", () => assert.equal(spotSelfLoopNeverReady(), 0));
test("spotCycleOfThreeWaits", () => assert.equal(spotCycleOfThreeWaits(), true));
test("spotCycleOfThreeStops", () => assert.equal(spotCycleOfThreeStops(), 0));
test("spotNeedOutsideLibraryReady", () => assert.equal(spotNeedOutsideLibraryReady(), true));
test("spotEmptyLibraryNothingReady", () => assert.equal(spotEmptyLibraryNothingReady(), 0));
test("spotMissingSourceRefused", () => assert.equal(spotMissingSourceRefused(), true));
test("spotEveryFileRuled", () => assert.equal(spotEveryFileRuled(), 0));
