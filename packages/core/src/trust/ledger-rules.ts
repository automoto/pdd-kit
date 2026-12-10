/**
 * The decision behind every trust account's verdict, on plain data. An account records the inputs it was given
 * (sources), what it had to check in them (obligations), what the tools' own output shows was checked (evidence), what
 * it found wrong (refusals), the tool records it couldn't read (unread) and the sources it couldn't read whole
 * (incomplete). It is justified only on positive evidence for every obligation, with every source accounted for:
 * noticing nothing wrong is never enough. ledger.ts prints the lines; this file only decides, so LemmaScript proves it.
 */

/**
 * One obligation or piece of evidence: its kind and the key it is matched by, the source an obligation was enumerated
 * from (evidence names none), and where it was seen, for the line printed about it.
 */
export interface TrustFact {
  kind: string;
  key: string;
  source: string;
  where: string;
}

/**
 * What an account found. `empty` lists the sources whose obligation enumerator read every input and found nothing to
 * check; one that couldn't read an input records it as incomplete instead. `refusals`, `unread` and `incomplete` hold
 * the lines the account printed for them.
 */
export interface Ledger {
  sources: string[];
  empty: string[];
  obligations: TrustFact[];
  evidence: TrustFact[];
  refusals: string[];
  unread: string[];
  incomplete: string[];
}

/** Whether `among` holds a fact of `fact`'s kind and key. */
export function hasMatch(fact: TrustFact, among: TrustFact[]): boolean {
  //@ type k nat
  // Note: the match rule itself, by kind and key, so a proof that imports this file can apply it.
  //@ ensures \result <==> exists(j: nat, j < among.length && among[j].kind === fact.kind && among[j].key === fact.key)
  let found = false;
  let k = 0;
  while (k < among.length) {
    //@ invariant k <= among.length
    //@ invariant found <==> exists(j: nat, j < k && among[j].kind === fact.kind && among[j].key === fact.key)
    //@ decreases among.length - k
    if (among[k]!.kind === fact.kind && among[k]!.key === fact.key) found = true;
    k = k + 1;
  }
  return found;
}

/** How many of `facts` have no fact of their kind and key in `among`. */
export function unmatchedCount(facts: TrustFact[], among: TrustFact[]): number {
  //@ type i nat
  // Note: a count, never negative, that is 0 exactly when every fact has a match, which problemCount's proof uses.
  //@ ensures \result >= 0
  //@ ensures \result === 0 <==> forall(m: nat, m < facts.length ==> exists(j: nat, j < among.length && among[j].kind === facts[m].kind && among[j].key === facts[m].key))
  let count = 0;
  let i = 0;
  while (i < facts.length) {
    //@ invariant i <= facts.length
    //@ invariant count >= 0
    //@ invariant count === 0 <==> forall(m: nat, m < i ==> exists(j: nat, j < among.length && among[j].kind === facts[m].kind && among[j].key === facts[m].key))
    //@ decreases facts.length - i
    if (!hasMatch(facts[i]!, among)) count = count + 1;
    i = i + 1;
  }
  return count;
}

/** Whether the source `name` is accounted for: an obligation was enumerated from it, or `empty` lists it. */
export function accountedFor(name: string, obligations: TrustFact[], empty: string[]): boolean {
  //@ type k nat
  //@ type d nat
  // Note: the rule itself, so a proof that imports this file can apply it.
  //@ ensures \result <==> (exists(j: nat, j < obligations.length && obligations[j].source === name) || exists(d: nat, d < empty.length && empty[d] === name))
  let found = false;
  let k = 0;
  while (k < obligations.length) {
    //@ invariant k <= obligations.length
    //@ invariant found <==> exists(j: nat, j < k && obligations[j].source === name)
    //@ decreases obligations.length - k
    if (obligations[k]!.source === name) found = true;
    k = k + 1;
  }
  let listed = false;
  let d = 0;
  while (d < empty.length) {
    //@ invariant d <= empty.length
    //@ invariant listed <==> exists(e: nat, e < d && empty[e] === name)
    //@ decreases empty.length - d
    if (empty[d]! === name) listed = true;
    d = d + 1;
  }
  return found || listed;
}

