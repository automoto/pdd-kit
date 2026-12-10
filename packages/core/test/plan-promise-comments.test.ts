import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { closest, commentsOf, holds, isNote, keepingOnly, readsAs, sentence, sentencesOf } from "../src/plans/promise-comments.ts";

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

// The reading, splitting and nearest-sentence rules are computed by the cores in promise-rules.ts. These are the loops they
// replaced, word for word, so a run over generated comments shows each rule answers exactly as before.
function readsAsBefore(lines: readonly string[], allowed: ReadonlySet<string>): boolean {
  const reach = new Array<boolean>(lines.length + 1).fill(false);
  reach[0] = true;
  for (let start = 0; start < lines.length; start++) {
    if (!reach[start]) continue;
    for (let end = start + 1; end <= lines.length; end++) {
      if (allowed.has(sentence(lines.slice(start, end).join(" ")))) reach[end] = true;
    }
  }
  return reach[lines.length]!;
}

function sentencesOfBefore(lines: readonly string[], allowed: ReadonlySet<string>): { start: number; end: number; text: string }[] | undefined {
  const from = new Array<number | undefined>(lines.length + 1).fill(undefined);
  from[0] = 0;
  for (let start = 0; start < lines.length; start++) {
    if (from[start] === undefined) continue;
    for (let end = start + 1; end <= lines.length; end++) {
      if (from[end] === undefined && allowed.has(sentence(lines.slice(start, end).join(" ")))) from[end] = start;
    }
  }
  if (from[lines.length] === undefined) return undefined;
  const runs: { start: number; end: number; text: string }[] = [];
  for (let end = lines.length; end > 0; end = from[end]!) {
    const start = from[end]!;
    runs.unshift({ start, end, text: sentence(lines.slice(start, end).join(" ")) });
  }
  return runs;
}

function closestBefore(text: string, candidates: readonly string[]): string | undefined {
  const words = (value: string) => new Set(value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const mine = words(text);
  let best: { candidate: string; score: number } | undefined;
  for (const candidate of candidates) {
    const theirs = words(candidate);
    const shared = [...mine].filter(word => theirs.has(word)).length;
    const score = shared / Math.max(1, new Set([...mine, ...theirs]).size);
    if (!best || score > best.score) best = { candidate, score };
  }
  return best?.candidate;
}

test("the reading, splitting and nearest-sentence rules answer as the loops they replaced, over generated comments", () => {
  // Words a comment's lines are made of: plain words, a closing period, spaces, and text where UTF-16 and Unicode
  // characters part ways (an astral character, each half of its surrogate pair alone, a combining accent).
  const pieces = ["a", "loan", "is", "due", "Due", "later.", ".", " ", "  ", "\t", "😀", "\uD83D", "\uDE00", "e\u0301", "é", "14", "the"];
  let seed = 7;
  const next = (below: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * below);
  };
  const line = () => Array.from({ length: next(4) }, () => pieces[next(pieces.length)]!).join(next(2) ? " " : "");
  let compared = 0;
  for (let round = 0; round < 3000; round++) {
    const lines = Array.from({ length: next(5) }, line);
    const allowed = new Set<string>();
    for (let start = 0; start < lines.length; start++) {
      for (let end = start + 1; end <= lines.length; end++) {
        if (next(3) === 0) allowed.add(sentence(lines.slice(start, end).join(" ")));
      }
    }
    if (next(4) === 0) allowed.add(sentence(line()));
    assert.equal(readsAs(lines, allowed), readsAsBefore(lines, allowed), JSON.stringify({ lines, allowed: [...allowed] }));
    assert.deepEqual(sentencesOf(lines, allowed), sentencesOfBefore(lines, allowed), JSON.stringify({ lines, allowed: [...allowed] }));
    const candidates = Array.from({ length: next(5) }, line);
    const text = lines.join(" ");
    assert.equal(closest(text, candidates), closestBefore(text, candidates), JSON.stringify({ text, candidates }));
    compared++;
  }
  assert.equal(compared, 3000);
});

// The comment marker rule is computed by commentCut in promise-rules.ts. This is the reading it replaced, word for word,
// so a run over generated lines shows commentsOf reads each line's comment text exactly as before.
const slashedBefore = new Set(["rust", "rs", "verus", "typescript", "ts", "c", "csharp", "cs", "c#"]);

