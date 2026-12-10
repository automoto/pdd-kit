import assert from "node:assert/strict";
import { test } from "node:test";

import { readTlcConfig, tlcConfigGaps, tlcModelProblems, type TlcConfigFacts, type TlcModel } from "../src/backends/tla/config.ts";
import { blockCommentEnd, isConstantName, isOperatorName, isSpaceChar, isWordChar, stringEnd, tlcConfigTokens } from "../src/backends/tla/tlc-config-rules.ts";

/**
 * The configuration reader and the name checks were regular expressions, a `Set` and a table before they were
 * character loops. These tests run them as they were beside the loops on generated texts, and expect the same answer
 * every time: the loops keep exactly what the expressions read.
 */

const earlierKeywords: ReadonlySet<string> = new Set([
  "CONSTANT", "CONSTANTS", "CONSTRAINT", "CONSTRAINTS", "ACTION_CONSTRAINT", "ACTION_CONSTRAINTS", "INVARIANT", "INVARIANTS",
  "INIT", "NEXT", "VIEW", "SYMMETRY", "SPECIFICATION", "PROPERTY", "PROPERTIES", "TYPE", "TYPE_CONSTRAINT", "CHECK_DEADLOCK",
]);
type ListedFacts = "constraints" | "invariants" | "properties";
const earlierLists: Readonly<Record<string, ListedFacts>> = {
  CONSTRAINT: "constraints", CONSTRAINTS: "constraints", ACTION_CONSTRAINT: "constraints", ACTION_CONSTRAINTS: "constraints",
  INVARIANT: "invariants", INVARIANTS: "invariants", PROPERTY: "properties", PROPERTIES: "properties",
};

function earlierBlockCommentEnd(text: string, start: number): number {
  let depth = 0;
  let at = start;
  while (at < text.length) {
    if (text.startsWith("(*", at)) {
      depth++;
      at += 2;
    } else if (text.startsWith("*)", at)) {
      depth--;
      at += 2;
      if (depth === 0) return at;
    } else {
      at++;
    }
  }
  return text.length;
}

function earlierStringEnd(text: string, start: number): number | undefined {
  for (let at = start + 1; at < text.length; at++) {
    if (text[at] === "\\") at++;
    else if (text[at] === "\"") return at + 1;
  }
  return undefined;
}

const wordAt = /[A-Za-z0-9_]+/y;

function earlierTokens(text: string): string[] {
  const tokens: string[] = [];
  let at = 0;
  while (at < text.length) {
    if (text.startsWith("(*", at)) {
      at = earlierBlockCommentEnd(text, at);
    } else if (text.startsWith("\\*", at)) {
      const lineEnd = text.indexOf("\n", at);
      at = lineEnd === -1 ? text.length : lineEnd;
    } else if (/[ \t\r\n\f]/.test(text[at]!)) {
      at++;
    } else if (text[at] === "\"") {
      const end = earlierStringEnd(text, at);
      if (end === undefined) break;
      tokens.push(text.slice(at, end));
      at = end;
    } else {
      wordAt.lastIndex = at;
      const word = wordAt.exec(text);
      const token = word === null ? text[at]! : word[0];
      tokens.push(token);
      at += token.length;
    }
  }
  return tokens;
}

function earlierReadTlcConfig(text: string): TlcConfigFacts {
  const facts: TlcConfigFacts = { constraints: [], symmetry: undefined, invariants: [], properties: [], checkDeadlock: true };
  const tokens = earlierTokens(text);
  let list: string[] | undefined;
  for (let at = 0; at < tokens.length; at++) {
    const token = tokens[at]!;
    if (!earlierKeywords.has(token)) {
      list?.push(token);
      continue;
    }
    const listed = earlierLists[token];
    list = listed === undefined ? undefined : facts[listed];
    const value = tokens[at + 1];
    if (value === undefined || earlierKeywords.has(value)) continue;
    if (token === "CHECK_DEADLOCK") {
      facts.checkDeadlock = value !== "FALSE";
      at++;
    } else if (token === "SYMMETRY") {
      facts.symmetry = value;
      at++;
    }
  }
  return facts;
}

const earlierGaps = (facts: TlcConfigFacts) => [
  ...!facts.invariants.length && !facts.properties.length && !facts.checkDeadlock ? ["checks-nothing"] : [],
  ...facts.properties.length && facts.symmetry !== undefined ? ["liveness-under-symmetry"] : [],
];

const earlierIsName = (text: string) => /^[A-Za-z_][A-Za-z0-9_!]*$/.test(text);
const earlierIsOperatorName = (text: string) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(text);

/**
 * Texts of up to `longest` pieces, from a fixed seed so every run asks the same, each piece followed by one of
 * `separators`. The generator multiplies in 32-bit integers and draws from the state's high bits.
 */
function* randomTexts(count: number, pieces: readonly string[], longest: number, separators: readonly string[] = [""]) {
  let seed = 0x7c0f;
  const next = (bound: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 16) % bound;
  };
  for (let n = 0; n < count; n++) {
    const length = next(longest + 1);
    let text = "";
    for (let i = 0; i < length; i++) text += pieces[next(pieces.length)]! + separators[next(separators.length)]!;
    yield text;
  }
}

