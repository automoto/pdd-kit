import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { Project, ts } from "ts-morph";

import { lscPackage } from "../src/backends/lemmascript/lsc-package.ts";
import { lemmascript } from "../src/backends/lemmascript/index.ts";
import { lscPin, lscTsMorph, runLsc } from "../src/backends/lemmascript/lsc.ts";
import { lscLockFile } from "../src/backends/lemmascript/lsc-lock.ts";
import { changeProblems } from "../src/backends/lemmascript/mutations.ts";
import { mutationProblems } from "../src/backends/lemmascript/mutations.mjs";
import { runTool } from "../src/backends/tool-cli.ts";
import type { Unit } from "../src/backends/types.ts";
import { pinnedTools, temporary } from "./support/hermetic.ts";
import { clampDefinition, clampReport, fakeLscPackage, fakeTools, inProject, lemmascriptProject } from "./support/lemmascript-project.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

// ts-morph is this checkout's devDependency, the version the pinned lsc carries (the last test holds them equal), so the
// corpus reads TypeScript as lsc's own compiler does. pdd-kit itself loads only the ts-morph of the pinned lsc it installed.

/**
 * The problems mutations.mjs finds in `/unit.ts`, each as `line function rule`, then the name a change changes, the call
 * the check can't read and the function it's handed, or the use that shares the name first or the loop that walks it;
 * `files` are the unit's other files, `outside` files the program holds outside the unit, `extracted` the functions lsc
 * extracts from a file of the unit, by name and line (every function at its top when it has none), and `externs` the
 * names `lsc extract` reports as `/unit.ts`'s externs.
 */
const problems = (lines: readonly string[], options: { files?: Record<string, string>; outside?: Record<string, string>; extracted?: Record<string, readonly { name: string; line: number }[]>; externs?: readonly string[] } = {}) => {
    const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { strict: true, target: ts.ScriptTarget.ESNext, lib: ["lib.esnext.d.ts"] } });
    const unit = { "/unit.ts": `${lines.join("\n")}\n`, ...options.files };
    for (const [name, text] of Object.entries({ ...unit, ...options.outside })) project.createSourceFile(name, text);
    const program = project.getProgram().compilerObject;
    const extracted = new Map(Object.entries(options.extracted ?? {}));
    return mutationProblems(ts, program, program.getSourceFile("/unit.ts"), new Set(Object.keys(unit)), extracted, new Set(options.externs))
        .map(problem => [problem.line, problem.function, problem.rule, problem.name, problem.rule.startsWith("unread") ? problem.detail : undefined,
            problem.by && `${problem.rule === "unread-callback" ? "hands" : problem.rule === "while-walked" ? "walked by" : "after"} ${problem.by.text}@${problem.by.line}`].filter(part => part !== undefined).join(" "))
        .sort();
};

test("a change lsc's Lean doesn't follow is refused: through a parameter, an alias of one, a callee's parameter, another name for the same array or map, or what a fresh literal holds", () => {
    // UNIV-RV's fixture: the push through `other` changes `shapes` when both are one array, and lsc's Lean proves it doesn't.
    assert.deepEqual(problems([
        "export type Shape = { kind: \"circle\"; r: number; name: string } | { kind: \"square\"; side: number; name: string };",
        "//@ requires shapes.length > 0",
        "//@ ensures \\result === true",
        "export function sameName(shapes: Shape[], other: Shape[], next: Shape): boolean {",
        "  const oldShape: Shape = shapes[shapes.length - 1]!;",
        "  const oldName = oldShape.kind === \"square\" ? oldShape.name : \"other\";",
        "  other.push(next);",
        "  const freshShape: Shape = shapes[shapes.length - 1]!;",
        "  const freshName = freshShape.kind === \"square\" ? freshShape.name : \"other\";",
        "  return freshName === oldName;",
        "}",
    ]), ["7 sameName changes other"]);
    assert.deepEqual(problems([
        "export type P = { x: number };",
        "export function bump(p: P): number {",
        "  let q = p;",
        "  q.x = q.x + 1;",
        "  return 0;",
        "}",
        "export function add(xs: number[]): number {",
        "  xs.push(1);",
        "  return 0;",
        "}",
        "export function aliased(a: number[], b: number[]): number {",
        "  const n = a.length;",
        "  b.push(1);",
        "  return a.length - n;",
        "}",
        "export function element(a: number[], b: number[]): number {",
        "  b[0] = 1;",
        "  return a[0]!;",
        "}",
        "export function mapped(m: Map<string, number>, other: Map<string, number>): boolean {",
        "  other.set(\"k\", 1);",
        "  return m.has(\"k\");",
        "}",
        "export function held(): number {",
        "  const out = [{ x: 1 }];",
        "  out[0]!.x = 2;",
        "  const h = { r: { name: \"x\" } };",
        "  h.r.name = \"y\";",
        "  return out.length;",
        "}",
    ]), ["13 aliased changes b", "17 element changes b", "21 mapped changes other", "26 held changes out[0]", "28 held changes h.r", "4 bump changes q", "8 add changes xs"]);
});

