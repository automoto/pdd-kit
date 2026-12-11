import assert from "node:assert/strict";
import { test } from "node:test";

import { isCompletionLine, isDepthFirstLine, isErrorLine, isSimulationLine, isSymmetryLivenessWarning, isTraceHeader, tlcVerdict, uncheckedReasons, type TlcSeen } from "./tlc-outcome-rules.ts";

/** A run as the TLC rule reads it, from the facts that differ from a complete run that found nothing. */
export function runWith(violation: boolean, error: boolean, completed: boolean, counted: boolean, leftOnQueue: number, simulation: boolean, depthFirst: boolean, timedOut: boolean, livenessUnderSymmetry: boolean, checksNothing: boolean, failedExit: boolean): TlcSeen {
  //@ ensures \result.violation === violation && \result.error === error && \result.completed === completed && \result.counted === counted && \result.leftOnQueue === leftOnQueue
  //@ ensures \result.simulation === simulation && \result.depthFirst === depthFirst && \result.timedOut === timedOut && \result.livenessUnderSymmetry === livenessUnderSymmetry && \result.checksNothing === checksNothing && \result.failedExit === failedExit
  return { violation, error, completed, counted, leftOnQueue, simulation, depthFirst, timedOut, livenessUnderSymmetry, checksNothing, failedExit };
}

// pdd_spot: a run that completed, counted no state left on its queue and found nothing is a pass.
//@ ensures \result === "pass"
export function spotCompleteRunPasses(): string {
  return tlcVerdict(runWith(false, false, true, true, 0, false, false, false, false, false, false));
}
test("spotCompleteRunPasses", () => assert.equal(spotCompleteRunPasses(), "pass"));

// pdd_spot: a named violation is a counterexample, even with an error printed and no completion line.
//@ ensures \result === "counterexample"
export function spotViolationWins(): string {
  return tlcVerdict(runWith(true, true, false, false, 0, false, false, false, false, false, true));
}
test("spotViolationWins", () => assert.equal(spotViolationWins(), "counterexample"));

// pdd_spot: an error with no violation is an error.
//@ ensures \result === "error"
export function spotErrorWithoutViolation(): string {
  return tlcVerdict(runWith(false, true, false, false, 0, false, false, false, false, false, true));
}
test("spotErrorWithoutViolation", () => assert.equal(spotErrorWithoutViolation(), "error"));

// pdd_spot: a run that completed and counted, but left 3 states on its queue, is unchecked for the states it left.
//@ ensures \result.includes("left-on-queue") && !\result.includes("not-completed") && !\result.includes("not-counted")
export function spotLeftOnQueue(): string[] {
  return uncheckedReasons(runWith(false, false, true, true, 3, false, false, false, false, false, false));
}
test("spotLeftOnQueue", () => assert.deepEqual(spotLeftOnQueue(), ["left-on-queue"]));

// pdd_spot: a simulation run that printed no completion line and no count is unchecked for all three, and not for a queue.
//@ ensures \result.includes("simulation") && \result.includes("not-completed") && \result.includes("not-counted") && !\result.includes("left-on-queue")
export function spotSimulation(): string[] {
  return uncheckedReasons(runWith(false, false, false, false, 0, true, false, false, false, false, false));
}
test("spotSimulation", () => assert.deepEqual(spotSimulation(), ["simulation", "not-completed", "not-counted"]));

// pdd_spot: an exit other than 0 is a reason when nothing else explains the run.
//@ ensures \result.includes("failed-exit")
export function spotFailedExitAlone(): string[] {
  return uncheckedReasons(runWith(false, false, true, true, 0, false, false, false, false, false, true));
}
test("spotFailedExitAlone", () => assert.deepEqual(spotFailedExitAlone(), ["failed-exit"]));

// pdd_spot: an exit other than 0 after a timeout gives the timeout, not the exit.
//@ ensures \result.includes("timeout") && !\result.includes("failed-exit")
export function spotTimeoutExplainsExit(): string[] {
  return uncheckedReasons(runWith(false, false, true, true, 0, false, false, true, false, false, true));
}
test("spotTimeoutExplainsExit", () => assert.deepEqual(spotTimeoutExplainsExit(), ["timeout"]));

// pdd_spot: liveness checked under symmetry leaves a completed run unchecked.
//@ ensures \result === "unchecked"
export function spotSymmetryLiveness(): string {
  return tlcVerdict(runWith(false, false, true, true, 0, false, false, false, true, false, false));
}
test("spotSymmetryLiveness", () => assert.equal(spotSymmetryLiveness(), "unchecked"));

// pdd_spot: a configuration that checks nothing leaves a completed run unchecked.
//@ ensures \result === "unchecked"
export function spotChecksNothing(): string {
  return tlcVerdict(runWith(false, false, true, true, 0, false, false, false, false, true, false));
}
test("spotChecksNothing", () => assert.equal(spotChecksNothing(), "unchecked"));

// pdd_spot: a depth-first run is unchecked, however it ended.
//@ ensures \result === "unchecked"
export function spotDepthFirst(): string {
  return tlcVerdict(runWith(false, false, true, true, 0, false, true, false, false, false, false));
}
test("spotDepthFirst", () => assert.equal(spotDepthFirst(), "unchecked"));

