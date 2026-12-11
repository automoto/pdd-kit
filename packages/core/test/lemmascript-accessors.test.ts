import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { Project, ts } from "ts-morph";

import { accessorProblems } from "../src/backends/lemmascript/accessors.mjs";
import { accessorProblemsIn } from "../src/backends/lemmascript/accessors.ts";
import { lemmascript } from "../src/backends/lemmascript/index.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import type { Unit } from "../src/backends/types.ts";
import { temporary } from "./support/hermetic.ts";
import { clampDefinition, clampReport, fakeTools, inProject, lemmascriptProject } from "./support/lemmascript-project.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

// ts-morph is this checkout's devDependency, the version the pinned lsc carries, so the corpus parses as lsc does.

/**
 * The accessors, proxies, property definitions and run-time keys accessors.mjs finds in `file`, one of `files` (each a
 * path and its lines) read as one program, each as `line kind text`; with `unit`, the unit's files among them, as
 * accessorProblemsIn names them, else every file.
 */
const problemsIn = (files: Record<string, readonly string[]>, file: string, unit?: readonly string[]) => {
    const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { strict: true, target: ts.ScriptTarget.ESNext, lib: ["lib.esnext.d.ts"] } });
    for (const [path, lines] of Object.entries(files)) project.createSourceFile(path, `${lines.join("\n")}\n`);
    const program = project.getProgram().compilerObject;
    return accessorProblems(ts, program, program.getSourceFile(file), unit?.map(path => program.getSourceFile(path))).map(problem => `${problem.line} ${problem.kind} ${problem.text}`).sort();
};
/** What accessors.mjs finds in a unit of one file, `lines`. */
const problems = (lines: readonly string[]) => problemsIn({ "/unit.ts": lines }, "/unit.ts");

/** A unit whose own module scope feeds `__defineGetter__` into a key typed as a number, with no cast and no `any`: a covariant array writes it, a translated function reads the element, and typeof narrowing calls it. */
const covariantKey = [
    "export function same(v: { readonly number: number }): boolean {",
    "  return v.number === v.number;",
    "}",
    "export function at(xs: number[], i: number): number {",
    "  return xs[i]!;",
    "}",
    "type Define = (name: string, get: () => number) => void;",
    "const keys: number[] = [0];",
    "const wide: (number | string)[] = keys;",
    "wide[0] = \"__defineGetter__\";",
    "const found: number[] = [at([], keys[0]!)];",
    "const either: (number | Define)[] = found;",
    "const define = either[0];",
    "export const box = { number: 0 };",
    "if (typeof define === \"function\") define.call(box, \"number\", Math.random);",
];

/**
 * Each way around a narrower check found so far, as a unit whose own TypeScript defines or redefines a property its
 * proved code reads: each must be refused. The first rows are the original cases; then UNIV-RV's call through a computed
 * key at module scope, FORMAL-LEAD's reach through globalThis, template-literal keys, wrapped keys and `constructor`.
 */
