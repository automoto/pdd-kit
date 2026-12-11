import assert from "node:assert/strict";
import { test } from "node:test";

import { functionVerdict, nodeVerdict, readPlaces, rootVerdict, type PrintedPlace } from "../src/readers/clang-ast-rules.ts";

/**
 * readers/clang-ast.ts decided these inline before the clang AST rules decided them. These tests run each inline decision
 * as it was beside its rule, on Node's values, and expect the same answer every time.
 */

/** A small seeded generator, so a failure names the case that fails. */
function generator(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("each place is read from the places before it as the walk read it, on 120,000 generated runs of places", () => {
  const next = generator(87);
  const files = ["a.c", "b.h", "", "dir/é.c", "😀.h", "\ud800"];
  for (let run = 0; run < 120_000; run++) {
    const count = Math.floor(next() * 7);
    const printed: PrintedPlace[] = [];
    for (let k = 0; k < count; k++) {
      const fileGiven = next() < 0.4;
      const lineGiven = next() < 0.5;
      printed.push({ fileGiven, file: fileGiven ? files[Math.floor(next() * files.length)]! : "", lineGiven, line: lineGiven ? Math.floor(next() * 5000) - 1 : 0, offset: Math.floor(next() * 100000) });
    }
    // The walk's inline reading: the file and line printed last, and a place with both known.
    let file: string | undefined;
    let line: number | undefined;
    const earlier = printed.map(place => {
      if (place.fileGiven) file = place.file;
      if (place.lineGiven) line = place.line;
      return file === undefined || line === undefined ? undefined : { file, line, offset: place.offset };
    });
    const read = readPlaces(printed).map(place => place.known ? { file: place.file, line: place.line, offset: place.offset } : undefined);
    assert.deepEqual(read, earlier, JSON.stringify(printed));
  }
});

test("the root, each node and each function declaration are read, left out or unread as the walk decided", () => {
  for (const object of [false, true]) for (const translationUnit of [false, true]) for (const listed of [false, true]) {
    if (translationUnit && !object) continue;
    const earlier = !object || !translationUnit ? "not-a-translation-unit" : !listed ? "no-declarations" : "read";
    assert.equal(rootVerdict(object && translationUnit, object && listed), earlier);
  }
  for (const object of [false, true]) for (const given of [false, true]) for (const listed of [false, true]) {
    if (listed && !given) continue;
    const earlier = !object ? "not-a-node" : given && !listed ? "children-not-listed" : "read";
    assert.equal(nodeVerdict(object, object && given, object && listed), earlier);
  }
  const flags = [false, true];
  for (const implicit of flags) for (const id of flags) for (const name of flags) for (const given of flags) for (const text of flags) for (const started of flags) {
    if (text && !given) continue;
    const earlier = implicit ? "left-out" : !id || !name ? "no-id-or-name" : given && !text ? "bad-earlier" : !started ? "no-start" : "record";
    assert.equal(functionVerdict(implicit, id, name, given, text, started), earlier, JSON.stringify({ implicit, id, name, given, text, started }));
  }
});