test("every way to change a field is a change: an assignment, a compound one, ++, delete, a destructuring or for-of target at any depth, each target alone, and a write to this", () => {
    assert.deepEqual(problems([
        "export type P = { a: number; b: number; k?: number };",
        "export function writes(p: P, xs: number[]): number {",
        "  p.a += 1;",
        "  p.b++;",
        "  delete p.k;",
        "  [p.a, { b: p.b }] = [1, { b: 2 }];",
        "  ({ a: p.a } = { a: 3 });",
        "  for (p.a of xs) {}",
        "  return 0;",
        "}",
        "export function self(this: P): number {",
        "  this.a = 1;",
        "  return 0;",
        "}",
        "export function mixed(input: number[]): number {",
        "  const out = [0];",
        "  [out[0], input[0]] = [1, 2];",
        "  return out[0]!;",
        "}",
    ]), ["12 self changes this", "17 mixed changes input", "3 writes changes p", "4 writes changes p", "5 writes changes p", "6 writes changes p", "7 writes changes p", "8 writes changes p"]);
});

test("a fresh literal may change straight through its own name, in a statement of its own, until something else can reach it: a share before the change, in a loop around both, or inside it, a change used as a value, and a change while a for-of walks it are refused", () => {
    // Built and then shared, built a row at a time, a stack, a count: nothing reaches them before their last change.
    assert.deepEqual(problems([
        "export function sum(xs: number[]): number {",
        "  let total = 0;",
        "  for (const x of xs) total += x;",
        "  return total;",
        "}",
        "export function evenSum(xs: number[]): number {",
        "  const out: number[] = [];",
        "  for (const x of xs) if (x % 2 === 0) out.push(x);",
        "  return sum(out);",
        "}",
        "export function grid(n: number): number[][] {",
        "  const rows: number[][] = [];",
        "  for (let i = 0; i < n; i++) {",
        "    const row: number[] = [];",
        "    for (let j = 0; j < n; j++) row.push(i * j);",
        "    rows.push(row);",
        "  }",
        "  return rows;",
        "}",
        "export function top(xs: number[]): number {",
        "  const s: number[] = [];",
        "  for (const x of xs) s.push(x);",
        "  s.pop();",
        "  return s.length + s.indexOf(1) + [...s].length;",
        "}",
        "export function counts(xs: string[]): Map<string, number> {",
        "  const m = new Map<string, number>();",
        "  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);",
        "  return m;",
        "}",
        "export function record(): { n: number } {",
        "  const acc = { n: 0 };",
        "  acc.n = 1;",
        "  acc.n++;",
        "  return acc;",
        "}",
    ]), []);
    // A change used as a value: lsc's Lean carries a change only through a statement of its own, so `const n = out.push(1)`
    // is `let n := Array.push out 1` with out left as it was; set and add return the map or set itself besides.
    assert.deepEqual(problems([
        "export function lenOf(a: number[], n: number): number {",
        "  return a.length + n;",
        "}",
        "export function mapAlias(): boolean {",
        "  const m = new Map<string, number>();",
        "  const alias = m.set(\"a\", 1);",
        "  m.set(\"b\", 2);",
        "  return alias.has(\"b\");",
        "}",
        "export function setAlias(): boolean {",
        "  const s = new Set<number>();",
        "  const alias = s.add(1);",
        "  s.add(2);",
        "  return alias.has(2);",
        "}",
        "export function returned(): number {",
        "  const out: number[] = [1];",
        "  return lenOf(out, out.push(2));",
        "}",
        "export function pair(): [number[], number] {",
        "  const out: number[] = [1];",
        "  return [out, out.push(2)];",
        "}",
        "export function count(): number {",
        "  const out: number[] = [0];",
        "  const size = out.push(1);",
        "  return out.length + size;",
        "}",
        "export function cond(): number {",
        "  const out: number[] = [];",
        "  if (out.push(1) > 0) return out.length;",
        "  const box = { n: 0 };",
        "  const k = (box.n = 5);",
        "  return k;",
        "}",
    ]), ["12 setAlias result-used s", "18 returned result-used out", "22 pair result-used out", "26 count result-used out", "31 cond result-used out", "33 cond result-used box", "6 mapAlias result-used m"]);
    assert.deepEqual(problems([
        "export function keep(a: number[]): number {",
        "  return a.length;",
        "}",
        "export function escaped(): number {",
        "  const out: number[] = [];",
        "  keep(out);",
        "  out.push(1);",
        "  return out.length;",
        "}",
        "export function looped(n: number): number {",
        "  const out: number[] = [];",
        "  for (let i = 0; i < n; i++) {",
        "    out.push(i);",
        "    keep(out);",
        "  }",
        "  return out.length;",
        "}",
        "export function inside(): number {",
        "  const out: unknown[] = [];",
        "  out.push(out);",
        "  const o: { self?: unknown } = {};",
        "  o.self = o;",
        "  return out.length;",
        "}",
        "export function stored(): number {",
        "  const out: number[] = [];",
        "  const box = { out };",
        "  out.push(1);",
        "  const alias = out;",
        "  return box.out.length + alias.length;",
        "}",
        "export function mapped(): number {",
        "  const out: number[] = [1];",
        "  const doubled = out.map(x => x * 2);",
        "  out.push(2);",
        "  return doubled.length;",
        "}",
        "export function walked(): number {",
        "  const out = [1, 2];",
        "  for (const x of out) out.push(x);",
        "  return out.length;",
        "}",
    ]), [
        "13 looped after-share out after out@14",
        "20 inside after-share out after out@20",
        "22 inside after-share o after o@22",
        "28 stored after-share out after out@27",
        "35 mapped after-share out after out.map(x => x * 2)@34",
        "40 walked while-walked out walked by out@40",
        "7 escaped after-share out after out@6",
    ]);
});

