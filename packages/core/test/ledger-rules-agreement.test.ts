import assert from "node:assert/strict";
import { test } from "node:test";

import { justified, problemCount, type Ledger, type TrustFact } from "../src/backends/trust-kit/ledger-rules.ts";

/** Names a caller can pass: empty, plain, differing only past the BMP, and lone surrogates of either half. */
const names = ["", "a", "a.ts", "\u{1F600}", "\u{1F601}", "\uD83D", "\uDE00", "\uDE00\uD83D"];
const kinds = ["proof", "refuted", "\u{1D4AB}"];

/** A deterministic generator, so a failure names the same ledger on every run. */
function generator(seed: number) {
  let state = seed >>> 0;
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const pick = <T>(from: readonly T[]) => from[Math.floor(next() * from.length)]!;
  const list = <T>(make: () => T, most: number) => Array.from({ length: Math.floor(next() * (most + 1)) }, make);
  return { pick, list };
}

/** The contract of justified and problemCount, restated in plain JavaScript with every, some and ===. */
function contract(ledger: Ledger): boolean {
  const sameKindAndKey = (a: TrustFact, b: TrustFact) => a.kind === b.kind && a.key === b.key;
  return ledger.refusals.length === 0 && ledger.unread.length === 0 && ledger.incomplete.length === 0 && ledger.sources.length > 0
    && ledger.sources.every(name => ledger.obligations.some(fact => fact.source === name) || ledger.empty.some(empty => empty === name))
    && ledger.obligations.every(fact => ledger.evidence.some(found => sameKindAndKey(found, fact)))
    && ledger.evidence.every(found => ledger.obligations.some(fact => sameKindAndKey(fact, found)));
}

test("the ledger rule agrees with its contract, restated in JavaScript, on 4,000 ledgers of empty, non-BMP and lone-surrogate names", () => {
  const { pick, list } = generator(20251209);
  const fact = (): TrustFact => ({ kind: pick(kinds), key: pick(names), source: pick(names), where: pick(names) });
  let held = 0;
  for (let run = 0; run < 4000; run++) {
    // Every other ledger starts from a justified one, with its evidence mirroring its obligations and its sources taken
    // from them or declared empty, then may lose or gain one piece, so both verdicts and near misses come up.
    const obligations = list(fact, 3);
    const near = run % 2 === 0;
    const sources = near ? [...obligations.map(one => one.source), ...list(() => pick(names), 1)] : list(() => pick(names), 3);
    const evidence = near ? obligations.map(one => ({ kind: one.kind, key: one.key, source: "", where: pick(names) })) : list(fact, 3);
    if (near && run % 6 === 0) evidence.pop();
    if (near && run % 10 === 0) evidence.push(fact());
    const ledger: Ledger = {
      sources,
      empty: near ? sources.filter((_, at) => at >= obligations.length) : list(() => pick(names), 2),
      obligations,
      evidence,
      refusals: run % 7 === 0 ? [pick(names)] : [],
      unread: run % 11 === 0 ? [pick(names)] : [],
      incomplete: run % 13 === 0 ? [pick(names)] : [],
    };
    const expected = contract(ledger);
    assert.equal(justified(ledger), expected, JSON.stringify(ledger));
    const count = problemCount(ledger);
    assert.ok(Number.isSafeInteger(count) && count >= 0 && (count === 0) === expected, JSON.stringify(ledger));
    if (expected) held++;
  }
  // The generator reaches both verdicts often enough for the comparison to mean something.
  assert.ok(held > 400 && held < 3600, `${held} of 4000 justified`);
});