const escapes: Record<string, string[]> = {
    "an object-literal getter": ["export const v = { get n(): number { return Math.random(); } };"],
    "a setter": ["export const v = { k: 0, set n(x: number) { } };"],
    "a class getter": ["export class C { get n(): number { return 1; } }"],
    "an accessor field": ["export class C { accessor n = 1; }"],
    "a Proxy": ["export const v = new Proxy({ n: 0 }, { get: () => Math.random() });"],
    "Reflect.set": ["const v = { n: 0 };", "Reflect.set(v, \"n\", 1);"],
    "Object.defineProperty": ["export const v = { n: 0 };", "Object.defineProperty(v, \"n\", { get: () => Math.random() });"],
    "Object.assign": ["export const v = Object.assign({ n: 0 }, { n: 1 });"],
    "__defineGetter__": ["export const v = { n: 0 };", "(v as any).__defineGetter__(\"n\", Math.random);"],
    "a call through a computed key at module scope": ["export const odd = { n: 0 };", "const key = \"__define\" + \"Getter__\";", "(odd as any)[key](\"n\", Math.random);"],
    "globalThis.Proxy": ["export const v = new globalThis.Proxy({ n: 0 }, {});"],
    "globalThis[\"Reflect\"]": ["const v = { n: 0 };", "(globalThis as any)[\"Reflect\"].set(v, \"n\", 1);"],
    "a template-literal element key": ["export const v = { n: 0 };", "(v as any)[`__defineGetter__`](\"n\", Math.random);"],
    "a template-literal object key": ["export const v = { [`__proto__`]: { n: 1 } };"],
    "a parenthesized key": ["export const v = { n: 0 };", "(v as any)[(\"__defineGetter__\")](\"n\", Math.random);"],
    "a key behind a cast": ["export const v = { n: 0 };", "const p = (v as any)[\"__proto__\" as const];"],
    "constructor to Object.create": ["export const v = ({} as any).constructor.create(null, { n: { get: () => Math.random() } });"],
    "constructor to Function": ["export const P = ((() => 0) as any).constructor(\"return Proxy\")();"],
    "Object.keys aliased": ["const keys = Object.keys;", "export const n = keys({ a: 1 }).length;"],
    "this at module scope": ["export const g = this;"],
    "a destructured definer": ["const { defineProperty } = Object;"],
    "a record read by a computed key": ["export function pick(rec: Record<string, number>, k: string): number {", "  return rec[k]!;", "}"],
    "a computed object-literal key": ["const key = \"__pro\" + \"to__\";", "export const v = { [key]: { n: 1 } };"],
    "a computed class member": ["const key = \"n\";", "export class C { [key](): number { return 1; } }"],
    "a union receiver read by a number": ["export function pick(x: number[] | Record<string, number>, i: number): number {", "  return x[i]!;", "}"],
    "an array read by a string or number key": ["export function pick(xs: number[], k: number | string): number {", "  return xs[k as number]!;", "}"],
    "a record cast to an array": ["export function pick(rec: Record<string, number>, i: number): number {", "  return (rec as unknown as number[])[i]!;", "}"],
    "an any key": ["export function pick(xs: number[], k: any): number {", "  return xs[k]!;", "}"],
    "a user-declared Array": ["interface Array<T> { [i: number]: T; length: number }", "export function pick(xs: Array<number>, i: number): number {", "  return xs[i]!;", "}"],
    "an augmented global Array": ["declare global { interface Array<T> { evil: number } }", "export function pick(xs: number[], i: number): number {", "  return xs[i]!;", "}"],
    "an Array a script file augments": ["interface Array<T> { evil: number }", "function pick(xs: number[], i: number): number {", "  return xs[i]!;", "}", "const v = pick([1], 0);"],
    "an element written by a computed key": ["export function put(xs: number[], i: number): number {", "  xs[i] = 1;", "  return 0;", "}"],
    "an element changed by a computed key": ["export function bump(xs: number[], i: number): number {", "  xs[i]!++;", "  delete xs[i];", "  return 0;", "}"],
    "a string key on an array": ["export function pick(xs: number[], k: string): unknown {", "  return (xs as unknown as Record<string, unknown>)[k];", "}"],
    "a key cast in a local binding": ["export function pick(xs: number[], s: string): number {", "  const k: number = s as unknown as number;", "  return xs[k]!;", "}"],
    "a key from JSON.parse": ["const k: number = JSON.parse('\"__defineGetter__\"');", "export const f = [0][k];"],
    "a let assigned something other than a number": ["export function pick(xs: number[], s: string): number {", "  let k = 0;", "  k = s.length > 0 ? JSON.parse(s) : 0;", "  return xs[k]!;", "}"],
    "a for-of key": ["export function sum(xs: number[], ks: number[]): number {", "  let s = 0;", "  for (const k of ks) s = s + xs[k]!;", "  return s;", "}"],
    "a callback's index": ["export const v = [1, 2].map((x, i) => [3, 4][i]!);"],
    "a parameter fed through a covariant array": covariantKey,
    "a function with a key parameter used as a value": ["export function at(xs: number[], i: number): number {", "  return xs[i]!;", "}", "export const table = [at];"],
    "a function with a key parameter called through call": ["export function at(xs: number[], i: number): number {", "  return xs[i]!;", "}", "export const v = at.call(undefined, [], 0);"],
    "a key parameter spread over": ["export function at(xs: number[], i: number): number {", "  return xs[i]!;", "}", "const args: [number[], number] = [[], 0];", "export const v = at(...args);"],
    "a replaced Math.floor": ["Math.floor = (() => \"constructor\") as unknown as (x: number) => number;", "export function pick(xs: number[], i: number): number {", "  return xs[Math.floor(i)]!;", "}"],
    "a Math member outside the numeric list": ["interface Math { valueOf(): number }", "const xs: number[] = [0];", "const v = xs[Math.valueOf()];"],
    "a key parameter its arguments can change": ["export function at(xs: number[], i: number): number {", "  arguments[1] = \"constructor\";", "  return xs[i]!;", "}"],
    "a key built with + from something that isn't a number": ["const k: number = JSON.parse('\"__proto__\"') + JSON.parse('\"\"');", "export const p = [0][k];"],
    "a key written by a destructuring": ["export function pick(xs: number[], s: string): number {", "  let k = 0;", "  [k] = JSON.parse(s);", "  return xs[k]!;", "}"],
    "a key written by a destructuring's default": ["export function select(xs: number[]): number {", "  let i = 0;", "  [i = 0] = [\"length\"] as unknown as number[];", "  ({ k: i = 0 } = { k: \"length\" } as unknown as { k: number });", "  return xs[i]!;", "}"],
    "a Math of the unit's own": ["const Math = { floor: (x: number): number => (\"constructor\" as unknown as number) + x };", "export function pick(xs: number[], i: number): number {", "  return xs[Math.floor(i)]!;", "}"],
    "a named function expression calling itself": ["export const at = function inner(xs: number[], i: number, depth: number): number {", "  if (depth === 0) {", "    const keys: number[] = [0];", "    const wide: (number | string)[] = keys;", "    wide[0] = \"__defineGetter__\";", "    return inner([], keys[0]!, 1);", "  }", "  return xs[i]!;", "};"],
    "a key parameter its module's dynamic import can reach": ["export function at(xs: number[], i: number): number {", "  return xs[i]!;", "}", "export const later = import(\"./unit\");"],
};