test("a fresh name bound again to a new array or object, or kept as it is, shares nothing, so an accumulator emptied every few turns may still change; bound again to anything else, it shares what it held", () => {
    // Parts joined onto what came before every two turns, then emptied: in an if, or as a choice between [] and itself.
    assert.deepEqual(problems([
        "export function chunked(xs: string[]): string {",
        "  let done = \"\";",
        "  let parts: string[] = [];",
        "  for (const x of xs) {",
        "    parts.push(x);",
        "    if (parts.length === 2) {",
        "      done = done + parts.join(\"\");",
        "      parts = [];",
        "    }",
        "  }",
        "  return done + parts.join(\"\");",
        "}",
        "export function chosen(xs: string[]): string {",
        "  let done = \"\";",
        "  let parts: string[] = [];",
        "  let seen = new Map<string, number>();",
        "  for (const x of xs) {",
        "    parts.push(x);",
        "    seen.set(x, 1);",
        "    const full = parts.length === 2;",
        "    done = full ? done + parts.join(\"\") : done;",
        "    parts = full ? [] : (parts);",
        "    seen = full ? new Map<string, number>() : seen;",
        "  }",
        "  return done + parts.join(\"\") + seen.size;",
        "}",
    ]), []);
    // Bound again to a parameter, or another fresh name bound to it: two names for one array, and the change reaches both.
    assert.deepEqual(problems([
        "export function rebound(xs: string[], other: string[]): number {",
        "  let parts: string[] = [];",
        "  for (const x of xs) {",
        "    parts.push(x);",
        "    parts = xs.length > 2 ? [] : other;",
        "  }",
        "  return parts.length;",
        "}",
        "export function aliased(xs: string[]): number {",
        "  let parts: string[] = [];",
        "  let saved: string[] = [];",
        "  for (const x of xs) {",
        "    parts = [];",
        "    saved = parts;",
        "    parts.push(x);",
        "  }",
        "  return saved.length;",
        "}",
        "export function held(xs: string[]): number {",
        "  let parts: unknown[] = [];",
        "  for (const x of xs) {",
        "    parts = [parts];",
        "    parts.push(x);",
        "  }",
        "  return parts.length;",
        "}",
    ]), ["15 aliased after-share parts after parts@14", "23 held after-share parts after parts@22", "4 rebound after-share parts after parts@5"]);
    // An assignment used as a value hands what it binds on: the alias and the name are one array in Node.
    assert.deepEqual(problems([
        "export function inValue(p: boolean): number {",
        "  let out: number[] = [];",
        "  const alias = (out = []);",
        "  out.push(1);",
        "  let other: number[] = [];",
        "  const kept = (other = p ? [] : other);",
        "  other.push(1);",
        "  let last: number[] = [];",
        "  const chained = last = [];",
        "  last.push(1);",
        "  return alias.length + kept.length + chained.length;",
        "}",
    ]), ["10 inValue after-share last after last@9", "4 inValue after-share out after out@3", "7 inValue after-share other after other@6"]);
});

