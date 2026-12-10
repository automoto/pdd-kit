import assert from "node:assert/strict";
import { test } from "node:test";

import { distinctNames, firstSet } from "../src/agent-variable-rules.ts";

// The proofs of agent-variable-rules.ts read strings as Unicode characters, and Node reads them as UTF-16 code units.
// The rules only compare whole strings with each other and with "", and never read a length or an index of one, so the
// two readings agree on every well-formed string, astral characters included. An environment variable's value can hold
// a lone surrogate on Windows, which no Lean string can: for those, these tests check each contract in Node directly.
// Each rule is also checked against the code it replaced: the generator's Set, and the launchers' `find(Boolean)`.

const strings = ["", "CLAUDE_PROJECT_DIR", "COPILOT_SESSION_CWD", "/work/a b", "\u{1F600}", "\uD800", "\uDC00", "\uDC00\uD800", "e\u0301", "\u00e9"];

/** Every list of up to `most` of `strings`, in a fixed order. */
function lists(most: number): string[][] {
  const all: string[][] = [[]];
  let layer: string[][] = [[]];
  for (let length = 1; length <= most; length++) {
    layer = layer.flatMap(prefix => strings.map(value => [...prefix, value]));
    all.push(...layer);
  }
  return all;
}

const cases = lists(4);

test("distinctNames lists each name once, at its first place, as the generator's Set did, on lone surrogates and astral characters", () => {
  for (const names of cases) {
    const result = distinctNames(names);
    assert.deepEqual(result, [...new Set(names)], JSON.stringify(names));
    // The contract, clause by clause: no name twice, and every name it was given.
    for (let i = 0; i < result.length; i++) for (let j = i + 1; j < result.length; j++) assert.notEqual(result[i], result[j]);
    for (const name of names) assert.ok(result.includes(name));
  }
  assert.ok(cases.length > 10000, `${cases.length} lists`);
});

test("firstSet takes the first non-empty value, else the fallback, as the launchers' find(Boolean) does", () => {
  for (const values of cases) {
    for (const fallback of ["/elsewhere", ""]) {
      const result = firstSet(values, fallback);
      assert.equal(result, values.find(Boolean) || fallback, JSON.stringify([values, fallback]));
      // The contract, clause by clause.
      const first = values.findIndex(value => value !== "");
      if (first >= 0) assert.equal(result, values[first]);
      else assert.equal(result, fallback);
    }
  }
});
