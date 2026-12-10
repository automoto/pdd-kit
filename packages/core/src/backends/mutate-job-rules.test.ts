import { test } from "node:test";
import assert from "node:assert/strict";

import { checkOutcome, reportedLength, rerunsAlone, stoppedReason, takesNext, workerCount, type Outcome, type StopReason } from "./mutate-job-rules.ts";

// Each spot calls a rule and claims its exact answer, which its proof takes from the rule's contract alone: lsc reads an
// imported rule as its contract. Each refuted spot claims a wrong answer from the same call, and must not prove.

//@ declare-type Outcome = "killed" | "survived" | "unviable" | "timeout" | "error"
//@ declare-type StopReason = "none" | "survivor" | "budget" | "sample"

// pdd_spot: a check that exits 0 lets its mutant survive.
//@ ensures \result === "survived"
export function spotExitZeroSurvives(): Outcome {
  return checkOutcome(false, false, false, 0);
}
test("spotExitZeroSurvives", () => assert.equal(spotExitZeroSurvives(), "survived"));

// pdd_refute: exit_zero_kills
//@ skip
//@ ensures \result === "killed"
export function refuteExitZeroSurvives(): Outcome {
  return checkOutcome(false, false, false, 0);
}

// pdd_spot: a check that exits 125 couldn't judge its mutant.
//@ ensures \result === "unviable"
export function spotExit125Unviable(): Outcome {
  return checkOutcome(false, false, false, 125);
}
test("spotExit125Unviable", () => assert.equal(spotExit125Unviable(), "unviable"));

// pdd_refute: exit_125_kills
//@ skip
//@ ensures \result === "killed"
export function refuteExit125Unviable(): Outcome {
  return checkOutcome(false, false, false, 125);
}

// pdd_spot: a check that exits 1 kills its mutant.
//@ ensures \result === "killed"
export function spotExitOneKills(): Outcome {
  return checkOutcome(false, false, false, 1);
}
test("spotExitOneKills", () => assert.equal(spotExitOneKills(), "killed"));

// pdd_spot: a check a signal ended, with no exit code, ended abnormally.
//@ ensures \result === "error"
export function spotSignalIsError(): Outcome {
  return checkOutcome(false, false, true, 0);
}
test("spotSignalIsError", () => assert.equal(spotSignalIsError(), "error"));

// pdd_spot: a check that exits 137, as a killed shell's child does, ended abnormally.
//@ ensures \result === "error"
export function spotExit137IsError(): Outcome {
  return checkOutcome(false, false, false, 137);
}
test("spotExit137IsError", () => assert.equal(spotExit137IsError(), "error"));

// pdd_refute: exit_137_kills
//@ skip
//@ ensures \result === "killed"
export function refuteExit137IsError(): Outcome {
  return checkOutcome(false, false, false, 137);
}

// pdd_spot: a check that exits 128 ended abnormally, as every exit from 128 up does.
//@ ensures \result === "error"
export function spotExit128IsError(): Outcome {
  return checkOutcome(false, false, false, 128);
}
test("spotExit128IsError", () => assert.equal(spotExit128IsError(), "error"));

// pdd_refute: exit_128_kills
//@ skip
//@ ensures \result === "killed"
export function refuteExit128IsError(): Outcome {
  return checkOutcome(false, false, false, 128);
}

// pdd_spot: a check that exits 127, as sh does for a command it can't find, kills its mutant.
//@ ensures \result === "killed"
export function spotExit127Kills(): Outcome {
  return checkOutcome(false, false, false, 127);
}
test("spotExit127Kills", () => assert.equal(spotExit127Kills(), "killed"));

// pdd_refute: exit_127_is_abnormal
//@ skip
//@ ensures \result === "error"
export function refuteExit127Kills(): Outcome {
  return checkOutcome(false, false, false, 127);
}

// pdd_spot: a check whose timeout left processes running ended abnormally, though it timed out.
//@ ensures \result === "error"
export function spotLeftRunningIsError(): Outcome {
  return checkOutcome(true, true, false, 1);
}
test("spotLeftRunningIsError", () => assert.equal(spotLeftRunningIsError(), "error"));

// pdd_refute: left_running_is_a_timeout
//@ skip
//@ ensures \result === "timeout"
export function refuteLeftRunningIsError(): Outcome {
  return checkOutcome(true, true, false, 1);
}

// pdd_spot: a check that timed out timed out, whatever else ended it.
//@ ensures \result === "timeout"
export function spotTimeoutFirst(): Outcome {
  return checkOutcome(false, true, true, 1);
}
test("spotTimeoutFirst", () => assert.equal(spotTimeoutFirst(), "timeout"));

