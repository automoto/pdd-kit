import { personal, temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { link, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { basename, dirname, join, posix, relative } from "node:path";
import { test } from "node:test";

import { containedFolder } from "../src/backends/contained-writes.ts";
import { verusRust } from "../src/backends/verus/release.ts";
import { applyMutant, codeMask, mutantLanguage, mutantsOf, sampleMutants, sourceTokens, type MutantLanguage } from "../src/workflows/lib/mutants.ts";
import {
    judgeSpecQuality, mutationScore, readReport, requiredRuns, settleSpecQuality, specQualityThresholds,
    type ContainedFiles, type JudgeInput, type MutationReport, type UnitRuns,
} from "../src/workflows/lib/spec-quality.ts";
import type { Evidence } from "../src/workflows/lib/verdicts.ts";
import { needsNativeAddon } from "./support/native-addon.ts";
import { differentialReport, mutationReport, qualityFiles, qualityTexts, writeQualityFiles } from "./support/spec-quality.ts";

const edits = (text: string, language: Parameters<typeof mutantsOf>[1]) => mutantsOf(text, language).map(mutant => `${mutant.operator}:${mutant.original}->${mutant.replacement}`);

test("mutants edit only code: never a comment, a string, a Rust generic, an arrow or a macro's bang", () => {
    const rust = `fn f(v: Vec<u8>, x: u32) -> u32 { // x < 3\n    if x < 3 && !done { return x + 1; } let s = "a<b"; println!("{}", x); x\n}\n`;
    assert.deepEqual(edits(rust, "c-like"), [
        "relational:<-><=", "constant:3->4", "constant:3->2", "logical:&&->||", "negation:!->", "arithmetic:+->-", "constant:1->2", "constant:1->0",
    ]);
    const mask = codeMask(rust, "c-like");
    assert.equal(mask[rust.indexOf("// x < 3") + 5], false, "a comment is not code");
    assert.equal(mask[rust.indexOf("a<b") + 1], false, "a string is not code");
    assert.deepEqual(edits("Inv == x <= 3 \\* x < 9\n(* x = 1 *)\n", "tla"), ["relational:<=-><", "constant:3->4", "constant:3->2"]);
    assert.deepEqual(edits("def inc (x : Int) : Int := x + 1 -- x - 1\n/- x * 2 -/\n", "lean"), ["arithmetic:+->-", "constant:1->2", "constant:1->0"]);
    assert.deepEqual(edits('def f(x):\n    """x - 1"""\n    return not x > 0  # x < 2\n', "python"), ["negation:not ->", "relational:>->>=", "constant:0->1"]);
});

// JavaScript (.js, .mjs, .cjs) reads a single-quoted string as TypeScript does: nothing in one is mutated, and a `"` or
// `/*` inside one hides nothing after it. Where `'` is a character literal's, as in C++, Go, Java and Dafny, a primed name or a digit separator
// stays code.
test("a JavaScript file's single-quoted strings are strings: nothing in one is mutated, and nothing after one is hidden", () => {
    for (const file of ["a.js", "a.mjs", "a.cjs"]) assert.equal(mutantLanguage(file), "javascript", file);
    // JSX text isn't JavaScript: an apostrophe in it would open a string and hide the code after it. A .tsx file keeps the
    // C-like reading, and .jsx has no mutant language.
    assert.equal(mutantLanguage("a.tsx"), "c-like");
    assert.equal(mutantLanguage("a.jsx"), undefined);
    assert.deepEqual(mutantsOf("export const View = (x: number) => <p>don't {x || 0}</p>;\n", mutantLanguage("a.tsx")!).filter(mutant => mutant.operator === "logical").length, 1, "the || after JSX text's apostrophe is code");
    const logicalLines = (text: string, language: MutantLanguage) => mutantsOf(text, language).filter(mutant => mutant.operator === "logical").map(mutant => mutant.line);
    assert.deepEqual(logicalLines("const x = 'a \"b\" || c';\nconst y = p || q;\n", "javascript"), [2], "the || inside the string is never mutated");
    assert.deepEqual(logicalLines("const s = 'case \"$v\" in /*) ;; esac';\nconst y = p || q;\n", "javascript"), [2], "the /* inside the string hides nothing after it");
    for (const [text, file] of [["var x' := x + 1;\n", "a.dfy"], ["int n = 1'000 + k;\n", "a.cpp"]] as const) {
        assert.deepEqual(mutantsOf(text, mutantLanguage(file)!).filter(mutant => mutant.operator === "arithmetic").map(mutant => mutant.line), [1], `${file}: the + after a ' is code`);
    }
});

// A regular expression is read as JavaScript reads it: a `/` after no operand opens one, which runs to its own unescaped
// `/` outside a character class, so a quote in it is no string and hides nothing after it, and a `/` after an operand
// divides.
test("in TypeScript and JavaScript a regular expression's quote opens no string, and a division is code", () => {
    const logical = (text: string, language: MutantLanguage) => mutantsOf(text, language).filter(mutant => mutant.operator === "logical").map(mutant => mutant.line);
    for (const language of ["typescript", "javascript"] as const) {
        assert.deepEqual(logical("function f(value) {\n  return /^'/.test(value) || fallback;\n}\n", language), [2], `${language}: the || after a regex holding a quote is code`);
        assert.deepEqual(logical("const t = typeof /'/ === 'object' || a;\n", language), [1], `${language}: a regex after typeof`);
        assert.deepEqual(logical("const r = /[/']/.test(s) || b;\n", language), [1], `${language}: a / inside a character class doesn't close the regex`);
        assert.deepEqual(logical("const q = a / b || c / d;\nconst w = x || y;\n", language), [1, 2], `${language}: a / after an operand divides`);
        // Read as a regex, `/ b + c /` would hide the `+`; two divisions leave it code.
        assert.ok(mutantsOf("const q = a / b + c / d;\n", language).some(mutant => mutant.operator === "arithmetic"), `${language}: the + between two divisions is code`);
    }
});

// Whether a `/` opens a regular expression depends on the syntax before it, not only its last character: a `)` that ends
// an if, while, for or with statement's head is followed by a statement, which may start with a regex, while any other
// `)` ends an operand; a postfix `++` or `--` ends an operand too. A name, including a keyword read as a property's name
// or one written in other scripts, is an operand.
test("in TypeScript and JavaScript a / after a statement's head opens a regex, and one after a postfix ++, a call or a name divides", () => {
    const logical = (text: string, language: MutantLanguage) => mutantsOf(text, language).filter(mutant => mutant.operator === "logical").map(mutant => mutant.line);
    for (const language of ["typescript", "javascript"] as const) {
        assert.deepEqual(logical("if (ok) /'/.test(s) || fallback();\n", language), [1], `${language}: a regex after an if statement's head`);
        assert.deepEqual(logical("while (f(a)) /'/.test(s) || g();\n", language), [1], `${language}: a while head holding a call`);
        assert.deepEqual(logical("for await (const x of xs) /'/.test(x) || h();\n", language), [1], `${language}: a for await head`);
        for (const operand of ["(a)", "i++", "i--", "o.return", "café"]) {
            assert.ok(mutantsOf(`const q = ${operand} / 2 * c / 3;\n`, language).some(mutant => mutant.operator === "arithmetic" && mutant.original === "*"), `${language}: the * after ${operand} / 2 is code`);
        }
        assert.deepEqual(logical("f(/\\\n|| a, b / c);\n", language), [2], `${language}: a regex's escape doesn't carry it over its line's end`);
    }
});

// The tokens before a `/` decide it, so a comment between two of them changes nothing: a keyword after a `.` and a comment
// is still a property's name, a `++` after an operand and a comment is still postfix, and `for` and a comment before
// `await` still make a for await head. A line break, in a comment too, makes a `++` prefix, as JavaScript reads it.
test("in TypeScript and JavaScript a comment between two tokens changes nothing about a /", () => {
    const logical = (text: string, language: MutantLanguage) => mutantsOf(text, language).filter(mutant => mutant.operator === "logical").map(mutant => mutant.line);
    for (const language of ["typescript", "javascript"] as const) {
        for (const operand of ["o./* c */return", "o. // c\nreturn", "i /* c */ ++"]) {
            assert.ok(mutantsOf(`const q = ${operand} / 2 * c / 3;\n`, language).some(mutant => mutant.operator === "arithmetic" && mutant.original === "*"), `${language}: the * after ${operand} / 2 is code`);
        }
        assert.deepEqual(logical("for /* c */ await (const x of xs) /'/.test(x) || h();\n", language), [1], `${language}: a for await head with a comment in it`);
        assert.deepEqual(logical("i /*\n*/ ++/'/.test(s) || b;\n", language), [2], `${language}: a ++ after a comment holding a line break is prefix`);
    }
});

// A `}` that ends an object literal ends an operand, so a `/` after it divides; one that ends a block is followed by a
// statement, which may start with a regex. A `{` opens an object literal where an expression goes, a conditional's `:`
// too, but not after a label's or a case's `:`, nor after a return that a line break ends.
test("in TypeScript and JavaScript a / after an object literal divides, and one after a block opens a regex", () => {
    const logical = (text: string, language: MutantLanguage) => mutantsOf(text, language).filter(mutant => mutant.operator === "logical").map(mutant => mutant.line);
    for (const language of ["typescript", "javascript"] as const) {
        for (const text of ["const q = {a: 1} / 2 * c / 3;\n", "const o = {a: {b: 1} / 2 * c / 3};\n", "f(x, {a} / 2 * c / 3);\n", "const o = p?.q ? x : {a: 1} / 2 * c / 3;\n"]) {
            assert.ok(mutantsOf(text, language).some(mutant => mutant.operator === "arithmetic" && mutant.original === "*"), `${language}: the * in ${JSON.stringify(text)} is code`);
        }
        for (const text of ["if (x) {}\n/'/.test(s) || b;\n", "const f = () => {}\n/'/.test(s) || b;\n", "switch (x) { case 1: {} /'/.test(s) || b; }\n", "function f(s, b) {\n  return\n  {}\n/'/.test(s) || b;\n}\n"]) {
            const line = text.startsWith("switch") ? 1 : text.startsWith("function") ? 4 : 2;
            assert.deepEqual(logical(text, language), [line], `${language}: the || after a regex after a block in ${JSON.stringify(text)} is code`);
        }
    }
});

// A LemmaScript //@ line is spec, which no token of the code before or after it reads: a regex after one is a regex, and
// a keyword after a `.` and one is still a property's name. A `.` right after a number's digits is its decimal point.
test("in TypeScript a //@ line between two tokens changes nothing about a /, and a / after a number's decimal point divides", () => {
    const edits = (text: string) => mutantsOf(text, "typescript").map(mutant => `${mutant.line}:${mutant.operator}:${mutant.original}`);
    assert.ok(edits("export function f(s: string, b: boolean): boolean {\n  //@ requires s.length > 0\n  /'/.test(s) || b;\n  return b;\n}\n").includes("3:logical:||"), "the || after a regex that follows a //@ line is code");
    assert.ok(edits("const q = o.\n//@ assert c > 0\nreturn / 2 * c / 3;\n").includes("3:arithmetic:*"), "a keyword after a . and a //@ line is a property's name");
    for (const language of ["typescript", "javascript"] as const) {
        assert.ok(mutantsOf("const q = 1. / 2 * c / 3;\n", language).some(mutant => mutant.operator === "arithmetic" && mutant.original === "*"), `${language}: the * after 1. / 2 is code`);
    }
});

// A template literal's `${…}` holds code, as TypeScript and JavaScript read it: the template's text and its `${` and `}`
// are string, and what lies between them is code. A `{`…`}`, a string, a comment or a regex inside one doesn't end it,
// and a template nested in one has its own text and `${…}`. Other C-like languages' backtick strings, such as Go's raw
// strings, have no `${…}`.
test("in TypeScript and JavaScript a template literal's ${…} is code, and its text is not", () => {
    const logical = (text: string, language: MutantLanguage) => mutantsOf(text, language).filter(mutant => mutant.operator === "logical").map(mutant => mutant.start);
    const at = (text: string, ...marks: string[]) => marks.map(mark => text.indexOf(mark) + mark.search(/&&|\|\|/));
    for (const language of ["typescript", "javascript"] as const) {
        const plain = "const s = `x ${a || b}`;\n";
        assert.deepEqual(logical(plain, language), at(plain, "a ||"), `${language}: the || in a \${…} is code`);
        const text = "const s = `a || b ${c}`;\nconst t = p && q;\n";
        assert.deepEqual(logical(text, language), at(text, "p &&"), `${language}: the || in a template's text is not code`);
        const braces = "const s = `${f({ k: a }) || b} ${c && d} e || f`;\n";
        assert.deepEqual(logical(braces, language), at(braces, ") ||", "c &&"), `${language}: an object's } doesn't end the \${…}`);
        const nested = "const s = `a ${b ? `c ${d || e} f && g` : h && i} j || k`;\n";
        assert.deepEqual(logical(nested, language), at(nested, "d ||", "h &&"), `${language}: a nested template has its own text and \${…}`);
        const quoted = "const s = `${'}' || a} ${x /* } */ && y}`;\n";
        assert.deepEqual(logical(quoted, language), at(quoted, "' ||", "/ &&"), `${language}: a } in a string or a comment doesn't end the \${…}`);
        for (const regex of ["const s = `${/}/.test(a) || b}`;\n", "const s = `${ /* c */ /}/.test(a) || b}`;\n", "const s = tag`${/}/.test(a) || b}`;\n"]) {
            assert.deepEqual(logical(regex, language), at(regex, ") ||"), `${language}: a / right after \${ opens a regex: ${regex}`);
        }
        for (const division of ["const q = `x` / 2 * c / 3;\n", "const q = `x` /* c */ / 2 * c / 3;\n", "const q = `${x}` / 2 * c / 3;\n", "const q = `${ {a: 1} / 2 * c / 3 }`;\n"]) {
            assert.ok(mutantsOf(division, language).some(mutant => mutant.operator === "arithmetic" && mutant.original === "*"), `${language}: a / after a template divides: ${division}`);
        }
        assert.deepEqual(logical("const s = `\\${a || b}`;\n", language), [], `${language}: an escaped \$ opens no \${…}`);
    }
    assert.deepEqual(logical("s := `${a || b}`\n", "c-like"), [], "a Go raw string has no ${…}");
});

test("a + beside a string literal joins strings, so no mutant turns it into a -, which neither TypeScript nor Lean's String reads", () => {
    const typescript = '//@ ensures \\result === "run " + zip + " -d " + into\nexport function line(zip: string, into: string): string {\n  return "run " + zip + " -d " + into;\n}\n';
    assert.deepEqual(edits(typescript, mutantLanguage("unzip-rules.ts")!), ["relational:===->!=="]);
    assert.deepEqual(edits("const s = 'a' + x + `b${y}` + z;\n", mutantLanguage("s.ts")!), []);
    assert.deepEqual(edits("const s = 'a' + x;\n", mutantLanguage("s.mjs")!), [], "JavaScript's single quotes delimit strings too");
    assert.deepEqual(edits("var y := x' + 1;\n", mutantLanguage("a.dfy")!), ["arithmetic:+->-", "constant:1->2", "constant:1->0"], "a primed name's ' is no quote");
    assert.deepEqual(edits('const n = "ab".length + 1 + x + "cd".length;\n', mutantLanguage("n.ts")!), [
        "arithmetic:+->-", "constant:1->2", "constant:1->0", "arithmetic:+->-", "arithmetic:+->-",
    ], "a + whose operands are a string's length adds numbers");
    assert.deepEqual(edits('string s = "a" + x; int n = x + 1;\n', mutantLanguage("S.cs")!), ["arithmetic:+->-", "constant:1->2", "constant:1->0"]);
    assert.deepEqual(edits('out += "x"; n += 1;\n', mutantLanguage("o.ts")!), ["increment:+=->-=", "constant:1->2", "constant:1->0"], "so is a += of a string");
});

test("a spec written where a comment or a string would be is mutated too: LemmaScript's //@ lines and pal-csharp's spec attributes", () => {
    const typescript = "//@ ensures \\result >= 0\nexport function abs(x: number): number { // x < 0 flips it\n  return x < 0 ? -x : x;\n}\n";
    assert.deepEqual(edits(typescript, mutantLanguage("abs.ts")!).slice(0, 3), ["relational:>=->>", "constant:0->1", "relational:<-><="]);
    const csharp = "[Requires(\"x >= 0\"), Ensures(\"Result == x + 1\")]\npublic static int Inc(int x) { Log(\"x + 1\"); return x + 1; }\n";
    assert.deepEqual(edits(csharp, mutantLanguage("Inc.cs")!), [
        "relational:>=->>", "constant:0->1", "relational:==->!=", "arithmetic:+->-", "constant:1->2", "constant:1->0", "arithmetic:+->-", "constant:1->2", "constant:1->0",
    ], "the attributes' strings are the spec; the log message stays a string");
});

test("a spec run mutates only the spec written into a file, a code run only the code, and the two divide the file's mutants", () => {
    const typescript = "export function abs(x: number): number {\n  //@ ensures \\result >= 0 && (x < 0 ==> \\result === -x)\n  //@ ensures x >= 0 ==> \\result === x\n  return x < 0 ? -x : x;\n}\n";
    const csharp = "[Requires(\"x >= 0\"), Ensures(\"Result == x + 1\")]\npublic static int Inc(int x) { Log(\"x + 1\"); return x > 0 ? x + 1 : 1; }\n";
    const specSpans = (text: string) => [...text.matchAll(/\/\/@[^\n]*|(?<=(?:Requires|Ensures)\()"[^"]*"/g)].map(match => [match.index, match.index + match[0].length] as const);
    for (const [text, language] of [[typescript, mutantLanguage("abs.ts")!], [csharp, mutantLanguage("Inc.cs")!]] as const) {
        const inSpec = (offset: number) => specSpans(text).some(([from, to]) => offset >= from && offset < to);
        const all = mutantsOf(text, language);
        const spec = mutantsOf(text, language, "spec");
        const code = mutantsOf(text, language, "code");
        assert.ok(spec.length > 0 && code.length > 0, "the file has both");
        assert.ok(spec.every(mutant => inSpec(mutant.start)), "a spec run touches no code site");
        assert.ok(code.every(mutant => !inSpec(mutant.start)), "a code run touches no spec site");
        assert.deepEqual([...spec, ...code].map(mutant => mutant.id).sort(), all.map(mutant => mutant.id).sort(), "together they are every mutant, each once");
        assert.equal(spec.length + code.length, all.length);
        assert.deepEqual(mutantsOf(text, language, "model"), all, "a model run takes the whole file");
    }
    const plain = "function f(x) { return x > 1 ? x + 2 : -x; }\n";
    for (const kind of ["spec", "code"] as const) {
        assert.deepEqual(mutantsOf(plain, "c-like", kind), mutantsOf(plain, "c-like"), `a file with no spec of its own is all ${kind} to a ${kind} run`);
        assert.deepEqual(mutantsOf("Inv == x <= 3\n", "tla", kind), mutantsOf("Inv == x <= 3\n", "tla"));
    }
});

test("only a TypeScript file's //@ lines and a C# file's spec attributes are its own spec: in any other file they stay a comment or a string", () => {
    const files = {
        "lib.rs": "fn inc(x: u32) -> u32 {\n    //@ ensures x < 3\n    x + 1\n}\n",
        "Inc.cs": "public static int Inc(int x) {\n    //@ ensures x > 0\n    return x + 1;\n}\n",
        "checks.ts": "const checks = [Requires(\"x >= 0\")];\nexport const inc = (x: number) => x + 1;\n",
    };
    for (const [path, text] of Object.entries(files)) {
        const language = mutantLanguage(path)!;
        const quoted = /\/\/@[^\n]*|"[^"]*"/.exec(text)!;
        const all = mutantsOf(text, language);
        assert.ok(all.length > 0, `${path} has code to mutate`);
        assert.ok(all.every(mutant => mutant.start < quoted.index || mutant.start >= quoted.index + quoted[0].length), `${path}: no mutant lands in ${quoted[0]}`);
        for (const kind of ["spec", "code"] as const) assert.deepEqual(mutantsOf(text, language, kind), all, `${path}: a ${kind} run takes the whole file`);
    }
});

const fixtureSites = (path: string, kind?: "spec" | "code") => {
    const text = readFileSync(join(import.meta.dirname, "fixtures", "mutants", path), "utf8");
    return mutantsOf(text, mutantLanguage(path)!, kind).map(mutant => `${mutant.line}:${mutant.original}->${mutant.replacement}`);
};

test("in a C file, PAL's annotation macros are its spec: a spec run mutates only inside them, a code run only the rest", () => {
    const spec = [
        "5:0->1", "5:<=-><", "5:&&->||", "5:<-><=", "5:100->101", "5:100->99",
        "6:==->!=", "6:*->+", "6:+->-", "6:1->2", "6:1->0", "6:2->3", "6:2->1",
        "11:<=-><", "11:&&->||", "11:==->!=", "11:*->+", "11:+->-", "11:1->2", "11:1->0", "11:2->3", "11:2->1",
        "12:-->+",
        "17:==->!=", "17:*->+", "17:+->-", "17:1->2", "17:1->0", "17:2->3", "17:2->1",
    ];
    const code = ["8:0->1", "9:0->1", "10:<-><=", "14:+->-", "14:1->2", "14:1->0", "15:+->-"];
    assert.deepEqual(fixtureSites("sum.c", "spec"), spec, "_requires, _ensures, _invariant, _decreases and _assert");
    assert.deepEqual(fixtureSites("sum.c", "code"), code, "the C the compiler keeps");
    assert.deepEqual([...spec, ...code].sort(), fixtureSites("sum.c").sort(), "together they are every mutant, each once");
    assert.deepEqual([spec.length, code.length], [30, 7]);
});

// A spec run mutates Verus's contract; a proof's spec (the ghost let, the loop's decreases, the proof block and the
// ghost assert here) is mutated by neither run, since a survivor there shows only a proof hint the proof didn't need.
test("in a Rust file, Verus's contract is its clauses, spec functions and proof functions' signatures inside verus!; its proof code is neither kind's", () => {
    const spec = [
        "6:2->3", "6:2->1", "6:*->+",
        "10:>=->>", "10:0->1",
        "11:>=->>",
        "16:<-><=", "16:1000->1001", "16:1000->999",
        "17:==->!=", "17:==->!=", "17:>->>=", "17:0->1", "17:+->-", "17:0->1",
        "23:<=-><", "23:2->3", "23:2->1", "23:==->!=", "23:*->+",
    ];
    const proof = [
        "19:2->3", "19:2->1", "19:*->+",
        "24:2->3", "24:2->1", "24:-->+",
        "29:>=->>", "29:0->1",
        "30:==->!=",
    ];
    const code = [
        "1:*->+",
        "20:0->1", "21:0->1",
        "22:<-><=", "22:2->3", "22:2->1",
        "26:+->-", "27:+->-", "27:1->2", "27:1->0",
        "37:>->>=", "37:3->4", "37:3->2",
        "38:&&->||", "38:!=->==", "38:7->8", "38:7->6",
    ];
    assert.deepEqual(fixtureSites("double.rs", "spec"), spec, "the clauses but the loop's decreases, the spec fn and the proof fn's signature");
    assert.deepEqual(fixtureSites("double.rs", "code"), code, "the exec code in verus!, and the plain Rust outside it, whose requires is a variable");
    assert.deepEqual([...spec, ...code, ...proof].sort(), fixtureSites("double.rs").sort(), "with the proof's, they are every mutant, each once");
    assert.deepEqual([spec.length, code.length, proof.length], [20, 17, 9]);
});

// Which of Verus's spec is a proof's follows the pinned Verus's syntax: a function's or a loop's decreases (with its when
// and via), a prover (by), ghost parameters (with), a proof block or a proof macro, a proof function's body, a ghost
// assert, assert forall or assume, a ghost or tracked let, and Ghost(…) or Tracked(…). Inside a spec function, the
// decreases and a choose are its definition's, so its contract's.
test("in a Rust file, a spec run leaves alone Verus's proof code: decreases, provers, ghost code, proof blocks and proof functions' bodies", () => {
    const text = [
        "verus! {",
        "spec fn pick(s: Seq<int>) -> int decreases s.len() when s.len() >= 0 { if s.len() == 0 { 0 } else { choose|i: int| i < s.len() + 1 } }",
        "proof fn lemma_pos(x: int)",
        "    requires x > 0,",
        "    ensures x + 1 > 1,",
        "    decreases x + 2,",
        "{",
        "    assert(x * 2 > 0) by (nonlinear_arith);",
        "}",
        "fn f(x: u32) -> (r: u32) by (nonlinear_arith)",
        "    requires x < 100,",
        "    ensures r == x + 1,",
        "    decreases x - 1 when x > 2,",
        "{",
        "    let ghost g: int = x + 3;",
        "    let mut i: u32 = 0;",
        "    while i < 4",
        "        invariant i <= 4,",
        "        decreases 4 - i,",
        "    {",
        "        i = i + 1;",
        "    }",
        "    proof { lemma_pos(x as int + 5); }",
        "    assert forall|j: int| j > 6 implies j >= 6 by {}",
        "    assume(x < 7);",
        "    let k = h(Ghost(x * 12));",
        "    x + 1",
        "}",
        "}",
        "#[verus_spec(r =>",
        "    requires y > 8,",
        "    decreases y - 9,",
        ")]",
        "fn g(y: u32) -> u32 { proof!{ assert(y * 10 > 0); } y * 11 }",
        "",
    ].join("\n");
    const lines = (kind?: "spec" | "code") => [...new Set(mutantsOf(text, "rust", kind).map(mutant => mutant.line))].sort((a, b) => a - b);
    assert.deepEqual(lines("spec"), [2, 4, 5, 11, 12, 18, 31], "the spec fn whole, the clauses that state a promise and the loop's invariant");
    assert.deepEqual(lines("code"), [16, 17, 21, 27, 34], "the exec code");
    assert.deepEqual(lines(), [2, 4, 5, 6, 8, 11, 12, 13, 15, 16, 17, 18, 19, 21, 23, 24, 25, 26, 27, 31, 32, 34], "a run of every kind still mutates the proof's");
});

// A function's `with` clause holds ghost parameters' patterns and types, whose `>` ends a type, so the `{` after it is
// the body, which stays code. A proof block inside a spec function, as a recursive one's termination hint, is a proof's.
test("in a Rust file, a with clause's types end before the body, and a proof block inside a spec function is a proof's", () => {
    const text = [
        "verus! {",
        "exec fn only_with(x: u32) -> (r: u32)",
        "    with Tracked(a): Tracked<int>",
        "{",
        "    x + 1",
        "}",
        "exec fn with_out(x: u32) -> (r: u32)",
        "    with Ghost(g): Ghost<u8> -> out: Ghost<u8>",
        "{",
        "    x + 2",
        "}",
        "spec fn rec(x: int, y: int) -> int",
        "    decreases x,",
        "{",
        "    if x < 1 { 0 } else { proof { assert(x - 3 >= 0); } rec(x - 1, y + 1) + 1 }",
        "}",
        "}",
        "",
    ].join("\n");
    const sites = (kind?: "spec" | "code") => mutantsOf(text, "rust", kind).map(mutant => `${mutant.line}:${mutant.original}->${mutant.replacement}`);
    assert.deepEqual([...new Set(mutantsOf(text, "rust", "code").map(mutant => mutant.line))], [5, 10], "each body after a with clause is code");
    assert.ok(sites("spec").includes("15:<-><="), "the spec function's definition is its contract");
    for (const proof of ["15:3->4", "15:3->2", "15:>=->>"]) {
        assert.ok(!sites("spec").includes(proof) && !sites("code").includes(proof), `${proof}, in the proof block, is neither kind's`);
        assert.ok(sites().includes(proof), `${proof} is still a mutant of a run of every kind`);
    }
});

/** Each reviewer's example of a boundary the split must hold, with its spec run's and its code run's mutants. */
const boundaryCases: Array<{ name: string; path: string; text: string; spec: string[]; code: string[] }> = [
    {
        name: "verus ! with a space and a comment is verus!",
        path: "lib.rs",
        text: "verus ! /* the macro */ {\nfn f(x: u32) -> bool\n    requires x <= 7,\n{\n    x < 3\n}\n}\n",
        spec: ["3:<=-><", "3:7->8", "3:7->6"],
        code: ["5:<-><=", "5:3->4", "5:3->2"],
    },
    {
        name: "a variable named requires is code",
        path: "lib.rs",
        text: "verus! {\nfn g(x: u32) -> (r: bool)\n    ensures r == (x > 3 && x != 7),\n{\n    let requires = x > 3;\n    requires && x != 7\n}\n}\n",
        spec: ["3:==->!=", "3:>->>=", "3:3->4", "3:3->2", "3:&&->||", "3:!=->==", "3:7->8", "3:7->6"],
        code: ["5:>->>=", "5:3->4", "5:3->2", "6:&&->||", "6:!=->==", "6:7->8", "6:7->6"],
    },
    {
        name: "a closure's clauses and a loop's invariant are spec, a variable named invariant in the loop's condition is code",
        path: "lib.rs",
        text: "verus! {\nfn h(v: u32) -> u32 {\n    let invariant = v + 1;\n    let add = |x: u32| -> (r: u32) requires x < 9 ensures r == x + 1 { x + 1 };\n    while invariant > 2 && v < 5 invariant v < 5 { }\n    add(invariant)\n}\n}\n",
        spec: ["4:<-><=", "4:9->10", "4:9->8", "4:==->!=", "4:+->-", "4:1->2", "4:1->0", "5:<-><=", "5:5->6", "5:5->4"],
        code: ["3:+->-", "3:1->2", "3:1->0", "4:+->-", "4:1->2", "4:1->0", "5:>->>=", "5:2->3", "5:2->1", "5:&&->||", "5:<-><=", "5:5->6", "5:5->4"],
    },
    {
        name: "a struct literal in parentheses stays in its clause, and a variable, field or method named like a keyword is code",
        path: "lib.rs",
        text: "verus! {\npub struct Pair { pub a: u32, pub b: u32 }\npub open spec fn check(p: Pair) -> bool recommends p == (Pair { a: 1, b: 2 }) { p.a < p.b }\nfn make(x: u32, s: S) -> (r: Pair)\n    ensures r == (Pair { a: x, b: x + 1 }),\n{\n    let returns = x + 1;\n    if returns > 0 { s.invariant(returns) } else { s.assert(2) }\n}\n}\n",
        spec: ["3:==->!=", "3:1->2", "3:1->0", "3:2->3", "3:2->1", "3:<-><=", "5:==->!=", "5:+->-", "5:1->2", "5:1->0"],
        code: ["7:+->-", "7:1->2", "7:1->0", "8:>->>=", "8:0->1", "8:2->3", "8:2->1"],
    },
    {
        name: "a block in a loop's condition is the condition",
        path: "lib.rs",
        text: "verus! {\nfn w(x: u32) {\n    let mut x = x;\n    while { x < 3 } invariant x <= 7, { x = x + 1; }\n}\n}\n",
        spec: ["4:<=-><", "4:7->8", "4:7->6"],
        code: ["4:<-><=", "4:3->4", "4:3->2", "4:+->-", "4:1->2", "4:1->0"],
    },
    {
        name: "a type named like a clause keyword is the return type",
        path: "lib.rs",
        text: "verus! {\nstruct ensures<const N: usize> {}\nfn r(x: u32) -> ensures<7>\n    requires x < 2,\n{\n    ensures::<7> {}\n}\n}\n",
        spec: ["4:<-><=", "4:2->3", "4:2->1"],
        code: ["2:>->>=", "3:7->8", "3:7->6", "3:>->>=", "6:7->8", "6:7->6", "6:>->>="],
    },
    {
        name: "an if whose condition is a block is all condition",
        path: "lib.rs",
        text: "verus! {\nfn w(x: u32) {\n    let mut x = x;\n    while if { x < 3 } { true } else { false } invariant x <= 7, { x = x + 1; }\n}\n}\n",
        spec: ["4:<=-><", "4:7->8", "4:7->6"],
        code: ["4:<-><=", "4:3->4", "4:3->2", "4:true->false", "4:false->true", "4:+->-", "4:1->2", "4:1->0"],
    },
    {
        name: "a const generic's block is all return type",
        path: "lib.rs",
        text: "verus! {\nstruct Answer<const N: usize> {}\nfn f(x: u32) -> Answer<{ 7 }>\n    requires x <= 9,\n{\n    Answer::<7> {}\n}\n}\n",
        spec: ["4:<=-><", "4:9->10", "4:9->8"],
        code: ["2:>->>=", "3:7->8", "3:7->6", "3:>->>=", "6:7->8", "6:7->6", "6:>->>="],
    },
    {
        name: "an unsafe block is a condition",
        path: "lib.rs",
        text: "verus! {\nfn w(x: u32) {\n    let mut x = x;\n    while unsafe { x < 3 } invariant x <= 7, { x = x + 1; }\n}\n}\n",
        spec: ["4:<=-><", "4:7->8", "4:7->6"],
        code: ["4:<-><=", "4:3->4", "4:3->2", "4:+->-", "4:1->2", "4:1->0"],
    },
    {
        name: "a for after return is a loop",
        path: "lib.rs",
        text: "verus! {\nfn s(x: u32) {\n    return for i in 0u32..3u32 invariant x <= 7, { let y = i + 1; };\n}\n}\n",
        spec: ["3:<=-><", "3:7->8", "3:7->6"],
        code: ["3:+->-", "3:1->2", "3:1->0"],
    },
    {
        name: "a braced requirement a comma follows is a requirement, and the block no comma follows is the body",
        path: "lib.rs",
        text: "verus! {\nfn t(x: u32) -> bool\n    requires x < 7, { x < 9 }, { x != 3 }\n}\n",
        spec: ["3:<-><=", "3:7->8", "3:7->6", "3:<-><=", "3:9->10", "3:9->8"],
        code: ["3:!=->==", "3:3->4", "3:3->2"],
    },
    {
        name: "a reference's lifetime keeps a type spelled like a clause in the type",
        path: "lib.rs",
        text: "verus! {\nstruct ensures<const N: usize> {}\nfn pick<'a>(v: &'a ensures<7>, x: u32) -> &'a ensures<7> requires x < 9, { v }\n}\n",
        spec: ["3:<-><=", "3:9->10", "3:9->8"],
        code: ["2:>->>=", "3:7->8", "3:7->6", "3:7->8", "3:7->6", "3:>->>="],
    },
    {
        name: "a comment between & and the lifetime changes nothing",
        path: "lib.rs",
        text: "verus! {\nstruct ensures<const N: usize> {}\nfn pick<'a>(v: &'a ensures<7>, x: u32) -> & /* a comment */ 'a ensures<7> requires x < 9, { v }\n}\n",
        spec: ["3:<-><=", "3:9->10", "3:9->8"],
        code: ["2:>->>=", "3:7->8", "3:7->6", "3:7->8", "3:7->6", "3:>->>="],
    },
    {
        name: "&'static keeps a type spelled like a clause in the type",
        path: "lib.rs",
        text: "verus! {\nstruct ensures<const N: usize> {}\nfn keep(x: u32) -> &'static ensures<5> requires x < 4, { unreachable!() }\n}\n",
        spec: ["3:<-><=", "3:4->5", "3:4->3"],
        code: ["2:>->>=", "3:5->6", "3:5->4", "3:>->>="],
    },
    {
        name: "a lifetime named by an astral character keeps a type spelled like a clause in the type",
        path: "lib.rs",
        text: "verus! {\nstruct ensures<const N: usize> {}\nfn pick<'𐐀>(v: &'𐐀 ensures<7>, x: u32) -> &'𐐀 ensures<7> requires x < 9, { v }\n}\n",
        spec: ["3:<-><=", "3:9->10", "3:9->8"],
        code: ["2:>->>=", "3:7->8", "3:7->6", "3:7->8", "3:7->6", "3:>->>="],
    },
    {
        name: "a raw lifetime named by an astral character keeps a type spelled like a clause in the type",
        path: "lib.rs",
        text: "verus! {\nstruct ensures<const N: usize> {}\nfn pick<'r#𐐀>(v: &'r#𐐀 ensures<7>, x: u32) -> &'r#𐐀 ensures<7> requires x < 9, { v }\n}\n",
        spec: ["3:<-><=", "3:9->10", "3:9->8"],
        code: ["2:>->>=", "3:7->8", "3:7->6", "3:7->8", "3:7->6", "3:>->>="],
    },
    {
        name: "r#verus! is verus!",
        path: "lib.rs",
        text: "r#verus! {\nfn f(x: u32) -> bool requires x < 7, { x > 2 }\n}\n",
        spec: ["2:<-><=", "2:7->8", "2:7->6"],
        code: ["2:>->>=", "2:2->3", "2:2->1"],
    },
    {
        name: "a } in a nested comment ends no verus!",
        path: "lib.rs",
        text: "verus! {\n/* outer /* inner */ } outer */\nfn f(x: u32) -> bool requires x < 7, { x < 9 }\n}\n",
        spec: ["3:<-><=", "3:7->8", "3:7->6"],
        code: ["3:<-><=", "3:9->10", "3:9->8"],
    },
    {
        name: "an outer comment its inner */ doesn't close runs to the end",
        path: "lib.rs",
        text: "verus! {\nfn h(x: u32) -> bool requires x < 4, { x > 2 }\n}\n/* outer /* inner */ x < 8 stays in the outer comment\n",
        spec: ["2:<-><=", "2:4->5", "2:4->3"],
        code: ["2:>->>=", "2:2->3", "2:2->1"],
    },
    {
        name: "a raw name is a function's name",
        path: "lib.rs",
        text: "verus! {\nfn r#type(x: u32) -> bool requires x < 9, { x > 2 }\n}\n",
        spec: ["2:<-><=", "2:9->10", "2:9->8"],
        code: ["2:>->>=", "2:2->3", "2:2->1"],
    },
    {
        name: "a Unicode name is a function's name",
        path: "lib.rs",
        text: "verus! {\nfn seuil_é(x: u32) -> bool requires x < 8, { x > 1 }\n}\n",
        spec: ["2:<-><=", "2:8->9", "2:8->7"],
        code: ["2:>->>=", "2:1->2", "2:1->0"],
    },
    {
        name: "an example in a nested comment is no spec",
        path: "lib.rs",
        text: "/* An example: /* nested */ verus! { fn f(x: u32) requires x < 1 { } } */\nfn real(x: u32) -> bool { x > 2 }\n",
        spec: ["2:>->>=", "2:2->3", "2:2->1"],
        code: ["2:>->>=", "2:2->3", "2:2->1"],
    },
    {
        name: "an example in a raw string is no spec",
        path: "lib.rs",
        text: "const EXAMPLE: &str = r#\"x \"verus! { fn f(x: u32) requires x < 1 { } }\" y\"#;\nfn real(x: u32) -> bool { x > 2 }\n",
        spec: ["2:>->>=", "2:2->3", "2:2->1"],
        code: ["2:>->>=", "2:2->3", "2:2->1"],
    },
    {
        name: "an example in a multi-line string is no spec",
        path: "lib.rs",
        text: "const EXAMPLE: &str = \"first line\nverus! { fn f(x: u32) requires x < 1 { } }\";\nfn real(x: u32) -> bool { x > 2 }\n",
        spec: ["3:>->>=", "3:2->3", "3:2->1"],
        code: ["3:>->>=", "3:2->3", "3:2->1"],
    },
    {
        name: "a loop condition that ends in a number with a trailing dot keeps the invariant after it",
        path: "lib.rs",
        text: "verus! {\nfn h() -> (r: u32) ensures r <= 3, {\n    let mut x: f64 = 0.;\n    let mut i: u32 = 0;\n    while x < 1. invariant i <= 2, { x = 2.; i = 3; }\n    i\n}\n}\n",
        spec: ["2:<=-><", "2:3->4", "2:3->2", "5:<=-><", "5:2->3", "5:2->1"],
        code: ["3:0->1", "4:0->1", "5:<-><=", "5:1->2", "5:1->0", "5:2->3", "5:2->1", "5:3->4", "5:3->2"],
    },
    {
        name: "an example after a spliced C line comment is no spec",
        path: "lib.c",
        text: "// An example of PAL's syntax: \\\nint f(int x) _requires(x < 1) { return x; }\nint real(int x) { return x > 2; }\n",
        spec: ["3:>->>=", "3:2->3", "3:2->1"],
        code: ["3:>->>=", "3:2->3", "3:2->1"],
    },
    {
        name: "a splice before an annotation's ( or inside its name changes nothing",
        path: "lib.c",
        text: "int f(int x) _requires \\\n(x < 7) _ensures(return < 8) { return x < 9; }\nint g(int x) _requ\\\nires(x < 5) { return x > 2; }\n",
        spec: ["2:<-><=", "2:7->8", "2:7->6", "2:<-><=", "2:8->9", "2:8->7", "4:<-><=", "4:5->6", "4:5->4"],
        code: ["2:<-><=", "2:9->10", "2:9->8", "4:>->>=", "4:2->3", "4:2->1"],
    },
    {
        name: "a trigraph is read as GNU C and C23 read it, as no backslash",
        path: "lib.c",
        text: "// a comment ??/\nint seen = 911;\nint real(int x) _requires(x < 5) { return x > 2; }\n",
        spec: ["3:<-><=", "3:5->6", "3:5->4"],
        code: ["2:911->912", "2:911->910", "3:>->>=", "3:2->3", "3:2->1"],
    },
];

test("each example from the reviews of where spec ends splits into its spec and its code", () => {
    for (const { name, path, text, spec, code } of boundaryCases) {
        const sites = (kind: "spec" | "code") => mutantsOf(text, mutantLanguage(path)!, kind).map(mutant => `${mutant.line}:${mutant.original}->${mutant.replacement}`);
        assert.deepEqual(sites("spec"), spec, `${name}: its spec run`);
        assert.deepEqual(sites("code"), code, `${name}: its code run`);
    }
});

test("a comment between any two tokens of a Rust or C file changes no mutant's kind", () => {
    const fixture = (file: string) => ({ path: file, text: readFileSync(join(import.meta.dirname, "fixtures", "mutants", file), "utf8") });
    const files = [
        ...boundaryCases,
        fixture("sum.c"),
        fixture("double.rs"),
        ...["rust", "c"].flatMap(folder => readdirSync(join(import.meta.dirname, "fixtures", "mutants", "lexer", folder)).map(file => fixture(join("lexer", folder, file)))),
    ];
    const comment = " /* c */ ";
    for (const { path, text } of files) {
        const language = mutantLanguage(path)!;
        const kinds = (source: string, shift: (start: number) => number) => {
            const spec = new Set(mutantsOf(source, language, "spec").map(mutant => mutant.start));
            return new Map(mutantsOf(source, language).map(mutant => [`${shift(mutant.start)}:${mutant.operator}:${mutant.replacement}`, spec.has(mutant.start)]));
        };
        const before = kinds(text, start => start);
        const tokens = sourceTokens(text, language)!;
        for (let at = 0; at + 1 < tokens.length; at++) {
            const insert = tokens[at]!.end;
            const after = kinds(`${text.slice(0, insert)}${comment}${text.slice(insert)}`, start => (start >= insert ? start - comment.length : start));
            for (const [site, spec] of after) {
                if (before.has(site)) assert.equal(spec, before.get(site), `${path}: a comment at ${insert} moved ${site} to the ${spec ? "spec" : "code"} run`);
            }
        }
    }
});

/** The bin folder of the pinned Rust release's toolchain (verusRust), as rustup installed it for this machine; undefined when it isn't installed. */
const pinnedRust = (() => {
    const toolchains = join(personal.rustup, "toolchains");
    const toolchain = existsSync(toolchains) ? readdirSync(toolchains).find(name => name.startsWith(`${verusRust.version}-`)) : undefined;
    const bin = toolchain === undefined ? undefined : join(toolchains, toolchain, "bin");
    return bin !== undefined && existsSync(join(bin, process.platform === "win32" ? "cargo.exe" : "cargo")) ? bin : undefined;
})();
const noPinnedRust = pinnedRust === undefined ? `the pinned Rust ${verusRust.version} isn't installed in RUSTUP_HOME's toolchains` : false;

/** A token as both lexers' tokens are compared: its kind, and its UTF-16 offsets in the file. */
type LexedToken = { kind: "word" | "number" | "literal" | "lifetime" | "punct"; start: number; end: number };

/**
 * The tokens the pinned rustc's own lexer reads in each of `sources`. A proc macro of a scratch crate gets each source
 * as its input, lexed by rustc with real spans, and writes each token's kind and span. Doc comments, which rustc turns
 * into `#[doc = …]` tokens, are left out, as comments are; a lifetime, which reaches a proc macro as a `'` and a name,
 * is one token; and a punctuation character is one token, as a proc macro sees it.
 */
async function rustcTokens(sources: readonly string[]): Promise<LexedToken[][]> {
    const root = temporary("pdd-kit-rustc-lexer-");
    try {
        await mkdir(join(root, "dump", "src"), { recursive: true });
        await mkdir(join(root, "run", "src"), { recursive: true });
        await writeFile(join(root, "dump", "Cargo.toml"), '[package]\nname = "dump"\nversion = "0.0.0"\nedition = "2021"\n[lib]\nproc-macro = true\n');
        await writeFile(join(root, "dump", "src", "lib.rs"), [
            "use proc_macro::{Delimiter, Span, TokenStream, TokenTree};",
            "use std::{fmt::Write as _, io::Write as _};",
            "fn at(s: Span) -> String { format!(\"{} {} {} {}\", s.start().line(), s.start().column(), s.end().line(), s.end().column()) }",
            "fn walk(stream: TokenStream, out: &mut String) {",
            "    for tree in stream {",
            "        match tree {",
            "            TokenTree::Group(g) => {",
            "                let delimited = g.delimiter() != Delimiter::None;",
            "                if delimited { writeln!(out, \"punct {}\", at(g.span_open())).unwrap(); }",
            "                walk(g.stream(), out);",
            "                if delimited { writeln!(out, \"punct {}\", at(g.span_close())).unwrap(); }",
            "            }",
            "            TokenTree::Ident(i) => writeln!(out, \"ident {}\", at(i.span())).unwrap(),",
            "            TokenTree::Punct(p) => writeln!(out, \"{} {}\", if p.as_char() == '\\'' { \"quote\" } else { \"punct\" }, at(p.span())).unwrap(),",
            "            TokenTree::Literal(l) => writeln!(out, \"literal {}\", at(l.span())).unwrap(),",
            "        }",
            "    }",
            "}",
            "#[proc_macro]",
            "pub fn dump(input: TokenStream) -> TokenStream {",
            "    let mut out = String::new();",
            "    walk(input, &mut out);",
            "    let path = std::env::var(\"PDD_KIT_LEX_OUT\").unwrap();",
            "    std::fs::OpenOptions::new().create(true).append(true).open(path).unwrap().write_all(format!(\"file\\n{out}\").as_bytes()).unwrap();",
            "    TokenStream::new()",
            "}",
            "",
        ].join("\n"));
        await writeFile(join(root, "run", "Cargo.toml"), '[package]\nname = "run"\nversion = "0.0.0"\nedition = "2021"\n[dependencies]\ndump = { path = "../dump" }\n');
        // Each source opens on the line after its macro's `{`, so rustc's line N is the source's line N - 1.
        await Promise.all(sources.map((source, index) => writeFile(join(root, "run", "src", `f${index}.rs`), `dump::dump! {\n${source}\n}\n`)));
        await writeFile(join(root, "run", "src", "lib.rs"), sources.map((_, index) => `mod f${index};\n`).join(""));
        const out = join(root, "tokens.txt");
        const env = { ...process.env, RUSTC: join(pinnedRust!, process.platform === "win32" ? "rustc.exe" : "rustc"), CARGO_HOME: join(root, "cargo-home"), CARGO_TARGET_DIR: join(root, "target"), PDD_KIT_LEX_OUT: out };
        const built = spawnSync(join(pinnedRust!, process.platform === "win32" ? "cargo.exe" : "cargo"), ["build", "--offline", "--quiet"], { cwd: join(root, "run"), env, encoding: "utf8" });
        assert.equal(built.status, 0, `the pinned rustc couldn't lex the sources: ${built.stderr}`);
        // rustc expands the modules in the order lib.rs names them, one dump per module.
        const dumps = (await readFile(out, "utf8")).split("file\n").slice(1);
        return dumps.map((dump, index) => {
            const source = sources[index]!;
            const lines = source.split("\n");
            const lineStarts = lines.reduce<number[]>((starts, line, at) => [...starts, at === 0 ? 0 : starts[at - 1]! + lines[at - 1]!.length + 1], []);
            const offset = (line: number, column: number) => {
                const text = lines[line - 2] ?? "";
                return lineStarts[line - 2]! + [...text].slice(0, column - 1).join("").length;
            };
            const tokens: LexedToken[] = [];
            for (const entry of dump.trim().split("\n")) {
                const [kind, startLine, startColumn, endLine, endColumn] = entry.split(" ");
                const token = { start: offset(Number(startLine), Number(startColumn)), end: offset(Number(endLine), Number(endColumn)) };
                if (source.startsWith("//", token.start) || source.startsWith("/*", token.start)) continue;
                const last = tokens.at(-1);
                if (kind === "ident" && last?.kind === "punct" && last.start === token.start && last.end === token.end && source[token.start] === "'") last.kind = "lifetime";
                else if (kind === "quote") tokens.push({ ...token, kind: "punct" });
                else tokens.push({ ...token, kind: kind === "ident" ? "word" : kind === "literal" ? (/[0-9]/.test(source[token.start]!) ? "number" : "literal") : "punct" });
            }
            return tokens;
        });
    } finally {
        await rm(root, { recursive: true, force: true });
    }
}

/** The tokens mutants.ts's Rust lexer reads in `source`, as {@link rustcTokens} gives rustc's: each punctuation character one token. */
const ourTokens = (source: string): LexedToken[] => sourceTokens(source, "rust")!.flatMap((token): LexedToken[] => token.kind === "punct"
    ? [...source.slice(token.start, token.end)].map((_, at) => ({ kind: "punct" as const, start: token.start + at, end: token.start + at + 1 }))
    : [{ kind: token.kind === "word" && /[0-9]/.test(source[token.start]!) ? "number" as const : token.kind, start: token.start, end: token.end }]);

/** Asserts that both lexers read each of `files` into the same tokens, naming the first token each file differs on. */
async function sameTokens(files: ReadonlyArray<{ name: string; text: string }>) {
    const theirs = await rustcTokens(files.map(file => file.text));
    const differences = files.flatMap(({ name, text }, index) => {
        const ours = ourTokens(text);
        const show = (token: LexedToken | undefined) => (token === undefined ? "nothing" : `${token.kind} ${JSON.stringify(text.slice(token.start, token.end))} at ${token.start}`);
        const at = ours.findIndex((token, at) => token.kind !== theirs[index]![at]?.kind || token.start !== theirs[index]![at]?.start || token.end !== theirs[index]![at]?.end);
        const differ = at !== -1 ? at : ours.length !== theirs[index]!.length ? ours.length : -1;
        return differ === -1 ? [] : [`${name}: mutants.ts reads ${show(ours[differ])} where rustc reads ${show(theirs[index]![differ])}`];
    });
    assert.deepEqual(differences, [], `${differences.length} of ${files.length} files differ`);
}

test("mutants.ts's Rust lexer reads the same tokens as the pinned rustc's lexer, in the corpus and the reviews' examples", { skip: noPinnedRust, timeout: 600_000 }, async () => {
    const folder = join(import.meta.dirname, "fixtures", "mutants");
    await sameTokens([
        ...readdirSync(join(folder, "lexer", "rust")).map(file => ({ name: `lexer/rust/${file}`, text: readFileSync(join(folder, "lexer", "rust", file), "utf8") })),
        { name: "double.rs", text: readFileSync(join(folder, "double.rs"), "utf8") },
        // Each Rust example but the one whose comment never closes, which rustc refuses.
        ...boundaryCases.filter(({ path, name }) => path.endsWith(".rs") && !name.startsWith("an outer comment")).map(({ name, text }) => ({ name, text })),
    ]);
});

test("mutants.ts's Rust lexer reads the same tokens as the pinned rustc's lexer in the pinned Verus's vstd and examples", {
    skip: noPinnedRust || (process.env.PDD_KIT_VERUS_SOURCE === undefined ? "set PDD_KIT_VERUS_SOURCE to the pinned Verus's source checkout (pdd-kit tool verus source) to read its vstd and examples" : false),
    timeout: 1_800_000,
}, async () => {
    const root = process.env.PDD_KIT_VERUS_SOURCE!;
    const files = ["source/vstd", "examples"].flatMap(folder => readdirSync(join(root, folder), { recursive: true }).map(String).filter(file => file.endsWith(".rs")).map(file => join(folder, file)));
    assert.ok(files.length > 100, `${root} holds ${files.length} Rust files in vstd and examples`);
    await sameTokens(files.map(file => ({ name: file, text: readFileSync(join(root, file), "utf8") })));
});

test("Rust's and C's own lexers keep each comment, string and char literal of a corpus the pinned rustc, Verus and Clang accept out of the mutants", () => {
    const real = (line: number) => [`${line}:>->>=`, `${line}:2->3`, `${line}:2->1`];
    // Each file, its mutants, and for a file with spec of its own, its spec run's.
    const corpus: Array<[string, string[], string[]?]> = [
        ["rust/line-comment.rs", real(2)],
        ["rust/doc-comment.rs", real(2)],
        ["rust/inner-doc-comment.rs", real(2)],
        ["rust/nested-comment.rs", real(2)],
        ["rust/multiline-comment.rs", real(4)],
        ["rust/escaped-quote.rs", real(2)],
        ["rust/multiline-string.rs", real(3)],
        ["rust/string-continuation.rs", real(3)],
        ["rust/raw-strings.rs", real(4)],
        ["rust/byte-and-c-strings.rs", real(4)],
        ["rust/char-literals.rs", real(7)],
        ["rust/lifetimes-and-labels.rs", ["1:0->1", ...real(2)]],
        ["rust/raw-identifier.rs", ["1:+->-", "1:1->2", "1:1->0", ...real(2)]],
        ["rust/verus-example.rs", ["1:*->+", "4:<-><=", "4:5->6", "4:5->4", ...real(4)], ["4:<-><=", "4:5->6", "4:5->4"]],
        ["rust/lifetime-after-comment.rs", ["1:*->+", "3:>->>=", "4:7->8", "4:7->6", "4:7->8", "4:7->6", "4:>->>=", "4:<-><=", "4:9->10", "4:9->8"], ["4:<-><=", "4:9->10", "4:9->8"]],
        ["c/line-comment.c", real(2)],
        ["c/spliced-line-comment.c", real(3)],
        ["c/spliced-comment-opener.c", real(3)],
        ["c/spliced-comment-closer.c", real(3)],
        ["c/multiline-comment.c", real(4)],
        ["c/escaped-string.c", ["1:*->+", ...real(2)]],
        ["c/spliced-string.c", ["1:*->+", ...real(3)]],
        ["c/char-constants.c", real(5)],
        ["c/pal-example.c", ["3:<-><=", "3:5->6", "3:5->4", ...real(3)], ["3:<-><=", "3:5->6", "3:5->4"]],
        ["c/pal-spliced-annotation.c", [
            "3:<-><=", "3:7->8", "3:7->6", "3:<-><=", "3:8->9", "3:8->7", "3:<-><=", "3:9->10", "3:9->8", "5:<-><=", "5:5->6", "5:5->4", ...real(5),
        ], ["3:<-><=", "3:7->8", "3:7->6", "3:<-><=", "3:8->9", "3:8->7", "5:<-><=", "5:5->6", "5:5->4"]],
    ];
    const without = (all: readonly string[], spec: readonly string[]) => {
        const left = [...spec];
        return all.filter(site => {
            const at = left.indexOf(site);
            if (at === -1) return true;
            left.splice(at, 1);
            return false;
        });
    };
    for (const [file, all, spec] of corpus) {
        const text = readFileSync(join(import.meta.dirname, "fixtures", "mutants", "lexer", file), "utf8");
        const sites = (kind?: "spec" | "code") => mutantsOf(text, mutantLanguage(file)!, kind).map(mutant => `${mutant.line}:${mutant.original}->${mutant.replacement}`);
        assert.deepEqual(sites(), all, `${file}: its mutants`);
        assert.deepEqual(sites("spec"), spec ?? all, `${file}: a spec run's`);
        assert.deepEqual(sites("code"), spec === undefined ? all : without(all, spec), `${file}: a code run's`);
    }
});

test("C and Rust with no spec of their own are all code to every run", () => {
    const files = {
        "plain.c": "int my_requires(int x) { return x > 1 && x < 9; }\n",
        "plain.rs": "fn ensures(requires: u32) -> bool { requires > 2 }\n",
        "runtime.rs": "verus! {\nfn check(x: u32) { assert!(x > 1); }\n}\n",
    };
    for (const [path, text] of Object.entries(files)) {
        const language = mutantLanguage(path)!;
        const all = mutantsOf(text, language);
        assert.ok(all.length > 0, `${path} has code to mutate`);
        for (const kind of ["spec", "code"] as const) assert.deepEqual(mutantsOf(text, language, kind), all, `${path}: a ${kind} run takes the whole file`);
    }
});

test("TLA+ mutants swap /\\ and \\/, = and #, and drop a conjunct that isn't the head of its definition", () => {
    const spec = "Next == /\\ x < 3\n        /\\ x' = x + 1\nInv == x # 4\n";
    const all = mutantsOf(spec, "tla");
    const dropped = all.find(mutant => mutant.operator === "drop-conjunct")!;
    assert.equal(dropped.line, 2, "the second conjunct can go; the first heads Next");
    assert.equal(applyMutant(spec, dropped), "Next == /\\ x < 3\nInv == x # 4\n");
    assert.ok(all.some(mutant => mutant.operator === "relational" && mutant.original === "#" && mutant.replacement === "="));
    assert.ok(all.some(mutant => mutant.operator === "logical" && mutant.replacement === "\\/"));
    assert.ok(!all.some(mutant => mutant.original === "==" || mutant.original === "'"), "definitions and primes are never mutated");
});

test("a file's mutants are the same every time, and a sample is seeded and keeps one of every operator it can", () => {
    const text = "function f(x) { return x > 1 && x < 10 ? x + 2 : -x; }\n";
    assert.deepEqual(mutantsOf(text, "c-like"), mutantsOf(text, "c-like"));
    assert.deepEqual(mutantsOf(text, "c-like").map(mutant => mutant.id), [...new Set(mutantsOf(text, "c-like").map(mutant => mutant.id))], "ids are unique");
    const all = mutantsOf(text, "c-like");
    const sample = sampleMutants(all, 4, "seed");
    assert.deepEqual(sample, sampleMutants(all, 4, "seed"));
    assert.deepEqual(new Set(sample.map(mutant => mutant.operator)), new Set(["relational", "logical", "arithmetic", "constant"]));
    assert.equal(mutantLanguage("src/lib.rs"), "rust");
    assert.equal(mutantLanguage("verified/tla/Lock/Lock.tla"), "tla");
    assert.equal(mutantLanguage("README.md"), undefined);
});

test("a mutation score is the killed share of every judged mutant that isn't a confirmed equivalent: an unviable one counts for nothing", () => {
    assert.equal(mutationScore({ generated: 20, killed: 18, unviable: 0 }, 0), 0.9);
    assert.equal(mutationScore({ generated: 20, killed: 18, unviable: 0 }, 2), 1);
    assert.equal(mutationScore({ generated: 22, killed: 18, unviable: 2 }, 0), 0.9, "two unviable mutants are neither killed nor survived");
    assert.equal(mutationScore({ generated: 3, killed: 0, unviable: 3 }, 0), 0, "a run of only unviable mutants judged nothing");
    assert.equal(mutationScore({ generated: 0, killed: 0, unviable: 0 }, 0), 0, "no mutant is no score");
    assert.equal(specQualityThresholds.mutationScore, 1);
});

// Which runs each phase and relation needs is proved in score-rules.ts (requiredRuns' clauses, "The required-runs rule
// asks for spec mutants when planning, …"); this checks only what spec-quality.ts adds: the kinds in the order spec,
// model, code, and null, a trusted boundary, as needing none.
test("requiredRuns lists the kinds a stage needs in the order spec, model, code, and a trusted boundary needs none", () => {
    assert.deepEqual(requiredRuns("plan", "model"), { mutation: ["spec", "model"], differential: true });
    assert.deepEqual(requiredRuns("plan", null), { mutation: [], differential: false }, "a trusted boundary has no spec to judge");
});

/** A worktree holding the scripted Increment unit's spec, model and harness, and a verifier's scratch directory. */
async function project() {
    const cwd = temporary("spec-quality-");
    await writeQualityFiles(cwd);
    const scratch = join(temporary("spec-quality-scratch-"), "verify-a-1");
    await mkdir(scratch, { recursive: true });
    return { cwd, scratch };
}

const cited: Evidence = { check: "mutation", unit: "Increment", claim: "ran", command: "pdd-kit tool tla mutate --out r.json", exit_code: 0, output: "MUTATION spec: 17 mutants", artifact: "r.json" };

async function judge(cwd: string, scratch: string, reports: UnitRuns[], patch: Partial<JudgeInput> = {}) {
    return await judgeSpecQuality({
        phase: "plan", scratch, cwd, contained: containedFolder, units: [{ name: "Increment", relation: "model", tests: 1 }], reports, specFiles: [qualityFiles.spec], ...patch,
    });
}

async function reports(cwd: string, scratch: string, options: { specSurvived?: number; modelGenerated?: number; differential?: Parameters<typeof differentialReport>[1]; survivors?: UnitRuns["mutation"][number]["survivors"] } = {}) {
    const spec = join(scratch, "spec.json");
    const model = join(scratch, "model.json");
    const differential = join(scratch, "differential.json");
    await writeFile(spec, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.spec], { survived: options.specSurvived ?? 0 })));
    await writeFile(model, JSON.stringify(await mutationReport(cwd, "model", [qualityFiles.model], { ...options.modelGenerated === undefined ? {} : { generated: options.modelGenerated } })));
    await writeFile(differential, JSON.stringify(await differentialReport(cwd, options.differential)));
    return [{
        unit: "Increment", evidence: [cited], differential: [{ report: differential, coverage_note: "" }],
        mutation: [{ kind: "spec" as const, report: spec, survivors: options.survivors ?? [] }, { kind: "model" as const, report: model, survivors: [] }],
    }];
}

