import { test } from "node:test";
import assert from "node:assert/strict";

import {
  bindRefusal,
  coveredBy,
  hasControlUnit,
  headerRefusal,
  maskedUnits,
  occurrenceReach,
} from "./secret-rules.ts";

// The spot functions sit here, where lsc reads the rules from their contracts alone, so each spot is proved from its
// rule's contract, never from its code. Each refuted spot below claims a wrong answer from a spot function's proved
// contract, and must not prove.

// pdd_spot: a credential found twice, overlapping, is found at both places: "aa" in "aaa".
//@ ensures \result === 4
export function spotOverlappingFound(): number {
  const reach = occurrenceReach([97, 97, 97], [97, 97]);
  return reach.length === 3 ? reach[0]! + reach[1]! + reach[2]! : -1;
}

// pdd_spot: a credential's unit that only part of it follows is no occurrence: "ab" isn't at the last "a" of "aba".
//@ ensures \result === 0
export function spotPartialNotFound(): number {
  const reach = occurrenceReach([97, 98, 97], [97, 98]);
  return reach.length === 3 ? reach[2]! : -1;
}

// pdd_spot: an occurrence covers the units it reaches and no more: reach 2 at unit 1 of four units covers units 1 and 2.
//@ ensures \result === "0110"
export function spotCoveredReach(): string {
  const covered = coveredBy([0, 2, 0, 0], [false, false, false, false]);
  if (covered.length !== 4) return "";
  return (covered[0]! ? "1" : "0") + (covered[1]! ? "1" : "0") + (covered[2]! ? "1" : "0") + (covered[3]! ? "1" : "0");
}

// pdd_spot: two covered units that touch make one run, written as one mask: "xaby" with "ab" covered is "x", the mask, "y".
//@ ensures \result === 3
export function spotRunOneMask(): number {
  const masked = maskedUnits([120, 97, 98, 121], [false, true, true, false]);
  return masked.units.length;
}

// pdd_spot: a unit that isn't covered is kept at its place: the "y" after the mask.
//@ ensures \result === 121
export function spotKeptAfterMask(): number {
  const masked = maskedUnits([120, 97, 98, 121], [false, true, true, false]);
  return masked.units.length === 3 ? masked.units[2]! : -2;
}

// pdd_spot: a text of one covered unit is that one run, written as one mask.
//@ ensures \result === -1
export function spotSingleUnitMasked(): number {
  const masked = maskedUnits([97], [true]);
  return masked.units.length === 1 ? masked.units[0]! : 0;
}

// pdd_spot: a carriage return is a control character.
//@ ensures \result === true
export function spotCarriageReturnControl(): boolean {
  return hasControlUnit([116, 13, 10]);
}

// pdd_spot: a credential goes to the origin it is bound to over https.
//@ ensures \result === ""
export function spotSentToOwnOrigin(): string {
  return headerRefusal(true, "https://api.github.com", true, "https://api.github.com", "https:", false, false, false);
}

// pdd_spot: a credential with no origin of its own is never sent.
//@ ensures \result === "no origin"
export function spotNoOriginRefused(): string {
  return headerRefusal(false, "", true, "https://api.github.com", "https:", false, false, false);
}

// pdd_spot: an origin that only starts like the bound one is another origin.
//@ ensures \result === "another origin"
export function spotLookAlikeRefused(): string {
  return headerRefusal(true, "https://api.github.com", true, "https://api.github.com.evil.example", "https:", false, false, false);
}

// pdd_spot: plain http to this machine's loopback goes, but not through an HTTP proxy.
//@ ensures \result === "proxy"
export function spotLoopbackProxyRefused(): string {
  return headerRefusal(true, "http://127.0.0.1:4100", true, "http://127.0.0.1:4100", "http:", true, true, false);
}

// pdd_spot: plain http to a host that isn't this machine's loopback is never sent a credential.
//@ ensures \result === "unencrypted"
export function spotPlainHttpOffLoopbackRefused(): string {
  return headerRefusal(true, "http://planner.example", true, "http://planner.example", "http:", false, false, false);
}

// pdd_spot: a credential bound once is never bound again.
//@ ensures \result === "bound already"
export function spotRebindRefused(): string {
  return bindRefusal(true, true, true, true, "https:", false);
}

// pdd_spot: plain http to another host is never bound.
//@ ensures \result === "unencrypted"
export function spotPlainHttpNotBound(): string {
  return bindRefusal(false, true, true, true, "http:", false);
}

// pdd_refute: overlapping_occurrence_missed
//@ skip
//@ ensures \result === 2
export function refuteOverlappingFound(): number {
  return spotOverlappingFound();
}

// pdd_refute: covered_run_unit_kept
//@ skip
//@ ensures \result === 4
export function refuteRunOneMask(): number {
  return spotRunOneMask();
}

// pdd_refute: credential_sent_to_look_alike_origin
//@ skip
//@ ensures \result === ""
export function refuteLookAlikeRefused(): string {
  return spotLookAlikeRefused();
}

// pdd_refute: credential_sent_without_origin
//@ skip
//@ ensures \result === ""
export function refuteNoOriginRefused(): string {
  return spotNoOriginRefused();
}

// pdd_refute: credential_bound_twice
//@ skip
//@ ensures \result === ""
export function refuteRebindRefused(): string {
  return spotRebindRefused();
}

test("the spots answer as their contracts say", () => {
  assert.equal(spotOverlappingFound(), 4);
  assert.equal(spotPartialNotFound(), 0);
  assert.equal(spotCoveredReach(), "0110");
  assert.equal(spotRunOneMask(), 3);
  assert.equal(spotKeptAfterMask(), 121);
  assert.equal(spotCarriageReturnControl(), true);
  assert.equal(spotSentToOwnOrigin(), "");
  assert.equal(spotNoOriginRefused(), "no origin");
  assert.equal(spotLookAlikeRefused(), "another origin");
  assert.equal(spotLoopbackProxyRefused(), "proxy");
  assert.equal(spotRebindRefused(), "bound already");
  assert.equal(spotPlainHttpNotBound(), "unencrypted");
  assert.equal(spotSingleUnitMasked(), -1);
  assert.equal(spotPlainHttpOffLoopbackRefused(), "unencrypted");
});