// pdd_refute: abnormal_end_hides_timeout
//@ skip
//@ ensures \result === "error"
export function refuteTimeoutFirst(): Outcome {
  return checkOutcome(false, true, true, 1);
}

// pdd_spot: beside other checks, a timed-out mutant runs again alone.
//@ ensures \result === true
export function spotRerunTimeout(): boolean {
  const outcome: Outcome = "timeout";
  return rerunsAlone(4, outcome);
}
test("spotRerunTimeout", () => assert.equal(spotRerunTimeout(), true));

// pdd_spot: a mutant that timed out running alone isn't run again.
//@ ensures \result === false
export function spotNoRerunWhenAlone(): boolean {
  const outcome: Outcome = "timeout";
  return rerunsAlone(1, outcome);
}
test("spotNoRerunWhenAlone", () => assert.equal(spotNoRerunWhenAlone(), false));

// pdd_refute: alone_timeout_runs_again
//@ skip
//@ ensures \result === true
export function refuteNoRerunWhenAlone(): boolean {
  const outcome: Outcome = "timeout";
  return rerunsAlone(1, outcome);
}

// pdd_spot: a killed mutant isn't run again.
//@ ensures \result === false
export function spotNoRerunKilled(): boolean {
  const outcome: Outcome = "killed";
  return rerunsAlone(4, outcome);
}
test("spotNoRerunKilled", () => assert.equal(spotNoRerunKilled(), false));

// pdd_refute: killed_runs_again
//@ skip
//@ ensures \result === true
export function refuteNoRerunKilled(): boolean {
  const outcome: Outcome = "killed";
  return rerunsAlone(4, outcome);
}

// pdd_spot: eight jobs for five mutants, two of them cached, run three workers.
//@ ensures \result === 3
export function spotWorkersLeft(): number {
  return workerCount(8, 5, 2);
}
test("spotWorkersLeft", () => assert.equal(spotWorkersLeft(), 3));

// pdd_refute: cached_mutants_get_workers
//@ skip
//@ ensures \result === 5
export function refuteWorkersLeft(): number {
  return workerCount(8, 5, 2);
}

// pdd_refute: jobs_and_mutants_ignored
//@ skip
//@ ensures \result === 1
export function refuteWorkersLeftOne(): number {
  return workerCount(8, 5, 2);
}

// pdd_spot: with every mutant cached, one worker still runs.
//@ ensures \result === 1
export function spotWorkersAtLeastOne(): number {
  return workerCount(4, 3, 3);
}
test("spotWorkersAtLeastOne", () => assert.equal(spotWorkersAtLeastOne(), 1));

// pdd_spot: one job for five mutants runs one worker.
//@ ensures \result === 1
export function spotOneJobOneWorker(): number {
  return workerCount(1, 5, 0);
}
test("spotOneJobOneWorker", () => assert.equal(spotOneJobOneWorker(), 1));

// pdd_refute: one_job_runs_every_mutant
//@ skip
//@ ensures \result === 5
export function refuteOneJobOneWorker(): number {
  return workerCount(1, 5, 0);
}

// pdd_spot: four jobs with one mutant left, the other two cached, run one worker.
//@ ensures \result === 1
export function spotOneMutantLeftOneWorker(): number {
  return workerCount(4, 3, 2);
}
test("spotOneMutantLeftOneWorker", () => assert.equal(spotOneMutantLeftOneWorker(), 1));

// pdd_refute: one_mutant_left_gets_every_job
//@ skip
//@ ensures \result === 4
export function refuteOneMutantLeftOneWorker(): number {
  return workerCount(4, 3, 2);
}

// pdd_spot: three jobs for three mutants left run three workers.
//@ ensures \result === 3
export function spotJobsEqualMutants(): number {
  return workerCount(3, 3, 0);
}
test("spotJobsEqualMutants", () => assert.equal(spotJobsEqualMutants(), 3));

// pdd_refute: jobs_equal_to_mutants_run_one
//@ skip
//@ ensures \result === 1
export function refuteJobsEqualMutants(): number {
  return workerCount(3, 3, 0);
}

// pdd_spot: two jobs for ten mutants run two workers.
//@ ensures \result === 2
export function spotWorkersJobs(): number {
  return workerCount(2, 10, 0);
}
test("spotWorkersJobs", () => assert.equal(spotWorkersJobs(), 2));

// pdd_refute: more_workers_than_jobs
//@ skip
//@ ensures \result === 10
export function refuteWorkersJobs(): number {
  return workerCount(2, 10, 0);
}