/** The first spec mutant of the scripted spec: `x < 0` becomes `x ≤ 0`. */
const firstSpecMutant = `${qualityFiles.spec}:relational@2:11`;

test("the gate passes a unit whose runs are on the current files and clear every bar, and scores and summarizes each run", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const result = await judge(cwd, scratch, await reports(cwd, scratch));
    assert.deepEqual({ status: result.status, pass: result.pass, gaps: result.gaps, problems: result.problems, pending: result.pending }, { status: "pass", pass: true, gaps: [], problems: [], pending: [] });
    assert.deepEqual(result.summary, ["Increment: spec mutants: 17 of 17 killed, score 100%; model mutants: 21 of 21 killed, score 100%; differential: 1000 generated inputs and 1 edge cases, 0 disagreements, seed s1, 92% coverage"]);
    assert.deepEqual(result.mutation.map(run => [run.kind, run.available, run.generated, run.killed, run.score]), [["spec", 17, 17, 17, 1], ["model", 21, 21, 21, 1]]);
    assert.deepEqual(result.differential.map(run => [run.cases, run.disagreements, run.coverage]), [[1000, 0, 92]]);
});

test("the gate reads only a full mutation run: one that is partial, short of its plan, cached, ended abnormally or timed out too often is a problem, and none of its mutants count", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const runs = await reports(cwd, scratch);
    const spec = runs[0]!.mutation[0]!.report;
    const full = JSON.parse(await readFile(spec, "utf8")) as MutationReport;
    const sampled = { ...full, generated: 10, killed: 10, mutants: full.mutants.slice(0, 10), planned: 30 };
    const prefix = `Increment: the gate reads only a full mutation run, and the spec run ${spec} isn't one: `;
    const refused = async (report: object) => {
        await writeFile(spec, JSON.stringify(report));
        const result = await judge(cwd, scratch, runs);
        assert.equal(result.status, "fail");
        assert.ok(result.problems.includes("Increment: no spec mutation run (pdd-kit tool <backend> mutate --kind spec)."), "none of its mutants count");
        assert.ok(result.problems[0]!.startsWith(prefix), result.problems.join("\n"));
        return result.problems[0]!.slice(prefix.length);
    };
    assert.equal(await refused({ ...sampled, partial: true, stopped: "sample" }), "it is partial: it stopped at the end of its --sample, after 10 of 30 mutants; run mutate again without --sample or --budget.");
    // A --sample report made to look full one field at a time: whichever field still tells, the gate reads it.
    assert.match(await refused({ ...sampled, partial: false, planned: 10, stopped: "sample" }), /^it is partial: it stopped at the end of its --sample, after 10 of 10 mutants/);
    assert.match(await refused({ ...sampled, partial: false, stopped: "budget" }), /^it is partial: it stopped when its --budget ran out/);
    assert.match(await refused({ ...sampled, partial: false }), /^it ran 10 of the 30 mutants it chose/);
    assert.match(await refused({ ...sampled, partial: false, planned: 5 }), /^it ran 10 of the 5 mutants it chose/);
    assert.match(await refused({ ...full, cached: 3 }), /^it reused 3 outcomes from a cache, which only an iteration run reads/);
    assert.match(await refused({ ...full, killed: 16, mutants: full.mutants.map((mutant, index) => index ? mutant : { ...mutant, outcome: "error" }) }), /^1 of its mutants ended abnormally even run alone \(a signal, or an exit status of 128 or more\); make the check exit 1 to 127 when it fails/);

    // A timed-out mutant counts as killed, but no more than a tenth of a run's may time out: one of ten does, two don't.
    // Ten mutants as a run of --max 10 chooses them: the first ten in the seed's order.
    const ten = await mutationReport(cwd, "spec", [qualityFiles.spec], { generated: 10 });
    const timingOut = (count: number) => ({ ...ten, timed_out: count, mutants: ten.mutants.map((mutant, index) => index < count ? { ...mutant, outcome: "timeout" } : mutant) });
    await writeFile(spec, JSON.stringify(timingOut(1)));
    const tenth = await judge(cwd, scratch, runs);
    assert.equal(tenth.status, "pass", tenth.problems.join("\n"));
    assert.match(tenth.summary[0]!, /spec mutants: 10 of 10 killed \(1 by timeout\), score 100%/);
    assert.equal(await refused(timingOut(2)), "too many timeouts: 2 of its 10 mutants timed out, more than a tenth; raise the per-mutant timeout (--timeout) and run mutate again.");

    await writeFile(spec, JSON.stringify(full));
    assert.equal((await judge(cwd, scratch, runs)).status, "pass", "a full run passes as before");
});

