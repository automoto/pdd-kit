import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { applyMutant, codeMask, mutantLanguage, mutantsOf } from "../src/workflows/lib/mutants.ts";

test("mutantLanguage maps .go and .gobra to go", () => {
  assert.equal(mutantLanguage("pkg/arith/arith.go"), "go");
  assert.equal(mutantLanguage("pkg/arith/gobra_specs.gobra"), "go");
});

test("mutantsOf splits Go implementation code from //@ and /*@ ... @*/ Gobra specs and ignores raw strings", () => {
  const src = [
    "package arith",
    "",
    "// plain comment: 1 + 2 <= 3",
    "/* plain block: a && b */",
    "const rawSlash = `\\`",
    "const rawMulti = `x + 1 <= 2",
    "y == true`",
    "//@ requires 0 <= lo && lo <= hi",
    "/*@",
    "ensures lo <= res && res <= hi",
    "@*/",
    "func SafeMidpoint(lo, hi int) (res int) {",
    "\treturn lo + (hi-lo)/2",
    "}",
    "",
  ].join("\n");

  const mask = codeMask(src, "go");
  assert.equal(mask[src.indexOf("1 + 2")], false, "plain // comment is masked");
  assert.equal(mask[src.indexOf("a && b")], false, "plain /* */ block comment is masked");
  assert.equal(mask[src.indexOf("x + 1")], false, "multiline raw string is masked");
  assert.equal(mask[src.indexOf("y == true")], false, "second line of raw string is masked");

  const specMutants = mutantsOf(src, "go", "spec");
  assert.ok(specMutants.length > 0, "expected spec mutants inside //@ and /*@ ... @*/");
  assert.ok(specMutants.every(m => m.line >= 8 && m.line <= 10), `unexpected spec mutant lines: ${specMutants.map(m => m.line).join(", ")}`);
  assert.ok(specMutants.some(m => m.line === 8 && m.original === "<="));
  assert.ok(specMutants.some(m => m.line === 10 && m.original === "&&"));

  const codeMutants = mutantsOf(src, "go", "code");
  assert.ok(codeMutants.length > 0, "expected code mutants inside function body");
  assert.ok(codeMutants.every(m => m.line === 13), `unexpected code mutant lines: ${codeMutants.map(m => `${m.line}:${m.original}`).join(", ")}`);
  const mutated = applyMutant(src, codeMutants.find(m => m.original === "+")!);
  assert.match(mutated, /return lo - \(hi-lo\)\/2/);
});
