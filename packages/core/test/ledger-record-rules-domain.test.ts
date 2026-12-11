import assert from "node:assert/strict";
import { test } from "node:test";

import { withEvidence, withIncomplete, withNothingToCheck, withObligation, withRefusal, withSource, withUnread } from "../src/trust/ledger-record-rules.ts";
import type { Ledger, TrustFact } from "../src/trust/ledger-rules.ts";

/**
 * The value domain of ledger-record-rules.ts: the names, kinds, keys and lines are strings, which the proofs read as
 * Unicode characters and Node compares code unit by code unit (`includes`, `===`). They agree on every string Lean can
 * hold; a lone surrogate is one Lean can't, so here each contract is read as JavaScript on such strings, on characters
 * outside the BMP, on the empty string and on strings that differ only past a surrogate pair.
 */
const names = ["", "a.ts", "a.ts ", "\u{1F600}.ts", "\ud800", "\udc00", "\ud800\udc00", "x\ud800", "x\udc00y", "é", "e\u0301"];

const ledgerOf = (sources: string[]): Ledger => ({ sources, empty: ["e"], obligations: [{ kind: "proof", key: "k", source: "s", where: "w" }], evidence: [], refusals: ["r"], unread: ["u"], incomplete: ["i"] });
const others = (ledger: Ledger) => ({ empty: ledger.empty, obligations: ledger.obligations, evidence: ledger.evidence, refusals: ledger.refusals, unread: ledger.unread, incomplete: ledger.incomplete });
const distinct = (list: readonly string[]) => list.every((name, i) => list.every((other, j) => i >= j || name !== other));

test("withSource keeps each source once, on every string the contracts read, lone surrogates included", () => {
  for (const held of [[], names.slice(0, 4), names.slice(4)]) {
    for (const name of names) {
      const before = ledgerOf(held);
      const after = withSource(name, before);
      assert.ok(after.sources.includes(name), `${JSON.stringify(name)} is recorded`);
      if (before.sources.includes(name)) assert.equal(after, before, `${JSON.stringify(name)} again leaves the ledger as it was`);
      else assert.deepEqual(after.sources, [...held, name]);
      assert.deepEqual(others(after), others(before));
      assert.ok(!distinct(before.sources) || distinct(after.sources));
    }
  }
});

test("withObligation and withNothingToCheck refuse exactly a source the ledger doesn't hold, by code unit", () => {
  const held = ["a.ts", "\ud800", "\u{1F600}.ts"];
  for (const from of names) {
    const before = ledgerOf(held);
    const fact: TrustFact = { kind: "proof", key: from, source: from, where: "w" };
    const owed = withObligation(fact, before, `UNKNOWN    ${from}`);
    assert.deepEqual(owed.obligations, [...before.obligations, fact]);
    assert.deepEqual(owed.refusals, held.includes(from) ? before.refusals : [...before.refusals, `UNKNOWN    ${from}`]);
    const declared = withNothingToCheck(from, before, `UNKNOWN    ${from}`);
    assert.deepEqual(declared.empty, [...before.empty, from]);
    assert.deepEqual(declared.refusals, owed.refusals);
    assert.deepEqual([owed.sources, owed.empty, owed.evidence, owed.unread, owed.incomplete], [before.sources, before.empty, before.evidence, before.unread, before.incomplete]);
  }
});

test("withEvidence records the kind and key given and no source; the problem records add one line each and change nothing else", () => {
  for (const text of names) {
    const before = ledgerOf(["a.ts"]);
    const shown = withEvidence({ kind: text, key: text, source: "a.ts", where: text }, before);
    assert.deepEqual(shown.evidence, [{ kind: text, key: text, source: "", where: text }]);
    assert.deepEqual(withRefusal(text, before), { ...before, refusals: [...before.refusals, text] });
    assert.deepEqual(withUnread(text, before), { ...before, unread: [...before.unread, text] });
    assert.deepEqual(withIncomplete(text, before), { ...before, incomplete: [...before.incomplete, text] });
  }
});
