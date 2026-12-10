import assert from "node:assert/strict";
import { test } from "node:test";

import { asUnit, isTestFile, pathOfFile, unitSetting } from "../src/backends/resolve.ts";
import type { Unit } from "../src/backends/types.ts";
import {
  exactSetting,
  firstMentioned,
  folderKey,
  folderSetting,
  isLocationDigit,
  isTestName,
  isTestPath,
  keyWidth,
  lastNameStart,
  locationAt,
  mentionsFrom,
  moduleWordsPrefix,
  testFolderAt,
  widthOf,
  tlaModuleName,
  withoutLocation,
} from "../src/backends/unit-rules.ts";

// The proofs of unit-rules.ts read strings as Unicode characters, and Node reads them as UTF-16 code units. The rules
// cut or compare a string only at ASCII characters, or test whether a well-formed string starts or holds another, so the
// two readings agree on every well-formed string, an astral character included. Lean has no character for a lone
// surrogate, so strings with one are checked here against each contract restated in JavaScript. The callers' answers are
// also compared with the code the rules replaced, on the same strings.

const pieces = ["", "a", "A", "src/", "/", ":", "-", "#L", "L", "0", "1", "27", "test/", "tests", "__tests__/", "test_", "_test", ".test", ".spec", ".", ".ts", "\u{1F600}", "\uD800", "\uDC00", "é", "e\u0301", " "];
const texts = [...new Set(pieces.flatMap(a => pieces.flatMap(b => pieces.map(c => a + b + c))))];
const nameTexts = (() => {
  const parts = ["", "a", "A", "Z", "0", "9", " ", "-", "_", "é", "\u{1F600}", "\uD800", "\uDC00", "ab", "0x"];
  return [...new Set(parts.flatMap(a => parts.flatMap(b => parts.map(c => a + b + c))))];
})();
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