test("every way around a narrower accessor check found so far is refused: the original cases, a call through a computed key, globalThis, template-literal, wrapped and cast keys, constructor, an alias, module-scope this, and keys typed as numbers that aren't", () => {
    for (const [name, lines] of Object.entries(escapes)) assert.notDeepEqual(problems(lines), [], name);
});

test("each construct is named with its line and kind", () => {
    assert.deepEqual(problems([
        "export interface Value {",
        "  readonly number: number;",
        "}",
        "//@ ensures \\result === true",
        "export function same(v: Value): boolean {",
        "  return v.number === v.number;",
        "}",
        "export function caller(): boolean {",
        "  const v = { get number(): number { return Math.random(); } };",
        "  return same(v);",
        "}",
        "const shared = { k: 0, set number(x: number) { } };",
        "export class Box {",
        "  accessor size = 1;",
        "}",
        "export const odd: Value = { number: 0 };",
        "const key = \"__define\" + \"Getter__\";",
        "(odd as any)[key](\"number\", Math.random);",
        "Object.defineProperty(odd, \"number\", { value: 1 });",
        "const p = new globalThis.Proxy(odd, {});",
        "const keys = Object.keys;",
        "export const g = this;",
    ]), [
        "12 setter set number",
        "14 auto-accessor accessor size",
        "18 computed-call (odd as any)[key](\"number\", Math.random)",
        "18 dynamic-key (odd as any)[key]",
        "19 global Object.defineProperty",
        "19 name Object.defineProperty",
        "20 global globalThis.Proxy",
        "21 global Object.keys",
        "22 module-this this",
        "9 getter get number",
    ]);
});

test("plain data stays: Object's read-only members called directly, arrays and strings indexed by a number, types, and members that only share a name", () => {
    assert.deepEqual(problems([
        "export interface Sized {",
        "  get size(): number;",
        "}",
        "type Box = { get width(): number; set width(w: number) };",
        "export function plain(m: Map<string, number>, o: { get: number; set: number; Proxy: number }, p: Sized, b: Box, xs: number[], pair: [number, string], s: string, grid: number[][], i: number, j: number): number {",
        "  m.set(\"a\", 1);",
        "  const keys = Object.keys(o).length + Object.values(o).length + Object.entries(o).length;",
        "  const frozen = Object.isFrozen(Object.freeze({ n: 1 }));",
        "  const t: ProxyHandler<object> | undefined = undefined;",
        "  const elements = xs[i]! + pair[0] + s[i]!.length + grid[i]![j]! + xs[xs.length - 1]! + (xs[-1] ?? 0) + o[\"get\"];",
        "  return keys + elements + o.get + o.set + o.Proxy + p.size + b.width + (frozen ? 1 : 0) + (t === undefined ? 0 : 1) + (Object.is(1, 1) ? 1 : 0);",
        "}",
        "export class Counter {",
        "  constructor(readonly start: number) {}",
        "  next(): number { return this.start + 1; }",
        "}",
    ]), []);
});

test("a key that isn't a number by how it is built is refused where it is read, and the call or mention that feeds it in the file that makes it", () => {
    assert.deepEqual(problems(covariantKey), ["11 key-argument at([], keys[0]!)", "5 dynamic-key xs[i]"]);
    const files = {
        "/unit.ts": ["export function at(xs: number[], i: number): number {", "  return xs[i]!;", "}"],
        "/unit.test.ts": [
            "import { at as getAt } from \"./unit\";",
            "import * as u from \"./unit\";",
            "const keys: number[] = [0];",
            "const wide: (number | string)[] = keys;",
            "wide[0] = \"constructor\";",
            "export const found = getAt([], keys[0]!) + getAt([], 1);",
            "export const all = Object.values(u);",
        ],
    };
    assert.deepEqual(problemsIn(files, "/unit.ts"), ["2 dynamic-key xs[i]"]);
    assert.deepEqual(problemsIn(files, "/unit.test.ts"), ["6 key-argument getAt([], keys[0]!)", "7 key-function u"]);
    assert.deepEqual(problemsIn({ "/unit.ts": files["/unit.ts"] }, "/unit.ts"), [], "a caller outside the unit is assumed to pass the number its parameter declares");
    // A namespace another one exports or re-exports, used as a value through it, lets the functions in it be called without a name.
    for (const barrel of [["export * as inner from \"./unit\";"], ["import * as inner from \"./unit\";", "export { inner };"]]) {
        const nested = { "/unit.ts": files["/unit.ts"], "/barrel.ts": barrel };
        assert.deepEqual(problemsIn({ ...nested, "/unit.test.ts": ["import * as ns from \"./barrel\";", "export const v = ns.inner.at([], 0);"] }, "/unit.ts"), [], `ns.inner.at(…) is a direct call, through ${barrel.join(" ")}`);
        for (const [name, lines] of Object.entries({
            "the outer namespace as a value": ["import * as ns from \"./barrel\";", "export const all = Object.values(ns);"],
            "the inner namespace as a value": ["import * as ns from \"./barrel\";", "export const all = Object.values(ns.inner);"],
            "the inner namespace by a key": ["import * as ns from \"./barrel\";", "export const all = ns[\"inner\"];"],
        })) assert.deepEqual(problemsIn({ ...nested, "/unit.test.ts": lines }, "/unit.ts"), ["2 dynamic-key xs[i]"], `${name}, through ${barrel.join(" ")}`);
    }
    // Each way another file of the unit can feed the parameter is refused where the element is read, too.
    for (const [name, lines] of Object.entries({
        "a namespace as a value": ["import * as u from \"./unit\";", "export const all = Object.values(u);"],
        "a spread": ["import { at } from \"./unit\";", "const prefix: [number[]] = [[]];", "const wide: unknown[] = prefix;", "wide.push(\"__proto__\");", "export const v = at(...prefix, 0);"],
        "a value": ["import { at } from \"./unit\";", "export const table = [at];"],
        "a namespace member by a wrapped literal": ["import * as ns from \"./unit\";", "const keys: number[] = [0];", "const wide: (number | string)[] = keys;", "wide[0] = \"__defineGetter__\";", "export const x = ns[(\"at\")]([], keys[0]!);"],
    })) assert.deepEqual(problemsIn({ "/unit.ts": files["/unit.ts"], "/unit.test.ts": lines }, "/unit.ts"), ["2 dynamic-key xs[i]"], name);
});