test("a surviving spec mutant is a gap that names its key, and a run that is missing, stale, too small or in another stage's directory is a problem", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const survived = await judge(cwd, scratch, await reports(cwd, scratch, { specSurvived: 1, survivors: [{ id: firstSpecMutant, disposition: "open", reason: "f (-1) = 1 passes" }] }));
    assert.equal(survived.status, "fail");
    assert.equal(survived.gaps.length, 1);
    assert.match(survived.gaps[0]!, /^Increment: spec mutant spec\/Increment\.lean:relational@2:11 survived \(spec\/Increment\.lean:2 ∀ x, \(x < 0 .* → ∀ x, \(x ≤ 0 .*\), key \S+#[0-9a-f]{12}: nothing the run checked noticed it, so the SPOTs and T's checks don't pin that clause\.$/);
    assert.equal(survived.mutation[0]!.score, 16 / 17);

    const missing = await judge(cwd, scratch, []);
    assert.deepEqual(missing.problems, [
        "Increment: no spec mutation run (pdd-kit tool <backend> mutate --kind spec).",
        "Increment: no model mutation run (pdd-kit tool <backend> mutate --kind model).",
        "Increment: no differential run (pdd-kit tool <backend> differential).",
    ]);
    const uncited = await judge(cwd, scratch, (await reports(cwd, scratch)).map(entry => ({ ...entry, evidence: [] })));
    assert.deepEqual(uncited.problems, ["Increment: the spec-quality runs cite no command with its output."], "a verdict's runs must be cited; the command line passes none and isn't asked");

    const current = await reports(cwd, scratch, { modelGenerated: 12 });
    await writeFile(join(cwd, qualityFiles.spec), qualityTexts.spec.replace("x + 1", "x + 2"));
    const stale = await judge(cwd, scratch, current);
    assert.ok(stale.problems.includes(`Increment: the spec mutation report ${join(scratch, "spec.json")} is stale: spec/Increment.lean changed since the run.`), stale.problems.join("\n"));
    assert.ok(stale.problems.includes("Increment: 12 distinct model mutants ran, fewer than the 20 required (20, or every site when the files have fewer)."), stale.problems.join("\n"));

    const elsewhere = await judge(cwd, join(scratch, "..", "elsewhere"), await reports(cwd, scratch));
    assert.ok(elsewhere.problems.some(problem => /isn't in the scratch directory .* \(--scratch\), so this check didn't write it/.test(problem)));
    assert.equal(elsewhere.pass, false);
});

test("a differential disagreement is a gap; too few cases or edge cases, no seed, low or unexplained coverage are problems", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const disagree = await judge(cwd, scratch, await reports(cwd, scratch, { differential: { disagreements: 3, examples: [{ input: "9", original: "10", model: "11" }] } }));
    assert.deepEqual(disagree.gaps, ["Increment: the model and the real code disagree on 3 of 1001 inputs, such as 9: the code gives 10, the model 11: a model or translation defect."]);
    const thin = await judge(cwd, scratch, await reports(cwd, scratch, { differential: { cases: 50, edge_cases: 0, seed: "", coverage: 40 } }), { units: [{ name: "Increment", relation: "model", tests: 2 }] });
    assert.deepEqual(thin.problems, [
        "Increment: the differential run compared 50 generated inputs, fewer than 1000.",
        "Increment: the differential run fed 0 edge cases, fewer than the 2 it needs: every input T gives for the unit, and the divergence probes.",
        "Increment: the differential run names no seed, so nobody can replay it.",
        "Increment: the differential inputs cover 40% of the real code's lines, under 80%.",
    ]);
    const replay = await judge(cwd, scratch, await reports(cwd, scratch, { differential: { mode: "replay", cases: 100, coverage: null } }));
    assert.deepEqual(replay.problems, ["Increment: the differential run measured no coverage of the real code and says nothing about why."], "100 traces are enough for a replay");
});

test("editing the real code or the model after a differential run makes the report stale, and a report that hashes nothing but its manifest is a problem", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    await writeFile(join(cwd, qualityFiles.model), qualityTexts.model.replace("x + 1", "x + 2"));
    const edited = await judge(cwd, scratch, given);
    assert.ok(edited.problems.includes(`Increment: the differential report ${join(scratch, "differential.json")} is stale: model/Increment.lean changed since the run.`), edited.problems.join("\n"));
    await writeQualityFiles(cwd);
    const bare = await judge(cwd, scratch, await reports(cwd, scratch, { differential: { files: [] } }));
    assert.deepEqual(bare.problems, [`Increment: the differential report ${join(scratch, "differential.json")} hashes no file but its manifest, so it can't tell when the code or the model changed; name them in the manifest's files.`]);
});

