import assert from "node:assert/strict";
import { test } from "node:test";

import { TrustLedger } from "../src/trust/ledger.ts";

test("an account whose every source gave obligations, each with evidence of its kind and key, ends justified", () => {
  const ledger = new TrustLedger();
  ledger.source("src/clamp.ts");
  assert.equal(ledger.obligation("src/clamp.ts", "proof", "clamp", "src/clamp.ts:4"), undefined);
  ledger.obligation("src/clamp.ts", "refuted", "spotWrong", "src/clamp.test.ts:20");
  ledger.evidence("proof", "clamp", "PddKitAudit");
  ledger.evidence("refuted", "spotWrong", "lake build");
  assert.deepEqual(ledger.verdict(), { lines: ["trust account: justified"], justified: true });
});

test("an account given no source isn't justified, and one whose source holds nothing is, on its obligation source's word", () => {
  assert.deepEqual(new TrustLedger().verdict(), {
    lines: [
      "EMPTY      the account was given nothing to check: an account with no source proves nothing",
      "trust account: 1 problem(s): read the lines above",
    ],
    justified: false,
  });
  const declared = new TrustLedger();
  declared.source("src/types.ts");
  assert.equal(declared.nothingToCheck("src/types.ts"), undefined);
  assert.deepEqual(declared.verdict(), { lines: ["trust account: justified"], justified: true });
});

test("a source no obligation came from, with no word that it holds none, is named and counted even when every obligation is covered", () => {
  const ledger = new TrustLedger();
  ledger.source("src/a.c");
  ledger.source("src/b.c");
  ledger.obligation("src/a.c", "defined", "add", "src/a.c:3");
  ledger.evidence("defined", "add", "Func_add");
  assert.deepEqual(ledger.verdict(), {
    lines: [
      "SKIPPED    src/b.c: no obligation was enumerated from it, and nothing says it holds none",
      "trust account: 1 problem(s): read the lines above",
    ],
    justified: false,
  });
});

test("an obligation or a declaration that names a source the account wasn't given is refused, and its line comes back", () => {
  const ledger = new TrustLedger();
  ledger.source("src/a.ts");
  ledger.obligation("src/a.ts", "proof", "f", "src/a.ts:1");
  ledger.evidence("proof", "f", "PddKitAudit");
  assert.equal(ledger.obligation("src/b.ts", "proof", "g", "src/b.ts:1"), "UNKNOWN    src/b.ts: not a source the account was given");
  ledger.evidence("proof", "g", "PddKitAudit");
  assert.equal(ledger.nothingToCheck("src/a.ts "), "UNKNOWN    src/a.ts : not a source the account was given");
  assert.deepEqual(ledger.verdict(), { lines: ["trust account: 2 problem(s): read the lines above"], justified: false });
});

test("an obligation with no evidence, or evidence of another kind, and evidence for nothing each get a line and count", () => {
  const ledger = new TrustLedger();
  ledger.source("src/clamp.ts");
  ledger.obligation("src/clamp.ts", "proof", "clamp", "src/clamp.ts:4");
  ledger.obligation("src/clamp.ts", "proof", "wrap", "src/clamp.ts:12");
  ledger.evidence("refuted", "clamp", "lake build");
  ledger.evidence("proof", "wrap", "PddKitAudit");
  assert.deepEqual(ledger.verdict(), {
    lines: [
      "UNPROVED   src/clamp.ts:4  proof clamp: the tools' output holds no evidence for it",
      "STRAY      lake build  refuted clamp: evidence for nothing the account had to check",
      "trust account: 2 problem(s): read the lines above",
    ],
    justified: false,
  });
});

test("a problem, an unread record or a source read in part gives back its line and keeps a covered account from being justified", () => {
  const ledger = new TrustLedger();
  ledger.source("src/clamp.ts");
  ledger.obligation("src/clamp.ts", "proof", "clamp", "src/clamp.ts:4");
  ledger.evidence("proof", "clamp", "PddKitAudit");
  assert.equal(ledger.refusal("ESCAPE     src/clamp.ts:6 admit"), "ESCAPE     src/clamp.ts:6 admit");
  assert.equal(ledger.unread("nm -P lists a symbol of class ?"), "nm -P lists a symbol of class ?");
  assert.equal(ledger.incomplete("PROBLEM    src/b.o can't be read"), "PROBLEM    src/b.o can't be read");
  assert.deepEqual(ledger.verdict(), { lines: ["trust account: 3 problem(s): read the lines above"], justified: false });
});

test("a reader's records come through the ledger, each record it couldn't read recorded as unread and printed", () => {
  const ledger = new TrustLedger();
  ledger.source("src/a.o");
  ledger.obligation("src/a.o", "defined", "add", "src/a.c:3");
  ledger.evidence("defined", "add", "Func_add");
  const lines: string[] = [];
  const symbols = ledger.records({ records: ["add T"], unread: ["nm -P lists `add ?`, a class it doesn't know"] }, "src/a.o", lines);
  assert.deepEqual(symbols, ["add T"]);
  assert.deepEqual(lines, ["UNREAD     src/a.o: nm -P lists `add ?`, a class it doesn't know"]);
  assert.deepEqual(ledger.verdict(), { lines: ["trust account: 1 problem(s): read the lines above"], justified: false });
  const clean = new TrustLedger();
  clean.source("src/a.o");
  clean.obligation("src/a.o", "defined", "add", "src/a.c:3");
  clean.evidence("defined", "add", "Func_add");
  assert.deepEqual(clean.records({ records: [1, 2], unread: [] }, "src/a.o", lines), [1, 2]);
  assert.deepEqual(clean.verdict(), { lines: ["trust account: justified"], justified: true });
});

