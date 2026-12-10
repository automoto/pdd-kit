import assert from "node:assert/strict";
import { test } from "node:test";

import { groupLabel, groupOf, refutedTest, sectionReference, testName } from "../src/plans/fold-shape.ts";
import { boldLabelText, mergeUnread, type UnreadContracts } from "../src/plans/plan-verdict-rules.ts";

// The proofs of plan-verdict-rules.ts read strings as Unicode characters, and Node reads them as UTF-16 code units. The
// rules slice only ASCII marks off a string's ends (**, :, refuted_, spot) and compare the rest for equality or search it
// for *, so both readings agree on every well-formed string, an astral character included. Lean has no character for a
// lone surrogate, and no number but an integer, so those inputs are checked here, against each contract restated in
// JavaScript and against the regular expressions the rules replaced.

const pieces = ["", "Tests", "Formal spec", "Formal models", ":", "a:", "a::", " Tests ", "Te*sts", "😀", "\uD800", "\uDC00", "\uDC00\uD800", "é", "e\u0301", "Tests\n"];
const opens = ["", "*", "**", "***", " **"];
const closes = ["", "*", "**", "**:", "**::", ":**", ":**:", "*:", "** ", "**\uD800"];
const paragraphs = opens.flatMap(open => pieces.flatMap(piece => closes.map(close => open + piece + close)));

/** Every string of at most `length` of `letters`, in order of length. */
function stringsOf(letters: readonly string[], length: number): string[] {
  let level = [""];
  const all = [""];
  for (let at = 0; at < length; at++) {
    level = level.flatMap(start => letters.map(letter => start + letter));
    all.push(...level);
  }
  return all;
}

// Every short paragraph of the marks the rule reads and of the characters Lean and Node read apart: 19,608 of them.
const shortParagraphs = stringsOf(["*", ":", "T", " ", "😀", "\uD800", "\uDC00"], 5);

const implies = (premise: boolean, conclusion: boolean) => !premise || conclusion;

/** boldLabelText's contract, clause by clause, as its //@ ensures state it. */
function boldLabelClauses(p: string, result: string): boolean[] {
  const n = p.length;
  const opened = p.slice(0, 2) === "**";
  const colonClose = n >= 6 && opened && p.slice(n - 1, n) === ":" && p.slice(n - 3, n - 1) === "**" && p.slice(2, n - 3).indexOf("*") === -1;
  const plainClose = n >= 5 && opened && p.slice(n - 1, n) !== ":" && p.slice(n - 2, n) === "**" && p.slice(2, n - 2).indexOf("*") === -1;
  return [
    implies(n >= 7 && colonClose && p.slice(n - 4, n - 3) === ":", result === p.slice(2, n - 4)),
    implies(colonClose && !(n >= 7 && p.slice(n - 4, n - 3) === ":"), result === p.slice(2, n - 3)),
    implies(n >= 6 && plainClose && p.slice(n - 3, n - 2) === ":", result === p.slice(2, n - 3)),
    implies(plainClose && !(n >= 6 && p.slice(n - 3, n - 2) === ":"), result === p.slice(2, n - 2)),
    implies(result !== "", n >= 5 && opened && (colonClose || plainClose)),
  ];
}

const failing = (clauses: boolean[]) => clauses.flatMap((holds, at) => (holds ? [] : [at + 1]));

/** The group rule as fold-shape.ts wrote it before the rule moved into plan-verdict-rules.ts. */
function regexGroupOf(paragraph: string): { kind: "tests" | "spec" | "model"; label: string } | undefined {
  const label = /^\*\*([^*]+?):?\*\*:?$/.exec(paragraph.trim())?.[1]?.trim();
  if (label === "Tests") return { kind: "tests", label };
  if (label === "Formal spec" || label === "Formal specs") return { kind: "spec", label };
  if (label === "Formal model" || label === "Formal models") return { kind: "model", label };
  return undefined;
}

test("the bold label rule keeps its contract, and the group rule reads each paragraph as its regular expression did", () => {
  for (const paragraph of paragraphs) {
    assert.deepEqual(failing(boldLabelClauses(paragraph, boldLabelText(paragraph))), [], JSON.stringify(paragraph));
    assert.deepEqual(groupOf(paragraph), regexGroupOf(paragraph), JSON.stringify(paragraph));
  }
  assert.equal(paragraphs.length, 800);
});

