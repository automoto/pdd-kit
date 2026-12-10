import assert from "node:assert/strict";
import { test } from "node:test";

import * as attributeRules from "../src/backends/verus/attribute-rules.ts";
import {
  closeParenAt,
  closeParenFrom,
  compiledOutCounts,
  countIn,
  globOrRenameAt,
  globsOrRenames,
  headAt,
  headAtOf,
  headRead,
  headReadOf,
  headsFrom,
  isNameStart,
  isSpaceUnit,
  isNameChar,
  itemHeads,
  itemPlace,
  itemPlaceOf,
  leavesFrom,
  macroPathEnd,
  macroPathEndOf,
  matchedInOrder,
  pathsFrom,
  qualifiedEnd,
  qualifiedFrom,
  spacesEnd,
  spacesFrom,
  useTreePaths,
  wordRunEnd,
  wordRunEndOf,
} from "../src/backends/verus/expand-rules.ts";

// The proofs of expand-rules.ts read strings as Unicode characters, and Node reads them as UTF-16 code units. The rules
// compare a string only with ASCII text, at ASCII characters, or with JavaScript's whitespace, all of which is one code
// unit, and they compare keys only whole, so on a well-formed string, an astral character included, the two readings
// give the same booleans, counts and returned text. An index differs after an astral character, and the account uses
// the heads only as offsets into the same code. Lean has no character for a lone surrogate, so texts with one are
// checked here in Node alone. Each rule is also compared with the code it replaced, on the same texts.

const pieces = [
  "", " ", "\t", "\n", "\u00a0", "\u2028", "\ufeff", "pub", "pub(", "(crate)", ")", "(", "fn", "const", "unsafe", "extern",
  "async", "struct", "impl", "x", "a1", "_", "1", "!", "::", "{", "}", ";", "]", "[", ",", "verus", "as", "*", "self",
  "macro_rules", "r#", "\u{1F600}", "\uD800", "\uDC00", "é",
];
const texts = [...new Set(pieces.flatMap(a => pieces.flatMap(b => pieces.map(c => a + b + c))))];
const items = [
  "pub(crate) unsafe fn f() {}", "const X: u8 = 1;", "const fn f() {}", "pub const unsafe fn f() {}", "x!();", "a::b!{}",
  "verus!{}", "pub pub!()", "#[derive(Clone)] struct S;", "extern crate a;", "impl A for B {}", "mod m { fn g() {} }",
  "fn \u{1F600}() {}", "\u{1F600};fn f", "pub(in crate::a) static S: u8 = 0;", "unsafe extern \"C\" fn f();",
];
const codes = [...new Set([...texts, ...items, ...items.flatMap(a => items.map(b => `${a} ${b}`))])];

/** The item scanner before expand-rules.ts. */
function oldItemHeads(code: string): number[] {
  const itemKeywords = new Set(["fn", "struct", "enum", "union", "trait", "impl", "mod", "static", "type", "const"]);
  const itemQualifiers = new Set(["const", "async", "unsafe", "default", "extern", "auto"]);
  const heads: number[] = [];
  const length = code.length;
  const word = (at: number) => {
    let end = at;
    while (end < length && /[A-Za-z0-9_]/.test(code[end]!)) end++;
    return code.slice(at, end);
  };
  const space = (at: number) => {
    while (at < length && /\s/.test(code[at]!)) at++;
    return at;
  };
  let last = "";
  for (let at = 0; at < length;) {
    const char = code[at]!;
    if (/\s/.test(char)) {
      at++;
      continue;
    }
    if (!/[A-Za-z_]/.test(char)) {
      last = char;
      at++;
      continue;
    }
    const start = at;
    let token = word(at);
    let next = at + token.length;
    if (last === "" || ";{}]".includes(last)) {
      let read = start;
      let current = token;
      if (current === "pub") {
        read = space(read + 3);
        if (code[read] === "(") {
          const close = code.indexOf(")", read);
          read = close < 0 ? length : space(close + 1);
        }
        current = word(read);
      }
      while (itemQualifiers.has(current)) {
        const after = space(read + current.length);
        const following = word(after);
        if (current === "const" && !itemQualifiers.has(following) && !itemKeywords.has(following)) break;
        read = after;
        current = following;
      }
      if (itemKeywords.has(current)) heads.push(start);
      else if (current === token && current !== "" && current !== "verus") {
        let after = read + current.length;
        while (code.startsWith("::", after) && /[A-Za-z_]/.test(code[after + 2] ?? "")) after += 2 + word(after + 2).length;
        if (code[space(after)] === "!") heads.push(start);
      }
      next = Math.max(next, read + current.length);
      token = current;
    }
    last = code[next - 1] ?? "";
    at = next;
  }
  return heads;
}

