import assert from "node:assert/strict";
import { test } from "node:test";

import {
  commentSyntax, declaresName, firstPlace, hostedTail, isMarkedAbove, isMissingTest, isTestsFile, isUnknownTest, lastPart, nextPlace,
} from "../src/plans/plan-test-rules.ts";

// plan-tests.ts read a plan's tests with the code below before its rules moved into plan-test-rules.ts. Each rule is
// compared with the code it replaced on generated inputs, so the plan check answers as it did.

const markers = ["pdd_spot", "pdd_refute"];
const ran = ["proved", "checked", "refuted"];

/** The old reading of the comment and attribute lines right above a declaration, and whether they carry a marker. */
function oldMarkedAbove(lines: readonly string[], line: number): boolean {
  const opens = /^(?:\/\*|\(\*)/;
  let text = "";
  let inBlock = false;
  for (let at = line - 2; at >= 0; at--) {
    const above = lines[at]!.trim();
    if (inBlock || /(?:\*\/|\*\))$/.test(above)) {
      text += above;
      inBlock = !opens.test(above);
    } else if (/^(?:\/\/|#!?\[|\[|\\\*)/.test(above)) text += above;
    else break;
  }
  return markers.some(marker => text.includes(marker));
}

/** A generator of the same values for the same seed (mulberry32), each below `n`. */
function generator(seed: number) {
  let state = seed >>> 0;
  return (n: number) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

test("the marker rule reads the lines above a declaration as the regular expressions it replaced did, on 20,000 generated files", () => {
  const next = generator(20261211);
  const pieces = ["//", "///", "/*", "*/", "(*", "*)", "#[", "#![", "[", "]", "\\*", "/-", "-/", "@[", "--", "pdd_spot", "pdd_refute",
    "pdd_", "fn x() {}", "x", " ", "\t", "\u00a0", "\u2028", "", "*", "/", "(", ")", "\u{1F600}"];
  const syntax = commentSyntax();
  for (let k = 0; k < 20_000; k++) {
    const lines: string[] = [];
    for (let n = 1 + next(8); n > 0; n--) {
      let line = "";
      for (let m = next(5); m > 0; m--) line += pieces[next(pieces.length)]!;
      lines.push(line);
    }
    for (let line = 1; line <= lines.length; line++) {
      const trimmed = lines.map(text => text.trim());
      assert.equal(isMarkedAbove(trimmed, line - 1, markers, syntax), oldMarkedAbove(lines, line), JSON.stringify([lines, line]));
    }
  }
});

test("the name rules match a scenario's test to a declaration, and find the tests files and the missing tests, as before, on 20,000 generated sets", () => {
  const next = generator(7);
  const parts = ["spot_renew", "spot", "renew", "Loans", "", "a", "spot_renew.inner", "\u{1F600}"];
  const name = () => Array.from({ length: 1 + next(3) }, () => parts[next(parts.length)]!).join(".");
  for (let k = 0; k < 20_000; k++) {
    const files = Array.from({ length: next(4) }, () => Array.from({ length: next(4) }, name));
    const named = new Set(Array.from({ length: next(3) }, name));
    const scenarioTests = [...named];
    const wanted = name();
    const tags = Array.from({ length: next(3) }, () => ["test", "proved", "checked", "refuted", "planned", "passed"][next(6)]!);
    const names = next(4) === 0 ? [wanted, name()] : [wanted];
    const oldDeclares = (declared: string[], test: string) => declared.some(declaration => declaration === test || declaration.split(".").at(-1) === test);
    const unknown = names.length === 1 && tags.some(tag => ran.includes(tag)) && !files.some(file => oldDeclares(file, names[0]!));
    assert.equal(isUnknownTest(tags, ran, names, files), unknown);
    const linkedNames = files.filter(() => next(2) === 0).flat();
    for (const file of files) {
      const linked = next(2) === 0;
      assert.equal(declaresName(file, wanted), oldDeclares(file, wanted));
      assert.equal(isTestsFile(linked, file, scenarioTests, linkedNames), linked || [...named].some(test => oldDeclares(file, test) && !oldDeclares(linkedNames, test)));
      for (const declaration of file) {
        assert.equal(lastPart(declaration), declaration.split(".").at(-1));
        const isTest = next(2) === 0;
        assert.equal(isMissingTest(isTest, declaration, lastPart(declaration), scenarioTests),
          isTest && !named.has(declaration) && !named.has(declaration.split(".").at(-1)!));
      }
    }
  }
});

test("a hosted link's file, and the place a contract question points at, are found as before, on 20,000 generated inputs", () => {
  const next = generator(11);
  const parts = ["main", "feature", "src", "loans.rs", "docs", "a", "", "\u{1F600}"];
  for (let k = 0; k < 20_000; k++) {
    const path = Array.from({ length: next(5) }, () => parts[next(parts.length)]!);
    const known = new Set(Array.from({ length: next(4) }, () => Array.from({ length: 1 + next(3) }, () => parts[next(parts.length)]!).join("/")));
    let old: string | undefined;
    for (let at = 1; at < path.length; at++) if (known.has(path.slice(at).join("/"))) { old = path.slice(at).join("/"); break; }
    const at = hostedTail(path, known);
    assert.equal(at === 0 ? undefined : path.slice(at).join("/"), old, JSON.stringify([path, [...known]]));

    // A run of contracts read in order, each of a name, with or without a promise comment, at a place.
    const contracted = new Map<string, string>();
    const before = new Map<string, string>();
    for (let n = next(6); n > 0; n--) {
      const short = ["f", "g", "h"][next(3)]!;
      const annotated = next(3) === 0;
      const place = `src/loans.rs:${1 + next(9)}`;
      if (before.get(short) !== "") {
        if (annotated) before.set(short, "");
        else if (!before.has(short)) before.set(short, place);
      }
      if (contracted.get(short) !== "") contracted.set(short, nextPlace(contracted.has(short), contracted.get(short) ?? "", annotated, place));
    }
    assert.deepEqual([...contracted], [...before]);
    const names = Array.from({ length: next(4) }, () => ["f", "g", "h", "k"][next(4)]!);
    assert.equal(firstPlace(names.map(name => contracted.get(name) ?? "")), names.map(name => before.get(name)).find(Boolean) ?? "");
  }
});
