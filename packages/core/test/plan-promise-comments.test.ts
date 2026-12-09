import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { commentsOf, holds, isNote, keepingOnly, readsAs, sentence } from "../src/plans/promise-comments.ts";

// The comment above a promising clause is the plan's invariant, word for word, in every backend's own contract syntax.
// Each language marks a promise its own way, and a doc comment or a requires comment is never one.

const promises = (text: string, language: string) =>
  commentsOf(text, language).filter(comment => comment.promise).map(comment => comment.lines.join(" "));

test("Verus: a comment under ensures or returns is a promise; a doc comment and a requires comment are not", () => {
  const code = [
    "/// Renews a loan.",
    "pub fn renew_loan(loan: &mut Loan) -> (r: bool)",
    "    requires",
    "        // The loan is on file.",
    "        old(loan).on_file(),",
    "    ensures",
    "        // A loan that isn't overdue is due 14 days later",
    "        r ==> loan.due == old(loan).due + 14,",
    "        /* A refused renewal leaves the loan unchanged */",
    "        !r ==> *loan == *old(loan),",
  ].join("\n");
  assert.deepEqual(promises(code, "rust"), ["A loan that isn't overdue is due 14 days later", "A refused renewal leaves the loan unchanged"]);
  assert.deepEqual(commentsOf(code, "rust").map(comment => comment.promise), [false, false, true, true]);
});

// An entrypoint's own fold shows a trusted piece's contract after the entrypoint's, in one block: the comment above the
// next item's attribute or signature leaves the ensures clauses of the item before.
test("Verus: a comment above the next item's attribute or signature is no promise of the item before", () => {
  const code = [
    "pub fn add(cart: &mut Cart) -> (r: bool)",
    "    ensures",
    "        // A line never grows past the stock",
    "        r ==> cart.ok(),",
    "// TRUSTED: Postgres access through sqlx is outside what Verus reads.",
    "#[verifier::external_body]",
    "pub fn save_cart(cart: &Cart) -> (r: bool)",
    "    ensures",
    "        // A saved cart reads back exactly as it was saved",
    "        r ==> stored() == cart.lines(),",
  ].join("\n");
  assert.deepEqual(promises(code, "rust"), ["A line never grows past the stock", "A saved cart reads back exactly as it was saved"]);
});

test("LemmaScript, PAL and pal-csharp: an //@ ensures, an _ensures or an [Ensures] clause, and every //@ contract line", () => {
  const typescript = [
    "//@ contract A clamped reading always falls between its two limits",
    "// Callers pass lo below hi.",
    "//@ requires lo <= hi",
    "// A clamped reading always falls between its two limits",
    "//@ ensures \\result >= lo && \\result <= hi",
    "export function clamp(x: number, lo: number, hi: number): number",
  ].join("\n");
  assert.deepEqual(promises(typescript, "typescript"), ["A clamped reading always falls between its two limits", "A clamped reading always falls between its two limits"]);
  const c = "int32_t inc(int32_t x)\n  // x is below the maximum\n  _requires(x < INT32_MAX)\n  // The result is one more than x\n  _ensures(return == x + 1);";
  assert.deepEqual(promises(c, "c"), ["The result is one more than x"]);
  const csharp = "// The array is not null\n[Requires(\"xs != null\")]\n// The result is sorted\n[Ensures(\"IsSorted(result)\")]\npublic static int[] Sort(int[] xs) => xs;";
  assert.deepEqual(promises(csharp, "csharp"), ["The result is sorted"]);
});

test("a model's comments are read for its sentence, never as promises: TLA+", () => {
  const tla = "\\* Two workers never apply the same renewal twice\nAppliedOnce == \\A r \\in Renewals : applied[r] <= 1\n(* the queue's helper *)\nQueued == {}";
  assert.ok(commentsOf(tla, "tla").some(comment => holds(comment.lines, "Two workers never apply the same renewal twice")));
  assert.deepEqual(promises(tla, "tla"), []);
});

test("a sentence wraps over lines or stacks with another, and compares without its spaces or its closing period", () => {
  const titles = new Set(["A loan that isn't overdue is due 14 days later", "The renewal email is sent once"].map(sentence));
  assert.equal(readsAs(["A loan that isn't overdue is due", "14 days later."], titles), true);
  assert.equal(readsAs(["A loan that isn't overdue is due 14 days later", "The renewal email is sent once"], titles), true);
  assert.equal(readsAs(["A loan that isn't overdue is due 14 days later", "and the email goes out"], titles), false);
  assert.equal(readsAs(["a loan that isn't overdue is due 14 days later"], titles), true, "a comment may open in lower case");
  assert.equal(readsAs(["A loan that isn't Overdue is due 14 days later"], titles), false, "every other letter is as written");
});

