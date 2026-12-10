import { test } from "node:test";
import assert from "node:assert/strict";

import { accountedFor, hasMatch, justified, problemCount } from "./ledger-rules.ts";

// pdd_spot: an obligation is matched by evidence of the same kind and key, wherever each was seen.
//@ ensures \result === true
export function spotSameKindAndKeyMatch(): boolean {
  return hasMatch({ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }, [{ kind: "proof", key: "f", source: "", where: "audit" }]);
}
test("spotSameKindAndKeyMatch", () => assert.equal(spotSameKindAndKeyMatch(), true));

// pdd_spot: evidence of the same key but another kind doesn't match an obligation.
//@ ensures \result === false
export function spotOtherKindNoMatch(): boolean {
  return hasMatch({ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }, [{ kind: "refuted", key: "f", source: "", where: "audit" }]);
}
test("spotOtherKindNoMatch", () => assert.equal(spotOtherKindNoMatch(), false));

// pdd_spot: a source its obligation source declared to hold nothing to check is accounted for.
//@ ensures \result === true
export function spotDeclaredSourceAccounted(): boolean {
  return accountedFor("b.ts", [], ["b.ts"]);
}
test("spotDeclaredSourceAccounted", () => assert.equal(spotDeclaredSourceAccounted(), true));

// pdd_spot: a source with no obligation enumerated from it and no declaration isn't accounted for, whatever other sources hold.
//@ ensures \result === false
export function spotOtherSourceNotAccounted(): boolean {
  return accountedFor("b.ts", [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], []);
}
test("spotOtherSourceNotAccounted", () => assert.equal(spotOtherSourceNotAccounted(), false));

// pdd_spot: an account whose one source's one obligation has evidence of its kind and key, with nothing refused, unread or incomplete, is justified.
//@ ensures \result === true
export function spotCoveredJustified(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }], refusals: [], unread: [], incomplete: [] });
}
test("spotCoveredJustified", () => assert.equal(spotCoveredJustified(), true));

// pdd_spot: an account given no source at all is not justified.
//@ ensures \result === false
export function spotNoSourceRefused(): boolean {
  return justified({ sources: [], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] });
}
test("spotNoSourceRefused", () => assert.equal(spotNoSourceRefused(), false));

// pdd_spot: an account whose one source holds nothing to check, by its obligation source's word, with nothing else wrong, is justified.
//@ ensures \result === true
export function spotDeclaredEmptyJustified(): boolean {
  return justified({ sources: ["a.ts"], empty: ["a.ts"], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] });
}
test("spotDeclaredEmptyJustified", () => assert.equal(spotDeclaredEmptyJustified(), true));

// pdd_spot: an account with every obligation covered but a second source no obligation came from and no declaration names is not justified.
//@ ensures \result === false
export function spotSkippedSourceRefused(): boolean {
  return justified({ sources: ["a.ts", "b.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }], refusals: [], unread: [], incomplete: [] });
}
test("spotSkippedSourceRefused", () => assert.equal(spotSkippedSourceRefused(), false));

// pdd_spot: an account with every obligation covered but one tool record it couldn't read is not justified.
//@ ensures \result === false
export function spotUnreadRefused(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }], refusals: [], unread: ["nm -P lists a symbol of class ?"], incomplete: [] });
}
test("spotUnreadRefused", () => assert.equal(spotUnreadRefused(), false));

// pdd_spot: an account with every obligation covered but one source it couldn't read whole is not justified.
//@ ensures \result === false
export function spotIncompleteRefused(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }], refusals: [], unread: [], incomplete: ["b.o can't be read"] });
}
test("spotIncompleteRefused", () => assert.equal(spotIncompleteRefused(), false));

// pdd_spot: an account with every obligation covered but one problem it refused is not justified.
//@ ensures \result === false
export function spotRefusalRefused(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }], refusals: ["ESCAPE admit at a.ts:3"], unread: [], incomplete: [] });
}
test("spotRefusalRefused", () => assert.equal(spotRefusalRefused(), false));

// pdd_spot: evidence of another kind with the same key doesn't cover an obligation.
//@ ensures \result === false
export function spotOtherKindRefused(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "refuted", key: "f", source: "", where: "audit" }], refusals: [], unread: [], incomplete: [] });
}
test("spotOtherKindRefused", () => assert.equal(spotOtherKindRefused(), false));