test("a report missing a count or a field a full run must state, with a count out of range, or with an outcome no tool writes is never read as a pass", async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const differential = given[0]!.differential[0]!.report;
    const { disagreements: _dropped, ...withoutCount } = await differentialReport(cwd);
    for (const broken of [withoutCount, { ...await differentialReport(cwd), disagreements: -5 }, { ...await differentialReport(cwd), coverage: 1e9 }, { ...await differentialReport(cwd), mode: "guess" }]) {
        await writeFile(differential, JSON.stringify(broken));
        const result = await judge(cwd, scratch, given);
        assert.equal(result.pass, false, JSON.stringify(broken));
        assert.ok(result.problems.some(problem => problem.startsWith(`Increment: ${differential} isn't a whole differential report: `)), result.problems.join("\n"));
    }
    const spec = given[0]!.mutation[0]!.report;
    const whole = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    const { available: _available, ...withoutSites } = whole;
    // A report from before iteration runs states none of partial, planned, cached and jobs: the gate can't tell it was full.
    const { partial: _partial, planned: _planned, cached: _cached, jobs: _jobs, ...legacy } = whole;
    // The score rules are proved over whole numbers, which Node's numbers are exactly only up to 2 ** 53 - 1.
    for (const broken of [withoutSites, legacy, { ...whole, mutants: whole.mutants.map((mutant, index) => index ? mutant : { ...mutant, outcome: "skipped" }) }, { ...whole, files: [] }, { ...whole, cached: 2 ** 53 }]) {
        await writeFile(spec, JSON.stringify(broken));
        const result = await judge(cwd, scratch, given);
        assert.equal(result.pass, false, JSON.stringify(broken).slice(0, 200));
        assert.ok(result.problems.some(problem => problem.startsWith(`Increment: ${spec} isn't a whole mutation report: `)), result.problems.join("\n"));
    }
});