test("a reader's whole result comes through the ledger but for what it couldn't read, each such entry recorded as unread and printed as records() prints it", () => {
  const ledger = new TrustLedger();
  ledger.source("a.proof.lean");
  ledger.obligation("a.proof.lean", "refuted", "r", "a.test.ts:3");
  ledger.evidence("refuted", "r", "Lean");
  const lines: string[] = [];
  const read = ledger.readWhole({ header: { end: 7 }, records: ["c"], count: 1, error: undefined, unread: ["not a command record"] }, "Lean's reading of a.proof.lean", lines);
  assert.deepEqual(read, { header: { end: 7 }, records: ["c"], count: 1, error: undefined, complete: false }, "the rest of the result comes back whole, without its unread entries, and says the reading wasn't complete");
  assert.ok(!("unread" in read));
  assert.deepEqual(lines, ["UNREAD     Lean's reading of a.proof.lean: not a command record"]);
  assert.deepEqual(ledger.verdict(), { lines: ["trust account: 1 problem(s): read the lines above"], justified: false });
  const clean: string[] = [];
  assert.equal(ledger.readWhole({ records: ["c"], unread: [] }, "Lean's reading of b.proof.lean", clean).complete, true, "complete exactly when nothing was unread");
  assert.deepEqual(clean, []);
  const twin = new TrustLedger();
  const twinLines: string[] = [];
  twin.records({ records: ["c"], unread: ["not a command record"] }, "Lean's reading of a.proof.lean", twinLines);
  assert.deepEqual(twinLines, lines, "records() and readWhole() print an unread entry alike");
});

test("an unread entry prints without the control characters a terminal acts on and at most 300 characters, each entry still its own unread fact", () => {
  const ledger = new TrustLedger();
  ledger.source("a.proof.lean");
  const lines: string[] = [];
  const long = "x".repeat(1000);
  ledger.readWhole({ records: [], unread: ["\u001b[31mred\u001b[0m and\u0007 a bell\u009b2J", long, "same\u0000", "same\u007f"] }, "Lean's reading", lines);
  assert.deepEqual(lines, [
    "UNREAD     Lean's reading: red and a bell",
    `UNREAD     Lean's reading: ${"x".repeat(300)}…`,
    "UNREAD     Lean's reading: same",
    "UNREAD     Lean's reading: same",
  ], "CSI sequences, C0 and C1 controls and DEL go; a long entry is cut to 300 and says so");
  ledger.nothingToCheck("a.proof.lean");
  assert.equal(ledger.verdict().lines.at(-1), "trust account: 4 problem(s): read the lines above", "two entries that print alike are two unread facts");
  const pair = "\u{1F600}".repeat(301);
  const cut: string[] = [];
  new TrustLedger().readWhole({ unread: [pair] }, "s", cut);
  assert.equal(cut[0], `UNREAD     s: ${"\u{1F600}".repeat(300)}…`, "300 code points, no surrogate pair split");
  const twin: string[] = [];
  new TrustLedger().records({ records: [], unread: ["\u001b[31mred\u001b[0m and\u0007 a bell\u009b2J", long] }, "Lean's reading", twin);
  assert.deepEqual(twin, lines.slice(0, 2), "records() prints an entry as readWhole() does");
});

test("an account compared with a trust list ends matching it only where the ledger holds, and differing from it where it doesn't", () => {
  const ledger = new TrustLedger();
  ledger.source("increment --lib");
  ledger.obligation("increment --lib", "verified", "increment --lib", "increment --lib");
  assert.deepEqual(ledger.verdict("trusted.txt"), { lines: ["UNPROVED   increment --lib  verified increment --lib: the tools' output holds no evidence for it", "trust account: DIFFERS from trusted.txt"], justified: false });
  ledger.evidence("verified", "increment --lib", "Verus's run of increment --lib");
  assert.deepEqual(ledger.verdict("trusted.txt"), { lines: ["trust account: matches trusted.txt"], justified: true });
  ledger.refusal("NOT LISTED external_body app::io::write_output  src/io.rs:3");
  assert.deepEqual(ledger.verdict("trusted.txt"), { lines: ["trust account: DIFFERS from trusted.txt"], justified: false });
});

test("only a ledger the door made can be judged: an object shaped like one has no private facts", () => {
  const forged = Object.create(TrustLedger.prototype) as TrustLedger;
  assert.throws(() => forged.verdict(), TypeError);
  assert.throws(() => TrustLedger.prototype.verdict.call({ sources: ["a.ts"], empty: ["a.ts"] } as unknown as TrustLedger), TypeError);
});
