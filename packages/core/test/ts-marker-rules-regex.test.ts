import assert from "node:assert/strict";
import { test } from "node:test";

import {
  hasHiddenCharacter, hasNegativeIndex, hasUnicodeEscape, isEffectImport, isMutableDeclaration, patchesBuiltin, readAnnotation,
  shadowsGlobal,
} from "../src/backends/lemmascript/ts-marker-rules.ts";

// The marker rules restate, as character loops, the regular expressions the TypeScript marker scan read lines with.
// These checks hold each rule to its regular expression on lines built from the pieces those expressions look for, and
// the two character sets the scan passes in to `\s` and to the hidden characters' class, on every UTF-16 code unit.

const spaces = " \t\n\v\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";
const hidden = "\u061c\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069\u0085\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";
const hiddenClass = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/;

const regex = {
  annotation: (line: string) => /^\s*\/\/@\s*([A-Za-z][\w-]*)/.exec(line)?.[1] ?? "",
  shadow: (line: string) => /\b(?:const|let|var|function|class)\s+(?:Math|Number|String|Array|Object|JSON|Map|Set|Date)\b/.test(line),
  patch: (line: string) => /\b(?:Math|Number|String|Array|Object|JSON)\.(?:prototype\.)?[A-Za-z_$][\w$]*\s*=(?!=)|\.prototype\.[A-Za-z_$][\w$]*\s*=(?!=)/.test(line),
  sideEffect: (line: string) => /^\s*import\s+["']/.test(line),
  mutable: (line: string) => /^(?:let|var|const)\s+[\w$]+\s*(?::[^=]+)?=\s*(?:\[|\{|new\b)/.test(line),
  negative: (line: string) => /\.(?:slice|splice|at)\(\s*-|\[\s*-/.test(line),
  escape: (line: string) => /\\u[0-9A-Fa-f]{4}|\\u\{[0-9A-Fa-f]+\}/.test(line),
  hidden: (line: string) => hiddenClass.test(line),
};

const pieces = [
  "//@", "//", "@", " ", "  ", "\t", "\u00a0", "\u3000", "\ufeff", "\u2028", "\u200e", "\u061c", "\u0085",
  "assume", "skip", "type", "ghost", "havoc", "verify", "ensures", "a-b", "x_1", "9",
  "const", "let", "var", "function", "class", "Math", "Number", "String", "Array", "Object", "JSON", "Map", "Set", "Date",
  "Mathx", "xMath", "A", "z", "_", "$", ".", "prototype", ".prototype.", "floor", "=", "==", "===", "=>", ":", "number[]", "{", "}", "[", "]",
  "new", "newer", "(", ")", "-", "-1", "slice", "splice", "at", "import", "\"", "'", "./setup.ts",
  "\\u", "\\u{", "0041", "1F600", "G", "f", "F", "\\", "u", "\u{1F600}", "\uD83D", "\uDE00", "é", "e\u0301", "\u0000",
];

/** A seeded generator, so a failure names a line that the next run makes again. */
function* lines(count: number): Generator<string> {
  let seed = 0x2f6b_1d3;
  const next = (bound: number) => {
    seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
    return (seed >>> 8) % bound;
  };
  for (let n = 0; n < count; n++) {
    const length = 1 + next(9);
    let line = "";
    for (let k = 0; k < length; k++) line += pieces[next(pieces.length)];
    yield line;
  }
}

/** Lines shaped like each form, with each slot filled from near misses as often as from what the form takes. */
function* shaped(count: number): Generator<string> {
  let seed = 0x51ed_270b;
  const pick = <T>(choices: readonly T[]) => {
    seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
    return choices[(seed >>> 8) % choices.length]!;
  };
  const ws = ["", " ", "  ", "\t", "\u00a0", "\u3000", "\ufeff", "\u200e", "x"];
  const word = ["Math", "Number", "String", "Array", "Object", "JSON", "Map", "Set", "Date", "Mathx", "Maps", "math", "x", "$", "_a", "9", "", "a-b"];
  const keyword = ["const", "let", "var", "function", "class", "constx", "le", "lets", "Const", ""];
  const lead = ["", "x", "A", "Z", "_", "$", ".", " ", "(", "a.", "9"];
  const type = ["", ":", ": number[]", ":=", ": A", ": A = B", ":\t"];
  const equals = ["=", "==", "===", "=>", ":=", "", "= ="];
  const value = ["[]", "[", "{}", "{", "new Map()", "new", "newer", "newA", "new$", "1", "", "(", " ["];
  const name = ["floor", "x", "A", "$", "_", "9", "", "prototype", "prototype.", "prototype.x", "a$b_9"];
  const callee = ["slice", "splice", "at", "sliced", "Slice", "", "at_"];
  const hex = ["0041", "004", "00g1", "{1F600}", "{}", "{G}", "{0", "FFFF", "ffff"];
  const quote = ["\"", "'", "`", "", "x"];
  const forms = [
    () => `${pick(ws)}${pick(["//@", "//", "/@", "//@@"])}${pick(ws)}${pick(["skip", "assume", "a-b_9", "9x", "", "-x", "ghost", "A", "Z-1"])}${pick(["", " x", "(", "-y"])}`,
    () => `${pick(lead)}${pick(keyword)}${pick(ws)}${pick(ws)}${pick(word)}${pick(["", " ", "x", "A", "Z", "_", "$", "-", "(", "."])}`,
    () => `${pick(lead)}${pick(word)}${pick([".", "", ".."])}${pick(name)}${pick(ws)}${pick(equals)}${pick(["", "1", "=", "> 1"])}`,
    () => `${pick(lead)}.prototype.${pick(name)}${pick(ws)}${pick(equals)}${pick(["", "1", "="])}`,
    () => `${pick(ws)}${pick(["import", "imports", "Import", "x import"])}${pick(ws)}${pick(ws)}${pick(quote)}./x`,
    () => `${pick(["", " "])}${pick(keyword)}${pick(ws)}${pick(word)}${pick(ws)}${pick(type)}${pick(ws)}${pick(equals)}${pick(ws)}${pick(value)}`,
    () => `${pick(["let", "var", "const", "lets"])}${pick([" ", "  ", "\t", "\u00a0", ""])}${pick(["x", "$a", "_9", "a-b", ""])}${pick(["", " "])}${pick(["", ": T", ":", ": A=B", ":=", ": number[] "])}${pick(["=", "==", "= ", ""])}${pick(["", " ", "\u3000"])}${pick(value)}`,
    () => `${pick(lead)}${pick([".", "", ","])}${pick(callee)}${pick(["(", "", "["])}${pick(ws)}${pick(["-1", "1", "-", ""])}`,
    () => `${pick(lead)}[${pick(ws)}${pick(ws)}${pick(["-1", "1", "-", ""])}`,
    () => `${pick(lead)}${pick(["\\u", "\\U", "\\", "u", "\\\\u"])}${pick(hex)}${pick(["", "}", "x"])}`,
  ];
  for (let n = 0; n < count; n++) yield pick(forms)();
}

const samples = [
  "", "//@ skip", "  //@  assume x > 0", "//@skip", "// @ skip", "//@ 1skip", "//@ a-b_c9 rest", "\u00a0//@\u3000havoc x",
  "const Math = 1", "let  Number", "var String", "function Array()", "class Object {", "const JSON", "const Map", "const Set", "const Date",
  "const Mathx = 1", "xconst Math", "_const Math", "$const Math", "constMath", "const\tMath",
  "Math.floor = f", "Math.floor == f", "Math.floor === f", "Math.prototype.x = 1", "Array.prototype.map=g", "x.prototype.y = 1",
  "aMath.floor = f", "Math.9 = 1", "Math. x = 1", "Math.$x = 1", "Math._ = 1", "Math.floor =", "Foo.prototype.$ =1",
  "import \"./setup.ts\";", "  import './x'", "import\"x\"", "import x from \"y\"", "importx \"y\"",
  "let a = []", "var b={}", "const c = new Map()", "const d: number[] = []", "const e: X = new Y", "let f := []", "let g: = []",
  "let h = newer", "let i = new", "let j", "let k = [", "letl = []", " let m = []", "const n: A=B = []", "let $o = {}",
  "a.slice(-1)", "a.slice( -1)", "a.splice(-1, 1)", "a.at(-1)", "a[-1]", "a[ -1]", "a.slice(1)", "a.sliced(-1)", "a .slice(-1)",
  "\\u0041", "\\u004", "\\u{1F600}", "\\u{}", "\\u{G}", "\\\\u0041", "\\u00g1", "x\\u{0}y",
  "\u200e", "a\u202eb", "\u0085", "\ud83d\ude00",
  "Aconst Math", "const MathA", "AMath.floor = 1", "Math.A = 1", "let a = newA", "//@ A", "//@ Z9-x",
];

test("each marker rule answers as the regular expression it restates, on lines built from what those expressions look for", () => {
  for (const line of [...samples, ...lines(30_000), ...shaped(30_000)]) {
    const shown = JSON.stringify(line);
    assert.equal(readAnnotation(line, spaces), regex.annotation(line), shown);
    assert.equal(shadowsGlobal(line, spaces), regex.shadow(line), shown);
    assert.equal(patchesBuiltin(line, spaces), regex.patch(line), shown);
    assert.equal(isEffectImport(line, spaces), regex.sideEffect(line), shown);
    assert.equal(isMutableDeclaration(line, spaces), regex.mutable(line), shown);
    assert.equal(hasNegativeIndex(line, spaces), regex.negative(line), shown);
    assert.equal(hasUnicodeEscape(line), regex.escape(line), shown);
    assert.equal(hasHiddenCharacter(line, hidden), regex.hidden(line), shown);
  }
});

test("the scan's spaces are exactly the code units \\s matches, and its hidden characters exactly the class it replaced", () => {
  for (let unit = 0; unit <= 0xffff; unit++) {
    const c = String.fromCharCode(unit);
    assert.equal(spaces.includes(c), /\s/.test(c), unit.toString(16));
    assert.equal(hidden.includes(c), hiddenClass.test(c), unit.toString(16));
  }
});