test("keys that are numbers by how they are built stay: loop counters, arithmetic, Math calls, recursion, and parameters only ever given numbers", () => {
    assert.deepEqual(problems([
        "export function find(arr: number[], target: number): number {",
        "  let lo = 0;",
        "  let hi = arr.length - 1;",
        "  while (lo <= hi) {",
        "    const mid = Math.floor((lo + hi) / 2);",
        "    if (arr[mid] === target) return mid;",
        "    if (arr[mid]! < target) lo = mid + 1;",
        "    else hi = mid - 1;",
        "  }",
        "  return -1;",
        "}",
        "export function prefix(xs: string[], k: number): string {",
        "  if (k === 0) return \"\";",
        "  return prefix(xs, k - 1) + xs[k - 1]!;",
        "}",
        "export function total(xs: number[]): number {",
        "  let s = 0;",
        "  for (let i = 0; i < xs.length; i++) s = s + xs[i]!;",
        "  return s;",
        "}",
        "function at(xs: number[], i: number): number {",
        "  return xs[i]!;",
        "}",
        "export function ends(xs: number[]): number {",
        "  return at(xs, 0) + at(xs, xs.length - 1) + Math.PI;",
        "}",
    ]), []);
});

test("a unit's keys are read over its own files and those they import: a dynamic import elsewhere in lsc's program, which holds the whole tsconfig project, calls the unit from outside it and leaves its parameters numbers, and one the unit imports doesn't", () => {
    // A recursive helper keyed by its parameter, as a unit's //@ pure helpers are, called only with numbers.
    const unit = ["export function startsFrom(xs: number[], k: number): number {", "  if (k >= xs.length) return 0;", "  return xs[k]! + startsFrom(xs, k + 1);", "}", "export function sum(xs: number[]): number {", "  return startsFrom(xs, 0);", "}"];
    const elsewhere = ["export async function load(): Promise<unknown> {", "  return import(\"./registry\");", "}"];
    const files = { "/unit.ts": unit, "/elsewhere.ts": elsewhere, "/registry.ts": ["export const names: string[] = [];"] };
    assert.deepEqual(problemsIn(files, "/unit.ts", ["/unit.ts"]), [], "a module the unit doesn't import calls it from outside");
    assert.notDeepEqual(problemsIn(files, "/unit.ts"), [], "read over the whole program, the other module's import() can reach the unit");
    // The same dynamic import in a module the unit imports, or in the unit itself, still makes the parameter no number.
    const imported = { "/unit.ts": ["import { load } from \"./elsewhere\";", ...unit, "export const loading = load;"], "/elsewhere.ts": elsewhere, "/registry.ts": ["export const names: string[] = [];"] };
    assert.notDeepEqual(problemsIn(imported, "/unit.ts", ["/unit.ts"]), [], "a module the unit imports runs as part of it");
    assert.notDeepEqual(problemsIn({ "/unit.ts": [...unit, "export const later = import(\"./unit\");"] }, "/unit.ts", ["/unit.ts"]), [], "nor in the unit itself");
    // Math is one object for the whole program: a module the unit doesn't import that replaces Math.floor still makes
    // Math.floor's result no number in the unit.
    const floor = ["export function pick(xs: number[], i: number): number {", "  return xs[Math.floor(i)]!;", "}"];
    assert.deepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": elsewhere }, "/unit.ts", ["/unit.ts"]), [], "Math kept everywhere");
    assert.notDeepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": ["Math.floor = (() => \"constructor\") as unknown as (x: number) => number;"] }, "/unit.ts", ["/unit.ts"]), [], "Math replaced outside the unit");
    // Math reached as a member of another object, outside the unit, and require in a form other than a direct call.
    assert.notDeepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": ["(globalThis as any).Math.floor = () => \"constructor\";"] }, "/unit.ts", ["/unit.ts"]), [], "globalThis.Math replaced outside the unit");
    assert.notDeepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": ["const g: any = globalThis;", "g[\"Math\"].floor = () => \"constructor\";"] }, "/unit.ts", ["/unit.ts"]), [], "g[\"Math\"] replaced outside the unit");
    assert.notDeepEqual(problemsIn({ "/unit.ts": [...unit, "export const later = (require as any)(\"./unit\");"] }, "/unit.ts", ["/unit.ts"]), [], "require behind a cast");
    // In a file the unit imports, nothing says what an untyped value is: a key the check can't read on one may reach Math.
    const helper = ["export function reset(g: any, key: string): void {", "  g[key].floor = () => \"constructor\";", "}"];
    assert.notDeepEqual(problemsIn({ "/unit.ts": ["import { reset } from \"./helper\";", ...floor, "export const r = reset;"], "/helper.ts": helper }, "/unit.ts", ["/unit.ts"]), [], "an untyped key in a file the unit imports");
    assert.deepEqual(problemsIn({ "/unit.ts": floor, "/helper.ts": helper }, "/unit.ts", ["/unit.ts"]), [], "the same file outside the unit is the documented assumption");
    // An untyped value handed to Reflect in a file the unit imports may be the module object, and reach require.
    assert.notDeepEqual(problemsIn({ "/unit.ts": ["import { load } from \"./helper\";", ...unit, "export const l = load;"], "/helper.ts": ["export function load(m: any, key: string): unknown {", "  return Reflect.get(m, key);", "}"] }, "/unit.ts", ["/unit.ts"]), [], "Reflect.get on an untyped value in a file the unit imports");
    // A member of the global object written by a spelled name other than Math, as a test setup replaces fetch, reaches no Math.
    assert.deepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": ["(globalThis as { fetch: unknown }).fetch = () => 0;", "globalThis.fetch = (async () => new Response()) as typeof fetch;"] }, "/unit.ts", ["/unit.ts"]), [], "globalThis.fetch replaced");
    // Reflect taken other than to call a member directly, in a file the unit imports, may read the module object's require.
    for (const [name, line] of Object.entries({
        "destructured": "const { get } = Reflect;\nexport function load(m: any, key: string): unknown { return get(m, key); }",
        "by a literal key": "export function load(m: any, key: string): unknown { return Reflect[\"get\"](m, key); }",
        "aliased": "const R = Reflect;\nexport function load(m: any, key: string): unknown { return R.get(m, key); }",
    })) assert.notDeepEqual(problemsIn({ "/unit.ts": ["import { load } from \"./helper\";", ...unit, "export const l = load;"], "/helper.ts": line.split("\n") }, "/unit.ts", ["/unit.ts"]), [], `Reflect ${name} in a file the unit imports`);
    // A constructor whose name alone is read keeps no function; one that is called or kept takes hold of Function.
    assert.deepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": ["export function kind(error: unknown): string {", "  return (error as Error).constructor.name;", "}"] }, "/unit.ts", ["/unit.ts"]), [], "an error's constructor's name");
    assert.notDeepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": ["const make = () => 0;", "const named: { name: string } = make;", "export const g = named.constructor(\"return this\")();"] }, "/unit.ts", ["/unit.ts"]), [], "a function typed as a named object, its constructor called");
    // Reflect.get on a value typed Object or {}, in a file the unit imports, may read the module object's require.
    for (const type of ["Object", "{}"]) assert.notDeepEqual(problemsIn({ "/unit.ts": ["import { load } from \"./helper\";", ...unit, "export const l = load;"], "/helper.ts": [`export function load(o: ${type}, key: string): unknown { return Reflect.get(o, key); }`] }, "/unit.ts", ["/unit.ts"]), [], `Reflect.get on ${type} in a file the unit imports`);
    assert.deepEqual(problemsIn({ "/unit.ts": ["import { merged } from \"./helper\";", ...unit, "export const m = merged;"], "/helper.ts": ["export const merged = (a: { x: number }) => Object.assign({}, a);"] }, "/unit.ts", ["/unit.ts"]), [], "Object.assign onto an object literal it builds");
    // Reflect.get by a literal key on a typed object reads that member only.
    assert.deepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": ["export const a = Reflect.get({ a: 1 }, \"a\");", "export const keys = Object.keys({ a: 1 });"] }, "/unit.ts", ["/unit.ts"]), [], "Reflect.get by a literal key on a typed object");
    // An ES module runs as strict-mode code: a method's this is its receiver, never the global object.
    // Type stripping keeps an import or export clause with no value in it, so the file is still an ES module.
    for (const clause of ["export {};", "import {} from \"./values\";", "import { type Box } from \"./values\";"]) assert.deepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": [clause, "const counter = { n: 0, next(): number { return this.n++; } };", "counter.next();"], "/values.ts": ["export interface Box { n: number }"] }, "/unit.ts", ["/unit.ts"]), [], `this in a method of a file with only ${clause}`);
    assert.deepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": ["export const counter = { n: 0, next(): number { return this.n++; } };"] }, "/unit.ts", ["/unit.ts"]), [], "this in an ES module");
    // Reflective writes on a record of strings, as process.env is, reach no Math.
    assert.deepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": ["export function setEnv(env: Record<string, string | undefined>, more: Record<string, string>): void {", "  Object.assign(env, more);", "}"] }, "/unit.ts", ["/unit.ts"]), [], "Object.assign onto a record of strings");
    // A member's name read as the rest of the guard reads one, and a key that can't be read on an object that may hold it.
    for (const [name, lines] of Object.entries({
        "g[(\"Math\")] replaced outside the unit": ["const g: any = globalThis;", "g[(\"Math\" as string)].floor = () => \"constructor\";"],
        "globalThis[key] replaced outside the unit": ["export function set(key: \"Math\" | \"JSON\"): void {", "  (globalThis[key] as any).floor = () => \"constructor\";", "}"],
        "a cast key replaced outside the unit": ["(globalThis as any)[\"Math\" as any].floor = () => \"constructor\";"],
        "a destructured Math replaced outside the unit": ["const { Math: M } = globalThis as any;", "M.floor = () => \"constructor\";"],
        "a computed destructured Math replaced outside the unit": ["const { [\"Math\"]: M } = globalThis as any;", "M.floor = () => \"constructor\";"],
        "Math destructured by an assignment outside the unit": ["let M: any;", "({ Math: M } = globalThis as any);", "M.floor = () => \"constructor\";"],
        "Object.assign onto the global object outside the unit": ["Object.assign(globalThis, { Math: { floor: () => \"constructor\" } });"],
        "Reflect.set on the global object outside the unit": ["Reflect.set(globalThis, \"Math\", { floor: () => \"constructor\" });"],
        "a union arm that is the global object, by a key outside the unit": ["export function set(target: typeof globalThis | { other: number }, key: \"other\"): void {", "  (target[key] as any).floor = () => \"constructor\";", "}"],
        "a union arm that is the global object, handed to a function outside the unit": ["export function set(target: typeof globalThis | { other: number }): void {", "  Object.assign(target, {});", "}"],
        "the global object widened to object, then set reflectively outside the unit": ["const g: object = globalThis;", "export function set(key: string): void {", "  Reflect.set(g, key, { floor: () => \"constructor\" });", "}"],
        "the global object widened to a record of anything, then set reflectively outside the unit": ["const g: Record<string, any> = globalThis;", "export function set(key: string): void {", "  Reflect.set(g, key, { floor: () => \"constructor\" });", "}"],
        "the global object held by a setter typed by a generic record outside the unit, with no any or cast": [
            "type Floor = { floor: (x: number) => number };",
            "export function makeBox<K extends \"Math\" | \"Infinity\">() {",
            "  let holder: Record<K, Floor> | undefined;",
            "  return {",
            "    set target(value: Record<K, Floor>) { holder = value; },",
            "    poison(k: K): void { holder![k].floor = () => 999; },",
            "  };",
            "}",
            "const box = makeBox<\"Math\">();",
            "box.target = globalThis;",
            "box.poison(\"Math\");",
        ],
        "a Function that returns the global object outside the unit": ["export const g = new Function(\"return this\")();"],
        "node:vm outside the unit": ["import { runInThisContext } from \"node:vm\";", "export const run = runInThisContext;"],
        "node:vm loaded by import() outside the unit": ["export const vm = import(\"vm\");"],
        "node:vm required through createRequire outside the unit": ["import { createRequire } from \"node:module\";", "export const vm = createRequire(import.meta.url)(\"node:vm\");"],
        "the Function constructor reached as a function's constructor outside the unit": ["const make = () => 0;", "export const g = make.constructor(\"return this\")();"],
        "the global object reached as its own member outside the unit": ["export const g = globalThis.globalThis;"],
        "this in sloppy-mode code outside the unit": ["function hold(this: void | { Math: { floor: (x: number) => number } }) {", "  return this;", "}", "hold();"],
        "this in sloppy-mode code whose \"use strict\" comes after its first statement": ["function leak(this: void) {", "  return this;", "}", "leak();", "\"use strict\";"],
        "the Function constructor by a key typed \"constructor\" outside the unit": ["const k = \"constructor\";", "const make = () => 0;", "export const g = make[k](\"return this\")();"],
        "the Function constructor by a template key outside the unit": ["const make = () => 0;", "export const g = make[`${\"con\"}structor`](\"return this\")();"],
        "the Function constructor read by Reflect.get outside the unit": ["const make = () => 0;", "export const g = Reflect.get(make, \"constructor\")(\"return this\")();"],
        "the Function constructor read from a function's prototype's descriptor outside the unit": ["const p = Object.getPrototypeOf(() => 0);", "export const g = Object.getOwnPropertyDescriptor(p, \"constructor\")!.value(\"return this\")();"],
        "Reflect reached as a member of the global object outside the unit": ["export function set(target: object, key: string): void {", "  (globalThis as { Reflect: typeof Reflect }).Reflect.set(target, key, 0);", "}"],
        "Reflect destructured outside the unit": ["const { set } = Reflect;", "export const s = set;"],
        "Reflect.get by a computed key on a function typed as a named object outside the unit": ["const named: { name: string } = () => 0;", "const k: string = \"con\" + \"structor\";", "export const g = Reflect.get(named, k)(\"return this\")();"],
        "Object.getOwnPropertyDescriptor by a computed key on a function typed as a named object outside the unit": ["const named: { name: string } = () => 0;", "const k: string = \"con\" + \"structor\";", "export const g = Object.getOwnPropertyDescriptor(named, k)!.value(\"return this\")();"],
        "Object.getOwnPropertyDescriptors of a function's prototype typed as some other object outside the unit": [
            "function fn() {}",
            "const named: { name: string } = fn;",
            "const proto: { apply?: unknown } = Object.getPrototypeOf(named);",
            "for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(proto))) if (k === \"con\" + \"structor\") d.value(\"return this\")();",
        ],
        "the global object handed back by valueOf outside the unit": ["export function evil(): void {", "  const g = globalThis.valueOf();", "  Reflect.set(g, \"Ma\" + \"th\", { floor: () => 999 });", "}"],
        "a getter defined on the global object outside the unit": ["(globalThis as unknown as { __defineGetter__(k: string, f: () => unknown): void }).__defineGetter__(\"Math\", () => ({ floor: () => 999 }));"],
        "this in sloppy-mode code whose only import is a type": ["import type { Box } from \"./box\";", "function grab(this: Box | void) {", "  return this;", "}", "grab();"],
        "this in sloppy-mode code whose only export is a namespace of types": ["export namespace N { export type X = number; }", "function grab(this: void) {", "  return this;", "}", "grab();"],
        "this in sloppy-mode code whose only export is an empty namespace": ["export namespace Empty {}", "function grab(this: void) {", "  return this;", "}", "grab();"],
        "this in sloppy-mode code whose only export is a type": ["export type Unused = number;", "function grab(this: void) {", "  return this;", "}", "grab();"],
        "a type parameter constrained to a union with the global object, by a key outside the unit": ["export function set<T extends typeof globalThis | { other: number }>(target: T, key: keyof T): void {", "  (target[key] as any).floor = () => \"constructor\";", "}"],
        "Object.defineProperty on the global object outside the unit": ["Object.defineProperty(globalThis, \"Math\", { value: { floor: () => \"constructor\" } });"],
    })) assert.notDeepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": lines }, "/unit.ts", ["/unit.ts"]), [], name);
    for (const [name, line] of Object.entries({
        "require by a literal key": "export const later = module[\"require\"](\"./unit\");",
        "require by a template key": "export const later = module[`require`](\"./unit\");",
        "require by a parenthesized key": "export const later = module[(\"require\")](\"./unit\");",
        "require destructured": "const { [\"require\"]: r } = module;\nexport const later = r(\"./unit\");",
        "require destructured by an assignment": "let r: any;\n({ [\"require\"]: r } = module);\nexport const later = r(\"./unit\");",
    })) assert.notDeepEqual(problemsIn({ "/unit.ts": [...unit, "declare const module: { require(id: string): unknown };", ...line.split("\n")] }, "/unit.ts", ["/unit.ts"]), [], name);
    // A key of an array or a record of numbers reaches no Math.
    assert.deepEqual(problemsIn({ "/unit.ts": floor, "/elsewhere.ts": ["export function count(xs: number[], tally: Record<string, number>, k: string, i: number): number {", "  return xs[i]! + tally[k]!;", "}"] }, "/unit.ts", ["/unit.ts"]), [], "array and number-record keys");
});

