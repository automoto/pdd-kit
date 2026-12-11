import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { readLeanCommands, type LeanCommands } from "../src/readers/lean-commands.ts";

// The reader's domain is any text: each line is blank, not JSON, or JSON of any shape, in any order. These cases sit at
// its edges: no line at all, each kind of line out of its place, and lines whose JSON is near one the reading prints.

const header = "{\"header\":5,\"renamed\":[{\"range\":[0,4],\"module\":\"Foo\"}],\"added\":false}";
const command = "{\"parts\":[{\"kind\":\"def\",\"range\":[5,9]}]}";
const chained = "{\"parts\":[{\"kind\":\"in\",\"range\":[10,12]},{\"kind\":\"def\",\"range\":[13,20]}],\"args\":[[13,14],null]}";
const count = "{\"commands\":2}";
const empty: LeanCommands = { header: undefined, records: [], count: undefined, error: undefined, unread: [] };

test("an output of no lines, or of blank lines only, reads as nothing, with nothing unread", () => {
  assert.deepEqual(readLeanCommands(""), empty);
  assert.deepEqual(readLeanCommands("\n  \n\t\n"), empty);
});

test("a whole reading reads as its header, its commands in order, and their count, blank lines left out", () => {
  assert.deepEqual(readLeanCommands([header, "", command, chained, count, ""].join("\n")), {
    header: { end: 5, renamed: [{ range: [0, 4], module: "Foo" }], added: false },
    records: [
      { parts: [{ kind: "def", range: [5, 9] }] },
      { parts: [{ kind: "in", range: [10, 12] }, { kind: "def", range: [13, 20] }], args: [[13, 14], null] },
    ],
    count: 2,
    error: undefined,
    unread: [],
  } satisfies LeanCommands);
});

test("a header after a command, a second header, a command after the count and a second count are unread", () => {
  assert.deepEqual(readLeanCommands([command, header].join("\n")), { ...empty, records: [{ parts: [{ kind: "def", range: [5, 9] }] }], unread: [header] });
  const second = "{\"header\":7,\"renamed\":[],\"added\":true}";
  assert.deepEqual(readLeanCommands([header, second].join("\n")).unread, [second]);
  assert.deepEqual(readLeanCommands([count, command, "{\"commands\":3}"].join("\n")), { ...empty, count: 2, unread: [command, "{\"commands\":3}"] });
});

test("a header after the count, with no command before it, is the header", () => {
  assert.deepEqual(readLeanCommands([count, header].join("\n")).header, { end: 5, renamed: [{ range: [0, 4], module: "Foo" }], added: false });
});

test("Lean's first error is the error, with or without its line; a later one is left out, and neither is unread", () => {
  const read = readLeanCommands(["{\"error\":{\"text\":\"first\"}}", "{\"error\":{\"line\":3,\"text\":\"second\"}}"].join("\n"));
  assert.deepEqual([read.error, read.unread], [{ line: undefined, text: "first" }, []]);
  assert.deepEqual(readLeanCommands("{\"error\":{\"line\":3,\"text\":\"unknown identifier\"}}").error, { line: 3, text: "unknown identifier" });
});

test("a line that isn't JSON, JSON that is no line the reading prints, and a near miss of each line are unread, in order", () => {
  const strange = [
    "not json",
    "[1,2]",
    "7",
    "null",
    "{\"other\":1}",
    "{\"header\":-1,\"renamed\":[],\"added\":false}",
    "{\"parts\":[]}",
    "{\"parts\":[{\"kind\":\"def\",\"range\":[9,1]}]}",
    "{\"commands\":1.5}",
    "{\"error\":{\"line\":\"3\",\"text\":\"bad line\"}}",
  ];
  assert.deepEqual(readLeanCommands(strange.join("\n")), { ...empty, unread: strange });
});