test("a mutation report naming a mutant of a file it doesn't hash, or a mutant pdd-kit's mutate doesn't make, is a problem", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const spec = given[0]!.mutation[0]!.report;
    const whole = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    await writeFile(spec, JSON.stringify({ ...whole, mutants: whole.mutants.map((mutant, index) => index ? mutant : { ...mutant, file: "elsewhere.lean" }) }));
    assert.ok((await judge(cwd, scratch, given)).problems.includes(`Increment: ${spec} lists mutants of elsewhere.lean, which it doesn't hash.`));
    await writeFile(spec, JSON.stringify({ ...whole, mutants: whole.mutants.map((mutant, index) => index ? mutant : { ...mutant, id: `${qualityFiles.spec}:invented@9:9` }) }));
    const invented = await judge(cwd, scratch, given);
    assert.ok(invented.problems.includes(`Increment: the spec mutation reports list ${qualityFiles.spec}:invented@9:9, which pdd-kit's mutate doesn't make of ${qualityFiles.spec}.`));
    // On the ledger, the chosen mutant it replaced has no outcome, and the invented one is evidence for nothing.
    const hash = whole.files[0]!.sha256.slice(0, 12);
    assert.ok(invented.problems.includes(`UNPROVED   ${qualityFiles.spec}:${whole.mutants[0]!.line}  mutant ${JSON.stringify(spec)} ${whole.mutants[0]!.id}#${hash}: the tools' output holds no evidence for it`), invented.problems.join("\n"));
    assert.ok(invented.problems.includes(`STRAY      ${qualityFiles.spec}:${whole.mutants[0]!.line}  mutant ${JSON.stringify(spec)} ${qualityFiles.spec}:invented@9:9#${hash}: evidence for nothing the account had to check`), invented.problems.join("\n"));
});