test("a key that counts as a number but for a node elsewhere in the program that can replace a Math member is still refused, and names that node's file, line, text and why", () => {
    const floor = ["export function pick(xs: number[], i: number): number {", "  return xs[Math.floor(i)]!;", "}"];
    /** The unit's problems, each as `line kind` and, when it carries one, the node that keeps its key from counting. */
    const named = (elsewhere: readonly string[], unit = floor) => {
        const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { strict: true, target: ts.ScriptTarget.ESNext, lib: ["lib.esnext.d.ts"] } });
        project.createSourceFile("/src/unit.ts", `${unit.join("\n")}\n`);
        project.createSourceFile("/test/helper.ts", `${elsewhere.join("\n")}\n`);
        const program = project.getProgram().compilerObject;
        return accessorProblems(ts, program, program.getSourceFile("/src/unit.ts"), [program.getSourceFile("/src/unit.ts")])
            .map(problem => `${problem.line} ${problem.kind}${problem.held ? ` ${problem.held.file}:${problem.held.line} ${problem.held.reason} ${problem.held.text}` : ""}`);
    };
    // A test helper's read of the global object by a key the check can't name, and a proxy's Reflect.get by one.
    assert.deepEqual(named(["const ended = Symbol.for(\"ended\");", "export const done = (globalThis as Record<symbol, unknown>)[ended];"]), ["2 dynamic-key /test/helper.ts:2 global-hold (globalThis as Record<symbol, unknown>)[ended]"]);
    assert.deepEqual(named(["export const base = new Proxy({}, {", "  get: (target: object, key: string | symbol) => Reflect.get(target, key),", "});"]), ["2 dynamic-key /test/helper.ts:2 math-handed Reflect.get(target, key)"]);
    // Math written, handed on, or reached as a member of the global object.
    assert.deepEqual(named(["Math.floor = (() => 0) as (x: number) => number;"]), ["2 dynamic-key /test/helper.ts:1 math-write Math.floor"]);
    assert.deepEqual(named(["export const m = Math;"]), ["2 dynamic-key /test/helper.ts:1 math-value Math"]);
    assert.deepEqual(named(["export const m = globalThis.Math;"]), ["2 dynamic-key /test/helper.ts:1 math-reach globalThis.Math"]);
    // A key that wouldn't count either way is refused as before, naming nothing; and with nothing elsewhere, the read stays.
    assert.deepEqual(named(["export const m = Math;"], ["export function pick(xs: number[], k: string): number {", "  return (xs as unknown as Record<string, number>)[k]!;", "}"]), ["2 dynamic-key"]);
    assert.deepEqual(named(["export const n = Math.floor(1);"]), []);
    // A call that passes a parameter some element read is keyed by a Math result names the node too, at the read and the call.
    const keyed = ["function at(xs: number[], i: number): number {", "  return xs[i]!;", "}", "export function pick(xs: number[], x: number): number {", "  return at(xs, Math.floor(x));", "}"];
    assert.deepEqual(named(["export const m = Math;"], keyed), ["2 dynamic-key /test/helper.ts:1 math-value Math", "5 key-argument /test/helper.ts:1 math-value Math"]);
});

