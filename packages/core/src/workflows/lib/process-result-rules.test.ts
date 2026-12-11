import assert from "node:assert/strict";
import { test } from "node:test";

import { processFailure, stderrExcerpt, truncationNote } from "./process-result-rules.ts";

// pdd_spot: nothing cut, no note.
//@ ensures \result === true
export function spotNothingCut(): boolean {
  return truncationNote(false, false, 8000) === "";
}
test("spotNothingCut", () => assert.equal(spotNothingCut(), true));

// pdd_spot: both cut, stdout first.
//@ ensures \result === true
export function spotBothCut(): boolean {
  return truncationNote(true, true, 8000) === "its stdout was cut short and only the last 8000 characters of its stderr were kept";
}
test("spotBothCut", () => assert.equal(spotBothCut(), true));

// pdd_spot: only the stderr cut.
//@ ensures \result === true
export function spotStderrCut(): boolean {
  return truncationNote(false, true, 8000) === "only the last 8000 characters of its stderr were kept";
}
test("spotStderrCut", () => assert.equal(spotStderrCut(), true));

// pdd_spot: an empty stderr shows nothing.
//@ ensures \result === true
export function spotEmptyStderr(): boolean {
  return stderrExcerpt("", true) === "";
}
test("spotEmptyStderr", () => assert.equal(spotEmptyStderr(), true));

// pdd_spot: a short stderr shows whole, with no note.
//@ ensures \result === true
export function spotShortStderr(): boolean {
  return stderrExcerpt("no such file", false) === ": no such file";
}
test("spotShortStderr", () => assert.equal(spotShortStderr(), true));

// pdd_spot: a short stderr that was already cut says how much it shows.
//@ ensures \result === true
export function spotShortCutStderr(): boolean {
  return stderrExcerpt("tail of it", true) === " (stderr cut to its last 10 characters): tail of it";
}
test("spotShortCutStderr", () => assert.equal(spotShortCutStderr(), true));

// pdd_spot: a stderr of exactly 500 characters shows whole, with no note.
//@ ensures \result === true
export function spotStderr500(): boolean {
  const fifty = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN";
  const stderr = fifty + fifty + fifty + fifty + fifty + fifty + fifty + fifty + fifty + fifty;
  return stderrExcerpt(stderr, false) === ": " + stderr;
}
test("spotStderr500", () => assert.equal(spotStderr500(), true));

// pdd_spot: a stderr of 501 characters shows its last 500, and says so.
//@ ensures \result === true
export function spotStderr501(): boolean {
  const fifty = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN";
  const stderr = "!" + fifty + fifty + fifty + fifty + fifty + fifty + fifty + fifty + fifty + fifty;
  return stderrExcerpt(stderr, false) === " (stderr cut to its last 500 characters): " + fifty + fifty + fifty + fifty + fifty + fifty + fifty + fifty + fifty + fifty;
}
test("spotStderr501", () => assert.equal(spotStderr501(), true));

// pdd_spot: a start error wins over everything else.
//@ ensures \result === true
export function spotStartError(): boolean {
  return processFailure("spawn ENOENT", true, "1000", "", true, "1", ": boom", true) === "could not start: spawn ENOENT";
}
test("spotStartError", () => assert.equal(spotStartError(), true));

// pdd_spot: a timeout says what it left running.
//@ ensures \result === true
export function spotTimeoutLeftRunning(): boolean {
  return processFailure("", true, "1000", "a process it started may still run", true, "1", "", false) === "timed out after 1000 ms, and a process it started may still run";
}
test("spotTimeoutLeftRunning", () => assert.equal(spotTimeoutLeftRunning(), true));

// pdd_spot: a nonzero exit shows its code and the stderr's excerpt.
//@ ensures \result === true
export function spotNonzeroExit(): boolean {
  return processFailure("", false, "1000", "", true, "2", ": no such file", false) === "exited 2: no such file";
}
test("spotNonzeroExit", () => assert.equal(spotNonzeroExit(), true));

// pdd_spot: a kill by signal says so.
//@ ensures \result === true
export function spotSignalled(): boolean {
  return processFailure("", false, "1000", "", true, "by signal", "", false) === "exited by signal";
}
test("spotSignalled", () => assert.equal(spotSignalled(), true));

// pdd_spot: a clean exit with its stdout cut is a failure.
//@ ensures \result === true
export function spotStdoutCut(): boolean {
  return processFailure("", false, "1000", "", false, "0", "", true) === "printed more output than is kept, so its output was cut short";
}
test("spotStdoutCut", () => assert.equal(spotStdoutCut(), true));

// pdd_spot: a clean exit with all output kept is none.
//@ ensures \result === true
export function spotNoFailure(): boolean {
  return processFailure("", false, "1000", "", false, "0", "", false) === "";
}
test("spotNoFailure", () => assert.equal(spotNoFailure(), true));

// pdd_refute: stderr_before_stdout
//@ skip
//@ ensures \result === true
export function refuteStderrFirst(): boolean {
  return truncationNote(true, true, 8000) === "only the last 8000 characters of its stderr were kept and its stdout was cut short";
}

// pdd_refute: long_stderr_whole
//@ skip
//@ ensures \result === true
export function refuteCutStderrUnmarked(): boolean {
  return stderrExcerpt("tail of it", true) === ": tail of it";
}

// pdd_refute: timeout_over_start_error
//@ skip
//@ ensures \result === true
export function refuteTimeoutFirst(): boolean {
  return processFailure("spawn ENOENT", true, "1000", "", true, "1", "", false) === "timed out after 1000 ms";
}

// pdd_refute: clean_exit_with_cut_stdout_passes
//@ skip
//@ ensures \result === true
export function refuteCutStdoutPasses(): boolean {
  return processFailure("", false, "1000", "", false, "0", "", true) === "";
}

// pdd_refute: exit_over_timeout
//@ skip
//@ ensures \result === true
export function refuteExitOverTimeout(): boolean {
  return processFailure("", true, "1000", "", true, "1", ": boom", false) === "exited 1: boom";
}