/** Every keyword, the comment and string marks, each kind of space, and characters just outside the word's ranges, an astral character and lone surrogates among them. */
const configPieces = [
  ...earlierKeywords, "FALSE", "TRUE", "Safe", "Live", "Perms", "x", "_", "1", " ", "\t", "\r", "\n", "\f", "\v", "\u00a0", "(*", "*)", "(", ")", "*",
  "\\*", "\\", "\"", "=", "{", "}", ",", "<-", "@", "[", "`", "/", ":", "é", "😀", "\uD800", "\uDC00", "Ａ",
];
const configSeparators = [" ", " ", "\n", ""];
/** Whole statements, some hidden in comments or strings, so the readings have properties, symmetry and deadlock checking off often. */
const configStatements = [
  "PROPERTY Live", "PROPERTIES Live Settles", "INVARIANT Safe", "INVARIANTS Safe TypeOK", "SYMMETRY Perms", "CHECK_DEADLOCK FALSE",
  "CHECK_DEADLOCK TRUE", "CHECK_DEADLOCK", "SYMMETRY", "CONSTRAINT Bound", "ACTION_CONSTRAINT Step", "INIT Init NEXT Next", "SPECIFICATION Spec",
  "CONSTANT N = 3", "(* PROPERTY Hidden *)", "(* (* SYMMETRY Hidden *) *)", "\\* INVARIANT Hidden\n", "\"PROPERTY Quoted\"", "(*", "*)", "\"",
];
const namePieces = ["A", "Z", "a", "z", "0", "9", "_", "!", "@", "[", "`", "{", "/", ":", " ", ">", "-", "é", "Ａ", "😀", "\uD800", "\uDC00", "\n"];

test("the seeded configurations differ as much as their lengths allow: over 17,000 of 20,000, where texts of 0 or 1 pieces can't all differ", () => {
  assert.ok(new Set(randomTexts(20_000, configPieces, 14, configSeparators)).size > 17_000);
});

test("the configuration reader's character loops read every configuration as its regular expressions, keyword set and list table did", () => {
  const gaps = { "checks-nothing": 0, "liveness-under-symmetry": 0 };
  for (const text of [...randomTexts(20_000, configPieces, 14, configSeparators), ...randomTexts(20_000, configStatements, 8, configSeparators)]) {
    assert.deepEqual(tlcConfigTokens(text), earlierTokens(text), JSON.stringify(text));
    const read = readTlcConfig(text);
    assert.deepEqual(read, earlierReadTlcConfig(text), JSON.stringify(text));
    assert.deepEqual(tlcConfigGaps(read), earlierGaps(read), JSON.stringify(text));
    for (const gap of tlcConfigGaps(read)) gaps[gap]++;
  }
  assert.ok(gaps["checks-nothing"] > 500 && gaps["liveness-under-symmetry"] > 500, `the configurations have the gaps ${JSON.stringify(gaps)} times`);
});

test("the comment and string scans end where the earlier scans did, from every position", () => {
  for (const text of randomTexts(5_000, configPieces, 10, configSeparators)) {
    for (let start = 0; start < text.length; start++) {
      if (text.startsWith("(*", start)) assert.equal(blockCommentEnd(text, start), earlierBlockCommentEnd(text, start), JSON.stringify([text, start]));
      if (text[start] === "\"") assert.equal(stringEnd(text, start), earlierStringEnd(text, start) ?? 0, JSON.stringify([text, start]));
    }
  }
});

test("the name checks' character loops accept exactly the names their regular expressions did", () => {
  let names = 0;
  for (const text of randomTexts(40_000, namePieces, 6)) {
    assert.equal(isOperatorName(text), earlierIsOperatorName(text), JSON.stringify(text));
    assert.equal(isConstantName(text), earlierIsName(text), JSON.stringify(text));
    if (isOperatorName(text)) names++;
  }
  assert.ok(names > 1000, `the texts name an operator ${names} times`);
});

test("the model check names the same problems as when its names and gaps were decided inline", () => {
  const earlierProblems = (model: TlcModel) => {
    const problems = tlcModelProblems(model);
    const properties = model.properties ?? [];
    const symmetry = properties.length > 0 && !!model.symmetry?.trim();
    const nothing = !(model.invariants ?? []).length && !properties.length && model.checkDeadlock === false;
    return { symmetry: problems.some(problem => problem.startsWith("check the temporal properties in a configuration without symmetry")) === symmetry, nothing: problems.some(problem => problem.endsWith("so TLC would check nothing")) === nothing };
  };
  for (const invariants of [undefined, [], ["Safe"]]) for (const properties of [undefined, [], ["Live"]]) for (const symmetry of [undefined, "", " ", "Perms"]) {
    for (const checkDeadlock of [true, false, "no" as unknown as boolean]) {
      assert.deepEqual(earlierProblems({ specification: "Spec", invariants, properties, symmetry, checkDeadlock, fairness: "none" }), { symmetry: true, nothing: true });
    }
  }
});

test("node agrees with the character rules' contracts on every UTF-16 code unit, astral characters and lone surrogates among them", () => {
  for (let unit = 0; unit <= 0xffff; unit++) {
    const c = String.fromCharCode(unit);
    assert.equal(isSpaceChar(c), c === " " || c === "\t" || c === "\r" || c === "\n" || c === "\f");
    assert.equal(isWordChar(c), c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_");
  }
  for (const c of ["😀", "\uD800\uDC00", "", "ab"]) {
    assert.equal(isSpaceChar(c), false);
    assert.equal(isWordChar(c), false);
  }
  for (const text of randomTexts(5_000, configPieces, 14, configSeparators)) {
    for (const token of tlcConfigTokens(text)) {
      const word = [...Array(token.length).keys()].every(i => isWordChar(token.slice(i, i + 1)));
      assert.ok(token.length >= 1 && (word || token.slice(0, 1) === "\"" || token.length === 1 && !isSpaceChar(token)), JSON.stringify([text, token]));
    }
  }
});
