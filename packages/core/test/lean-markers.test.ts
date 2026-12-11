import { test } from "node:test";
import assert from "node:assert/strict";

import { leanMarkers } from "../src/backends/lean-kit/markers.ts";
import { seeded } from "./support/seeded.ts";

// lean-kit/markers.ts splits the lines, trims the text, and holds the watched words and the space and hidden
// characters that it gives the proved rules in marker-rules.ts. So its answers are compared with the regular expressions
// it replaced: on every UTF-16 code unit, and on generated source with no string gap and no character literal, raw
// string or name in guillemets, which the regular expressions misread, where the two must agree exactly.

/** The markers, as line, kind and text, that the scan reported with regular expressions before its rules were proved. */
function regexMarkers(source: string): string[] {
  const watched = new Set(["sorry", "admit", "axiom", "opaque", "native_decide", "implemented_by", "extern", "partial", "unsafe", "macro", "macro_rules", "syntax", "notation", "infix", "infixl", "infixr", "prefix", "postfix", "elab", "elab_rules", "initialize", "run_cmd", "run_elab", "run_meta", "unseal", "seal"]);
  let depth = 0;
  let out = "";
  for (let index = 0; index < source.length; index++) {
    const character = source[index]!;
    if (depth === 0 && source.startsWith("/-", index)) { depth = 1; out += "  "; index++; continue; }
    if (depth > 0 && source.startsWith("/-", index)) { depth++; out += "  "; index++; continue; }
    if (depth > 0 && source.startsWith("-/", index)) { depth--; out += "  "; index++; continue; }
    if (depth > 0) { out += character === "\n" ? "\n" : " "; continue; }
    if (source.startsWith("--", index)) { while (index < source.length && source[index] !== "\n") { out += " "; index++; } index--; continue; }
    if (character === "\"") {
      out += "\"";
      index++;
      while (index < source.length && source[index] !== "\"") { out += source[index] === "\n" ? "\n" : " "; index += source[index] === "\\" ? 2 : 1; }
      out += "\"";
      continue;
    }
    out += character;
  }
  const original = source.split("\n");
  const found: string[] = [];
  for (const [index, line] of out.split("\n").entries()) {
    const note = (kind: string) => found.push(`${index + 1} ${kind} ${(original[index] ?? "").trim().slice(0, 160)}`);
    for (const word of new Set(line.match(/(?<![\w'.«])[A-Za-z_][\w']*/g) ?? [])) if (watched.has(word)) note(word);
    if (/\b(?:local|scoped)\s+instance\b/.test(line)) note("local instance");
    if (/\bset_option\s+(?:debug\.skipKernelTC|maxRecDepth|autoImplicit|pp\.|linter\.)/.test(line)) note("set_option");
    if (/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/.test(original[index] ?? "")) note("hidden or non-ASCII whitespace character");
  }
  return found;
}

const reported = (source: string) => leanMarkers(source).map(marker => `${marker.line} ${marker.marker.split(":")[0]} ${marker.text}`);

/**
 * A ' right after a numeric literal, as in 0x' or 1.', which opens a character literal, as the pinned Lean reads it,
 * while the regular expressions read on past the '.
 */
const quoteAfterNumber = /(?:^|[^A-Za-z0-9_'.])(?:0[xXoObB][0-9A-Fa-f_]*|[0-9][0-9_]*(?:\.[0-9_]*)?(?:[eE][+-]?[0-9_]+)?)'/;

test("the Lean marker scan reports what its regular expressions did, on every code unit and on generated source with no string gap, character literal, raw string or guillemets", () => {
  for (let unit = 0; unit <= 0xffff; unit++) {
    const c = String.fromCharCode(unit);
    for (const source of [`local${c}instance`, `x${c}y`, `set_option${c}pp.all`, `${c}sorry`]) assert.deepEqual(reported(source), regexMarkers(source), `U+${unit.toString(16)}`);
  }
  const pieces = [
    "sorry", "axiom", "admit", "x", " ", "\t", "\n", "\r", "-", "/", "--", "/-", "-/", "\"", "\\", "\"\\\"", "'", ".", "«", "_", "0",
    "x'", "sorry'", "local", "scoped", "instance", "set_option", "maxRecDepth", "pp.", "linter.x", "theorem t := by",
    "\u00a0", "\u2028", "\u200e", "\u{1F600}", "\uD800", "\uDC00",
  ];
  const next = seeded(20261209);
  let compared = 0;
  for (let n = 0; n < 30000; n++) {
    const source = Array.from({ length: 1 + next(16) }, () => pieces[next(pieces.length)]).join("");
    if (/\\\n/.test(source) || /(?:^|[^A-Za-z_'])'|r["#]|«/.test(source) || quoteAfterNumber.test(source)) continue;
    assert.deepEqual(reported(source), regexMarkers(source), JSON.stringify(source));
    compared++;
  }
  assert.ok(compared > 15000);
});

test("a ' right after a numeric literal opens a character literal, as the pinned Lean v4.34.0 reads it", () => {
  // Lean refuses 0x' ("unexpected character; expected hexadecimal number"), so no file it builds holds one.
  assert.deepEqual(reported("0x'sorry"), []);
  assert.deepEqual(reported("0x'\uD800sorry"), []);
  assert.deepEqual(regexMarkers("0x'\uD800sorry"), ["1 sorry 0x'\uD800sorry"], "the regular expressions read on past the '");
  // Lean reads 1.'b' as the number 1. and the character literal 'b', so a quote inside such a literal opens no string.
  assert.deepEqual(reported("1.'b' sorry"), ["1 sorry 1.'b' sorry"]);
  assert.deepEqual(reported("1.'\"' sorry"), ["1 sorry 1.'\"' sorry"]);
  for (const source of ["0x'sorry", "0b1'x", "1_'x", "x 1.'b'", "1e5'x"]) assert.ok(quoteAfterNumber.test(source), source);
  for (const source of ["x'sorry", "x0x'y", "a1'b", "s.1x'y", "0 x'y"]) assert.ok(!quoteAfterNumber.test(source), source);
});

test("a string gap keeps the lines after it: the sorry on line 4 is reported on line 4, with line 4's text", () => {
  const source = "def s := \"abc\\\n  def\"\ntheorem t : True := by\n  sorry\n";
  assert.deepEqual(leanMarkers(source), [{ line: 4, marker: "sorry: a proof left open (sorryAx)", text: "sorry" }]);
  assert.deepEqual(regexMarkers(source), ["3 sorry theorem t : True := by"], "the regular expressions put it on line 3, with line 3's text");
});

test("a long comment is read in one pass: the sorry after 100,000 characters of comment is reported on its own line", () => {
  const source = `-- ${"local set_option ".repeat(5000)}\n/- ${"x ".repeat(50000)} -/ sorry`;
  assert.deepEqual(reported(source), ["2 sorry " + source.split("\n")[1]!.trim().slice(0, 160)]);
});

test("a character literal holding a quote, a raw string ending in a backslash and a name before a string hide no code, so the sorry on the next line is reported", () => {
  assert.deepEqual(reported("def c := '\"'\ntheorem t : False := sorry\ndef s := \"x\"\n"), ["2 sorry theorem t : False := sorry"]);
  assert.deepEqual(reported("def s := r\"\\\"\ntheorem t : False := sorry\ndef u := \"x\"\n"), ["2 sorry theorem t : False := sorry"]);
  assert.deepEqual(reported("def c := f '\\n'sorry\n"), ["1 sorry def c := f '\\n'sorry"]);
  assert.deepEqual(reported("def «a\"b» := 1\ntheorem t : False := sorry\ndef s := \"x\"\n"), ["2 sorry theorem t : False := sorry"]);
  assert.deepEqual(reported("def s := Foo.r\"\\\"\"\ntheorem t : False := sorry\n"), ["2 sorry theorem t : False := sorry"]);
  assert.deepEqual(reported("def s := «a».r\"\\\"\"\naxiom h : False\n"), ["2 axiom axiom h : False"]);
  assert.deepEqual(reported("#check `r\"\\\"\"\naxiom h : False\n"), ["2 axiom axiom h : False"]);
  const kinds = (source: string) => leanMarkers(source).map(marker => [marker.line, marker.marker.split(":")[0]]);
  assert.deepEqual(kinds("def f : String := .r\"\\\"\"\naxiom h : False\n"), [[1, "a dot before r and a quote"], [2, "axiom"]]);
  assert.deepEqual(kinds("#showRaw .r\"\\\"\nexample : True := by sorry\n"), [[1, "a dot before r and a quote"]], "where Lean's grammar reads a raw string after the dot, the line that hides the sorry is marked");
  assert.deepEqual(kinds("def f := (x).r\"\\\"\"\naxiom h : False\n"), [[1, "a dot before r and a quote"], [2, "axiom"]]);
  assert.deepEqual(kinds("def f := s.1.r\"\\\"\"\naxiom h : False\n"), [[1, "a dot before r and a quote"], [2, "axiom"]]);
  assert.deepEqual(kinds("def t : String := ?.r#\"\\\"#\ntheorem bad : False := sorry\n"), [[1, "a dot before r and a quote"]], "after a token that starts no name, such as ?, the line is marked");
  assert.deepEqual(kinds("def t : String := x?.r\"\\\"\"\naxiom h : False\n"), [[2, "axiom"]], "after a name ending in ?, the dot goes on the name");
  assert.deepEqual(kinds("#show ..r#\"\\\"#\naxiom h : False\n"), [[2, "axiom"]]);
  assert.deepEqual(kinds("def g : String := r#\"\\\"#\"x\"\ntheorem bad : False := sorry\n"), [[2, "sorry"]], "a raw string's closing hashes end it, so a string right after it hides nothing");
  assert.deepEqual(kinds("def «.r\"x» : Nat := 0\naxiom h : False\n"), [[2, "axiom"]], "a dot inside a name in guillemets is the name's text, so it gets no mark");
});

test("a string in an interpolated string's hole hides no code, so the sorry after it is reported", () => {
  assert.deepEqual(reported("def f : String := s!\"{\"\\\"\"}\"\ntheorem bad : False := sorry\ndef after := \"ok\"\n"), ["2 sorry theorem bad : False := sorry"]);
  assert.deepEqual(reported("def f : String := s! -- the message\n  \"{\"\\\"\"}\"\ntheorem bad : False := sorry\n"), ["3 sorry theorem bad : False := sorry"]);
  assert.deepEqual(reported("def f := s!\"{r#\"\\\"#}\"\ntheorem bad : False := sorry\n"), ["2 sorry theorem bad : False := sorry"]);
});

test("a brace in a plain string is marked, since a syntax around the string may read it as an interpolated string's hole", () => {
  const kinds = (source: string) => leanMarkers(source).map(marker => [marker.line, marker.marker.split(":")[0]]);
  assert.deepEqual(kinds("def f : Nat := panic! \"{\"\ntheorem bad : False := sorry\n"), [[1, "a brace in a string"], [2, "sorry"]], "panic! takes a plain string, so the sorry after it is code");
  assert.deepEqual(kinds("def g : MetaM Unit := throwErrorAt ref \"{\"\\\"\"}\"\naxiom h : False\n"), [[1, "a brace in a string"]], "where a syntax reads the string as interpolated, the line that hides the axiom is marked");
  assert.deepEqual(kinds("def h : String := s!\"{x}\"\n"), []);
  assert.deepEqual(kinds("def n := `s! \"{\"\ntheorem bad : False := sorry\n"), [[1, "a brace in a string"], [2, "sorry"]], "a name literal is a name, not the token s!");
  assert.deepEqual(kinds("def n := \u00aba\u00bb.s! \"{\"\ntheorem bad : False := sorry\n"), [[1, "a brace in a string"], [2, "sorry"]], "a name in guillemets and s! after a dot are one name");
  assert.deepEqual(kinds("example : True := by\n  dbg_trace \"{\"\n  sorry\n"), [[2, "a brace in a string"], [3, "sorry"]], "the dbg_trace tactic takes a plain string, so the sorry after it is code");
});