// pdd_spot: after the caller cancels, a worker takes no mutant.
//@ ensures \result === false
export function spotNoTakeAfterCancel(): boolean {
  return takesNext(0, 5, false, 0, false, true);
}
test("spotNoTakeAfterCancel", () => assert.equal(spotNoTakeAfterCancel(), false));

// pdd_refute: cancelled_run_takes_another
//@ skip
//@ ensures \result === true
export function refuteNoTakeAfterCancel(): boolean {
  return takesNext(0, 5, false, 0, false, true);
}

// pdd_spot: no worker takes a mutant past an iteration run's first survivor.
//@ ensures \result === false
export function spotNoTakePastSurvivor(): boolean {
  return takesNext(3, 5, true, 2, false, false);
}
test("spotNoTakePastSurvivor", () => assert.equal(spotNoTakePastSurvivor(), false));

// pdd_refute: run_continues_past_survivor
//@ skip
//@ ensures \result === true
export function refuteNoTakePastSurvivor(): boolean {
  return takesNext(3, 5, true, 2, false, false);
}

// pdd_spot: a worker takes a mutant before the first survivor.
//@ ensures \result === true
export function spotTakesBeforeSurvivor(): boolean {
  return takesNext(1, 5, true, 2, false, false);
}
test("spotTakesBeforeSurvivor", () => assert.equal(spotTakesBeforeSurvivor(), true));

// pdd_spot: no worker takes a mutant once the budget ran out.
//@ ensures \result === false
export function spotNoTakeAfterBudget(): boolean {
  return takesNext(1, 5, false, 0, true, false);
}
test("spotNoTakeAfterBudget", () => assert.equal(spotNoTakeAfterBudget(), false));

// pdd_spot: the report stops at the first mutant with no outcome.
//@ ensures \result === 1
export function spotReportStopsAtGap(): number {
  const outcomes: Outcome[] = ["killed", "killed", "killed"];
  return reportedLength(outcomes, [true, false, true], false);
}
test("spotReportStopsAtGap", () => assert.equal(spotReportStopsAtGap(), 1));

// pdd_refute: report_skips_a_gap
//@ skip
//@ ensures \result === 2
export function refuteReportStopsAtGap(): number {
  const outcomes: Outcome[] = ["killed", "killed", "killed"];
  return reportedLength(outcomes, [true, false, true], false);
}

// pdd_spot: an iteration run's report ends with its first survivor.
//@ ensures \result === 2
export function spotReportStopsAfterSurvivor(): number {
  const outcomes: Outcome[] = ["killed", "survived", "killed"];
  return reportedLength(outcomes, [true, true, true], true);
}
test("spotReportStopsAfterSurvivor", () => assert.equal(spotReportStopsAfterSurvivor(), 2));

// pdd_refute: report_drops_the_survivor
//@ skip
//@ ensures \result === 1
export function refuteReportStopsAfterSurvivor(): number {
  const outcomes: Outcome[] = ["killed", "survived", "killed"];
  return reportedLength(outcomes, [true, true, true], true);
}

// pdd_spot: a full run reports past a survivor.
//@ ensures \result === 3
export function spotReportFullRun(): number {
  const outcomes: Outcome[] = ["killed", "survived", "killed"];
  return reportedLength(outcomes, [true, true, true], false);
}
test("spotReportFullRun", () => assert.equal(spotReportFullRun(), 3));

// pdd_spot: a partial run with a survivor stopped at it, even with its budget spent.
//@ ensures \result === "survivor"
export function spotStopSurvivor(): StopReason {
  return stoppedReason(2, 5, 1, true);
}
test("spotStopSurvivor", () => assert.equal(spotStopSurvivor(), "survivor"));

// pdd_refute: budget_named_before_survivor
//@ skip
//@ ensures \result === "budget"
export function refuteStopSurvivor(): StopReason {
  return stoppedReason(2, 5, 1, true);
}

// pdd_spot: a partial run with no survivor and its budget spent stopped for the budget.
//@ ensures \result === "budget"
export function spotStopBudget(): StopReason {
  return stoppedReason(2, 5, 0, true);
}
test("spotStopBudget", () => assert.equal(spotStopBudget(), "budget"));

// pdd_spot: a partial run with no survivor and budget left stopped at its sample's size.
//@ ensures \result === "sample"
export function spotStopSample(): StopReason {
  return stoppedReason(2, 5, 0, false);
}
test("spotStopSample", () => assert.equal(spotStopSample(), "sample"));

// pdd_spot: a run that reports every mutant it planned didn't stop.
//@ ensures \result === "none"
export function spotNotStopped(): StopReason {
  return stoppedReason(5, 5, 1, true);
}
test("spotNotStopped", () => assert.equal(spotNotStopped(), "none"));
