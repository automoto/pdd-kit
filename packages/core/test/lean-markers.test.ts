import { test } from "node:test";
import assert from "node:assert/strict";

import { leanMarkers } from "../src/backends/lean-kit/markers.ts";

// lean-kit/markers.ts splits the lines, trims the text, and holds the watched words and the space and hidden
// characters that it gives the proved rules in marker-rules.ts. So its answers are compared with the regular expressions
// it replaced: on every UTF-16 code unit, and on generated source with no string gap, where the two must agree exactly.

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

test("the Lean marker scan reports what its regular expressions did, on every code unit and on generated source with no string gap", () => {
  for (let unit = 0; unit <= 0xffff; unit++) {
    const c = String.fromCharCode(unit);
    for (const source of [`local${c}instance`, `x${c}y`, `set_option${c}pp.all`, `${c}sorry`]) assert.deepEqual(reported(source), regexMarkers(source), `U+${unit.toString(16)}`);
  }
  const pieces = [
    "sorry", "axiom", "admit", "x", " ", "\t", "\n", "\r", "-", "/", "--", "/-", "-/", "\"", "\\", "\"\\\"", "'", ".", "«", "_", "0",
    "x'", "sorry'", "local", "scoped", "instance", "set_option", "maxRecDepth", "pp.", "linter.x", "theorem t := by",
    "\u00a0", "\u2028", "\u200e", "\u{1F600}", "\uD800", "\uDC00",
  ];
  let seed = 20261209;
  const next = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  let compared = 0;
  for (let n = 0; n < 20000; n++) {
    const source = Array.from({ length: 1 + next(16) }, () => pieces[next(pieces.length)]).join("");
    if (/\\\n/.test(source)) continue;
    assert.deepEqual(reported(source), regexMarkers(source), JSON.stringify(source));
    compared++;
  }
  assert.ok(compared > 15000);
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
