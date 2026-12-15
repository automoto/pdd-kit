import assert from "node:assert/strict";
import { test } from "node:test";

import { completionDelay } from "./completion-delay.ts";

// pdd_spot: Work doesn't expire.
//@ ensures \result === -1
export function spotWorking(): number {
  return completionDelay("prove.implement", "prove.implement", 1200, 6200);
}
test("spotWorking", () => assert.equal(spotWorking(), -1));

// pdd_spot: A plan waiting for you stays visible.
//@ ensures \result === -1
export function spotWaiting(): number {
  return completionDelay("plan.intent-review", "plan.intent-review", 1200, 99999);
}
test("spotWaiting", () => assert.equal(spotWaiting(), -1));

// pdd_spot: A failure stays visible.
//@ ensures \result === -1
export function spotFailed(): number {
  return completionDelay("failed", "failed", 1200, 1200);
}
test("spotFailed", () => assert.equal(spotFailed(), -1));

// pdd_spot: An old completion doesn't hide new work.
//@ ensures \result === -1
export function spotStaleCompletion(): number {
  return completionDelay("plan.spec", "ship.done", 1200, 7000);
}
test("spotStaleCompletion", () => assert.equal(spotStaleCompletion(), -1));

// pdd_spot: An unconfirmed completion isn't enough.
//@ ensures \result === -1
export function spotMissing(): number {
  return completionDelay("ship.done", "ship.ci", 1200, 7000);
}
test("spotMissing", () => assert.equal(spotMissing(), -1));

// pdd_spot: Clock skew cannot extend one timer past five seconds.
//@ ensures \result === 5000
export function spotFuture(): number {
  return completionDelay("ship.done", "ship.done", 1200, 1199);
}
test("spotFuture", () => assert.equal(spotFuture(), 5000));

// pdd_spot: A fresh completion has five seconds left.
//@ ensures \result === 5000
export function spotJustDone(): number {
  return completionDelay("ship.done", "ship.done", 1200, 1200);
}
test("spotJustDone", () => assert.equal(spotJustDone(), 5000));

// pdd_spot: The last millisecond stays visible.
//@ ensures \result === 1
export function spotLastMillisecond(): number {
  return completionDelay("ship.done", "ship.done", 1200, 6199);
}
test("spotLastMillisecond", () => assert.equal(spotLastMillisecond(), 1));

// pdd_spot: The bar expires at exactly five seconds.
//@ ensures \result === 0
export function spotExpired(): number {
  return completionDelay("ship.done", "ship.done", 1200, 6200);
}
test("spotExpired", () => assert.equal(spotExpired(), 0));

// pdd_spot: Reopening an old plan doesn't restart its countdown.
//@ ensures \result === 0
export function spotReopened(): number {
  return completionDelay("ship.done", "ship.done", 1200, 6201);
}
test("spotReopened", () => assert.equal(spotReopened(), 0));

// pdd_refute: hide_waiting_plan
//@ skip
//@ ensures \result === 0
export function refuteWaitingExpiry(): number {
  return completionDelay("plan.intent-review", "plan.intent-review", 1200, 99999);
}

// pdd_refute: hide_early
//@ skip
//@ ensures \result === 0
export function refuteEarlyExpiry(): number {
  return completionDelay("ship.done", "ship.done", 1200, 6199);
}