// pdd_spot: the completion line is TLC's line exactly, and a trace header is no error line.
//@ ensures \result === true
export function spotLines(): boolean {
  return isCompletionLine("Model checking completed. No error has been found.") && !isCompletionLine("Model checking completed.")
    && isErrorLine("Error: Invariant Bounded is violated.") && !isErrorLine("Error: The behavior up to this point is:")
    && isTraceHeader("Error: The following behavior constitutes a counter-example:")
    && isSimulationLine("Running Random Simulation with seed 1 with 1 worker") && !isSimulationLine("Running breadth-first search")
    && isDepthFirstLine("Running depth-first search Model-Checking with seed 1") && !isDepthFirstLine("Running Random Simulation")
    && isSymmetryLivenessWarning("Warning: Declaring symmetry during liveness checking is dangerous. Please check the TLC manual.");
}
test("spotLines", () => assert.equal(spotLines(), true));

// pdd_spot: a complete run that found nothing has no reason at all.
//@ ensures \result.length === 0
export function spotCompleteRunHasNoReason(): string[] {
  return uncheckedReasons(runWith(false, false, true, true, 0, false, false, false, false, false, false));
}
test("spotCompleteRunHasNoReason", () => assert.deepEqual(spotCompleteRunHasNoReason(), []));

// pdd_spot: a depth-first run, liveness under symmetry and a configuration that checks nothing each give their own reason.
//@ ensures \result.includes("depth-first") && \result.includes("liveness-under-symmetry") && \result.includes("checks-nothing")
export function spotMarksGiveReasons(): string[] {
  return uncheckedReasons(runWith(false, false, true, true, 0, false, true, false, true, true, false));
}
test("spotMarksGiveReasons", () => assert.deepEqual(spotMarksGiveReasons(), ["depth-first", "liveness-under-symmetry", "checks-nothing"]));

// pdd_spot: no reason is ever a code outside the nine, here for a run with every unchecked mark.
//@ ensures !\result.includes("stray")
export function spotNoStrayReason(): string[] {
  return uncheckedReasons(runWith(false, false, false, false, 0, true, true, true, true, true, true));
}
test("spotNoStrayReason", () => assert.equal(spotNoStrayReason().includes("stray"), false));

// pdd_spot: a run that never printed the completion line is unchecked, with every other fact of a pass.
//@ ensures \result === "unchecked"
export function spotNotCompletedUnchecked(): string {
  return tlcVerdict(runWith(false, false, false, true, 0, false, false, false, false, false, false));
}
test("spotNotCompletedUnchecked", () => assert.equal(spotNotCompletedUnchecked(), "unchecked"));

// pdd_spot: a simulation run is unchecked, with every other fact of a pass.
//@ ensures \result === "unchecked"
export function spotSimulationUnchecked(): string {
  return tlcVerdict(runWith(false, false, true, true, 0, true, false, false, false, false, false));
}
test("spotSimulationUnchecked", () => assert.equal(spotSimulationUnchecked(), "unchecked"));

// pdd_spot: a run a timeout stopped is unchecked, with every other fact of a pass.
//@ ensures \result === "unchecked"
export function spotTimeoutUnchecked(): string {
  return tlcVerdict(runWith(false, false, true, true, 0, false, false, true, false, false, false));
}
test("spotTimeoutUnchecked", () => assert.equal(spotTimeoutUnchecked(), "unchecked"));

// pdd_spot: a run that exited other than 0 is unchecked, with every other fact of a pass.
//@ ensures \result === "unchecked"
export function spotFailedExitUnchecked(): string {
  return tlcVerdict(runWith(false, false, true, true, 0, false, false, false, false, false, true));
}
test("spotFailedExitUnchecked", () => assert.equal(spotFailedExitUnchecked(), "unchecked"));

// pdd_refute: a_stray_reason_is_named
//@ skip
//@ ensures \result.includes("stray")
export function refuteStrayReason(): string[] {
  return uncheckedReasons(runWith(false, false, false, false, 0, true, true, true, true, true, true));
}

// pdd_refute: left_on_queue_passes
//@ skip
//@ ensures \result === "pass"
export function refuteLeftOnQueuePasses(): string {
  return tlcVerdict(runWith(false, false, true, true, 1, false, false, false, false, false, false));
}

// pdd_refute: error_hides_violation
//@ skip
//@ ensures \result === "error"
export function refuteErrorHidesViolation(): string {
  return tlcVerdict(runWith(true, true, true, true, 0, false, false, false, false, false, false));
}

// pdd_refute: failed_exit_alone_gives_no_reason
//@ skip
//@ ensures \result.length === 0
export function refuteFailedExitSilent(): string[] {
  return uncheckedReasons(runWith(false, false, true, true, 0, false, false, false, false, false, true));
}

// pdd_refute: trace_header_is_an_error
//@ skip
//@ ensures \result === true
export function refuteTraceHeaderIsError(): boolean {
  return isErrorLine("Error: The behavior up to this point is:");
}

// pdd_refute: uncounted_run_passes
//@ skip
//@ ensures \result === "pass"
export function refuteUncountedPasses(): string {
  return tlcVerdict(runWith(false, false, true, false, 0, false, false, false, false, false, false));
}
