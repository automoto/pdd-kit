import { test } from "node:test";
import assert from "node:assert/strict";

import { computerUseTags, empiricalTags, statusTags, testTag } from "../src/plans/fold-shape.ts";
import { isEvidenceTag, isLineBreak, isSpace, linkTargetsOf, readScenarios, testNamesOf } from "../src/plans/scenario-rules.ts";

// The proofs of scenario-rules.ts read a text as Unicode characters, and Node reads it as UTF-16 code units. Each rule
// tests a character only against ASCII and a fixed list of BMP characters, so the halves of an astral character, and a
// lone surrogate, read in Node as the whole character reads in Lean: never a space, a line break or a mark. These tests
// run each rule against the regular expressions plan-shape.ts read with before, on the whole BMP and on generated text.

/** plan-shape.ts's reading before scenario-rules.ts, kept as the reference the rules must match. */
function scenariosBefore(text: string): { title: string; tags: string[]; own: string[] }[] {
  const scenarios: { title: string; tags: string[]; own: string[] }[] = [];
  let pending: string[] = [];
  let feature: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("@")) {
      pending.push(...line.split(/\s+/).map(tag => tag.replace(/^@/, "")));
      continue;
    }
    const scenario = /^(?:Scenario(?: Outline| Template)?|Example):\s*(.*)$/.exec(line);
    if (/^Feature:/.test(line)) feature = pending;
    else if (scenario) scenarios.push({ title: scenario[1]!.trim(), tags: [...feature, ...pending], own: pending });
    pending = [];
  }
  return scenarios;
}
const evidenceBefore = new Set([testTag, ...statusTags, ...empiricalTags, ...computerUseTags]);
const namesBefore = (own: string[]) => own.filter(tag => !evidenceBefore.has(tag));
const targetsBefore = (text: string) => [...text.matchAll(/\]\(([^)#\s]+)/g)].map(([, target]) => target!);

test("isSpace is JavaScript's \\s, and isLineBreak what a regular expression's . doesn't match, on every BMP code unit", () => {
  for (let code = 0; code < 0x10000; code++) {
    const c = String.fromCharCode(code);
    assert.equal(isSpace(c), /\s/.test(c), `U+${code.toString(16)}`);
    assert.equal(isLineBreak(c), !/./.test(c), `U+${code.toString(16)}`);
  }
  assert.equal(isSpace(""), false);
  assert.equal(isSpace("  "), false);
});

test("the evidence tags are fold-shape.ts's: test, the statuses, the empirical kinds and the computer use tools", () => {
  for (const tag of evidenceBefore) assert.equal(isEvidenceTag(tag), true, tag);
  for (const tag of ["", "Test", "spot_x", "proved ", "unit2", "tmuxx"]) assert.equal(isEvidenceTag(tag), false, tag);
});

/** A fixed-seed generator, so a failure names an input that comes back. */
function generator(seed: number) {
  let state = seed >>> 0;
  const next = (n: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % n;
  };
  const text = (pieces: readonly string[], most: number) => {
    let out = "";
    for (let k = next(most + 1); k > 0; k--) out += pieces[next(pieces.length)]!;
    return out;
  };
  return { next, text };
}

const pieces = [
  "\n", "\n", " ", "\t", "\r", "\u2028", "\u2029", "\u00a0", "\u3000", "\ufeff", "\u000b", "@", "@a", "@test", "@proved",
  "@unit", "@tmux", "spot_x", "#", "# c", "Feature:", "Feature", "Scenario:", "Scenario", "Scenario Outline:",
  "Scenario Template:", "Example:", "Examples:", "Given x", ":", "a", "](", ")", "](x", "#L1", "[t](y)", "é", "\u{1F600}",
  "\uD83D", "\uDE00",
];

test("readScenarios, testNamesOf and linkTargetsOf read every generated text as the regular expressions they replaced", () => {
  const { text } = generator(63);
  for (let n = 0; n < 40000; n++) {
    const t = text(pieces, 16);
    const { titles, tags, own } = readScenarios(t);
    const read = titles.map((title, index) => ({ title, tags: tags[index]!, own: own[index]! }));
    assert.deepEqual(read, scenariosBefore(t), JSON.stringify(t));
    for (const scenario of read) assert.deepEqual(testNamesOf(scenario.own), namesBefore(scenario.own), JSON.stringify(t));
    assert.deepEqual(linkTargetsOf(t), targetsBefore(t), JSON.stringify(t));
  }
});
