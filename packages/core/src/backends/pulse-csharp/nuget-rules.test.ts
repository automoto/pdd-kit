import assert from "node:assert/strict";
import { test } from "node:test";

import { copyAllowed, hasKey, packageAccepted } from "./nuget-rules.ts";

// pdd_spot: two pinned packages, restored in another order, each with its pinned SHA-256 and a license, may be copied.
//@ ensures \result === true
export function spotPinnedRestoreCopies(): boolean {
  return copyAllowed(["a/1", "b/2"], ["aa", "bb"], ["b/2", "a/1"], [true, true], ["bb", "aa"], [true, true]);
}
test("spotPinnedRestoreCopies", () => assert.equal(spotPinnedRestoreCopies(), true));

// pdd_spot: a restored package no pin names refuses the whole copy, though the pinned one beside it is fine.
//@ ensures \result === false
export function spotUnpinnedRefused(): boolean {
  return copyAllowed(["a/1"], ["aa"], ["a/1", "c/3"], [true, true], ["aa", "cc"], [true, true]);
}
test("spotUnpinnedRefused", () => assert.equal(spotUnpinnedRefused(), false));

// pdd_spot: a .nupkg whose SHA-256 isn't the pinned one refuses the copy.
//@ ensures \result === false
export function spotHashMismatchRefused(): boolean {
  return copyAllowed(["a/1"], ["aa"], ["a/1"], [true], ["ab"], [true]);
}
test("spotHashMismatchRefused", () => assert.equal(spotHashMismatchRefused(), false));

// pdd_spot: a package whose .nupkg couldn't be hashed refuses the copy, whatever SHA-256 is recorded for it.
//@ ensures \result === false
export function spotUnreadNupkgRefused(): boolean {
  return copyAllowed(["a/1"], ["aa"], ["a/1"], [false], ["aa"], [true]);
}
test("spotUnreadNupkgRefused", () => assert.equal(spotUnreadNupkgRefused(), false));

// pdd_spot: a pinned, matching package with no license refuses the copy.
//@ ensures \result === false
export function spotUnlicensedRefused(): boolean {
  return copyAllowed(["a/1"], ["aa"], ["a/1"], [true], ["aa"], [false]);
}
test("spotUnlicensedRefused", () => assert.equal(spotUnlicensedRefused(), false));

// pdd_spot: a pinned package that wasn't restored refuses the copy of the ones that were.
//@ ensures \result === false
export function spotPinNotRestoredRefused(): boolean {
  return copyAllowed(["a/1", "b/2"], ["aa", "bb"], ["a/1"], [true], ["aa"], [true]);
}
test("spotPinNotRestoredRefused", () => assert.equal(spotPinNotRestoredRefused(), false));

// pdd_spot: with nothing pinned and nothing restored, there is nothing to refuse.
//@ ensures \result === true
export function spotNothingPinnedNothingRestored(): boolean {
  return copyAllowed([], [], [], [], [], []);
}
test("spotNothingPinnedNothingRestored", () => assert.equal(spotNothingPinnedNothingRestored(), true));

// pdd_spot: another pin's SHA-256 is no match: a package matches only the pin that names its own key.
//@ ensures \result === false
export function spotOtherPinsHashRefused(): boolean {
  return packageAccepted(["a/1", "b/2"], ["aa", "bb"], "a/1", true, "bb", true);
}
test("spotOtherPinsHashRefused", () => assert.equal(spotOtherPinsHashRefused(), false));

// pdd_spot: a package is matched by its whole key, never by a key it starts.
//@ ensures \result === false
export function spotKeyPrefixIsNoKey(): boolean {
  return hasKey(["a/1", "b/2"], "a/10");
}
test("spotKeyPrefixIsNoKey", () => assert.equal(spotKeyPrefixIsNoKey(), false));

// pdd_spot: a key held at any position is found.
//@ ensures \result === true
export function spotKeyFound(): boolean {
  return hasKey(["a/1", "b/2"], "b/2");
}
test("spotKeyFound", () => assert.equal(spotKeyFound(), true));

// pdd_refute: unpinned_package_copied
//@ skip
//@ ensures \result === true
export function refuteUnpinnedCopied(): boolean {
  return copyAllowed(["a/1"], ["aa"], ["a/1", "c/3"], [true, true], ["aa", "cc"], [true, true]);
}

// pdd_refute: hash_mismatch_copied
//@ skip
//@ ensures \result === true
export function refuteHashMismatchCopied(): boolean {
  return copyAllowed(["a/1"], ["aa"], ["a/1"], [true], ["ab"], [true]);
}

// pdd_refute: unlicensed_package_copied
//@ skip
//@ ensures \result === true
export function refuteUnlicensedCopied(): boolean {
  return copyAllowed(["a/1"], ["aa"], ["a/1"], [true], ["aa"], [false]);
}

// pdd_refute: missing_pin_copied
//@ skip
//@ ensures \result === true
export function refuteMissingPinCopied(): boolean {
  return copyAllowed(["a/1", "b/2"], ["aa", "bb"], ["a/1"], [true], ["aa"], [true]);
}

// pdd_refute: other_pins_hash_matches
//@ skip
//@ ensures \result === true
export function refuteOtherPinsHashMatches(): boolean {
  return packageAccepted(["a/1", "b/2"], ["aa", "bb"], "a/1", true, "bb", true);
}

// pdd_refute: pinned_restore_refused
//@ skip
//@ ensures \result === false
export function refutePinnedRestoreRefused(): boolean {
  return copyAllowed(["a/1", "b/2"], ["aa", "bb"], ["b/2", "a/1"], [true, true], ["bb", "aa"], [true, true]);
}

// pdd_refute: short_found_list_accepted
// One SHA-256 per restored package is what the contract asks for. Here the restore names one package and no SHA-256 is
// given: Lean would read the missing one as "" and match a pin of "", while Node reads undefined and refuses. So the
// contract can't promise this call is copied.
//@ skip
//@ ensures \result === true
export function refuteShortFoundAccepted(): boolean {
  return copyAllowed(["a/1"], [""], ["a/1"], [true], [], [true]);
}