test("the bold label rule keeps its contract, and the group rule its regular expression, on every short paragraph", () => {
  for (const paragraph of shortParagraphs) {
    assert.deepEqual(failing(boldLabelClauses(paragraph, boldLabelText(paragraph))), [], JSON.stringify(paragraph));
    assert.deepEqual(groupOf(paragraph), regexGroupOf(paragraph), JSON.stringify(paragraph));
    assert.deepEqual(groupOf(`**${paragraph}**`), regexGroupOf(`**${paragraph}**`), JSON.stringify(paragraph));
  }
  assert.equal(shortParagraphs.length, 19608);
});

test("the test name rules read astral characters, lone surrogates and other digits as their regular expressions did", () => {
  const names = [
    "", "x", "spo", "spot", "spot_", "spotA", "spot9", "spota", "spotÉ", "spot١", "Spot_x", "SPOT_", "spot\u{1D518}", "spot\uD800",
    "spot\uDC00", "😀spot_", "spot_😀", "refuted", "refuted_", "refuted_\uD800", "Refuted_x", "\uD800refuted_",
  ];
  const starts = ["", "spo", "spot", "Spot", "SPOT", "refuted", "refuted_", "Refuted_", "😀"];
  const nexts = ["", "_", "A", "Z", "0", "9", "a", "z", ":", "É", "١", "😀", "\uD800", "\uDC00", "\uDC00\uD800"];
  const generated = starts.flatMap(start => nexts.flatMap(next => ["", "x", "😀", "\uD800"].map(rest => start + next + rest)));
  assert.equal(generated.length, 540);
  for (const name of [...names, ...generated]) {
    assert.equal(testName(name), /^(?:[Ss]pot(?:_|[A-Z0-9])|refuted_)/.test(name), JSON.stringify(name));
    assert.equal(refutedTest(name), /^refuted_/.test(name), JSON.stringify(name));
  }
});

test("a heading is named as its regular expression did, whatever its first character", () => {
  const firsts = ["", "0", "5", "9", "a", "§", " ", "١", "０", "😀", "\uD800", "\uDC00"];
  for (const title of [...firsts.flatMap(first => ["", "2.1 Entrypoint", "x", "\uD800"].map(rest => first + rest)), "§2", " 2"]) {
    assert.equal(sectionReference(title), /^\d/.test(title) ? `§${title}` : `"${title}"`, JSON.stringify(title));
  }
});

test("a group's label counts the way it did for counts Lean has no integer for", () => {
  for (const kind of ["tests", "spec", "model"] as const) {
    for (const count of [0, 1, 2, 1.5, 0.5, 1.0000000000000002, -1, -0, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 2 ** 53 - 1, 2 ** 53, 2 ** 53 + 2, Number.MAX_VALUE, Number.MIN_VALUE]) {
      assert.equal(groupLabel(kind, count), kind === "tests" ? "Tests" : `Formal ${kind}${count > 1 ? "s" : ""}`, `${kind} ${count}`);
    }
  }
});

test("merging unread contracts keeps its contract when contracts are lone surrogates or one character spelled two ways", () => {
  const names = ["rust", "\uD800", "\uDC00", "\uD800\uDC00", "𐀀", "é", "e\u0301"];
  const entry = (contracts: string, reason: string): UnreadContracts => ({ contracts, reason });
  const lists = [[], ...names.map(name => [entry(name, "a")]), names.map(name => entry(name, "b")), names.map(name => entry(name, "c")).reverse()];
  for (const first of lists) {
    for (const second of lists) {
      const merged = mergeUnread(first, [...second, ...second]);
      const input = [...second, ...second];
      assert.ok(merged.length >= first.length);
      first.forEach((known, at) => assert.equal(merged[at], known));
      for (const wanted of input) assert.ok(merged.some(found => found.contracts === wanted.contracts));
      for (let at = first.length; at < merged.length; at++) {
        const added = merged[at]!;
        assert.equal(input.find(candidate => candidate.contracts === added.contracts), added);
        assert.ok(merged.slice(0, at).every(earlier => earlier.contracts !== added.contracts));
        for (let before = first.length; before < at; before++) {
          const named = merged[before]!.contracts;
          input.forEach((candidate, j) => {
            if (candidate.contracts === added.contracts) assert.ok(input.slice(0, j).some(earlier => earlier.contracts === named));
          });
        }
      }
    }
  }
  assert.equal(mergeUnread([], [entry("\uD800\uDC00", "first"), entry("𐀀", "second")]).length, 1);
});
