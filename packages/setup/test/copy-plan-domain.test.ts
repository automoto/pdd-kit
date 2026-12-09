import assert from "node:assert/strict";
import { test } from "node:test";

import { type Found, planRemoval, recordEntries, removable } from "../src/copy-plan.ts";

// The proofs of copy-plan.ts read strings as Unicode characters, and Node reads them as UTF-16 code units. The rules only
// compare strings for equality and put the ASCII prefix "sha256:" or "link:" before one. So the two readings agree on
// every string both can hold, astral characters included. A lone surrogate is not a Lean string at all: there these
// tests pin the contract as Node runs it, with two different code units never equal. Each contract is run as
// JavaScript on astral characters, lone surrogates on either side, surrogates out of order, and two spellings of é.

const texts = ["", "a", "😀", "\uD83D", "\uDE00", "\uD800", "\uD801", "a\uD800", "\uDC00b", "😀\uD800", "\uDE00\uD83D", "é", "e\u0301"];

const kinds = ["file", "unread", "link", "git", "other"];

/** removable's contract, as its //@ ensures states it. */
const listed = (recorded: Map<string, string>, found: Found) =>
  recorded.has(found.name) &&
  ((found.kind === "file" && recorded.get(found.name) === "sha256:" + found.digestOrTarget) ||
    (found.kind === "link" && recorded.get(found.name) === "link:" + found.digestOrTarget));

/** Every entry of one kind and one text, named by its position so the names stay distinct. */
function entries(name: (at: number) => string): Found[] {
  const found: Found[] = [];
  for (const kind of kinds) for (const text of texts) found.push({ name: name(found.length), kind, digestOrTarget: text });
  return found;
}

/** A record that lists each entry with the text a file, a link or another kind would have, by turns, or not at all. */
function recordOf(found: Found[]): Map<string, string> {
  const recorded = new Map<string, string>();
  found.forEach((entry, at) => {
    const other = texts[(at * 7) % texts.length]!;
    const holds = ["sha256:" + entry.digestOrTarget, "link:" + entry.digestOrTarget, "sha256:" + other, "link:" + other, "git", "file"];
    if (at % 7 !== 6) recorded.set(entry.name, holds[at % holds.length]!);
  });
  return recorded;
}

/** Names built from the texts, so astral characters and lone surrogates are in the names as well. */
const namings: ((at: number) => string)[] = [
  at => `n${at}`,
  at => `${texts[at % texts.length]}/${at}`,
  at => `${at}${texts[(at * 3) % texts.length]}`,
];

test("removable holds exactly when its contract does, on astral characters and lone surrogates", () => {
  for (const naming of namings) {
    const found = entries(naming);
    const recorded = recordOf(found);
    for (const entry of found) assert.equal(removable(recorded, entry), listed(recorded, entry), JSON.stringify(entry));
  }
});

test("removable holds exactly when its contract does, for every kind, text and recorded text among them", () => {
  for (const kind of kinds) {
    for (const text of texts) {
      for (const other of texts) {
        for (const holds of ["sha256:" + other, "link:" + other, other]) {
          for (const name of ["n", text]) {
            const recorded = new Map([[name, holds]]);
            const entry = { name, kind, digestOrTarget: text };
            assert.equal(removable(recorded, entry), listed(recorded, entry), JSON.stringify([entry, holds]));
          }
        }
      }
    }
  }
});

test("recordEntries keeps its contract on astral characters and lone surrogates", () => {
  for (const naming of namings) {
    const found = entries(naming);
    const record = recordEntries(found);
    for (const entry of found) {
      const text = entry.kind === "file" ? "sha256:" + entry.digestOrTarget : entry.kind === "link" ? "link:" + entry.digestOrTarget : undefined;
      if (text !== undefined) assert.ok(record.some(line => line.name === entry.name && line.holds === text), JSON.stringify(entry));
    }
    for (const line of record) {
      assert.ok(
        found.some(
          entry =>
            line.name === entry.name &&
            ((entry.kind === "file" && line.holds === "sha256:" + entry.digestOrTarget) || (entry.kind === "link" && line.holds === "link:" + entry.digestOrTarget)),
        ),
        JSON.stringify(line),
      );
    }
    assert.equal(new Set(record.map(line => line.name)).size, record.length);
    assert.ok(record.length <= found.length);
  }
});

test("planRemoval keeps its contract on astral characters and lone surrogates", () => {
  for (const naming of namings) {
    const found = entries(naming);
    const recorded = recordOf(found);
    const { remove, keep } = planRemoval(recorded, found);
    for (const name of remove) assert.ok(found.some(entry => entry.name === name && listed(recorded, entry)), name);
    for (const entry of found) {
      assert.notEqual(remove.includes(entry.name), keep.includes(entry.name), entry.name);
      if (listed(recorded, entry)) assert.ok(remove.includes(entry.name), entry.name);
      else assert.ok(keep.includes(entry.name), entry.name);
    }
    for (const name of keep) assert.ok(found.some(entry => entry.name === name), name);
    assert.equal(remove.length + keep.length, found.length);
    assert.ok(remove.length > 0 && keep.length > 0);
  }
});

test("two different lone surrogates stay different names and different texts", () => {
  const found = [
    { name: "\uD800", kind: "file", digestOrTarget: "x" },
    { name: "\uD801", kind: "file", digestOrTarget: "x" },
  ];
  assert.equal(removable(new Map([["\uD800", "sha256:x"]]), found[1]!), false);
  assert.equal(removable(new Map([["\uD800", "sha256:\uD800"]]), { name: "\uD800", kind: "file", digestOrTarget: "\uD801" }), false);
  assert.deepEqual(recordEntries(found), [
    { name: "\uD800", holds: "sha256:x" },
    { name: "\uD801", holds: "sha256:x" },
  ]);
  assert.deepEqual(planRemoval(new Map([["\uD800", "sha256:x"]]), found), { remove: ["\uD800"], keep: ["\uD801"] });
});

test("a lone surrogate and the character it would pair into stay different names and different texts", () => {
  const recorded = new Map([["\uD83D", "sha256:\uDE00"]]);
  assert.equal(removable(recorded, { name: "\uD83D", kind: "file", digestOrTarget: "\uDE00" }), true);
  assert.equal(removable(recorded, { name: "😀", kind: "file", digestOrTarget: "\uDE00" }), false);
  assert.equal(removable(recorded, { name: "\uD83D", kind: "file", digestOrTarget: "😀" }), false);
  assert.deepEqual(planRemoval(new Map([["e\u0301", "link:é"]]), [{ name: "é", kind: "link", digestOrTarget: "é" }]), { remove: [], keep: ["é"] });
});
