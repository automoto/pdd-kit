import { test } from "node:test";
import assert from "node:assert/strict";

import { withEvidence, withIncomplete, withNothingToCheck, withObligation, withRefusal, withSource, withUnread } from "./ledger-record-rules.ts";
import { justified } from "./ledger-rules.ts";

// pdd_spot: an obligation is recorded with the kind, key and source given, and its known source refuses nothing.
//@ ensures \result === true
export function spotObligationAsGiven(): boolean {
  const ledger = withObligation({ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }, { sources: ["a.ts"], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] }, "UNKNOWN    a.ts: not a source the account was given");
  return ledger.obligations.length === 1 && ledger.obligations[0]!.kind === "proof" && ledger.obligations[0]!.key === "f" && ledger.obligations[0]!.source === "a.ts" && ledger.refusals.length === 0;
}
test("spotObligationAsGiven", () => assert.equal(spotObligationAsGiven(), true));

// pdd_spot: a source the ledger doesn't hold is added at the end.
//@ ensures \result === 2
export function spotNewSourceAdded(): number {
  return withSource("b.ts", { sources: ["a.ts"], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] }).sources.length;
}
test("spotNewSourceAdded", () => assert.equal(spotNewSourceAdded(), 2));

// pdd_spot: a source recorded again is recorded once.
//@ ensures \result === 1
export function spotRepeatedSourceOnce(): number {
  return withSource("a.ts", { sources: ["a.ts"], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] }).sources.length;
}
test("spotRepeatedSourceOnce", () => assert.equal(spotRepeatedSourceOnce(), 1));

// pdd_spot: an obligation enumerated from a source the account wasn't given adds the line refusing it.
//@ ensures \result === 1
export function spotUnknownSourceRefused(): number {
  return withObligation({ kind: "proof", key: "f", source: "b.ts", where: "b.ts:1" }, { sources: ["a.ts"], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] }, "UNKNOWN    b.ts: not a source the account was given").refusals.length;
}
test("spotUnknownSourceRefused", () => assert.equal(spotUnknownSourceRefused(), 1));

// pdd_spot: evidence is recorded with its kind and key and no source, whatever source it was given.
//@ ensures \result === true
export function spotEvidenceNamesNoSource(): boolean {
  const ledger = withEvidence({ kind: "proof", key: "f", source: "a.ts", where: "audit" }, { sources: ["a.ts"], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] });
  return ledger.evidence.length === 1 && ledger.evidence[0]!.kind === "proof" && ledger.evidence[0]!.key === "f" && ledger.evidence[0]!.source === "";
}
test("spotEvidenceNamesNoSource", () => assert.equal(spotEvidenceNamesNoSource(), true));

// pdd_spot: a source, its obligation and the evidence for it, recorded in turn, give a justified ledger.
//@ ensures \result === true
export function spotRecordedJustified(): boolean {
  const named = withSource("a.ts", { sources: [], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] });
  const owed = withObligation({ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }, named, "UNKNOWN    a.ts: not a source the account was given");
  return justified(withEvidence({ kind: "proof", key: "f", source: "", where: "audit" }, owed));
}
test("spotRecordedJustified", () => assert.equal(spotRecordedJustified(), true));

// pdd_spot: a source declared to hold nothing to check, and nothing else, gives a justified ledger.
//@ ensures \result === true
export function spotNothingToCheckJustified(): boolean {
  const named = withSource("a.ts", { sources: [], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] });
  return justified(withNothingToCheck("a.ts", named, "UNKNOWN    a.ts: not a source the account was given"));
}
test("spotNothingToCheckJustified", () => assert.equal(spotNothingToCheckJustified(), true));

// pdd_spot: a source declared empty that the account wasn't given adds the line refusing it.
//@ ensures \result === 1
export function spotNothingToCheckUnknownRefused(): number {
  return withNothingToCheck("b.ts", { sources: ["a.ts"], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] }, "UNKNOWN    b.ts: not a source the account was given").refusals.length;
}
test("spotNothingToCheckUnknownRefused", () => assert.equal(spotNothingToCheckUnknownRefused(), 1));

// pdd_spot: a refusal recorded into a justified ledger leaves it not justified.
//@ ensures \result === false
export function spotRefusalUnjustifies(): boolean {
  return justified(withRefusal("ESCAPE admit at a.ts:3", { sources: ["a.ts"], empty: ["a.ts"], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] }));
}
test("spotRefusalUnjustifies", () => assert.equal(spotRefusalUnjustifies(), false));

// pdd_spot: an unread tool record recorded into a justified ledger leaves it not justified.
//@ ensures \result === false
export function spotUnreadUnjustifies(): boolean {
  return justified(withUnread("UNREAD     nm: a line it can't read", { sources: ["a.ts"], empty: ["a.ts"], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] }));
}
test("spotUnreadUnjustifies", () => assert.equal(spotUnreadUnjustifies(), false));

// pdd_spot: an incomplete read recorded into a justified ledger leaves it not justified.
//@ ensures \result === false
export function spotIncompleteUnjustifies(): boolean {
  return justified(withIncomplete("INCOMPLETE b.o can't be read", { sources: ["a.ts"], empty: ["a.ts"], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] }));
}
test("spotIncompleteUnjustifies", () => assert.equal(spotIncompleteUnjustifies(), false));

// pdd_spot: a refusal is added after the ones before it, none of which it removes.
//@ ensures \result === 2
export function spotRefusalAddsOne(): number {
  return withRefusal("ESCAPE sorry at a.ts:4", { sources: ["a.ts"], empty: [], obligations: [], evidence: [], refusals: ["ESCAPE admit at a.ts:3"], unread: [], incomplete: [] }).refusals.length;
}
test("spotRefusalAddsOne", () => assert.equal(spotRefusalAddsOne(), 2));

// pdd_refute: repeated_source_twice
//@ skip
//@ ensures \result === 2
export function refuteRepeatedSourceTwice(): number {
  return withSource("a.ts", { sources: ["a.ts"], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] }).sources.length;
}

// pdd_refute: unknown_source_accepted
//@ skip
//@ ensures \result === 0
export function refuteUnknownSourceAccepted(): number {
  return withObligation({ kind: "proof", key: "f", source: "b.ts", where: "b.ts:1" }, { sources: ["a.ts"], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] }, "UNKNOWN    b.ts: not a source the account was given").refusals.length;
}

// pdd_refute: evidence_keeps_source
//@ skip
//@ ensures \result === true
export function refuteEvidenceKeepsSource(): boolean {
  const ledger = withEvidence({ kind: "proof", key: "f", source: "a.ts", where: "audit" }, { sources: ["a.ts"], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] });
  return ledger.evidence.length === 1 && ledger.evidence[0]!.source === "a.ts";
}

// pdd_refute: refusal_keeps_justified
//@ skip
//@ ensures \result === true
export function refuteRefusalKeepsJustified(): boolean {
  return justified(withRefusal("ESCAPE admit at a.ts:3", { sources: ["a.ts"], empty: ["a.ts"], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] }));
}

// pdd_refute: refusal_replaces_earlier
//@ skip
//@ ensures \result === 1
export function refuteRefusalReplacesEarlier(): number {
  return withRefusal("ESCAPE sorry at a.ts:4", { sources: ["a.ts"], empty: [], obligations: [], evidence: [], refusals: ["ESCAPE admit at a.ts:3"], unread: [], incomplete: [] }).refusals.length;
}