/** How many of `sources` aren't accounted for. */
export function unaccountedCount(sources: string[], obligations: TrustFact[], empty: string[]): number {
  //@ type i nat
  // Note: a count, never negative, that is 0 exactly when every source is accounted for, which problemCount's proof uses.
  //@ ensures \result >= 0
  //@ ensures \result === 0 <==> forall(s: nat, s < sources.length ==> (exists(j: nat, j < obligations.length && obligations[j].source === sources[s]) || exists(d: nat, d < empty.length && empty[d] === sources[s])))
  let count = 0;
  let i = 0;
  while (i < sources.length) {
    //@ invariant i <= sources.length
    //@ invariant count >= 0
    //@ invariant count === 0 <==> forall(s: nat, s < i ==> (exists(j: nat, j < obligations.length && obligations[j].source === sources[s]) || exists(d: nat, d < empty.length && empty[d] === sources[s])))
    //@ decreases sources.length - i
    if (!accountedFor(sources[i]!, obligations, empty)) count = count + 1;
    i = i + 1;
  }
  return count;
}

/**
 * How many problems the account's verdict names: each refusal, unread record and incomplete source, a missing set of
 * sources, each source not accounted for, each obligation with no evidence of its kind and key, and each piece of
 * evidence with no obligation.
 */
export function problemCount(ledger: Ledger): number {
  // Note: a count, never negative, which the verdict's last line names.
  //@ ensures \result >= 0
  // A trust account counts no problem when, and only when, nothing was refused, left unread or read only in part, it has sources, each accounted for, and its obligations and evidence match
  //@ ensures \result === 0 <==> (ledger.refusals.length === 0 && ledger.unread.length === 0 && ledger.incomplete.length === 0 && ledger.sources.length > 0 && forall(s: nat, s < ledger.sources.length ==> (exists(j: nat, j < ledger.obligations.length && ledger.obligations[j].source === ledger.sources[s]) || exists(d: nat, d < ledger.empty.length && ledger.empty[d] === ledger.sources[s]))) && forall(m: nat, m < ledger.obligations.length ==> exists(j: nat, j < ledger.evidence.length && ledger.evidence[j].kind === ledger.obligations[m].kind && ledger.evidence[j].key === ledger.obligations[m].key)) && forall(j: nat, j < ledger.evidence.length ==> exists(m: nat, m < ledger.obligations.length && ledger.obligations[m].kind === ledger.evidence[j].kind && ledger.obligations[m].key === ledger.evidence[j].key)))
  let missing = 0;
  if (ledger.sources.length === 0) missing = 1;
  const unaccounted = unaccountedCount(ledger.sources, ledger.obligations, ledger.empty);
  const uncovered = unmatchedCount(ledger.obligations, ledger.evidence);
  const stray = unmatchedCount(ledger.evidence, ledger.obligations);
  return ledger.refusals.length + ledger.unread.length + ledger.incomplete.length + missing + unaccounted + uncovered + stray;
}

/** Whether the account is justified: it has no problem at all. */
export function justified(ledger: Ledger): boolean {
  // A trust account is justified when, and only when, nothing was refused, left unread or read only in part, it has sources, each accounted for, and its obligations and evidence match
  //@ ensures \result <==> (ledger.refusals.length === 0 && ledger.unread.length === 0 && ledger.incomplete.length === 0 && ledger.sources.length > 0 && forall(s: nat, s < ledger.sources.length ==> (exists(j: nat, j < ledger.obligations.length && ledger.obligations[j].source === ledger.sources[s]) || exists(d: nat, d < ledger.empty.length && ledger.empty[d] === ledger.sources[s]))) && forall(m: nat, m < ledger.obligations.length ==> exists(j: nat, j < ledger.evidence.length && ledger.evidence[j].kind === ledger.obligations[m].kind && ledger.evidence[j].key === ledger.obligations[m].key)) && forall(j: nat, j < ledger.evidence.length ==> exists(m: nat, m < ledger.obligations.length && ledger.obligations[m].kind === ledger.evidence[j].kind && ledger.obligations[m].key === ledger.evidence[j].key)))
  return problemCount(ledger) === 0;
}