/** The use tree reader before expand-rules.ts. */
function oldUseTreePaths(tree: string): string[] | undefined {
  const renames = /(?:^|[^A-Za-z0-9_])as(?:$|[^A-Za-z0-9_])/.test(tree.replace(/::|[{},]/g, " "));
  if (tree.includes("*") || renames) return undefined;
  const paths: string[] = [];
  const read = (prefix: string, at: number): number => {
    let segment = "";
    for (; at < tree.length; at++) {
      const char = tree[at]!;
      if (char === "{") {
        const base = `${prefix}${segment}`.replace(/::$/, "");
        at = read(base ? `${base}::` : "", at + 1);
        segment = "";
        continue;
      }
      if (char === "," || char === "}") {
        if (segment) paths.push(segment === "self" ? prefix.replace(/::$/, "") : `${prefix}${segment}`);
        segment = "";
        if (char === "}") return at;
        continue;
      }
      segment += char;
    }
    if (segment) paths.push(`${prefix}${segment}`);
    return at;
  };
  read("", 0);
  return paths;
}

/** The glob-or-rename check before expand-rules.ts. */
const oldGlobsOrRenames = (use: string, name: string) => new RegExp(`(?<![A-Za-z0-9_])${name}::\\*|(?<![A-Za-z0-9_])${name} as (?![A-Za-z0-9_]*::)`).test(use);

/** The matching of expansionDifferences before expand-rules.ts: which verifier keys it matches, and the build's keys left, in order. */
function oldMatching(plain: string[], verifier: string[]): { matched: boolean[]; left: string[] } {
  const left = new Map<string, number>();
  for (const key of plain) left.set(key, (left.get(key) ?? 0) + 1);
  const matched = verifier.map(key => {
    const count = left.get(key) ?? 0;
    if (count > 0) left.set(key, count - 1);
    return count > 0;
  });
  const out: string[] = [];
  for (const [key, count] of left) for (let index = 0; index < count; index++) out.push(key);
  return { matched, left: out };
}

/** Every list of up to `size` keys drawn from `keys`. */
function keyLists(keys: string[], size: number): string[][] {
  let lists: string[][] = [[]];
  let all: string[][] = [[]];
  for (let length = 1; length <= size; length++) {
    lists = lists.flatMap(list => keys.map(key => [...list, key]));
    all = all.concat(lists);
  }
  return all;
}

test("each character class is attribute-rules.ts's on every UTF-16 code unit", () => {
  for (let unit = 0; unit <= 0xffff; unit++) {
    const c = String.fromCharCode(unit);
    assert.equal(isNameChar(c), attributeRules.isWordChar(c), `isNameChar ${unit}`);
    assert.equal(isNameStart(c), attributeRules.isIdentStart(c), `isNameStart ${unit}`);
    assert.equal(isSpaceUnit(c), attributeRules.isSpaceChar(c), `isSpaceUnit ${unit}`);
  }
});

test("itemHeads reads masked code as the scanner it replaced did, and meets its contract, astral characters and lone surrogates included", () => {
  for (const code of codes) {
    const heads = itemHeads(code);
    assert.deepEqual(heads, oldItemHeads(code), JSON.stringify(code));
    assert.deepEqual(heads, headsFrom(code, 0), JSON.stringify(code));
    for (const [index, head] of heads.entries()) {
      assert.ok(head < code.length && isNameStart(code.slice(head, head + 1)) && itemPlace(code, head), JSON.stringify(code));
      if (index > 0) assert.ok(heads[index - 1]! < head, JSON.stringify(code));
    }
  }
});

test("the use tree reader names the paths the reader it replaced named, and meets its contract, astral characters and lone surrogates included", () => {
  const trees = [...texts, "a::{b,c::d}", "a::{self,b}", "a::{b,c::{d,self}}", "a::{b}}c", "a}b", "{a,{b,}}", "a::{b", "a::b as c", "a::*"];
  for (const tree of trees) {
    const renames = attributeRules.mentions(tree, "as");
    assert.equal(renames, /(?:^|[^A-Za-z0-9_])as(?:$|[^A-Za-z0-9_])/.test(tree.replace(/::|[{},]/g, " ")), JSON.stringify(tree));
    const paths = useTreePaths(tree);
    assert.deepEqual(tree.includes("*") || renames ? undefined : paths, oldUseTreePaths(tree), JSON.stringify(tree));
    assert.deepEqual(paths, pathsFrom(tree, 0, [""], ""), JSON.stringify(tree));
    assert.equal(paths.length, leavesFrom(tree, 0, 0, ""), JSON.stringify(tree));
    for (const path of paths) assert.ok(!/[{},]/.test(path), JSON.stringify(tree));
  }
});

