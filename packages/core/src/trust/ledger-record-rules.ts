/**
 * The record operations of a trust account's ledger, on plain data: each records one thing into a ledger and gives back
 * the ledger after it, which TrustLedger (ledger.ts) keeps. ledger-rules.ts decides the verdict over what they recorded;
 * this file only records, so LemmaScript proves it.
 */
import type { Ledger, TrustFact } from "./ledger-rules.ts";

/**
 * `ledger` with the obligation `fact` recorded: something the account has to check, of its kind and key, enumerated
 * from its source; and, when that source isn't one the ledger holds, `unknown`, the line refusing it.
 */
export function withObligation(fact: TrustFact, ledger: Ledger, unknown: string): Ledger {
  // Recording an obligation adds it with the kind, key and source given, so only evidence of that kind and key covers it, and a refusal exactly when its source wasn't given
  //@ ensures \result.obligations === ledger.obligations.concat([fact])
  //@ ensures ledger.sources.includes(fact.source) ==> \result.refusals === ledger.refusals
  //@ ensures !ledger.sources.includes(fact.source) ==> \result.refusals === ledger.refusals.concat([unknown])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.evidence === ledger.evidence && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
  const refusals = !ledger.sources.includes(fact.source) ? ledger.refusals.concat([unknown]) : ledger.refusals;
  return { sources: ledger.sources, empty: ledger.empty, obligations: ledger.obligations.concat([fact]), evidence: ledger.evidence, refusals: refusals, unread: ledger.unread, incomplete: ledger.incomplete };
}

/** `ledger` with evidence recorded: what the tools' own output shows was checked, of `fact`'s kind and key, seen at its where. */
export function withEvidence(fact: TrustFact, ledger: Ledger): Ledger {
  // Recording evidence adds it with the kind and key given and no source, so it covers only an obligation of that kind and key, whatever source the obligation came from
  //@ ensures \result.evidence === ledger.evidence.concat([{ kind: fact.kind, key: fact.key, source: "", where: fact.where }])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.refusals === ledger.refusals && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
  const recorded: TrustFact = { kind: fact.kind, key: fact.key, source: "", where: fact.where };
  return { sources: ledger.sources, empty: ledger.empty, obligations: ledger.obligations, evidence: ledger.evidence.concat([recorded]), refusals: ledger.refusals, unread: ledger.unread, incomplete: ledger.incomplete };
}

/** `ledger` with `name` recorded as a source the account was given: added at the end, unless the ledger holds it. */
export function withSource(name: string, ledger: Ledger): Ledger {
  // Recording a source adds it at the end only when the ledger doesn't hold it, so each source is recorded once
  //@ ensures \result.sources.includes(name)
  //@ ensures ledger.sources.includes(name) ==> \result === ledger
  //@ ensures !ledger.sources.includes(name) ==> \result.sources === ledger.sources.concat([name])
  //@ ensures \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.refusals === ledger.refusals && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
  // Note: a ledger whose sources are each recorded once keeps them so.
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < ledger.sources.length ==> ledger.sources[i] !== ledger.sources[j])) ==> forall(i: nat, forall(j: nat, i < j && j < \result.sources.length ==> \result.sources[i] !== \result.sources[j]))
  if (!ledger.sources.includes(name)) {
    return { sources: ledger.sources.concat([name]), empty: ledger.empty, obligations: ledger.obligations, evidence: ledger.evidence, refusals: ledger.refusals, unread: ledger.unread, incomplete: ledger.incomplete };
  }
  return ledger;
}

/**
 * `ledger` with the source `name` declared to hold nothing to check, by its obligation source; and, when `name` isn't a
 * source the ledger holds, `unknown`, the line refusing it.
 */
export function withNothingToCheck(name: string, ledger: Ledger, unknown: string): Ledger {
  // Note: the declaration accounts for the source as ledger-rules' accountedFor reads it, and refuses a source the account wasn't given, as an obligation does.
  //@ ensures \result.empty === ledger.empty.concat([name])
  //@ ensures ledger.sources.includes(name) ==> \result.refusals === ledger.refusals
  //@ ensures !ledger.sources.includes(name) ==> \result.refusals === ledger.refusals.concat([unknown])
  //@ ensures \result.sources === ledger.sources && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
  const refusals = !ledger.sources.includes(name) ? ledger.refusals.concat([unknown]) : ledger.refusals;
  return { sources: ledger.sources, empty: ledger.empty.concat([name]), obligations: ledger.obligations, evidence: ledger.evidence, refusals: refusals, unread: ledger.unread, incomplete: ledger.incomplete };
}

/** `ledger` with `line`, a problem the account found, recorded as a refusal. */
export function withRefusal(line: string, ledger: Ledger): Ledger {
  // Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one
  //@ ensures \result.refusals === ledger.refusals.concat([line])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
  return { sources: ledger.sources, empty: ledger.empty, obligations: ledger.obligations, evidence: ledger.evidence, refusals: ledger.refusals.concat([line]), unread: ledger.unread, incomplete: ledger.incomplete };
}

/** `ledger` with `line`, a tool record the account can't read, recorded as unread. */
export function withUnread(line: string, ledger: Ledger): Ledger {
  // Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one
  //@ ensures \result.unread === ledger.unread.concat([line])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.refusals === ledger.refusals && \result.incomplete === ledger.incomplete
  return { sources: ledger.sources, empty: ledger.empty, obligations: ledger.obligations, evidence: ledger.evidence, refusals: ledger.refusals, unread: ledger.unread.concat([line]), incomplete: ledger.incomplete };
}

/** `ledger` with `line`, a source the account couldn't read whole, recorded as incomplete. */
export function withIncomplete(line: string, ledger: Ledger): Ledger {
  // Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one
  //@ ensures \result.incomplete === ledger.incomplete.concat([line])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.refusals === ledger.refusals && \result.unread === ledger.unread
  return { sources: ledger.sources, empty: ledger.empty, obligations: ledger.obligations, evidence: ledger.evidence, refusals: ledger.refusals, unread: ledger.unread, incomplete: ledger.incomplete.concat([line]) };
}