test("a call is admitted only to a function the unit declares, an //@ extern, Math.*, Array.isArray, String.fromCharCode, or a string, number, array, map or set method, and a standard-library call is handed only functions written in place or declared in the unit", () => {
    assert.deepEqual(problems([
        "import { helper } from \"./helper\"; import { outside } from \"./outside\";",
        "//@ extern ext",
        "declare function ext(n: number): number;",
        "export function local(n: number): number {",
        "  return n + 1;",
        "}",
        "export const arrow = (n: number): number => local(n);",
        "export function fine(xs: number[], s: string): number {",
        "  return local(1) + arrow(2) + helper(3) + ext(4) + Math.max(1, 2) + (Array.isArray(xs) ? 1 : 0) + String.fromCharCode(65).length",
        "    + s.indexOf(\"a\") + xs.map(x => x + 1).length + xs.filter(local).length + (1.5).toFixed(1).length + new Map<string, number>().size;",
        "}",
        "export interface Shape { area(): number }",
        "export function refused(xs: number[], f: (n: number) => number, shape: Shape, o: { g: () => number }, tag: (parts: TemplateStringsArray) => number): number {",
        "  const local2 = (n: number): number => n;",
        "  const date = new Date();",
        "  Object.assign(o, { g: () => 1 });",
        "  Reflect.set(o, \"g\", 1);",
        "  Array.prototype.push.call(xs, 1);",
        "  date.setTime(0);",
        "  return f(1) + shape.area() + o.g() + outside(1) + xs.map(f).length + tag`x` + local2(1) + (xs as unknown as { [k: string]: () => number })[\"push\"]!();",
        "}",
    ], { files: { "/helper.ts": "export function helper(n: number): number { return n; }\n" }, outside: { "/outside.ts": "export function outside(n: number): number { return n; }\n" }, externs: ["ext"] }), [
        "15 refused unread-callee new Date()",
        "16 refused unread-callee Object.assign(o, { g: () => 1 })",
        "17 refused unread-callee Reflect.set(o, \"g\", 1)",
        "18 refused unread-callee Array.prototype.push.call(xs, 1)",
        "19 refused unread-callee date.setTime(0)",
        "20 refused unread-callback xs.map(f) hands f@20",
        "20 refused unread-callee (xs as unknown as { [k: string]: () => number })[\"push\"]!()",
        "20 refused unread-callee f(1)",
        "20 refused unread-callee o.g()",
        "20 refused unread-callee outside(1)",
        "20 refused unread-callee shape.area()",
        "20 refused unread-callee tag`x`",
    ]);
    // A function from a package is called through the name its //@ extern names, trusted with its TRUSTED comment; the
    // declaration that carries the contract is no function to call.
    assert.deepEqual(problems([
        "import ceilDiv from \"ceil-div\";",
        "import * as fs from \"node:fs\";",
        "// TRUSTED: the package's integer ceiling division.",
        "//@ extern ceilDiv",
        "//@ requires d > 0",
        "declare function ceilDivContract(n: number, d: number): number;",
        "// TRUSTED: reads the file.",
        "//@ extern fs.readFileSync",
        "declare function readContract(path: string): string;",
        "export function pages(n: number): number {",
        "  return ceilDiv(n, 10) + fs.readFileSync(\"x\").length + ceilDivContract(n, 2);",
        "}",
    ], { externs: ["ceilDiv", "fs.readFileSync"] }), ["11 pages unread-callee ceilDivContract(n, 2)"]);
});

test("FORMAL-LEAD's bypasses are refused at their root: a loop's own binding is never fresh, a standard-library call is handed only values that can't be called, and a callee must be a function lsc translates in a file of the unit", () => {
    // A for's initializer is run once, so `out` is one array the whole loop long, which `saved` shares from the first turn.
    assert.deepEqual(problems([
        "export function forInit(): number {",
        "  let saved: number[] = [];",
        "  let n0 = 0;",
        "  for (let out: number[] = [0], i = 0; i < 2; i++) {",
        "    out.push(i);",
        "    if (i === 0) { saved = out; n0 = saved.length; }",
        "  }",
        "  return saved.length - n0;",
        "}",
    ]), ["5 forInit changes out"]);
    // any, unknown, Function, a union with a function, object, {} and a spread of functions may each be called.
    assert.deepEqual(problems([
        "export function handed(xs: number[], a: any, u: unknown, f: Function, either: ((x: number) => number) | number, o: object, e: {}, rest: Array<(x: number) => number>, data: { n: number }): number {",
        "  const sink: unknown[] = [];",
        "  sink.push(...rest);",
        "  return xs.map(a).length + xs.map(u as (x: number) => number).length + xs.map(f as (x: number) => number).length",
        "    + xs.map(either as (x: number) => number).length + xs.indexOf(o as number) + xs.indexOf(e as number)",
        "    + xs.indexOf(data.n) + xs.map(x => x + data.n).length + sink.length;",
        "}",
    ]), [
        "3 handed unread-callback sink.push(...rest) hands ...rest@3",
        "4 handed unread-callback xs.map(a) hands a@4",
        "4 handed unread-callback xs.map(f as (x: number) => number) hands f as (x: number) => number@4",
        "4 handed unread-callback xs.map(u as (x: number) => number) hands u as (x: number) => number@4",
        "5 handed unread-callback xs.indexOf(e as number) hands e as number@5",
        "5 handed unread-callback xs.indexOf(o as number) hands o as number@5",
        "5 handed unread-callback xs.map(either as (x: number) => number) hands either as (x: number) => number@5",
    ]);
    // lsc extracts nothing from a namespace, so its function is an opaque one whose contract is an axiom: not read.
    assert.deepEqual(problems([
        "import { N, plain } from \"./helper\";",
        "export function main(xs: number[]): number {",
        "  return N.sneak(xs) + plain(1);",
        "}",
    ], {
        files: { "/helper.ts": "export namespace N {\n  export function sneak(xs: number[]): number {\n    xs.push(1);\n    return xs.length;\n  }\n}\nexport function plain(n: number): number { return n; }\n" },
        extracted: { "/unit.ts": [{ name: "main", line: 2 }], "/helper.ts": [{ name: "plain", line: 7 }] },
    }), ["3 main unread-callee N.sneak(xs)"]);
});