// The gate rebuilds each full run's chosen mutants from its files, seed and planned count, as mutate chooses them, and
// holds the report's outcomes against them: a report that lost a mutant, gained one, or names another seed fails.
test("a mutation report must hold an outcome for exactly the mutants its run chose: a lost one is unproved, an extra one stray, and a plan its files can't give is refused", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const spec = given[0]!.mutation[0]!.report;
    const ten = await mutationReport(cwd, "spec", [qualityFiles.spec], { generated: 10 });
    const hash = ten.files[0]!.sha256.slice(0, 12);
    const line = (kind: "UNPROVED" | "STRAY", mutant: { id: string; line: number }) =>
        kind === "UNPROVED" ? `UNPROVED   ${qualityFiles.spec}:${mutant.line}  mutant ${JSON.stringify(spec)} ${mutant.id}#${hash}: the tools' output holds no evidence for it`
            : `STRAY      ${qualityFiles.spec}:${mutant.line}  mutant ${JSON.stringify(spec)} ${mutant.id}#${hash}: evidence for nothing the account had to check`;
    const judged = async (report: object) => {
        await writeFile(spec, JSON.stringify(report));
        return await judge(cwd, scratch, given);
    };
    // As mutate wrote it, the run is justified, and only its bars speak.
    const asWritten = await judged(ten);
    assert.deepEqual(asWritten.problems.filter(problem => /^(UNPROVED|STRAY|SKIPPED|EMPTY|UNKNOWN) /.test(problem)), []);
    // One chosen mutant left out, with the counts made to add up: the run still chose it.
    const lost = ten.mutants[3]!;
    const dropped = await judged({ ...ten, mutants: ten.mutants.filter(mutant => mutant !== lost), generated: 9, killed: 9, planned: 9 });
    assert.equal(dropped.status, "fail");
    assert.ok(dropped.problems.includes(line("UNPROVED", lost)), dropped.problems.join("\n"));
    // Another report that holds the lost mutant's outcome doesn't make up for it: each report answers for its own run.
    const whole = join(dirname(spec), "spec-whole.json");
    await writeFile(whole, JSON.stringify(ten));
    const both = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: whole, survivors: [] }, ...given[0]!.mutation] }]);
    assert.ok(both.problems.includes(line("UNPROVED", lost)), both.problems.join("\n"));
    // One the run didn't choose, swapped in for a chosen one.
    const all = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    const outside = all.mutants.find(mutant => !ten.mutants.some(chosen => chosen.id === mutant.id))!;
    const swapped = await judged({ ...ten, mutants: [...ten.mutants.slice(0, 9), outside] });
    assert.ok(swapped.problems.includes(line("STRAY", outside)), swapped.problems.join("\n"));
    assert.ok(swapped.problems.includes(line("UNPROVED", ten.mutants[9]!)), swapped.problems.join("\n"));
    // The same outcomes under another seed: that seed's first ten aren't these.
    const reseeded = await judged({ ...ten, seed: "s2" });
    assert.ok(reseeded.problems.some(problem => problem.startsWith("UNPROVED ")) && reseeded.problems.some(problem => problem.startsWith("STRAY ")), reseeded.problems.join("\n"));
    // A plan of more mutants than the files give.
    const overplanned = await judged({ ...all, planned: all.mutants.length + 1, generated: all.mutants.length + 1 });
    assert.equal(overplanned.status, "fail");
    assert.ok(overplanned.problems.includes(`${spec} says its run chose ${all.mutants.length + 1} mutants, but its files give ${all.mutants.length}: a run chooses every site, or --max of them, and never none`), overplanned.problems.join("\n"));
});

test("citing one run twice, or two runs over the same sites, doesn't add mutants, and a mutant either run saw survive survived", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const half = join(scratch, "spec-half.json");
    await writeFile(half, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.spec], { generated: 8 })));
    const twice = [{ ...given[0]!, mutation: [{ kind: "spec" as const, report: half, survivors: [] }, { kind: "spec" as const, report: half, survivors: [] }, given[0]!.mutation[1]!] }];
    const result = await judge(cwd, scratch, twice);
    assert.deepEqual(result.mutation.find(run => run.kind === "spec"), { unit: "Increment", kind: "spec", reports: [half], available: 17, generated: 8, killed: 8, unviable: 0, timedOut: 0, survived: 0, equivalent: 0, score: 1 });
    assert.ok(result.problems.includes("Increment: 8 distinct spec mutants ran, fewer than the 10 required (10, or every site when the files have fewer)."), result.problems.join("\n"));

    const other = join(scratch, "spec-other-seed.json");
    const eight = await mutationReport(cwd, "spec", [qualityFiles.spec], { generated: 8, survived: 1 });
    await writeFile(other, JSON.stringify(eight));
    const firstOfEight = eight.mutants[0]!.id;
    const overlapping = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: half, survivors: [] }, { kind: "spec", report: other, survivors: [] }, given[0]!.mutation[1]!] }]);
    assert.deepEqual(overlapping.mutation.find(run => run.kind === "spec")!.generated, 8, "the same eight sites are eight mutants");
    assert.deepEqual(overlapping.survivors.map(survivor => survivor.mutant.id), [firstOfEight], "killed in one run and survived in another is a survivor");
    const reversed = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: other, survivors: [] }, { kind: "spec", report: half, survivors: [] }, given[0]!.mutation[1]!] }]);
    assert.deepEqual(reversed.survivors.map(survivor => survivor.mutant.id), [firstOfEight], "whichever run comes last");
    assert.equal(reversed.status, "fail");
});

// One file under two names, as a folder that compares names without case, a short alias or a hard link gives: the read
// says it is one file, so a report naming it otherwise than an earlier one is refused and its sites aren't counted again.
test("a report naming a file another report named otherwise, the same file by its read, is refused, and the file's sites count once", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const first = given[0]!.mutation[0]!.report;
    // Named as a report names a file, with /, on every system.
    const alias = posix.join(posix.dirname(qualityFiles.spec), "Again.lean");
    await link(join(cwd, qualityFiles.spec), join(cwd, alias));
    const again = join(scratch, "spec-again.json");
    await writeFile(again, JSON.stringify(await mutationReport(cwd, "spec", [alias])));
    const runs = [{ ...given[0]!, mutation: [given[0]!.mutation[0]!, { kind: "spec" as const, report: again, survivors: [] }, given[0]!.mutation[1]!] }];
    const result = await judge(cwd, scratch, runs, { specFiles: [qualityFiles.spec, alias] });
    assert.ok(result.problems.includes(`Increment: the spec mutation report ${again} names ${alias}, the file ${first} names ${qualityFiles.spec}; the verdict rests on one revision of each file under one name, so none of its outcomes count: run it again on the current files.`), result.problems.join("\n"));
    assert.equal(result.mutation.find(run => run.kind === "spec")!.available, 17, "the file's sites count once");
});

/** The gate's folder handles, with `file` rewritten to `text` right after the gate first reads it, as an edit made while the gate reads. */
function editedAfterFirstRead(cwd: string, file: string, text: string): ContainedFiles {
    let edited = false;
    return async folder => {
        const bound = await containedFolder(folder);
        return {
            read: async path => {
                const read = await bound.read(path);
                if (!edited && path === join(cwd, file)) {
                    edited = true;
                    await writeFile(path, text);
                }
                return read;
            },
            close: () => bound.close(),
        };
    };
}

// Each report is current when the gate reads it, but a file changed between two reads: the reports saw two revisions of
// it, so the later one's outcomes never join the earlier one's, whether it is a mutation run or the differential run.
test("reports that each match a file when the gate reads them, but saw two revisions of it, are never combined", { skip: needsNativeAddon }, async () => {
    {
        const { cwd, scratch } = await project();
        const given = await reports(cwd, scratch);
        const first = given[0]!.mutation[0]!.report;
        const edited = `${qualityTexts.spec}-- edited\n`;
        await writeFile(join(cwd, qualityFiles.spec), edited);
        const later = join(scratch, "spec-later.json");
        await writeFile(later, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.spec], { generated: 8, survived: 1 })));
        await writeFile(join(cwd, qualityFiles.spec), qualityTexts.spec);
        const runs = [{ ...given[0]!, mutation: [given[0]!.mutation[0]!, { kind: "spec" as const, report: later, survivors: [] }, given[0]!.mutation[1]!] }];
        const result = await judge(cwd, scratch, runs, { contained: editedAfterFirstRead(cwd, qualityFiles.spec, edited) });
        assert.ok(result.problems.includes(`Increment: the spec mutation report ${later} hashes ${qualityFiles.spec} otherwise than ${first} does; the verdict rests on one revision of each file under one name, so none of its outcomes count: run it again on the current files.`), result.problems.join("\n"));
        assert.deepEqual(result.survivors, [], "the later revision's survivor isn't counted");
    }
    {
        const { cwd, scratch } = await project();
        const given = await reports(cwd, scratch);
        const model = given[0]!.mutation[1]!.report;
        const differential = given[0]!.differential[0]!.report;
        const edited = `${qualityTexts.manifest}\n`;
        await writeFile(join(cwd, qualityFiles.manifest), edited);
        await writeFile(differential, JSON.stringify(await differentialReport(cwd)));
        await writeFile(join(cwd, qualityFiles.manifest), qualityTexts.manifest);
        const result = await judge(cwd, scratch, given, { contained: editedAfterFirstRead(cwd, qualityFiles.manifest, edited) });
        assert.ok(result.problems.includes(`Increment: the differential report ${differential} hashes ${qualityFiles.manifest} otherwise than ${model} does; the verdict rests on one revision of each file under one name, so none of its outcomes count: run it again on the current files.`), result.problems.join("\n"));
        assert.deepEqual(result.differential, [], "the harness run over the other manifest isn't counted");
    }
});

test("an unviable mutant counts toward no score and no bar: the bar asks for every site that can be judged, never one nothing judged", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const withRun = async (kind: "spec" | "model", report: Awaited<ReturnType<typeof mutationReport>>) => {
        const path = join(scratch, `${kind}-unviable.json`);
        await writeFile(path, JSON.stringify(report));
        const runs = given[0]!.mutation.map(run => run.kind === kind ? { ...run, report: path } : run);
        return { path, result: await judge(cwd, scratch, [{ ...given[0]!, mutation: runs }]) };
    };
    // Three of the spec's 17 mutants unviable: 14 judged and killed, a pass at 100%, with the three named in the summary.
    const three = await withRun("spec", await mutationReport(cwd, "spec", [qualityFiles.spec], { unviable: 3 }));
    assert.deepEqual({ status: three.result.status, problems: three.result.problems, gaps: three.result.gaps }, { status: "pass", problems: [], gaps: [] });
    assert.deepEqual(three.result.mutation.find(run => run.kind === "spec"), { unit: "Increment", kind: "spec", reports: [three.path], available: 17, generated: 17, killed: 14, unviable: 3, timedOut: 0, survived: 0, equivalent: 0, score: 1 });
    assert.match(three.result.summary[0]!, /^Increment: spec mutants: 14 of 14 killed, 3 unviable and never judged, score 100%; model mutants: 21 of 21 killed/);
    // The model has 21 sites, fewer than the 20 its bar asks for once two are unviable: every one of the 19 that can be judged is enough.
    const model = await withRun("model", await mutationReport(cwd, "model", [qualityFiles.model], { unviable: 2 }));
    assert.deepEqual(model.result.problems, []);
    // An unviable mutant never stands in for a judged one: 12 run, 3 unviable, so 9 judged where 10 are required.
    const short = await withRun("spec", await mutationReport(cwd, "spec", [qualityFiles.spec], { generated: 12, unviable: 3 }));
    assert.deepEqual(short.result.problems, ["Increment: 9 distinct spec mutants were judged and 3 were unviable, fewer judged than the 10 required (10, or every site that can be judged when the files have fewer)."]);
    // Nothing judged is never a pass, however many ran.
    const none = await withRun("spec", await mutationReport(cwd, "spec", [qualityFiles.spec], { unviable: 17 }));
    assert.deepEqual(none.result.problems, ["Increment: none of the 17 spec mutants could be judged: the check exited 125 on each, as when the backend's tool refuses to read the mutated files, so no contract was checked."]);
    assert.equal(none.result.pass, false);
    // More than half unviable (9 of 17) is a run that judged too little; half or fewer isn't.
    const most = await withRun("spec", await mutationReport(cwd, "spec", [qualityFiles.spec], { unviable: 9 }));
    assert.deepEqual(most.result.problems, ["Increment: 9 of 17 spec mutants couldn't be judged (the check exited 125, as when the backend's tool refuses to read the mutated files), more than half: the run judged too little of the files to count."]);
    const half = await withRun("spec", await mutationReport(cwd, "spec", [qualityFiles.spec], { generated: 16, unviable: 8 }));
    assert.ok(!half.result.problems.some(problem => problem.includes("more than half")), half.result.problems.join("\n"));
    // A survivor among the judged is still a gap, with or without unviable mutants beside it.
    const survivor = await withRun("spec", await mutationReport(cwd, "spec", [qualityFiles.spec], { survived: 1, unviable: 3 }));
    assert.deepEqual(survivor.result.survivors.map(entry => entry.mutant.id), [firstSpecMutant]);
    assert.equal(survivor.result.status, "fail");
});