// The code before the rules moved into unit-rules.ts, as resolve.ts and tla/unit.ts had it.
const oldPathOfFile = (file: string) => file.trim().replace(/(?::\d+(?:[-:]\d+)*|#L\d+(?:-L?\d+)?)$/, "");
const oldIsTestFile = (path: string) => {
  const parts = oldPathOfFile(path).split("/");
  return parts.slice(0, -1).some(part => ["test", "tests", "__tests__"].includes(part)) || /^test_|_test\.[^.]+$|\.(?:test|spec)\.[^.]+$/.test(parts.at(-1) ?? "");
};
const oldSourceOf = (source: string, files: readonly string[]): string => {
  const [path = "", ...symbol] = source.split("::");
  if (symbol.length) return [oldPathOfFile(path), ...symbol].join("::");
  const bare = oldPathOfFile(source);
  return files.map(oldPathOfFile).find(file => source.includes(file)) ?? bare;
};
const withoutTrailingSlash = (path: string) => path.replace(/\/+$/, "");
function oldUnitSetting(unit: Unit, units: Readonly<Record<string, string>>): { key: string; backend: string } | undefined {
  const path = unit.source.split("::")[0] ?? unit.source;
  const exact = [unit.name, unit.source, path, ...unit.files].find(key => Object.hasOwn(units, key));
  if (exact !== undefined) return { key: exact, backend: units[exact]! };
  const directory = Object.keys(units)
    .filter(key => withoutTrailingSlash(key) !== "" && [path, ...unit.files].some(file => file.startsWith(`${withoutTrailingSlash(key)}/`)))
    .sort((left, right) => withoutTrailingSlash(right).length - withoutTrailingSlash(left).length)[0];
  return directory === undefined ? undefined : { key: directory, backend: units[directory]! };
}
function oldTlaModuleName(name: string): string {
  const words = name.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const joined = words.map(word => word[0]!.toUpperCase() + word.slice(1)).join("") || "Unit";
  return /^\d/.test(joined) ? `U${joined}` : joined;
}

test("withoutLocation meets its contract on astral characters and lone surrogates", () => {
  for (const text of texts) {
    const result = withoutLocation(text);
    const k = result.length;
    assert.ok(k <= text.length && result === text.slice(0, k), JSON.stringify(text));
    assert.ok(k === text.length || locationAt(text, k), JSON.stringify(text));
    for (const j of range(k)) assert.ok(!locationAt(text, j), JSON.stringify(text));
  }
});

test("isTestPath meets its contract on astral characters and lone surrogates", () => {
  for (const path of texts) {
    const byFolder = range(path.length).some(i => testFolderAt(path, i));
    assert.equal(isTestPath(path), byFolder || isTestName(path.slice(lastNameStart(path, path.length), path.length)), JSON.stringify(path));
  }
});

test("firstMentioned and exactSetting meet their contracts on astral characters and lone surrogates", () => {
  const lists = [[], ["src/a.ts"], ["src/b.ts", "src/a.ts"], ["", "a"], ["\uD800"], ["\u{1F600}", "\uDC00"], [":1", "#L"]];
  for (const text of texts.filter((_, index) => index % 7 === 0)) {
    for (const paths of lists) {
      const found = firstMentioned(text, paths);
      assert.ok(found >= -1 && found < paths.length);
      if (found >= 0) assert.ok(mentionsFrom(text, paths[found]!, 0));
      for (const j of range(paths.length)) if (found < 0 || j < found) assert.ok(!mentionsFrom(text, paths[j]!, 0));
      const exact = exactSetting(paths, [text]);
      assert.ok(exact >= -1 && exact < paths.length);
      if (exact >= 0) assert.equal(paths[exact], text);
      for (const j of range(paths.length)) if (exact < 0 || j < exact) assert.notEqual(paths[j], text);
    }
  }
});

test("folderSetting meets its contract on astral characters and lone surrogates", () => {
  const keys = ["lib", "lib/", "lib/cry", "/", "", "ab", "\uD800", "\uD800/", "\u{1F600}", "\u{1F600}//", "lib/\uDC00"];
  const paths = [["lib/a.c"], ["\uD800/a"], ["\u{1F600}/a", "lib/\uDC00/b"], ["\u{1F600}/a.ts", "ab/b.ts"], []];
  for (const files of paths) {
    for (const a of keys) for (const b of keys) for (const c of keys) {
      const list = [a, b, c];
      const best = folderSetting(files, list);
      assert.ok(best >= -1 && best < list.length);
      if (best >= 0) assert.ok(folderKey(list[best]!, files));
      for (const k of range(list.length)) {
        if (!folderKey(list[k]!, files)) continue;
        assert.ok(best >= 0 && keyWidth(list[k]!) <= keyWidth(list[best]!));
        if (k < best) assert.ok(keyWidth(list[k]!) < keyWidth(list[best]!));
      }
    }
  }
  // An emoji is two UTF-16 code units, as wide as two ASCII letters, so the first of the two keys wins. Lean's String
  // counts it as one character, outside the faithful subset's plane, so this is checked here and not by a SPOT.
  assert.equal(folderSetting(["\u{1F600}/a.ts", "ab/b.ts"], ["\u{1F600}", "ab"]), 0);
});

test("widthOf counts a string's UTF-16 code units, as length does, so keyWidth is a key's length without its trailing slashes", () => {
  for (const text of texts) {
    assert.equal(widthOf(text, text.length), text.length, JSON.stringify(text));
    assert.equal(keyWidth(text), text.replace(/\/+$/, "").length, JSON.stringify(text));
  }
});

test("tlaModuleName meets its contract on astral characters and lone surrogates", () => {
  for (const name of nameTexts) {
    const words = moduleWordsPrefix(name, name.length);
    const meant = words === "" ? "Unit" : isLocationDigit(words.slice(0, 1)) ? `U${words}` : words;
    assert.equal(tlaModuleName(name), meant, JSON.stringify(name));
  }
});

test("pathOfFile, isTestFile and tlaModuleName answer as the code they replaced did", () => {
  for (const text of [...texts, ...texts.map(text => ` ${text}\t`)]) {
    assert.equal(pathOfFile(text), oldPathOfFile(text), JSON.stringify(text));
    assert.equal(isTestFile(text), oldIsTestFile(text), JSON.stringify(text));
  }
  for (const name of nameTexts) assert.equal(tlaModuleName(name), oldTlaModuleName(name), JSON.stringify(name));
});

test("a unit's source and project setting are what the code they replaced chose", () => {
  const lists = [[], ["src/a.ts"], ["src/b.ts:3", "src/a.ts#L1"], ["", "a"], ["\uD800"], ["\u{1F600}/a.ts:3"]];
  for (const source of texts.filter((_, index) => index % 5 === 0).flatMap(text => [text, `${text}::f`, `f in ${text}`])) {
    for (const files of lists) {
      assert.equal(asUnit({ name: "u", language: "typescript", source, files }).source, oldSourceOf(source, files), JSON.stringify([source, files]));
    }
  }
  const unit: Unit = { name: "u", language: "c", source: "lib/crypto/sum.c::f", files: ["lib/crypto/sum.c", "\u{1F600}/x", "\uD800/y", "ab/z"] };
  const keys = ["lib", "lib/", "lib/crypto", "lib/crypto/", "lib/cry", "/", "", "u", "lib/crypto/sum.c", "\uD800", "\u{1F600}/", "\u{1F600}", "ab"];
  for (const a of keys) for (const b of keys) for (const c of keys) {
    const units = Object.fromEntries([a, b, c].map((key, index) => [key, `backend${index}`]));
    assert.deepEqual(unitSetting(unit, units), oldUnitSetting(unit, units), JSON.stringify([a, b, c]));
  }
});

test("the rules read long texts with loops, so a long path, phrase, key or name can't exhaust the stack", () => {
  const long = "a/".repeat(100_000);
  assert.equal(pathOfFile(`${long}x.c:${"1".repeat(100_000)}`), `${long}x.c`);
  assert.equal(pathOfFile(`${long}x.c#L1-L${"2".repeat(100_000)}`), `${long}x.c`);
  assert.equal(isTestFile(`${long}x.test.ts`), true);
  assert.equal(isTestFile(`${long}x${".".repeat(100_000)}ts`), false);
  assert.equal(asUnit({ name: "u", language: "typescript", source: `f in ${long}src/a.ts`, files: ["src/a.ts"] }).source, "src/a.ts");
  const units = { [`${long}lib/`]: "backend0", [`${long}lib${"/".repeat(100_000)}`]: "backend1" };
  assert.deepEqual(unitSetting({ name: "u", language: "c", source: `${long}lib/a.c::f`, files: [] }, units), { key: `${long}lib/`, backend: "backend0" });
  assert.equal(tlaModuleName(`${"word ".repeat(100_000)}`).length, 400_000);
});

test("an exact setting reads the settings' own keys, enumerable or not, as Object.hasOwn did", () => {
  const units: Record<string, string> = { "src/a.c": "backend0" };
  Object.defineProperty(units, "u", { value: "backend1", enumerable: false });
  const unit: Unit = { name: "u", language: "c", source: "src/a.c::f", files: ["src/a.c"] };
  assert.deepEqual(unitSetting(unit, units), oldUnitSetting(unit, units));
  assert.deepEqual(unitSetting(unit, units), { key: "u", backend: "backend1" });
});