function commentTextBefore(line: string, language: string, open: { block?: string }): string | undefined {
  const trimmed = line.trim();
  if (open.block) {
    const close = trimmed.indexOf(open.block);
    if (close >= 0) {
      open.block = undefined;
      return trimmed.slice(0, close).replace(/^\*\s?/, "").trim();
    }
    return trimmed.replace(/^\*\s?/, "").trim();
  }
  if (slashedBefore.has(language)) {
    if (/^\/\/@\s*contract\b/.test(trimmed)) return trimmed.replace(/^\/\/@\s*contract\b/, "").trim();
    if (trimmed.startsWith("//@")) return undefined;
    if (trimmed.startsWith("//")) return trimmed.replace(/^\/\/+!?/, "").trim();
    if (trimmed.startsWith("/*")) {
      const rest = trimmed.replace(/^\/\*+/, "");
      if (rest.includes("*/")) return rest.slice(0, rest.indexOf("*/")).trim();
      open.block = "*/";
      return rest.trim();
    }
    return undefined;
  }
  if (language === "tla" || language === "tlaplus") {
    if (trimmed.startsWith("\\*")) return trimmed.replace(/^\\\*+/, "").trim();
    if (trimmed.startsWith("(*")) {
      const rest = trimmed.replace(/^\(\*+/, "");
      if (rest.includes("*)")) return rest.slice(0, rest.indexOf("*)")).trim();
      open.block = "*)";
      return rest.trim();
    }
  }
  return undefined;
}

/** Each comment line commentsOf reports, as its index and text. */
const commentLines = (text: string, language: string) =>
  commentsOf(text, language).flatMap(comment => comment.at.map((at, index) => `${at}:${comment.lines[index]}`)).sort();

/** The same lines by the replaced reading: each line with comment text, and a //@ contract line even when it has none. */
function commentLinesBefore(text: string, language: string): string[] {
  const open: { block?: string } = {};
  const found: string[] = [];
  for (const [index, line] of text.split("\n").entries()) {
    const comment = commentTextBefore(line, language, open);
    if (comment !== undefined && (comment || /^\s*\/\/@\s*contract\b/.test(line))) found.push(`${index}:${comment}`);
  }
  return found.sort();
}

test("commentsOf reads each line's comment text as the regular expressions it replaced did, over generated code blocks", () => {
  // Comment marks of every language, white space a regular expression's \s takes and one it doesn't, and text where
  // UTF-16 and Unicode characters part ways (an astral character, each half of its surrogate pair alone).
  const pieces = ["//", "///", "//!", "//@", "@", " contract", "contract", "contractx", "contract_", "/*", "/**", "*/", "*", "**",
    "(*", "*)", "\\*", "--", "/-", "-/", "/--", "!", " ", "  ", "\t", "\u00a0", "\u3000", "\u200b", "x", "Note:", "ensures", "😀",
    "\uD83D", "\uDE00", "é", "_", "1"];
  const languages = ["rust", "ts", "c", "csharp", "tla", "python"];
  let seed = 11;
  const next = (below: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * below);
  };
  const line = () => Array.from({ length: next(6) }, () => pieces[next(pieces.length)]!).join("");
  let compared = 0;
  for (let round = 0; round < 6000; round++) {
    const text = Array.from({ length: 1 + next(6) }, line).join("\n");
    const language = languages[next(languages.length)]!;
    assert.deepEqual(commentLines(text, language), commentLinesBefore(text, language), JSON.stringify({ text, language }));
    compared++;
  }
  assert.equal(compared, 6000);
});

test("white space between //@ and contract is read as a regular expression's \\s reads it, for every UTF-16 code unit but a line break", () => {
  let checked = 0;
  for (let unit = 0; unit < 0x10000; unit++) {
    const character = String.fromCharCode(unit);
    if (character === "\n") continue;
    const read = commentsOf(`//@${character}contract The loan is due.`, "ts").length === 1;
    assert.equal(read, /\s/.test(character), `U+${unit.toString(16).padStart(4, "0")}`);
    checked++;
  }
  assert.equal(checked, 0xffff);
});
