import assert from "node:assert/strict";
import { test } from "node:test";

import { isSafeGroupId } from "./process-group-rules.ts";

// pdd_spot: 2 is the lowest PID the rule accepts.
//@ ensures \result === true
export function spotLowestPid(): boolean {
  return isSafeGroupId(2, 100, undefined);
}
test("spotLowestPid", () => assert.equal(spotLowestPid(), true));

// pdd_spot: 1, the init process, is refused.
//@ ensures \result === false
export function spotInitPid(): boolean {
  return isSafeGroupId(1, 100, undefined);
}
test("spotInitPid", () => assert.equal(spotInitPid(), false));

// pdd_spot: 2147483647, the largest signed 32-bit PID, is accepted.
//@ ensures \result === true
export function spotHighestPid(): boolean {
  const ownGroup: number | undefined = 200;
  return isSafeGroupId(2147483647, 100, ownGroup);
}
test("spotHighestPid", () => assert.equal(spotHighestPid(), true));

// pdd_spot: 2147483648, which wraps to a negative pid_t, is refused.
//@ ensures \result === false
export function spotWrappingPid(): boolean {
  return isSafeGroupId(2147483648, 100, undefined);
}
test("spotWrappingPid", () => assert.equal(spotWrappingPid(), false));

// pdd_spot: pdd-kit's own PID is refused.
//@ ensures \result === false
export function spotOwnPid(): boolean {
  return isSafeGroupId(100, 100, undefined);
}
test("spotOwnPid", () => assert.equal(spotOwnPid(), false));

// pdd_spot: pdd-kit's own process group is refused when it is known.
//@ ensures \result === false
export function spotKnownOwnGroup(): boolean {
  const ownGroup: number | undefined = 200;
  return isSafeGroupId(200, 100, ownGroup);
}
test("spotKnownOwnGroup", () => assert.equal(spotKnownOwnGroup(), false));

// pdd_spot: another process group is accepted when pdd-kit's own group is known.
//@ ensures \result === true
export function spotOtherGroup(): boolean {
  const ownGroup: number | undefined = 200;
  return isSafeGroupId(300, 100, ownGroup);
}
test("spotOtherGroup", () => assert.equal(spotOtherGroup(), true));

// pdd_spot: when pdd-kit's own group is unknown, a PID that isn't its own is accepted, even one that could be its group.
//@ ensures \result === true
export function spotUnknownGroup(): boolean {
  return isSafeGroupId(200, 100, undefined);
}
test("spotUnknownGroup", () => assert.equal(spotUnknownGroup(), true));

test("isSafeGroupId refuses NaN, a number the proof's integers don't include", () => {
  assert.equal(isSafeGroupId(Number.NaN, 100, undefined), false);
  const ownGroup: number | undefined = 200;
  assert.equal(isSafeGroupId(Number.NaN, 100, ownGroup), false);
});

// pdd_refute: known_own_group_accepted
//@ skip
//@ ensures \result === true
export function refuteKnownOwnGroup(): boolean {
  const ownGroup: number | undefined = 200;
  return isSafeGroupId(200, 100, ownGroup);
}

// pdd_refute: wrapping_pid_accepted
//@ skip
//@ ensures \result === true
export function refuteWrappingPid(): boolean {
  return isSafeGroupId(2147483648, 100, undefined);
}

// pdd_refute: own_pid_accepted
//@ skip
//@ ensures \result === true
export function refuteOwnPid(): boolean {
  return isSafeGroupId(100, 100, undefined);
}

// pdd_refute: unknown_group_refuses_every_pid
//@ skip
//@ ensures \result === false
export function refuteUnknownGroup(): boolean {
  return isSafeGroupId(200, 100, undefined);
}

// pdd_refute: highest_pid_refused
//@ skip
//@ ensures \result === false
export function refuteHighestPid(): boolean {
  const ownGroup: number | undefined = 200;
  return isSafeGroupId(2147483647, 100, ownGroup);
}

// pdd_refute: other_group_refused
//@ skip
//@ ensures \result === false
export function refuteOtherGroup(): boolean {
  const ownGroup: number | undefined = 200;
  return isSafeGroupId(300, 100, ownGroup);
}

// pdd_refute: init_pid_accepted
//@ skip
//@ ensures \result === true
export function refuteInitPid(): boolean {
  return isSafeGroupId(1, 100, undefined);
}

// pdd_refute: lowest_pid_refused
//@ skip
//@ ensures \result === false
export function refuteLowestPid(): boolean {
  return isSafeGroupId(2, 100, undefined);
}