test("a mutant one run couldn't judge and another judged is judged, and a report from before mutate told unviable from killed is refused", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const unread = join(scratch, "spec-unread.json");
    const read = join(scratch, "spec-read.json");
    await writeFile(unread, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.spec], { unviable: 17 })));
    await writeFile(read, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.spec], { survived: 1 })));
    for (const order of [[unread, read], [read, unread]]) {
        const result = await judge(cwd, scratch, [{ ...given[0]!, mutation: [...order.map(report => ({ kind: "spec" as const, report, survivors: [] })), given[0]!.mutation[1]!] }]);
        const spec = result.mutation.find(run => run.kind === "spec")!;
        assert.deepEqual([spec.generated, spec.killed, spec.unviable, spec.survived], [17, 16, 0, 1], order.join(" then "));
        assert.deepEqual(result.survivors.map(survivor => survivor.mutant.id), [firstSpecMutant]);
    }
    const earlier = join(scratch, "spec-v1.json");
    const { unviable: _unviable, ...v1 } = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    await writeFile(earlier, JSON.stringify({ ...v1, schema: "pdd-kit/mutation-report/v1" }));
    const refused = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: earlier, survivors: [] }, given[0]!.mutation[1]!] }]);
    assert.ok(refused.problems.includes(`Increment: ${earlier} is a mutation report from an earlier pdd-kit, which counted a mutant the backend's tool refused to read as killed; run mutate again.`), refused.problems.join("\n"));
    assert.equal(refused.pass, false);
});

test("a claimed equivalent waits for review, counts only when every decision on it confirms it with evidence, and never past a fifth of a run", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const result = await judge(cwd, scratch, await reports(cwd, scratch, { specSurvived: 1, survivors: [{ id: firstSpecMutant, disposition: "equivalent", reason: "no input differs" }] }));
    assert.deepEqual({ status: result.status, gaps: result.gaps }, { status: "pending-review", gaps: [] });
    assert.equal(result.pending.length, 1);
    assert.match(result.pending[0]!, /claimed equivalent \(no input differs\), waiting for an independent reviewer to confirm it\.$/);
    const [claim] = result.survivors;
    assert.equal(claim!.status, "claimed");

    const evidence = [{ ...cited, artifact: "check.lean" }];
    const equivalent = { key: claim!.key, decision: "equivalent" as const, input: "", reason: "same", evidence };
    const distinguishable = { key: claim!.key, decision: "distinguishable" as const, input: "f 0: 1 against 0", reason: "", evidence };
    const confirmed = settleSpecQuality(result, [{ decisions: [equivalent] }]);
    assert.equal(confirmed.status, "pass");
    assert.equal(confirmed.mutation[0]!.score, 1, "a confirmed equivalent leaves the score");
    assert.match(confirmed.summary[0]!, /spec mutants: 16 of 17 killed, 1 survived \(1 confirmed equivalent\), score 100%/);

    const unbacked = settleSpecQuality(result, [{ decisions: [{ ...equivalent, evidence: [] }] }]);
    assert.match(unbacked.gaps[0]!, /claimed equivalent, but the reviewer cited no command with its output, so it is a gap the spec must close\.$/);
    const otherText = settleSpecQuality(result, [{ decisions: [{ ...equivalent, key: `${firstSpecMutant}#000000000000` }] }]);
    assert.equal(otherText.status, "pending-review", "a review of the same id on other text confirms nothing");

    for (const reviews of [[{ decisions: [distinguishable] }, { decisions: [equivalent] }], [{ decisions: [equivalent] }, { decisions: [distinguishable] }], [{ decisions: [equivalent, distinguishable] }]]) {
        const told = settleSpecQuality(result, reviews);
        assert.equal(told.status, "fail", "a reviewer's distinguishing input stands whatever review comes after or before it");
        assert.deepEqual(told.gaps, [`Increment: spec mutant ${firstSpecMutant} survived (${qualityFiles.spec}:2 ${claim!.mutant.before.trim()} → ${claim!.mutant.after.trim()}), key ${claim!.key}: claimed equivalent, but the reviewer told them apart: f 0: 1 against 0, so it is a gap the spec must close.`]);
        assert.deepEqual(settleSpecQuality(told, reviews).gaps, told.gaps, "settling again rebuilds the gaps rather than adding to them");
    }
    assert.match(settleSpecQuality(result, [{ decisions: [{ ...equivalent, decision: "unsure" }] }]).gaps[0]!, /the reviewer couldn't settle it/);

    const many = await judge(cwd, scratch, await reports(cwd, scratch, { specSurvived: 4, survivors: (await mutationReport(cwd, "spec", [qualityFiles.spec])).mutants.slice(0, 4).map(mutant => ({ id: mutant.id, disposition: "equivalent" as const, reason: "no input differs" })) }));
    assert.deepEqual(many.problems, ["Increment: 4 of 17 spec mutants are claimed equivalent, more than a fifth: mutate the code the spec is about, not code nothing observes."]);
});

test("a differential disagreement survives settling, whatever its example says", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const result = await judge(cwd, scratch, await reports(cwd, scratch, {
        specSurvived: 1, survivors: [{ id: firstSpecMutant, disposition: "equivalent", reason: "no input differs" }],
        differential: { disagreements: 1, examples: [{ input: `the mutant ${firstSpecMutant} case`, original: "1", model: "2" }] },
    }));
    const settled = settleSpecQuality(result, [{ decisions: [{ key: result.survivors[0]!.key, decision: "equivalent", input: "", reason: "same", evidence: [cited] }] }]);
    assert.equal(settled.status, "fail");
    assert.deepEqual(settled.gaps, [`Increment: the model and the real code disagree on 1 of 1001 inputs, such as the mutant ${firstSpecMutant} case: the code gives 1, the model 2: a model or translation defect.`]);
});

test("a report that doesn't add up, or that no tool wrote, is never read as a pass", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const forged = join(scratch, "forged.json");
    await writeFile(forged, JSON.stringify({ ...await mutationReport(cwd, "spec", [qualityFiles.spec]), killed: 17, mutants: [] }));
    const bogus = join(scratch, "bogus.json");
    await writeFile(bogus, JSON.stringify({ generated: 10, killed: 10 }));
    const result = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: forged, survivors: [] }, { kind: "model", report: bogus, survivors: [] }] }]);
    assert.ok(result.problems.includes(`Increment: ${forged} doesn't add up: it lists 0 mutants, 0 killed, 0 timed out and 0 unviable, against 17 generated, 17 killed, 0 timed out and 0 unviable.`), result.problems.join("\n"));
    assert.ok(result.problems.includes(`Increment: ${bogus} isn't a report pdd-kit's mutate or differential tool wrote.`));
    assert.equal(result.pass, false);
});

test("a run is the kind its report says, a spec run must mutate the plan's spec files, and a model run must not", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const swapped = given[0]!.mutation.map(run => ({ ...run, kind: run.kind === "spec" ? "model" as const : "spec" as const }));
    const cited = await judge(cwd, scratch, [{ ...given[0]!, mutation: swapped }]);
    assert.ok(cited.problems.includes(`Increment: ${join(scratch, "spec.json")} is a spec run, cited as model.`), cited.problems.join("\n"));
    const spec = join(scratch, "spec-of-model.json");
    const model = join(scratch, "model-of-spec.json");
    await writeFile(spec, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.model])));
    await writeFile(model, JSON.stringify(await mutationReport(cwd, "model", [qualityFiles.spec])));
    const result = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: spec, survivors: [] }, { kind: "model", report: model, survivors: [] }] }]);
    assert.ok(result.problems.includes(`Increment: the spec mutation run mutated ${qualityFiles.model}, which isn't a spec file of the plan.`));
    assert.ok(result.problems.includes(`Increment: the model mutation run mutated the spec file ${qualityFiles.spec}; a model run mutates the model.`));
});

test("after a proof an in-place unit needs only code mutants, a trusted boundary nothing, and a unit no resolution names or no unit at all never passes", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const code = join(scratch, "code.json");
    await writeFile(code, JSON.stringify(await mutationReport(cwd, "code", [qualityFiles.model], { survived: 1 })));
    const result = await judgeSpecQuality({ contained: containedFolder, phase: "prove", cwd, units: [{ name: "Increment", relation: "in-place", tests: 0 }, { name: "Raw", relation: null, tests: 0 }], reports: [{ unit: "Increment", mutation: [{ report: code }], differential: [] }], specFiles: [qualityFiles.spec] });
    assert.deepEqual(result.problems, []);
    const unnamed = await judgeSpecQuality({ contained: containedFolder, phase: "prove", cwd, units: [{ name: "Increment", relation: "in-place", tests: 0 }], reports: [{ unit: "Increment", mutation: [{ report: code }], differential: [] }], specFiles: [] });
    assert.deepEqual(unnamed.problems, [`Increment: the code mutation run ${code} is judged with no spec file named, so the gate can't tell when the spec its check reads changes; name the spec files (--spec).`], "a code run judged with no spec files named never passes");
    assert.match(result.gaps[0]!, /code mutant .* survived .*: nothing the run checked noticed it, so the spec doesn't pin that behavior\.$/);
    assert.deepEqual(result.summary, ["Increment: code mutants: 20 of 21 killed, 1 survived, score 95%"]);

    const proof = "proofs/Increment.lean";
    await mkdir(join(cwd, proof, ".."), { recursive: true });
    await writeFile(join(cwd, proof), "theorem increment_spec : IncrementSpec increment := by sorry\n");
    const proved = join(scratch, "code-proved.json");
    await writeFile(proved, JSON.stringify(await mutationReport(cwd, "code", [qualityFiles.model], { inputs: [qualityFiles.spec, proof] })));
    const proving = { contained: containedFolder, phase: "prove" as const, cwd, units: [{ name: "Increment", relation: "in-place" as const, tests: 0 }], reports: [{ unit: "Increment", mutation: [{ report: proved }], differential: [] }], specFiles: [qualityFiles.spec], proofFiles: [proof] };
    assert.equal((await judgeSpecQuality(proving)).status, "pass");
    await writeFile(join(cwd, proof), "theorem increment_spec : IncrementSpec increment := by simp [increment]\n");
    assert.deepEqual((await judgeSpecQuality(proving)).problems, [`Increment: the code mutation report ${proved} is stale: ${proof} changed since the run.`], "editing the proof after a code mutation run makes its report stale");
    await writeFile(proved, JSON.stringify(await mutationReport(cwd, "code", [qualityFiles.model], { inputs: [qualityFiles.spec] })));
    assert.deepEqual((await judgeSpecQuality(proving)).problems, [`Increment: the code mutation run ${proved} doesn't name ${proof} with --input, though its check reads it.`]);

    const lost = await judgeSpecQuality({ contained: containedFolder, phase: "prove", cwd, units: [{ name: "Lost", relation: undefined, tests: 0 }], reports: [], specFiles: [] });
    assert.deepEqual({ status: lost.status, problems: lost.problems }, { status: "fail", problems: ["Lost: no backend resolution names this unit, so the gate can't tell which runs it needs."] });
    const nothing = await judgeSpecQuality({ contained: containedFolder, phase: "plan", cwd, units: [], reports: [], specFiles: [] });
    assert.deepEqual({ status: nothing.status, problems: nothing.problems }, { status: "fail", problems: ["No unit to judge: the gate passes only units whose runs it read."] });
});

test("a proof in a folder whose name starts with `..` is named inside the project, and one outside it through `..` by its full path, and the gate matches each with the run's --input", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const inside = "..cache/Increment.lean";
    await mkdir(join(cwd, "..cache"), { recursive: true });
    await writeFile(join(cwd, inside), "theorem increment_spec : IncrementSpec increment := by simp [increment]\n");
    const outside = join(cwd, "..", `${basename(cwd)}-x`, "Increment.lean");
    await mkdir(dirname(outside), { recursive: true });
    await writeFile(outside, "theorem increment_spec : IncrementSpec increment := by simp [increment]\n");
    const named = `../${basename(cwd)}-x/Increment.lean`;
    const report = await mutationReport(cwd, "code", [qualityFiles.model], { inputs: [qualityFiles.spec, inside] });
    report.inputs.push({ path: outside, sha256: createHash("sha256").update(await readFile(outside)).digest("hex") });
    const proved = join(scratch, "code-dots.json");
    await writeFile(proved, JSON.stringify(report));
    const proving = { contained: containedFolder, phase: "prove" as const, cwd, units: [{ name: "Increment", relation: "in-place" as const, tests: 0 }], reports: [{ unit: "Increment", mutation: [{ report: proved }], differential: [] }], specFiles: [qualityFiles.spec], proofFiles: [inside, named] };
    assert.deepEqual((await judgeSpecQuality(proving)).problems, []);
    report.inputs = report.inputs.filter(file => file.path !== inside);
    await writeFile(proved, JSON.stringify(report));
    assert.deepEqual((await judgeSpecQuality(proving)).problems, [`Increment: the code mutation run ${proved} doesn't name ${inside} with --input, though its check reads it.`]);
});

test("editing what a mutation run's check reads (the SPOTs, the harness or the real code) makes its report stale, and a run that names no input, or misses one, is a problem", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    await writeFile(join(cwd, qualityFiles.spots), qualityTexts.spots.replace("f 2 = 3", "True"));
    const spots = await judge(cwd, scratch, given);
    assert.ok(spots.problems.includes(`Increment: the spec mutation report ${join(scratch, "spec.json")} is stale: ${qualityFiles.spots} changed since the run.`), spots.problems.join("\n"));
    await writeQualityFiles(cwd);
    await writeFile(join(cwd, qualityFiles.manifest), qualityTexts.manifest.replace("gen.js", "gen2.js"));
    const manifest = await judge(cwd, scratch, given);
    assert.ok(manifest.problems.includes(`Increment: the model mutation report ${join(scratch, "model.json")} is stale: ${qualityFiles.manifest} changed since the run.`), manifest.problems.join("\n"));
    assert.ok(manifest.problems.includes(`Increment: the differential report ${join(scratch, "differential.json")} is stale: ${qualityFiles.manifest} changed since the run.`), manifest.problems.join("\n"));
    await writeQualityFiles(cwd);

    const spec = join(scratch, "spec-blind.json");
    const model = join(scratch, "model-blind.json");
    await writeFile(spec, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.spec], { inputs: [] })));
    await writeFile(model, JSON.stringify(await mutationReport(cwd, "model", [qualityFiles.model], { inputs: [qualityFiles.model] })));
    const blind = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: spec, survivors: [] }, { kind: "model", report: model, survivors: [] }] }], { spotFiles: [qualityFiles.spots] });
    assert.deepEqual(blind.problems, [
        `Increment: the spec mutation run ${spec} names no --input, so the gate can't tell when what its check reads changes.`,
        // The harness's files are named from the project with / between names on every system, as the plan names them.
        `Increment: the model mutation run ${model} doesn't name ${qualityFiles.manifest} with --input, though its check, the differential harness, reads it.`,
    ]);
    await writeFile(spec, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.spec], { inputs: [qualityFiles.manifest] })));
    const noSpots = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: spec, survivors: [] }, given[0]!.mutation[1]!] }], { spotFiles: [qualityFiles.spots] });
    assert.deepEqual(noSpots.problems, [`Increment: the spec mutation run ${spec} doesn't name ${qualityFiles.spots} with --input, though its check reads it.`]);
});

