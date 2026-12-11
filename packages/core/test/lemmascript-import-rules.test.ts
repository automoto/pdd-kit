import { test } from "node:test";
import assert from "node:assert/strict";

import { chooseAlias, compiledSource, encloses, fillTarget, hasNodeModulesSegment, hasSuffix, isRelativeSpecifier, isTypeScriptPath, splitAtStar, staysInRoot } from "../src/backends/lemmascript/import-rules.ts";
import { seeded } from "./support/seeded.ts";

// Each import rule's contract, read as JavaScript, holds on JavaScript's own strings: UTF-16 code units, characters outside
// the BMP and lone surrogates included. The proofs read strings as Unicode characters, which can't hold a lone surrogate,
// so these inputs are checked here rather than proved.

/**
 * `count` words of up to `longest` pieces each, from a fixed seed, so a failure names an input that comes back on the
 * next run.
 */
function words(seed: number, pieces: readonly string[], count: number, longest: number): string[] {
  const next = seeded(seed);
  const out: string[] = [];
  for (let n = 0; n < count; n++) {
    let word = "";
    const length = next(longest + 1);
    for (let k = 0; k < length; k++) word += pieces[next(pieces.length)];
    out.push(word);
  }
  return out;
}

const edges = ["\u{1F600}", "\uD800", "\uDFFF", "\uDFFF\uD800", "e\u0301", "\u00E9"];
const stars = (text: string) => text.split("*").length - 1;
const star = (text: string) => text.indexOf("*") >= 0;

test("the star, alias and target rules keep their contracts on keys, specifiers and targets with stars, astral characters and lone surrogates", () => {
  const keys = words(7, ["*", "@", "/", "a", "b", ".", ...edges], 90, 5);
  const specifiers = words(11, ["@", "/", "a", "b", ".", ...edges], 90, 6);
  for (const text of keys) {
    const split = splitAtStar(text);
    assert.ok(split.stars === 0 || split.stars === 1 || split.stars === 2, JSON.stringify(text));
    assert.equal(split.stars === 0, text.indexOf("*") < 0, JSON.stringify(text));
    if (split.stars === 0) assert.equal(split.head, text);
    if (split.stars === 1) assert.ok(text === `${split.head}*${split.tail}` && !star(split.head) && !star(split.tail), JSON.stringify(text));
    if (stars(text) === 1) assert.equal(split.stars, 1, JSON.stringify(text));
  }
  const exact = (key: string, specifier: string) => splitAtStar(key).stars === 0 && key === specifier;
  const around = (key: string, specifier: string) => splitAtStar(key).stars === 1 && encloses(specifier, splitAtStar(key).head, splitAtStar(key).tail);
  let picked = 0;
  for (let start = 0; start + 3 <= keys.length; start += 3) {
    const set = keys.slice(start, start + 3);
    for (const specifier of specifiers) {
      const choice = chooseAlias(set, specifier);
      const label = JSON.stringify({ set, specifier });
      assert.ok(choice.index >= -1 && choice.index < set.length, label);
      if (choice.index >= 0) {
        picked++;
        const key = set[choice.index]!;
        const split = splitAtStar(key);
        assert.ok((exact(key, specifier) && choice.captured === "") || (around(key, specifier) && choice.captured === specifier.slice(split.head.length, specifier.length - split.tail.length)), label);
      }
      set.forEach((key, j) => {
        if (exact(key, specifier)) assert.ok(choice.index >= 0 && exact(set[choice.index]!, specifier), label);
        if (around(key, specifier)) assert.ok(choice.index >= 0, label);
        if (around(key, specifier) && choice.index >= 0 && splitAtStar(set[choice.index]!).stars === 1) {
          const chosen = splitAtStar(set[choice.index]!).head.length;
          assert.ok(splitAtStar(key).head.length <= chosen && (j >= choice.index || splitAtStar(key).head.length < chosen), label);
        }
      });
      for (const target of set) {
        const filled = fillTarget(target, choice.captured);
        const split = splitAtStar(target);
        assert.equal(filled.usable, split.stars !== 2, JSON.stringify(target));
        if (split.stars === 0) assert.equal(filled.path, target);
        if (split.stars === 1) assert.equal(filled.path, split.head + choice.captured + split.tail);
      }
    }
  }
  assert.ok(picked > 100, `the inputs pick a key ${picked} times`);
});

test("the specifier, TypeScript path and inside-the-root rules keep their contracts on paths with astral characters and lone surrogates, with both separators", () => {
  const paths = words(13, ["a", ".", "/", "\\", "js", "ts", "m", "c", "..", "node_modules", ...edges], 400, 6);
  const ends = (text: string, suffix: string) => text.length >= suffix.length && text.slice(text.length - suffix.length, text.length) === suffix;
  for (const path of [...paths, "", ".", "..", "../", "./", "a.mjs", "a.cjs", "a.js", "a.ts", "node_modules", "C:\\x", "/abs"]) {
    const label = JSON.stringify(path);
    assert.equal(isRelativeSpecifier(path), path.slice(0, 2) === "./" || path.slice(0, 3) === "../", label);
    assert.equal(hasSuffix(path, ".ts"), ends(path, ".ts"), label);
    assert.equal(isTypeScriptPath(path), ends(path, ".ts") || ends(path, ".mts") || ends(path, ".cts"), label);
    const compiled = compiledSource(path);
    assert.equal(compiled.found, ends(path, ".js") || ends(path, ".mjs") || ends(path, ".cjs"), label);
    if (compiled.found) assert.equal(compiled.source, `${path.slice(0, path.length - 2)}ts`, label);
    for (const separator of ["/", "\\"]) {
      const wrapped = separator + path + separator;
      const segment = separator + "node_modules" + separator;
      let held = false;
      for (let at = 0; at + segment.length <= wrapped.length; at++) if (wrapped.slice(at, at + segment.length) === segment) held = true;
      assert.equal(hasNodeModulesSegment(path, separator), held, label);
      for (const absolute of [false, true]) {
        assert.equal(staysInRoot(path, absolute, separator), path !== "" && !absolute && path !== ".." && path.indexOf("../") !== 0 && path.indexOf("..\\") !== 0 && !held, label);
      }
    }
  }
});
