import assert from "node:assert/strict";
import { test } from "node:test";

import { compareRelease, isSourceCheckout, noticeDecision, updateAction, type NoticeDecision } from "./update-rules.ts";

// pdd_spot: Patch 10 follows patch 9.
//@ ensures \result === 1
export function spotPatchOrder(): number {
  return compareRelease({ major: 0n, minor: 0n, patch: 10n, stable: true }, { major: 0n, minor: 0n, patch: 9n, stable: true });
}
test("spotPatchOrder", () => assert.equal(spotPatchOrder(), 1));

// pdd_spot: A stable release follows its release candidate.
//@ ensures \result === 1
export function spotStableAfterRc(): number {
  return compareRelease({ major: 1n, minor: 0n, patch: 0n, stable: true }, { major: 1n, minor: 0n, patch: 0n, stable: false });
}
test("spotStableAfterRc", () => assert.equal(spotStableAfterRc(), 1));

// pdd_spot: An unmarked copy with a release number is still a checkout.
//@ ensures \result === true
export function spotUnmanaged(): boolean {
  return isSourceCheckout("1.0.0", false);
}
test("spotUnmanaged", () => assert.equal(spotUnmanaged(), true));

// pdd_spot: Only a newer stable release runs the installer.
//@ ensures \result === "install"
export function spotUpgrade(): string {
  return updateAction(true, 1);
}
test("spotUpgrade", () => assert.equal(spotUpgrade(), "install"));

// pdd_spot: An older target leaves the newer install alone.
//@ ensures \result === "newer"
export function spotNoDowngrade(): string {
  const older = -1;
  return updateAction(true, older);
}
test("spotNoDowngrade", () => assert.equal(spotNoDowngrade(), "newer"));

// pdd_spot: The same version needs no update.
//@ ensures \result === "current"
export function spotCurrent(): string {
  return updateAction(true, 0);
}
test("spotCurrent", () => assert.equal(spotCurrent(), "current"));

// pdd_spot: A newer prerelease is not an update target.
//@ ensures \result === "invalid"
export function spotUnstable(): string {
  return updateAction(false, 1);
}
test("spotUnstable", () => assert.equal(spotUnstable(), "invalid"));

// pdd_spot: The same notice and lookup wait the full day.
//@ ensures \result === { lookup: false, show: false }
export function spotNoticeTooSoon(): NoticeDecision {
  return noticeDecision("1.0.0", false, true, 1, true, 1, 1, 86400000);
}
test("spotNoticeTooSoon", () => assert.deepEqual(spotNoticeTooSoon(), { lookup: false, show: false }));

// pdd_spot: At exactly a day both are due again.
//@ ensures \result === { lookup: true, show: true }
export function spotNoticeDue(): NoticeDecision {
  return noticeDecision("1.0.0", false, true, 1, true, 1, 1, 86400001);
}
test("spotNoticeDue", () => assert.deepEqual(spotNoticeDue(), { lookup: true, show: true }));

// pdd_spot: Opting out suppresses even a fresh notice.
//@ ensures \result === { lookup: false, show: false }
export function spotNoticeDisabled(): NoticeDecision {
  const missing = -1;
  return noticeDecision("1.0.0", true, true, 1, false, missing, missing, 0);
}
test("spotNoticeDisabled", () => assert.deepEqual(spotNoticeDisabled(), { lookup: false, show: false }));

// pdd_spot: A checkout neither announces nor checks.
//@ ensures \result === { lookup: false, show: false }
export function spotCheckoutNotice(): NoticeDecision {
  const missing = -1;
  return noticeDecision("0.0.0", false, true, 1, false, missing, missing, 0);
}
test("spotCheckoutNotice", () => assert.deepEqual(spotCheckoutNotice(), { lookup: false, show: false }));

// pdd_refute: PatchOrder
//@ skip
//@ ensures \result === -1
export function refutePatchOrder(): number {
  return compareRelease({ major: 0n, minor: 0n, patch: 10n, stable: true }, { major: 0n, minor: 0n, patch: 9n, stable: true });
}

// pdd_refute: StableAfterRc
//@ skip
//@ ensures \result === 0
export function refuteStableAfterRc(): number {
  return compareRelease({ major: 1n, minor: 0n, patch: 0n, stable: true }, { major: 1n, minor: 0n, patch: 0n, stable: false });
}

// pdd_refute: Unmanaged
//@ skip
//@ ensures \result === false
export function refuteUnmanaged(): boolean {
  return isSourceCheckout("1.0.0", false);
}

// pdd_refute: Upgrade
//@ skip
//@ ensures \result === "current"
export function refuteUpgrade(): string {
  return updateAction(true, 1);
}

// pdd_refute: NoDowngrade
//@ skip
//@ ensures \result === "install"
export function refuteNoDowngrade(): string {
  const older = -1;
  return updateAction(true, older);
}

// pdd_refute: Current
//@ skip
//@ ensures \result === "install"
export function refuteCurrent(): string {
  return updateAction(true, 0);
}

// pdd_refute: Unstable
//@ skip
//@ ensures \result === "install"
export function refuteUnstable(): string {
  return updateAction(false, 1);
}

// pdd_refute: NoticeTooSoon
//@ skip
//@ ensures \result === { lookup: true, show: true }
export function refuteNoticeTooSoon(): NoticeDecision {
  return noticeDecision("1.0.0", false, true, 1, true, 1, 1, 86400000);
}

// pdd_refute: NoticeDue
//@ skip
//@ ensures \result === { lookup: false, show: false }
export function refuteNoticeDue(): NoticeDecision {
  return noticeDecision("1.0.0", false, true, 1, true, 1, 1, 86400001);
}

// pdd_refute: NoticeDisabled
//@ skip
//@ ensures \result === { lookup: false, show: true }
export function refuteNoticeDisabled(): NoticeDecision {
  const missing = -1;
  return noticeDecision("1.0.0", true, true, 1, false, missing, missing, 0);
}

// pdd_refute: CheckoutNotice
//@ skip
//@ ensures \result === { lookup: true, show: false }
export function refuteCheckoutNotice(): NoticeDecision {
  const missing = -1;
  return noticeDecision("0.0.0", false, true, 1, false, missing, missing, 0);
}