// A body's comments are no promise: a Verus function's body opens with `{` after its clauses, and a comment inside it
// says what the code does, whatever clause came before it.
test("Verus: a comment inside a function's body is no promise of its ensures clause", () => {
  const code = [
    "pub fn files_to_delete(names: &Vec<String>, keep: usize) -> (out: Vec<String>)",
    "    requires keep >= 1,",
    "    ensures too_old(names@, keep as nat, out@),",
    "{",
    "    // body proved by pdd-prove later",
    "    assume(false); Vec::new()",
    "}",
  ].join("\n");
  assert.deepEqual(promises(code, "rust"), []);
  const inline = code.replace("    ensures too_old(names@, keep as nat, out@),\n{", "    ensures too_old(names@, keep as nat, out@), {");
  assert.deepEqual(promises(inline, "rust"), [], "a body that opens at the end of the last clause's line");
});

// A note is its own comment, so a promise beside it is read as one, and a note never covers a promise's words.
test("a Note: line is a comment of its own, before or after a promise's lines, and a wrapped note stays one", () => {
  const code = (above: string[]) => ["pub fn renew(loan: &mut Loan) -> (r: bool)", "    ensures", ...above.map(line => `        // ${line}`), "        r ==> loan.ok(),"].join("\n");
  const read = (above: string[]) => commentsOf(code(above), "rust").map(comment => ({ lines: comment.lines, note: isNote(comment), promise: comment.promise }));
  assert.deepEqual(read(["Note: Verus reads this clause only when the result is named.", "A loan that isn't overdue is due 14 days later"]), [
    { lines: ["Note: Verus reads this clause only when the result is named."], note: true, promise: true },
    { lines: ["A loan that isn't overdue is due 14 days later"], note: false, promise: true },
  ]);
  assert.deepEqual(read(["A loan that isn't overdue is due 14 days later", "Note: Verus reads this clause only when the result is named."]), [
    { lines: ["A loan that isn't overdue is due 14 days later"], note: false, promise: true },
    { lines: ["Note: Verus reads this clause only when the result is named."], note: true, promise: true },
  ]);
  assert.deepEqual(read(["Note: Verus reads this clause only when", "the result is named."]), [
    { lines: ["Note: Verus reads this clause only when", "the result is named."], note: true, promise: true },
  ], "a note wrapped over two lines, the next line opening in lower case");
  assert.deepEqual(read(["Note: Verus reads this clause only when the result is named", "A loan that isn't overdue is due 14 days later"]), [
    { lines: ["Note: Verus reads this clause only when the result is named"], note: true, promise: true },
    { lines: ["A loan that isn't overdue is due 14 days later"], note: false, promise: true },
  ], "a note without its period ends at its line when the next opens in upper case");
});

// An invariant's fold keeps a block comment whole when it drops another invariant's sentence from it.
test("keepingOnly keeps a block comment's delimiters when it drops some of its sentences", () => {
  const titles = new Set([sentence("A loan that isn't overdue is due 14 days later"), sentence("A renewal keeps the loan's book")]);
  const code = (open: string, close: string, language: string, clause: string) => [
    `    ${open} A loan that isn't overdue is due 14 days later`,
    `       A renewal keeps the loan's book ${close}`,
    `    ${clause}`,
  ].join("\n");
  const rust = ["pub fn renew(loan: &mut Loan) -> (r: bool)", "    ensures", code("/*", "*/", "rust", "    r ==> loan.ok(),")].join("\n");
  assert.equal(keepingOnly(rust, "rust", "A renewal keeps the loan's book", titles),
    ["pub fn renew(loan: &mut Loan) -> (r: bool)", "    ensures", "    /* A renewal keeps the loan's book */", "        r ==> loan.ok(),"].join("\n"));
  assert.equal(keepingOnly(rust, "rust", "A loan that isn't overdue is due 14 days later", titles),
    ["pub fn renew(loan: &mut Loan) -> (r: bool)", "    ensures", "    /* A loan that isn't overdue is due 14 days later */", "        r ==> loan.ok(),"].join("\n"));
  const tla = code("(*", "*)", "tla", "Renewed == TRUE");
  assert.equal(keepingOnly(tla, "tla", "A renewal keeps the loan's book", titles), "    (* A renewal keeps the loan's book *)\n    Renewed == TRUE");
  assert.equal(keepingOnly(tla, "tla", "A loan that isn't overdue is due 14 days later", titles), "    (* A loan that isn't overdue is due 14 days later *)\n    Renewed == TRUE");
});


// A match or an if inside an ensures clause ends its line with `{`: it opens an expression, never the body.
test("Verus: a match or an if inside an ensures clause keeps the clauses after it", () => {
  const code = [
    "pub fn grade(x: u8) -> (r: u8)",
    "    ensures",
    "        // A first promise",
    "        r == match classify(x) {",
    "            Kind::A => 1,",
    "            Kind::B => 2,",
    "        },",
    "        // A second promise",
    "        r == if valid(x) {",
    "            1",
    "        } else {",
    "            2",
    "        },",
    "        // A third promise",
    "        r > 0,",
    "{",
    "    // the body's own words",
    "    1",
    "}",
  ].join("\n");
  assert.deepEqual(promises(code, "rust"), ["A first promise", "A second promise", "A third promise"]);
  const signature = "pub fn grade(x: u8) -> (r: u8) {\n    // the body's own words\n    1\n}";
  assert.deepEqual(promises(signature, "rust"), [], "a signature that opens its body");
});