test("a value handed to a standard-library call is read through no cast, its interface's bases count, a generic value may be a function, and a loop's head is a change", () => {
    assert.deepEqual(problems([
        "interface Named { name: string }",
        "interface Evil extends Function { tag?: number }",
        "export function hasItem<T>(xs: T[], x: T): boolean {",
        "  return xs.includes(x);",
        "}",
        "export function cast(xs: number[], obj: Named, e: Evil): number {",
        "  const sink: unknown[] = [];",
        "  sink.push(e);",
        "  return xs.map(obj as unknown as (n: number) => number).length + xs.map(obj as any).length + sink.length;",
        "}",
        "export function selfForOf(): number {",
        "  const out: number[] = [1, 2];",
        "  for (out[0] of out) {}",
        "  return out[0]!;",
        "}",
    ]), [
        "13 selfForOf changes out",
        "4 hasItem unread-callback xs.includes(x) hands x@4",
        "8 cast unread-callback sink.push(e) hands e@8",
        "9 cast unread-callback xs.map(obj as any) hands obj as any@9",
        "9 cast unread-callback xs.map(obj as unknown as (n: number) => number) hands obj as unknown as (n: number) => number@9",
    ]);
});

test("only the functions lsc extracts are read: a node:test callback lsc leaves out is no problem, and the same code in a function lsc reads is", () => {
    const code = [
        "import { test } from \"node:test\";",
        "export function grow(xs: number[]): number {",
        "  xs.push(1);",
        "  return xs.length;",
        "}",
        "test(\"grows\", () => {",
        "  const xs: number[] = [];",
        "  [xs].forEach(ys => ys.push(1));",
        "});",
    ];
    assert.deepEqual(problems(code, { extracted: { "/unit.ts": [] } }), []);
    assert.deepEqual(problems(code, { extracted: { "/unit.ts": [{ name: "grow", line: 2 }] } }), ["3 grow changes xs"]);
});

test("a function is read by the name and line lsc reports for it: a node:test callback on the line of a function lsc extracts isn't read, and a //@ verify arrow lsc names itself, a const arrow that starts below its name, and an anonymous default export are", () => {
    const sameLine = [
        "import { test } from \"node:test\";",
        "test(\"smoke\", () => { console.log(\"ok\"); }); export function value(): number { return 1; }",
    ];
    assert.deepEqual(problems(sameLine, { extracted: { "/unit.ts": [{ name: "value", line: 2 }] } }), []);
    // A name no function there has is one lsc made up for an arrow a call is handed, so every function on its line is read.
    assert.deepEqual(problems(sameLine, { extracted: { "/unit.ts": [{ name: "value", line: 2 }, { name: "test_smoke", line: 2 }] } }), ["2 a function unread-callee console.log(\"ok\")"]);
    assert.deepEqual(problems([
        "declare const app: { get(route: string, f: (xs: number[]) => number): void };",
        "app.get(\"/x\", (xs: number[]): number => {",
        "  //@ verify",
        "  xs.push(1);",
        "  return xs.length;",
        "});",
        "export const",
        "  sneak =",
        "    (xs: number[]): number => {",
        "      //@ verify",
        "      xs.push(1);",
        "      return xs.length;",
        "    };",
        "export default function (xs: number[]): number {",
        "  //@ verify",
        "  xs.push(1);",
        "  return xs.length;",
        "}",
    ], { extracted: { "/unit.ts": [{ name: "get_x", line: 2 }, { name: "sneak", line: 9 }, { name: "<anonymous>", line: 14 }] } }), [
        "11 sneak changes xs",
        "16 a function changes xs",
        "4 a function changes xs",
    ]);
});

test("undefined, null and void handed to a standard-library call can't be called, while a union with a function, never and any still may", () => {
    assert.deepEqual(problems([
        "export function heads(xs: number[], v: void, maybe: (() => number) | undefined, n: never, a: any): number {",
        "  const out: number[] = [1, 2, 3];",
        "  return out.slice(undefined).length + out.slice(0, undefined).length + xs.indexOf(1, undefined) + out.slice(null).length + out.slice(v).length",
        "    + out.slice(maybe).length + out.slice(n).length + out.slice(a).length;",
        "}",
    ]), [
        "4 heads unread-callback out.slice(a) hands a@4",
        "4 heads unread-callback out.slice(maybe) hands maybe@4",
        "4 heads unread-callback out.slice(n) hands n@4",
    ]);
});