test("globsOrRenames finds what the regular expression it replaced found, astral characters and lone surrogates included", () => {
  const uses = [...texts.map(text => `use ${text};`), ...texts.flatMap(text => [`use a::${text}::*;`, `use a::${text} as b;`, `use ${text} as b::c;`])];
  for (const name of ["a", "x", "self", "r", "routes"]) {
    for (const use of [...uses, `use crate::${name}::*;`, `use crate::${name} as r;`, `use crate::${name} as r::x;`, `use crate::my${name}::*;`]) {
      const found = globsOrRenames(use, name);
      assert.equal(found, oldGlobsOrRenames(use, name), `${name} in ${JSON.stringify(use)}`);
      assert.equal(found, [...use].some((_, j) => globOrRenameAt(use, j, name)) || Array.from({ length: use.length }, (_, j) => globOrRenameAt(use, j, name)).some(Boolean), `${name} in ${JSON.stringify(use)}`);
    }
  }
});

test("the build's and the verifier's items are matched by key as the counting they replaced matched them, and meet their contracts", () => {
  const lists = keyLists(["a", "b", "\u{1F600}", "\uD800"], 4);
  for (const plain of lists) {
    for (const verifier of lists) {
      const matched = matchedInOrder(plain, verifier);
      const counts = compiledOutCounts(plain, verifier);
      const old = oldMatching(plain, verifier);
      assert.deepEqual(matched, old.matched, JSON.stringify([plain, verifier]));
      assert.deepEqual(plain.flatMap((key, index) => Array<string>(counts[index]!).fill(key)), old.left, JSON.stringify([plain, verifier]));
      for (const [index, key] of verifier.entries()) assert.equal(matched[index], countIn(verifier, key, index) < countIn(plain, key, plain.length));
      for (const [index, key] of plain.entries()) {
        const expected = countIn(plain, key, index) === 0 ? Math.max(0, countIn(plain, key, plain.length) - countIn(verifier, key, verifier.length)) : 0;
        assert.equal(counts[index], expected, JSON.stringify([plain, verifier]));
      }
    }
  }
});

test("each loop the rules run reads as the definition its contract names", () => {
  for (const code of codes) {
    for (let at = 0; at <= code.length + 1; at++) {
      assert.equal(wordRunEndOf(code, at), wordRunEnd(code, at));
      assert.equal(spacesEnd(code, at), spacesFrom(code, at));
      assert.equal(closeParenFrom(code, at), closeParenAt(code, at));
      assert.equal(qualifiedEnd(code, at), qualifiedFrom(code, at));
      assert.equal(macroPathEndOf(code, at), macroPathEnd(code, at));
      assert.equal(itemPlaceOf(code, at), itemPlace(code, at));
      const read = headReadOf(code, at);
      assert.equal(read, headRead(code, at));
      assert.equal(headAtOf(code, at, read), headAt(code, at));
    }
  }
});

test("texts hundreds of thousands of characters long are read as the code they replaced read them, without running out of stack", () => {
  const long = 200_000;
  const cases = [" ".repeat(long) + "fn f", "a".repeat(long), `pub(${"x".repeat(long)}) fn f`, `${"x::".repeat(long / 3)}y!()`, `unsafe ${"\u00a0".repeat(long)}fn f`];
  for (const code of cases) assert.deepEqual(itemHeads(code), oldItemHeads(code), code.slice(0, 20));
  const tree = `a::{${"b".repeat(long)},c}`;
  assert.deepEqual(useTreePaths(tree), oldUseTreePaths(tree));
  for (const use of [`use a::r as ${"x".repeat(long)};`, `use a::r as ${"x".repeat(long)}::y;`, `use ${"r::".repeat(long / 3)}*;`]) {
    assert.equal(globsOrRenames(use, "r"), oldGlobsOrRenames(use, "r"), use.slice(0, 20));
  }
  const keys = Array.from({ length: long }, (_, index) => `k${index % 1000}`);
  assert.deepEqual(matchedInOrder(keys, keys.slice(1)), oldMatching(keys, keys.slice(1)).matched);
});