// pdd_spot: an obligation with no evidence at all, beside one that has some, makes the account not justified.
//@ ensures \result === false
export function spotUncoveredRefused(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }, { kind: "proof", key: "g", source: "a.ts", where: "a.ts:9" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }], refusals: [], unread: [], incomplete: [] });
}
test("spotUncoveredRefused", () => assert.equal(spotUncoveredRefused(), false));

// pdd_spot: evidence that covers no obligation makes the account not justified.
//@ ensures \result === false
export function spotStrayRefused(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }, { kind: "proof", key: "g", source: "", where: "audit" }], refusals: [], unread: [], incomplete: [] });
}
test("spotStrayRefused", () => assert.equal(spotStrayRefused(), false));

// pdd_spot: two pieces of evidence for one obligation still justify it: a match is by kind and key, not one to one.
//@ ensures \result === true
export function spotRepeatedEvidenceJustified(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }, { kind: "proof", key: "f", source: "", where: "log" }], refusals: [], unread: [], incomplete: [] });
}
test("spotRepeatedEvidenceJustified", () => assert.equal(spotRepeatedEvidenceJustified(), true));

// pdd_spot: a justified account has no problem to count.
//@ ensures \result === true
export function spotCoveredCountsNone(): boolean {
  return problemCount({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }], refusals: [], unread: [], incomplete: [] }) === 0;
}
test("spotCoveredCountsNone", () => assert.equal(spotCoveredCountsNone(), true));

// pdd_spot: an account given no source counts a problem.
//@ ensures \result === true
export function spotNoSourceCounts(): boolean {
  return problemCount({ sources: [], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] }) > 0;
}
test("spotNoSourceCounts", () => assert.equal(spotNoSourceCounts(), true));

// pdd_refute: no_source_justified
//@ skip
//@ ensures \result === true
export function refuteNoSourceJustified(): boolean {
  return justified({ sources: [], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] });
}

// pdd_refute: skipped_source_justified
//@ skip
//@ ensures \result === true
export function refuteSkippedSourceJustified(): boolean {
  return justified({ sources: ["a.ts", "b.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }], refusals: [], unread: [], incomplete: [] });
}

// pdd_refute: unread_justified
//@ skip
//@ ensures \result === true
export function refuteUnreadJustified(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }], refusals: [], unread: ["nm -P lists a symbol of class ?"], incomplete: [] });
}

// pdd_refute: incomplete_justified
//@ skip
//@ ensures \result === true
export function refuteIncompleteJustified(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }], refusals: [], unread: [], incomplete: ["b.o can't be read"] });
}

// pdd_refute: refusal_justified
//@ skip
//@ ensures \result === true
export function refuteRefusalJustified(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }], refusals: ["ESCAPE admit at a.ts:3"], unread: [], incomplete: [] });
}

// pdd_refute: key_only_justified
//@ skip
//@ ensures \result === true
export function refuteKeyOnlyJustified(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "refuted", key: "f", source: "", where: "audit" }], refusals: [], unread: [], incomplete: [] });
}

// pdd_refute: uncovered_justified
//@ skip
//@ ensures \result === true
export function refuteUncoveredJustified(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }, { kind: "proof", key: "g", source: "a.ts", where: "a.ts:9" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }], refusals: [], unread: [], incomplete: [] });
}

// pdd_refute: stray_justified
//@ skip
//@ ensures \result === true
export function refuteStrayJustified(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }, { kind: "proof", key: "g", source: "", where: "audit" }], refusals: [], unread: [], incomplete: [] });
}

// pdd_refute: declared_empty_refused
//@ skip
//@ ensures \result === false
export function refuteDeclaredEmptyRefused(): boolean {
  return justified({ sources: ["a.ts"], empty: ["a.ts"], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] });
}

// pdd_refute: repeated_evidence_refused
//@ skip
//@ ensures \result === false
export function refuteRepeatedEvidenceRefused(): boolean {
  return justified({ sources: ["a.ts"], empty: [], obligations: [{ kind: "proof", key: "f", source: "a.ts", where: "a.ts:1" }], evidence: [{ kind: "proof", key: "f", source: "", where: "audit" }, { kind: "proof", key: "f", source: "", where: "log" }], refusals: [], unread: [], incomplete: [] });
}
