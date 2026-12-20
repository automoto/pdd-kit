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

test("mutantsOf handles Go backslash raw strings in addsNumbers, Go channel <- operators, and comments/raw strings inside specs", () => {
  // 1. Go raw strings ending in `\` must not fool addsNumbers into mutating string concat or dropping indexed byte math.
  const concatSrc = "package p\nfunc Join(dir string) string { return dir + `\\` + `.env` }\n";
  assert.equal(mutantsOf(concatSrc, "go", "code").filter(m => m.original === "+").length, 0);

  const indexSrc = "package p\nfunc ByteSum(x byte) byte { return x + `\\`[0] }\n";
  assert.ok(mutantsOf(indexSrc, "go", "code").some(m => m.original === "+" && m.replacement === "-"));

  // 2. Go channel `<-` must never be mutated into `<=-`.
  const chanSrc = "package p\nfunc Pipe(ch <-chan int, out chan<- int) int {\n\tv := <-ch\n\tout <- v\n\treturn v\n}\n";
  const chanMutants = mutantsOf(chanSrc, "go", "code");
  assert.equal(chanMutants.filter(m => m.original === "<").length, 0, `unexpected <- mutants: ${chanMutants.map(m => m.after).join(" | ")}`);

  // 3. `/* ... */` comments and raw strings inside `//@` specs are masked, while real predicates after raw URLs stay mutable.
  const specSrc = [
    "package p",
    "//@ requires x > 0 /* note: 1 + 2 */",
    "//@ ensures u == `http://x` && x > 0",
    "func F(x int, u string) {}",
    "",
  ].join("\n");
  const specMutants = mutantsOf(specSrc, "go", "spec");
  assert.equal(specMutants.filter(m => m.line === 2 && (m.original === "1" || m.original === "+" || m.original === "2")).length, 0);
  assert.ok(specMutants.some(m => m.line === 3 && m.original === "&&"), "real spec operator after raw URL stays mutable");
  assert.ok(specMutants.some(m => m.line === 3 && m.original === ">"), "real spec comparison after raw URL stays mutable");
});