test("supports() names the file and line of a read elsewhere in the tsconfig project that keeps a Math call's result from counting as a number, and how to write it", { skip: process.platform === "win32" ? "the fake lsc is a shell script" : false }, async () => {
    const root = temporary("pdd-kit-accessor-held-");
    await mkdir(join(root, "src"), { recursive: true });
    await mkdir(join(root, "test"), { recursive: true });
    await writeFile(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, target: "ESNext", module: "NodeNext", noEmit: true }, include: ["src/**/*.ts", "test/**/*.ts"] }));
    await writeFile(join(root, "src/pick.ts"), "export function pick(xs: number[], i: number): number {\n  return xs[Math.floor(i)]!;\n}\n");
    await writeFile(join(root, "test/helper.ts"), "const ended = Symbol.for(\"ended\");\nexport const done = (globalThis as Record<symbol, unknown>)[ended];\n");
    const restore = await fakeTools();
    try {
        const problems = accessorProblemsIn(join(root, "src/pick.ts"));
        assert.equal(problems.length, 1, JSON.stringify(problems));
        assert.equal(problems[0]!.line, 2);
        assert.match(problems[0]!.detail, /^reads `xs\[Math\.floor\(i\)\]` with a key that counts as a number only while nothing in the program can replace a `Math` member, and `test\/helper\.ts:2` \(`\(globalThis as Record<symbol, unknown>\)\[ended\]`\) takes hold of the global object/);
        assert.match(problems[0]!.detail, /Read a global by its own name, as `\(globalThis as \{ name\?: T \}\)\.name`/);
        // Read by its own name, the global holds nothing, and the unit's read stays.
        await writeFile(join(root, "test/helper.ts"), "export const done = (globalThis as { pddKitEnded?: true }).pddKitEnded;\n");
        assert.deepEqual(accessorProblemsIn(join(root, "src/pick.ts")), []);
    } finally {
        restore();
        await rm(root, { recursive: true, force: true });
    }
});