test("the check loads only the ts-morph of the pinned lemmascript package in pdd-kit's own install folder, and refuses the unit when that folder has none, even where this checkout's resolves", async () => {
    const checkout = createRequire(import.meta.url).resolve("ts-morph");
    // node_modules/.cache of this checkout, from which Node would resolve this checkout's own ts-morph.
    const cache = join(dirname(dirname(dirname(checkout))), ".cache");
    await mkdir(cache, { recursive: true });
    const root = await mkdtemp(join(cache, "pdd-kit-lsc-tree-"));
    try {
        const file = join(root, "unit.ts");
        await writeFile(file, "export function add(xs: number[]): number {\n  xs.push(1);\n  return 0;\n}\n");
        /** The pinned lemmascript package as npm installs it in `folder` from the pinned lockfile, with ts-morph beside it when `morph`; returns the folder. */
        const install = async (folder: string, morph: boolean) => {
            const pkg = join(root, folder, "node_modules", "lemmascript");
            await mkdir(join(root, folder), { recursive: true });
            await writeFile(join(root, folder, "package-lock.json"), await readFile(lscLockFile));
            await mkdir(join(pkg, "tools", "dist"), { recursive: true });
            await writeFile(join(pkg, "package.json"), JSON.stringify({ name: "lemmascript", version: lscPin.version, bin: { lsc: "tools/dist/lsc.js" } }));
            await writeFile(join(pkg, "tools", "dist", "lsc.js"), "#!/usr/bin/env node\n");
            if (morph) {
                await mkdir(join(root, folder, "node_modules", "ts-morph"), { recursive: true });
                await writeFile(join(root, folder, "node_modules", "ts-morph", "index.js"), `module.exports = require(${JSON.stringify(checkout)});\n`);
            }
            return join(root, folder);
        };
        const refusal = (folder: string) => changeProblems(file, new Map([[file, undefined]]), new Set(), folder).map(problem => problem.detail).join("\n");
        // An install that carries ts-morph: the check runs.
        assert.match(refusal(await install("carried", true)), /^`add` changes xs, a parameter/);
        // An install without one, inside this checkout: Node would find this checkout's ts-morph, and the check refuses.
        assert.match(refusal(await install("bare", false)), /^can't be read for changes lsc's Lean doesn't follow, since the TypeScript compiler of the pinned lsc can't be loaded: lemmascript \S+ isn't installed as PDD Kit installs it in .*bare: lsc would load ts-morph from .*node_modules[\\/]ts-morph[\\/].*, outside the folder\./);
        assert.match(refusal(join(root, "none")), /can't be loaded: lemmascript \S+ isn't installed as PDD Kit installs it in .*none: the folder isn't there\./);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
    // Every load of ts-morph under a package's or app's src/ goes through createRequire from an lsc's own package, never a
    // bare import or require.
    const repository = fileURLToPath(new URL("../../../", import.meta.url));
    const sources = ["packages", "apps"].flatMap(group => readdirSync(join(repository, group)).map(name => join(repository, group, name, "src"))).filter(folder => existsSync(folder));
    const loads: string[] = [];
    for (const entry of sources.flatMap(folder => readdirSync(folder, { recursive: true, withFileTypes: true }))) {
        if (!entry.isFile() || !/\.(?:[cm]?ts|[cm]?js)$/.test(entry.name)) continue;
        const text = readFileSync(join(entry.parentPath, entry.name), "utf8");
        for (const match of text.matchAll(/^.*["']ts-morph["'].*$/gm)) if (!/^\s*(?:\/\/|\*)/.test(match[0])) loads.push(match[0].trim());
    }
    assert.ok(loads.length > 0);
    for (const load of loads) {
        assert.doesNotMatch(load, /from\s+["']ts-morph["']|import\(\s*["']ts-morph["']|(?<![\w.])require(?:\.resolve)?\(\s*["']ts-morph["']|createRequire\(import\.meta\.url\)/, load);
        assert.match(load, /(?:createRequire\((?:realpathSync\(lsc\)|entry)\)(?:\.resolve)?|\bload(?:\.resolve)?)\("ts-morph"\)/, load);
    }
    const manifest = JSON.parse(readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8")) as { dependencies?: Record<string, string> };
    assert.equal(manifest.dependencies?.["ts-morph"], undefined, "ts-morph is no runtime dependency of PDD Kit's core");
});

test("lsc gen and the check both take lsc from pdd-kit's own install of the pin, never from PATH, and lsc runs with a launcher of its pinned entry and PATH's absolute folders alone: a decoy lsc first on PATH, even the pinned version's, is never run or read", async () => {
    const root = await realpath(temporary("pdd-kit-lsc-decoy-"));
    const before = { cwd: process.cwd(), path: process.env.PATH, tools: process.env.PDD_KIT_TOOLS_HOME, lemmascript: process.env.LEMMASCRIPT };
    try {
        /** A lemmascript package at the pin as npm installs it in `folder` from the pinned lockfile, whose lsc runs `script`, with ts-morph beside it. */
        const install = async (folder: string, script: string) => {
            const pkg = join(folder, "node_modules", "lemmascript");
            await mkdir(folder, { recursive: true });
            await writeFile(join(folder, "package-lock.json"), await readFile(lscLockFile));
            await mkdir(join(pkg, "tools", "dist"), { recursive: true });
            await writeFile(join(pkg, "package.json"), JSON.stringify({ name: "lemmascript", version: lscPin.version, bin: { lsc: "tools/dist/lsc.js" } }));
            await writeFile(join(pkg, "tools", "dist", "lsc.js"), `#!/usr/bin/env node\n${script}\n`, { mode: 0o755 });
            await mkdir(join(folder, "node_modules", "ts-morph"), { recursive: true });
            await writeFile(join(folder, "node_modules", "ts-morph", "index.js"), `module.exports = require(${JSON.stringify(createRequire(import.meta.url).resolve("ts-morph"))});\n`);
            return pkg;
        };
        // The pinned lsc where pdd-kit installs it.
        process.env.PDD_KIT_TOOLS_HOME = join(root, "tools");
        // It has no node_modules/.bin/lsc: what lsc starts by name must not fall through to the next lsc on PATH.
        await install(join(root, "tools", "lemmascript", lscPin.version), [
            'const nested = () => require("node:child_process").execFileSync("lsc", ["version"], { encoding: "utf8" }).trim();',
            `console.log(process.argv[2] === "path" ? JSON.stringify({ PATH: process.env.PATH, others: Object.keys(process.env).filter(name => name !== "PATH" && name.toUpperCase() === "PATH"), lemmascript: process.env.LEMMASCRIPT ?? null }) : process.argv[2] === "nested" ? nested() : ${JSON.stringify(lscPin.version)});`,
        ].join("\n"));
        // A global install of the same version, linked from an absolute folder first on PATH, as npm --global leaves it.
        const global = await install(join(root, "global"), `require("node:fs").writeFileSync(${JSON.stringify(join(root, "global-ran"))}, "");\nconsole.log("global");`);
        await mkdir(join(root, "global", "bin"));
        await symlink(join(global, "tools", "dist", "lsc.js"), join(root, "global", "bin", "lsc"));
        // A decoy lsc in a folder named "decoy" both where pdd-kit runs and in the project, each leaving a mark if run.
        const caller = join(root, "caller");
        const project = join(root, "project");
        for (const folder of [caller, project]) {
            await mkdir(join(folder, "decoy"), { recursive: true });
            await writeFile(join(folder, "decoy", "lsc"), `#!/bin/sh\ntouch ${JSON.stringify(join(folder, "ran"))}\necho decoy\n`, { mode: 0o755 });
        }
        const file = join(project, "unit.ts");
        await writeFile(file, "export function add(xs: number[]): number {\n  xs.push(1);\n  return 0;\n}\n");
        process.chdir(caller);
        const system = process.platform === "win32" ? [] : ["/usr/bin", "/bin"];
        process.env.PATH = ["decoy", "", join(root, "global", "bin"), dirname(process.execPath), ...system].join(delimiter);
        const version = await runLsc(["version"], project, AbortSignal.timeout(60_000));
        assert.equal(version.stdout.trim(), lscPin.version, version.why);
        // The lsc runs with PATH's absolute folders alone, so anything it starts by name is no decoy either. Elsewhere than
        // Windows, where a variable's name has one case, a Path beside PATH is another variable, which the sanitizing
        // mustn't take for PATH, and isn't handed on. Path comes first, so a lookup in any case would find it and leave PATH
        // as it was.
        if (process.platform !== "win32") {
            const searched = process.env.PATH;
            delete process.env.PATH;
            process.env.Path = "decoy";
            process.env.PATH = searched;
        }
        // LEMMASCRIPT, which would point claimcheck's lsc extract at a LemmaScript checkout's sources, isn't handed on.
        process.env.LEMMASCRIPT = join(root, "decoy-checkout");
        const path = JSON.parse((await runLsc(["path"], project, AbortSignal.timeout(60_000))).stdout) as { PATH: string; others: string[]; lemmascript: string | null };
        assert.equal(path.lemmascript, null);
        // A launcher of the pinned entry first, for this run alone, then PATH's absolute folders.
        const [launcher, ...rest] = path.PATH.split(delimiter);
        assert.match(basename(launcher!), /^pdd-kit-lsc-/);
        assert.deepEqual(rest, [join(root, "global", "bin"), dirname(process.execPath), ...system]);
        assert.equal(existsSync(launcher!), false, "the launcher is gone once lsc has run");
        // What lsc starts by name, as claimcheck starts lsc extract, is the pinned lsc, though its package has no
        // node_modules/.bin/lsc and the global one is next on PATH. Windows starts no sh launcher by name, so there
        // claimcheck, the lsc command that starts lsc by name, doesn't run.
        if (process.platform !== "win32") {
            const nested = await runLsc(["nested"], project, AbortSignal.timeout(60_000));
            assert.equal(nested.stdout.trim(), lscPin.version, nested.why);
        } else {
            const claims = await runLsc(["claimcheck", file, "--claims-only"], project, AbortSignal.timeout(60_000));
            assert.deepEqual([claims.ok, claims.why], [false, "on Windows, claimcheck's own lsc extract can't be bound to the pinned lsc, so pdd-kit doesn't run it"]);
        }
        if (process.platform !== "win32") assert.deepEqual(path.others, []);
        assert.match(changeProblems(file, new Map([[file, undefined]]), new Set()).map(problem => problem.detail).join("\n"), /^`add` changes xs, a parameter/);
        for (const mark of [join(caller, "ran"), join(project, "ran"), join(root, "global-ran")]) assert.equal(existsSync(mark), false, `${mark}: that lsc never ran`);
    } finally {
        process.chdir(before.cwd);
        process.env.PATH = before.path;
        delete process.env.Path;
        if (before.lemmascript === undefined) delete process.env.LEMMASCRIPT;
        else process.env.LEMMASCRIPT = before.lemmascript;
        if (before.tools === undefined) delete process.env.PDD_KIT_TOOLS_HOME;
        else process.env.PDD_KIT_TOOLS_HOME = before.tools;
        await rm(root, { recursive: true, force: true });
    }
});

test("lsc's launcher goes in the temporary folder made absolute, and a temporary folder PATH's separator would split stops the run", { skip: process.platform === "win32" ? "it sets TMPDIR, which Node.js reads for the temporary folder only outside Windows, and names a folder with the POSIX PATH separator" : false }, async () => {
    const made = temporary("pdd-kit-lsc-launcher-");
    const root = await realpath(made);
    // TMPDIR as support/hermetic.ts set it: the folder temporary() makes its folders in.
    const before = { cwd: process.cwd(), tools: process.env.PDD_KIT_TOOLS_HOME, tmp: dirname(made) };
    try {
        await fakeLscPackage(join(root, "tools"), 'console.log(process.env.PATH.split(":")[0]);');
        process.env.PDD_KIT_TOOLS_HOME = join(root, "tools");
        process.chdir(root);
        await mkdir(join(root, "relative-tmp"));
        process.env.TMPDIR = "relative-tmp";
        const launcher = await runLsc(["path"], root, AbortSignal.timeout(60_000));
        assert.equal(dirname(launcher.stdout.trim()), join(root, "relative-tmp"), launcher.why);
        await mkdir(join(root, "a:b"));
        process.env.TMPDIR = join(root, "a:b");
        const split = await runLsc(["version"], root, AbortSignal.timeout(60_000));
        assert.deepEqual([split.ok, split.why], [false, `could not start: the temporary folder ${join(root, "a:b")} holds PATH's separator, so no launcher of the pinned lsc can go on PATH`]);
    } finally {
        process.chdir(before.cwd);
        for (const [name, value] of [["PDD_KIT_TOOLS_HOME", before.tools], ["TMPDIR", before.tmp]] as const) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
        await rm(root, { recursive: true, force: true });
    }
});

test("this checkout's ts-morph devDependency is exactly the version the pinned lsc carries", () => {
    const manifest = JSON.parse(readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8")) as { devDependencies: Record<string, string> };
    assert.equal(manifest.devDependencies["ts-morph"], lscTsMorph, "an exact pin, the pinned lsc's");
    const installed = createRequire(import.meta.url)("ts-morph/package.json") as { version: string };
    assert.equal(installed.version, lscTsMorph);
    let pinned: string | undefined;
    try {
        const { morph } = lscPackage(lscPin.version, join(pinnedTools, "lemmascript", lscPin.version));
        pinned = (JSON.parse(readFileSync(join(morph, "..", "..", "package.json"), "utf8")) as { version: string }).version;
    } catch {
        pinned = undefined;
    }
    if (pinned !== undefined) assert.equal(pinned, lscTsMorph, `the pinned lsc ${lscPin.version} in ${pinnedTools} carries ts-morph ${pinned}`);
});

test("supports() refuses a unit that changes what a parameter holds, naming the line, and the report prints it", { skip: process.platform === "win32" ? "the fake lsc and lake are shell scripts" : needsNativeAddon }, async () => {
    const report = { functions: [{ name: "add", line: 2, params: [{ name: "xs", tsType: "number[]" }], returnType: "number", requires: [], ensures: ["\\result === 0"], contract: [] }], externs: [] };
    const cwd = await lemmascriptProject({
        files: { "src/add.ts": ["//@ ensures \\result === 0", "export function add(xs: number[]): number {", "  xs.push(1);", "  return 0;", "}", ""].join("\n") },
        units: { "src/clamp.ts": { report: clampReport, gen: { "src/clamp.def.lean": clampDefinition } }, "src/add.ts": { report, gen: { "src/add.def.lean": "x\n" } } },
    });
    const restore = await fakeTools();
    try {
        await inProject(cwd, async () => {
            const unit: Unit = { name: "add", language: "typescript", source: "src/add.ts::add", files: ["src/add.ts"] };
            const support = await lemmascript.supports(unit, AbortSignal.timeout(300_000));
            assert.ok(!support.ok);
            assert.match(support.reasons.join("\n"), /^src\/add\.ts line 3: `add` changes xs, a parameter, with `xs\.push\(1\)`\. lsc's Lean changes a copy/m);
            const out: string[] = [];
            await runTool("lemmascript", "report", ["src/add.ts"], { out: text => out.push(text), err: text => out.push(text) }, AbortSignal.timeout(300_000));
            assert.match(out.join(""), /^MUTATION src\/add\.ts:3: `add` changes xs, a parameter/m);
        });
    } finally {
        restore();
    }
});