test("the bars hold at their edges: one disagreement, 999 cases, one mutant short, 79% coverage, and no edge case for a unit T gives no input are each held back", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { differential: { disagreements: 1, examples: [] } }))).gaps, ["Increment: the model and the real code disagree on 1 of 1001 inputs: a model or translation defect."]);
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { differential: { cases: 999 } }))).problems, ["Increment: the differential run compared 999 generated inputs, fewer than 1000."]);
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { modelGenerated: 19 }))).problems, ["Increment: 19 distinct model mutants ran, fewer than the 20 required (20, or every site when the files have fewer)."]);
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { modelGenerated: 20 }))).problems, [], "20 of 21 sites is enough");
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { differential: { coverage: 79 } }))).problems, ["Increment: the differential inputs cover 79% of the real code's lines, under 80%."]);
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { differential: { coverage: 80 } }))).problems, []);
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { differential: { edge_cases: 0 } }), { units: [{ name: "Increment", relation: "model", tests: 0 }] })).problems, ["Increment: the differential run fed 0 edge cases, fewer than the 1 it needs: every input T gives for the unit, and the divergence probes."]);
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { differential: { errors: ["run_model printed 6 outputs for 1001 inputs"] } }))).problems, ["Increment: the differential run didn't finish cleanly: run_model printed 6 outputs for 1001 inputs."]);
});

test("a report counts only on its files' content, each read once inside the project, wherever the report says it was made", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const spec = given[0]!.mutation[0]!.report;
    const whole = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    const judged = async (report: MutationReport) => {
        await writeFile(spec, JSON.stringify(report));
        return (await judge(cwd, scratch, given)).problems;
    };
    const stale = (why: string) => [`Increment: the spec mutation report ${spec} is stale: ${why}.`];
    assert.deepEqual(await judged({ ...whole, root: "/home/runner/work/pdd-kit/pdd-kit" }), [], "the same files, hashed in another checkout");

    const [input, ...rest] = whole.inputs;
    assert.deepEqual(await judged({ ...whole, inputs: [{ ...input!, sha256: "0".repeat(64) }, ...rest] }), stale(`${input!.path} changed since the run`));
    assert.deepEqual(await judged({ ...whole, inputs: [{ path: "spec/gone.lean", sha256: "0".repeat(64) }, ...whole.inputs] }), stale("spec/gone.lean is gone"));
    // A file mutated and named as an input too is read once: a second record with another hash is stale against that one text.
    assert.deepEqual(await judged({ ...whole, inputs: [...whole.inputs, { path: qualityFiles.spec, sha256: "0".repeat(64) }] }), stale(`${qualityFiles.spec} changed since the run`));

    // Outside the project, or not written as the repository writes it, and not a file the plan names: refused before
    // anything is read, the site count's read included, so a folder there named like a source file adds no problem of
    // its own. A report's own root, here or elsewhere, changes nothing.
    const outside = join(dirname(scratch), "outside.lean");
    await mkdir(outside);
    for (const root of [cwd, "/elsewhere"]) {
        for (const path of [relative(cwd, outside), outside, `spec/../${qualityFiles.spec}`, `./${qualityFiles.spec}`]) {
            assert.deepEqual(await judged({ ...whole, root, files: [...whole.files, { path, sha256: "0".repeat(64) }] }), stale(`it names ${path}, which isn't a path inside the project as the repository writes it, a file the plan names, or a check's input in the scratch folder (--scratch)`), `${root} ${path}`);
        }
    }

    // A held-out check the checker keeps in its own scratch folder, outside the project, is read there; a link in that
    // folder is never followed out of it.
    const held = join(scratch, "held-out.txt");
    await writeFile(held, "the held-out cases\n");
    const heldHash = createHash("sha256").update("the held-out cases\n").digest("hex");
    assert.deepEqual(await judged({ ...whole, inputs: [...whole.inputs, { path: held, sha256: heldHash }] }), [], "a held-out check in the scratch folder");
    assert.deepEqual(await judged({ ...whole, inputs: [...whole.inputs, { path: held, sha256: "0".repeat(64) }] }), stale(`${held} changed since the run`));
    // Only as a check's input: a file in the scratch folder is never one the run mutated, whatever else its record says.
    for (const record of [{ path: held, sha256: heldHash }, { path: held, sha256: heldHash, held: true }]) {
        assert.deepEqual(await judged({ ...whole, files: [...whole.files, record] }), stale(`it names ${held}, which isn't a path inside the project as the repository writes it, a file the plan names, or a check's input in the scratch folder (--scratch)`));
    }
    if (process.platform !== "win32") {
        await symlink(outside, join(scratch, "linked-out"));
        const problems = await judged({ ...whole, inputs: [...whole.inputs, { path: join(scratch, "linked-out"), sha256: heldHash }] });
        assert.equal(problems.length, 1, problems.join("\n"));
        assert.match(problems[0]!, /can't be read: .*symbolic link/);
    }

    // A link, even to a file inside the project, and anything but a regular file can't be read.
    if (process.platform !== "win32") {
        const same = createHash("sha256").update(await readFile(join(cwd, qualityFiles.spec))).digest("hex");
        const folder = dirname(qualityFiles.spec);
        await symlink(join(cwd, qualityFiles.spec), join(cwd, folder, "linked.lean"));
        spawnSync("mkfifo", [join(cwd, folder, "pipe.lean")]);
        for (const [path, why] of [[`${folder}/linked.lean`, "symbolic link"], [`${folder}/pipe.lean`, "isn't a file"]] as const) {
            const problems = await judged({ ...whole, root: cwd, inputs: [...whole.inputs, { path, sha256: same }] });
            assert.equal(problems.length, 1, problems.join("\n"));
            assert.match(problems[0]!, new RegExp(`is stale: ${path} can't be read: .*${why}`), path);
        }
    }
});

test("a run with no site to mutate, and a killed count its mutants don't bear out, are problems", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const empty = "spec/Empty.lean";
    await writeFile(join(cwd, empty), "def Name : Type := Nat\n");
    const none = join(scratch, "none.json");
    await writeFile(none, JSON.stringify(await mutationReport(cwd, "spec", [empty])));
    const nothing = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: none, survivors: [] }, given[0]!.mutation[1]!] }], { specFiles: [empty] });
    assert.deepEqual(nothing.problems, ["Increment: the spec mutation runs' files have no site to mutate; mutate the file that holds the spec."]);

    const spec = given[0]!.mutation[0]!.report;
    const whole = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    await writeFile(spec, JSON.stringify({ ...whole, killed: whole.killed - 1 }));
    assert.ok((await judge(cwd, scratch, given)).problems.includes(`Increment: ${spec} doesn't add up: it lists 17 mutants, 17 killed, 0 timed out and 0 unviable, against 17 generated, 16 killed, 0 timed out and 0 unviable.`));
    const { schema: _mark, ...unmarked } = whole;
    await writeFile(spec, JSON.stringify(unmarked));
    assert.ok((await judge(cwd, scratch, given)).problems.includes(`Increment: ${spec} isn't a report pdd-kit's mutate or differential tool wrote.`), "a report without the tool's mark is no report, however whole");
});

test("a timed-out mutant counts as killed, a claim with no reason stays open, and a review of a survivor nobody claimed confirms nothing", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const spec = given[0]!.mutation[0]!.report;
    const whole = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    await writeFile(spec, JSON.stringify({ ...whole, timed_out: 1, mutants: whole.mutants.map((mutant, index) => index ? mutant : { ...mutant, outcome: "timeout" }) }));
    const timedOut = await judge(cwd, scratch, given);
    assert.deepEqual({ status: timedOut.status, killed: timedOut.mutation[0]!.killed }, { status: "pass", killed: 17 }, "a check that hangs on a mutant noticed it");

    const blank = await judge(cwd, scratch, await reports(cwd, scratch, { specSurvived: 1, survivors: [{ id: firstSpecMutant, disposition: "equivalent", reason: "  " }] }));
    assert.deepEqual({ status: blank.status, survivors: blank.survivors.map(survivor => survivor.status) }, { status: "fail", survivors: ["open"] });
    const open = await judge(cwd, scratch, await reports(cwd, scratch, { specSurvived: 1 }));
    const reviewed = settleSpecQuality(open, [{ decisions: [{ key: open.survivors[0]!.key, decision: "equivalent", input: "", reason: "same", evidence: [cited] }] }]);
    assert.deepEqual({ status: reviewed.status, survivors: reviewed.survivors.map(survivor => survivor.status) }, { status: "fail", survivors: ["open"] });
});

test("a differential report whose manifest leaves out a unit's source file is a problem, and one that hashes it goes stale when the code changes", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    await writeFile(join(cwd, "app.py"), "def increment(x):\n    return 0 if x < 0 else x + 1\n");
    const units = [{ name: "Increment", relation: "model" as const, tests: 1, files: ["app.py"] }];
    const blind = await judge(cwd, scratch, await reports(cwd, scratch), { units });
    assert.deepEqual(blind.problems, [`Increment: the differential report ${join(scratch, "differential.json")} doesn't hash app.py, the unit's real code, so an edit to it would go unseen; name it in the manifest's files.`]);
    const full = await differentialReport(cwd);
    const seeing = await reports(cwd, scratch);
    await writeFile(seeing[0]!.differential[0]!.report, JSON.stringify({ ...full, files: [...full.files, { path: "app.py", sha256: createHash("sha256").update(await readFile(join(cwd, "app.py"))).digest("hex") }] }));
    assert.deepEqual((await judge(cwd, scratch, seeing, { units })).problems, [`Increment: the model mutation run ${join(scratch, "model.json")} doesn't name app.py with --input, though its check, the differential harness, reads it.`], "the model run's check reads the real code too");
    await writeFile(seeing[0]!.mutation[1]!.report, JSON.stringify(await mutationReport(cwd, "model", [qualityFiles.model], { inputs: [qualityFiles.manifest, qualityFiles.model, "app.py"] })));
    assert.equal((await judge(cwd, scratch, seeing, { units })).status, "pass");
    await writeFile(join(cwd, "app.py"), "def increment(x):\n    return x + 1\n");
    assert.deepEqual((await judge(cwd, scratch, seeing, { units })).problems, [
        `Increment: the model mutation report ${join(scratch, "model.json")} is stale: app.py changed since the run.`,
        `Increment: the differential report ${join(scratch, "differential.json")} is stale: app.py changed since the run.`,
    ]);
});

test("a mutation run over a file pdd-kit has no operators for, or one that is gone, is a problem", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const notes = "spec/notes.md";
    await writeFile(join(cwd, notes), "x < 0\n");
    const spec = join(scratch, "spec-notes.json");
    const whole = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    await writeFile(spec, JSON.stringify({ ...whole, files: [...whole.files, { path: notes, sha256: createHash("sha256").update(await readFile(join(cwd, notes))).digest("hex") }] }));
    const unsupported = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: spec, survivors: [] }, given[0]!.mutation[1]!] }], { specFiles: [qualityFiles.spec, notes] });
    // The run's choice can't be rebuilt from it, which makes the account incomplete at once, and it has no sites to count.
    assert.deepEqual(unsupported.problems, [
        `${spec}: ${notes} can't be read to rebuild the mutants its run chose, or pdd-kit has no mutation operators for its language`,
        `Increment: ${notes} has no mutation operators in pdd-kit for its language.`,
    ]);
});

test("after a proof a model run's check is the prove command too, so it must name the spec and the proofs", { skip: needsNativeAddon }, async () => {
    const { cwd, scratch } = await project();
    const proof = "proofs/Increment.lean";
    await mkdir(join(cwd, proof, ".."), { recursive: true });
    await writeFile(join(cwd, proof), "theorem increment_spec : IncrementSpec increment := by sorry\n");
    const model = join(scratch, "model-proved.json");
    const differential = join(scratch, "differential.json");
    await writeFile(differential, JSON.stringify(await differentialReport(cwd)));
    const runs = [{ unit: "Increment", mutation: [{ report: model }], differential: [{ report: differential }] }];
    const proving = { contained: containedFolder, phase: "prove" as const, cwd, units: [{ name: "Increment", relation: "model" as const, tests: 1 }], reports: runs, specFiles: [qualityFiles.spec], proofFiles: [proof] };
    await writeFile(model, JSON.stringify(await mutationReport(cwd, "model", [qualityFiles.model])));
    assert.deepEqual((await judgeSpecQuality(proving)).problems, [`Increment: the model mutation run ${model} doesn't name ${qualityFiles.spec}, ${proof} with --input, though its check reads them.`]);
    await writeFile(model, JSON.stringify(await mutationReport(cwd, "model", [qualityFiles.model], { inputs: [qualityFiles.manifest, qualityFiles.model, qualityFiles.spec, proof] })));
    assert.equal((await judgeSpecQuality(proving)).status, "pass");
    assert.deepEqual((await judgeSpecQuality({ ...proving, specFiles: [] })).problems, [`Increment: the model mutation run ${model} is judged with no spec file named, so the gate can't tell when the spec its check reads changes; name the spec files (--spec).`]);
});

test("a report the gate can't read, or one listing mutants of a file it doesn't hash, names each path quoted with its controls escaped", async t => {
    const scratch = temporary("pdd-kit-report-controls-");
    t.after(() => rm(scratch, { recursive: true, force: true }));
    // A report that isn't there: the path, and the file system's own message, which names it again.
    const missing = await readReport(join(scratch, "gone\u001b[2J.json"));
    assert.ok("problem" in missing);
    assert.match(missing.problem, /gone\\u001b\[2J\.json" can't be read: "E[A-Z]+/);
    assert.doesNotMatch(missing.problem, /\u001b/);
    // A report that lists mutants of a file it doesn't hash, whose name rings the bell.
    await writeQualityFiles(scratch);
    const report = await mutationReport(scratch, "code", [qualityFiles.spec]);
    const stray = { ...report, mutants: [...report.mutants, { ...report.mutants[0]!, id: "stray:1", file: "stray\u0007.ts" }] };
    await writeFile(join(scratch, "stray.json"), JSON.stringify(stray));
    const strays = await readReport(join(scratch, "stray.json"));
    assert.ok("problem" in strays);
    assert.match(strays.problem, /lists mutants of "stray\\u0007\.ts", which it doesn't hash/);
    assert.doesNotMatch(strays.problem, /\u0007/);
});