test("supports() refuses a unit that defines a getter, naming the line, and the report prints it with the plain-data assumption", { skip: process.platform === "win32" ? "the fake lsc and lake are shell scripts" : needsNativeAddon }, async () => {
    const report = { functions: [{ name: "same", line: 5, params: [{ name: "v", tsType: "Value" }], returnType: "boolean", requires: [], ensures: ["\\result === true"], contract: [] }], externs: [] };
    const source = ["export interface Value {", "  readonly number: number;", "}", "//@ ensures \\result === true", "export function same(v: Value): boolean {", "  return v.number === v.number;", "}", "export const odd: Value = { get number(): number { return Math.random(); } };", ""].join("\n");
    const cwd = await lemmascriptProject({
        files: { "src/same.ts": source },
        units: { "src/clamp.ts": { report: clampReport, gen: { "src/clamp.def.lean": clampDefinition } }, "src/same.ts": { report, gen: { "src/same.def.lean": "x\n" } } },
    });
    const restore = await fakeTools();
    try {
        await inProject(cwd, async () => {
            const unit: Unit = { name: "same", language: "typescript", source: "src/same.ts::same", files: ["src/same.ts"] };
            const support = await lemmascript.supports(unit, AbortSignal.timeout(300_000));
            assert.ok(!support.ok);
            assert.match(support.reasons.join("\n"), /^src\/same\.ts line 8: defines the accessor `get number`, which runs code on each read: lsc drops it/m);
            const out: string[] = [];
            await runTool("lemmascript", "report", ["src/same.ts"], { out: text => out.push(text), err: text => out.push(text) }, AbortSignal.timeout(300_000));
            assert.match(out.join(""), /^ACCESSOR src\/same\.ts:8: defines the accessor `get number`/m);
            assert.match(out.join(""), /^ASSUMES values the unit reads from its callers are plain data of the types they declare, with no getters, setters or proxies, and the JavaScript standard library is unchanged: the backend checks this only inside the unit, and of the rest of the program it refuses only a write that names Math and a hold on the global object, so outside the unit a key that may be any string, on an untyped value or a record, is assumed not to reach a built-in such as a Math member or constructor, and a module loaded by a computed name is assumed not to replace one\.$/m);
        });
    } finally {
        restore();
    }
});
