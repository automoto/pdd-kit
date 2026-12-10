import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { closureProblems } from "../src/backends/lemmascript/closures.ts";
import { closureProblems as astGrepProblems } from "./support/closures-ast-grep.ts";
import {
    accepted, checkoutReducer, contracted, externMember, externNamed, externStray, helperRepository, importsAllowed, importsRefused, leadingVerify, lines, moduleStateAccepted,
    moduleStateRefused, refused, routesProbe, spotFile, spotFlagged, verifiedCallback,
} from "./support/closures-corpus.ts";
import { fakeTools } from "./support/lemmascript-project.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

/**
 * One run of the check: `files` written into a fresh folder, then `check` read. With `unit`, the folder is the root
 * imports resolve inside and `unit` the unit's files in it, as supports() and report call the check; without, the
 * check gets neither, as the corpus tests call it.
 */
type Case = { files: Record<string, string>; check: string; unit?: readonly string[] };

const one = (source: string, file = "case.ts"): Case => ({ files: { [file]: source }, check: file });

/** Today's corpus: every source the closure and module-state tests read, as they read it. */
function corpus(): Record<string, Case> {
    const cases: Record<string, Case> = {};
    for (const [name, source] of Object.entries(refused)) cases[`refused: ${name}`] = one(source);
    for (const [name, source] of Object.entries(accepted)) cases[`accepted: ${name}`] = one(source);
    cases["unreadable: a file cut off"] = one("export function f( {\n");
    cases["unreadable: a parameter list with no name"] = one("export function ok(): number {\n  return 1;\n}\nexport function f(: number): number { return 1; }\nexport function g(): number {\n  return 2;\n}\n");
    const double = lines("export function double(x: number): number {", "  return x * 2;", "}");
    const spot = (file: string, source: string): Case => ({ files: { "double.ts": double, [file]: source }, check: file, unit: ["double.ts"] });
    cases["spot: node:test callbacks"] = spot("spots.test.ts", spotFile);
    for (const [name, [file, source]] of Object.entries(spotFlagged)) cases[`spot: ${name}`] = spot(file, source);
    cases["spot: a //@ verify callback, read by lsc"] = spot("spots.test.ts", spotFile + verifiedCallback);
    cases["spot: a //@ verify in a callback's leading comments"] = spot("trivia.test.ts", spotFile + leadingVerify);
    for (const [name, [source]] of Object.entries(moduleStateRefused)) cases[`module state refused: ${name}`] = one(source);
    cases["module state refused: three routes over one map"] = one(routesProbe);
    for (const [name, source] of Object.entries(moduleStateAccepted)) cases[`module state accepted: ${name}`] = one(source);
    cases["module state accepted: the checkout reducer"] = one(checkoutReducer);
    const repository = (source: string, unit: readonly string[] = []): Case => ({ files: { ...helperRepository, "src/main.ts": source }, check: "src/main.ts", unit: ["src/main.ts", ...unit] });
    for (const [name, source] of Object.entries(importsAllowed)) cases[`import allowed: ${name}`] = repository(source);
    for (const [name, [source]] of Object.entries(importsRefused)) cases[`import refused: ${name}`] = repository(source);
    cases["import allowed: a helper whose contract the unit proves"] = repository(importsRefused["a helper whose contract the unit doesn't prove"]![0], ["src/lib/helpers.ts"]);
    cases["import refused: a helper that types a parameter with //@ type, in the unit"] = repository(importsRefused["a helper that types a parameter with //@ type"]![0], ["src/lib/helpers.ts"]);
    const priced = (source: string): Case => ({ files: { "price.ts": source }, check: "price.ts", unit: ["price.ts"] });
    cases["extern: a default import with its contract"] = priced(contracted);
    cases["extern: a named import with its contract"] = priced(externNamed);
    cases["extern: a namespace import's member with its contract"] = priced(externMember("m.clampTo(x, 10)"));
    cases["extern: another member, which no contract names"] = priced(externMember("m.clampTo(x, 10) + m.other(x)"));
    cases["extern: no contract"] = priced(contracted.replace(/\/\/@ extern roundHalfEven\n/, ""));
    cases["extern: an //@ extern no function declaration carries"] = priced(externStray);
    return cases;
}

/** `v` bound by `declaration` in `f`, captured by `closure`; `params` are f's. */
const inFunction = (declaration: string, closure = "const g = (x: number): number => x + v;", params = "") =>
    lines(`export function f(${params}): number {`, ...declaration ? [`  ${declaration}`] : [], `  ${closure}`, "  return 0;", "}");

/** Cases the corpus doesn't hold, one shape each: a binding of every kind captured or used in each way. */
function generated(): Record<string, Case> {
    const cases: Record<string, Case> = {};
    // A closure over each kind of binding of its enclosing function.
    const local: Record<string, string> = {
        "let": "let v = 1;", "var": "var v = 1;", "let with no value": "let v: number;", "let definitely assigned": "let v!: number;",
        "const number": "const v = 1;", "const negative": "const v = -1;", "const spaced negative": "const v = - 1;", "const float": "const v = 1.5e3;", "const hex": "const v = 0xff;", "const separated": "const v = 1_000;",
        "const bigint": "const v = 10n;", "const string": "const v = \"s\";", "const single-quoted": "const v = 's';", "const escaped string": "const v = \"a\\\"b\";", "const template": "const v = `t`;",
        "const template with a substitution": "const v = `${1}`;", "const true": "const v = true;", "const typed": "const v: number = 1;", "const parenthesized": "const v = (1);", "const as const": "const v = 1 as const;",
        "const null": "const v = null;", "const undefined": "const v = undefined;", "const array": "const v = [1];", "const object": "const v = { a: 1 };", "const call": "const v = Math.abs(1);", "const alias of a literal": "const w = 1; const v = w;",
        "const arrow": "const v = (y: number): number => y;", "const function expression": "const v = function (y: number): number { return y; };", "const map": "const v = new Map<number, number>();",
        "two lets in one declaration": "let a = 1, v = 2;", "a const array then a literal in one declaration": "const a = [1], v = 2;",
        "object destructuring": "const { v } = { v: 1 };", "object destructuring renamed": "const { a: v } = { a: 1 };", "array destructuring": "const [v] = [1];", "nested destructuring": "const { a: [v] } = { a: [1] };",
        "rest destructuring": "const { ...v } = { a: 1 };", "a destructuring key named v": "const { v: w } = { v: 1 };",
        "function declaration": "function v(): number { return 1; }", "async function declaration": "async function v(): Promise<number> { return 1; }", "generator declaration": "function* v(): Generator<number> { yield 1; }",
        "named function expression": "const w = function v(): number { return 1; };", "class": "class v {}", "class expression": "const w = class v {};", "abstract class": "abstract class v {}",
        "class implementing an interface": "class v implements Iterable<number> { [Symbol.iterator](): Iterator<number> { return [1][Symbol.iterator](); } }", "class extending": "class v extends Error {}", "generic class": "class v<T> { t?: T; }",
        "enum": "enum v { A }", "const enum": "const enum v { A }", "declare const": "declare const v: number;",
    };
    for (const [name, declaration] of Object.entries(local)) cases[`local ${name}, captured`] = one(inFunction(declaration));
    // Each enclosing-function parameter.
    const parameters: Record<string, string> = {
        "number": "v: number", "string": "v: string", "boolean": "v: boolean", "bigint": "v: bigint", "spaced annotation": "v :  number", "number array": "v: number[]", "object": "v: { a: number }", "union": "v: number | string",
        "literal type": "v: 1", "boxed Number": "v: Number", "parenthesized type": "v: (number)", "optional": "v?: number", "rest": "...v: number[]", "with a default": "v: number = 1", "with a default and no annotation": "v = 1",
        "destructured": "{ v }: { v: number }", "destructured array": "[v]: number[]", "no annotation": "v", "this and a number": "this: unknown, v: number",
    };
    for (const [name, parameter] of Object.entries(parameters)) cases[`parameter ${name}, captured`] = one(inFunction("", undefined, parameter));
    // Loop, catch and block bindings, captured where they are visible.
    const scoped: Record<string, string> = {
        "for-of const": "for (const v of [1]) { const g = (): number => v; }", "for-of let": "for (let v of [1]) { const g = (): number => v; }", "for-of var": "for (var v of [1]) { const g = (): number => v; }",
        "for-in const": "for (const v in { a: 1 }) { const g = (): string => v; }", "for-await const": "for await (const v of [1]) { const g = (): number => v; }", "for let": "for (let v = 0; v < 1; v++) { const g = (): number => v; }",
        "for-of destructured": "for (const [v] of [[1]]) { const g = (): number => v; }", "catch": "try { } catch (v) { const g = (): unknown => v; }", "typed catch": "try { } catch (v: unknown) { const g = (): unknown => v; }",
        "destructured catch": "try { } catch ({ message: v }) { const g = (): unknown => v; }", "block let": "{ let v = 1; const g = (): number => v; }", "labeled loop": "v: for (const w of [1]) { const g = (): number => w; break v; }",
    };
    for (const [name, body] of Object.entries(scoped)) cases[`${name}, captured`] = one(lines("export async function f(): Promise<number> {", `  ${body}`, "  return 0;", "}"));
    // A binding of the module, captured by a closure in a function.
    const module: Record<string, string> = {
        "let": "let v = 1;", "const number": "const v = 1;", "const array": "const v = [1];", "function": "function v(): number { return 1; }", "class": "class v {}", "enum": "enum v { A }",
        "namespace": "namespace v { export const a = 1; }", "declare const": "declare const v: number;", "declare function": "declare function v(): number;", "interface": "interface v { a: number }", "type alias": "type v = number;",
        "import of a package": "import { v } from \"pkg\";", "default import of a package": "import v from \"pkg\";", "namespace import": "import * as v from \"pkg\";", "type-only import": "import type { v } from \"pkg\";",
    };
    for (const [name, declaration] of Object.entries(module)) cases[`module ${name}, captured by a closure`] = one(`${declaration}\n${inFunction("")}`);
    // Where a closure mentions the name.
    const mentions: Record<string, string> = {
        "a property read on it": "const g = (): number => v.length;", "a property named like it": "const g = (o: { v: number }): number => o.v;", "a shorthand property": "const g = (): unknown => ({ v });",
        "an object key named like it": "const g = (): unknown => ({ v: 1 });", "a computed key": "const g = (): unknown => ({ [v]: 1 });", "a template substitution": "const g = (): string => `${v}`;",
        "a template's text": "const g = (): string => `v`;", "a string": "const g = (): string => \"v\";", "a typeof in a value": "const g = (): string => typeof v;", "a typeof in a type": "const g = (): number => { let t: typeof v | undefined; return 1; };",
        "an as type": "const g = (y: unknown): number => y as typeof v;", "a satisfies type": "const g = (): unknown => 1 satisfies typeof v;", "a type argument": "const g = (): unknown => new Array<typeof v>();",
        "a type alias inside": "const g = (): number => { type T = typeof v; return 1; };", "an interface inside": "const g = (): number => { interface T { a: typeof v } return 1; };",
        "a label": "const g = (): number => { v: for (;;) { break v; } return 1; };", "an optional chain": "const g = (): unknown => v?.length;", "a spread": "const g = (): number[] => [...v];",
        "a call": "const g = (): unknown => v();", "a new": "const g = (): unknown => new v();", "a non-null assertion": "const g = (): unknown => v!;", "a nested closure": "const g = (): (() => number) => (): number => v.length;",
        "an IIFE": "const n = ((): number => v.length)();", "a nested function declaration": "function g(): number { return v.length; }", "a function expression": "const g = function (): number { return v.length; };",
        "a generator": "const g = function* (): Generator<number> { yield v.length; };", "an async arrow": "const g = async (): Promise<number> => v.length;", "a generic arrow": "const g = <T,>(t: T): number => v.length;",
        "a default parameter": "const g = (y: number = v.length): number => y;", "a method of an object literal": "const o = { m(): number { return v.length; } };", "an arrow in a method": "const o = { m(): number { const h = (): number => v.length; return h(); } };",
        "a class field arrow": "class C { h = (): number => v.length; }", "a getter's arrow": "const o = { get n(): number { return ((): number => v.length)(); } };", "a static block's arrow": "class C { static { const h = (): number => v.length; } }",
    };
    for (const [name, closure] of Object.entries(mentions)) {
        cases[`a let, mentioned in ${name}`] = one(inFunction("let v = [1];", closure));
        cases[`a primitive const, mentioned in ${name}`] = one(inFunction("const v = 1;", closure));
    }
    // A closure that declares the name itself, or doesn't, where it mentions it.
    const shadows: Record<string, string> = {
        "its own parameter": "const g = (v: number): number => v;", "its own let": "const g = (): number => { let v = 2; return v; };", "its own var": "const g = (): number => { var v = 2; return v; };",
        "its own let in a block, read outside it": "const g = (): number => { { let v = 2; } return v; };", "its own let in a block, read in it": "const g = (): number => { { let v = 2; return v; } };",
        "a closure inside it": "const g = (): number => ((v: number): number => v)(1);", "its own for-of": "const g = (): number => { for (const v of [1]) { return v; } return 0; };",
        "its own catch": "const g = (): unknown => { try { return 0; } catch (v) { return v; } };", "a destructuring default naming the outer": "const g = (): number => { const { a = v } = { a: undefined as number | undefined }; return a; };",
        "a destructuring key named like it": "const g = (o: { v: number }): number => { const { v: w } = o; return w + v; };", "its own name": "const g = function v(): number { return 1; };",
    };
    for (const [name, closure] of Object.entries(shadows)) cases[`a let shadowed by ${name}`] = one(inFunction("let v = 1;", closure));
    // A module-scope binding used by a function that isn't a closure.
    const state: Record<string, string> = {
        "let": "let v = 1;", "var": "var v = 1;", "const number": "const v = 1;", "const negative": "const v = -1;", "const string": "const v = \"s\";", "const array": "const v = [1];", "const object": "const v = { a: 1 };",
        "const map": "const v = new Map<number, number>();", "const call": "const v = Math.abs(1);", "const arrow": "const v = (y: number): number => y;", "const function expression": "const v = function (y: number): number { return y; };",
        "const class expression": "const v = class {};", "function": "function v(): number { return 1; }", "async function": "async function v(): Promise<number> { return 1; }", "class": "class v {}", "abstract class": "abstract class v {}",
        "enum": "enum v { A }", "const enum": "const enum v { A }", "namespace": "namespace v { export const a = 1; }", "dotted namespace": "namespace v.w { export const a = 1; }", "legacy module": "module v { export const a = 1; }",
        "declare const": "declare const v: number;", "declare function": "declare function v(): number;", "declare let": "declare let v: number;", "interface": "interface v { a: number }", "type alias": "type v = number;",
        "object destructuring": "const { v } = { v: 1 };", "array destructuring": "const [v] = [1];", "destructuring default": "const { a: v = 1 } = {} as { a?: number };", "exported let": "export let v = 1;", "exported const": "export const v = 1;",
        "two consts in one declaration": "const w = [1], v = 2;", "a let after a const of the same name in a block": "{ const v = 1; }\nlet v = 2;",
    };
    const uses: Record<string, (body: string) => string> = {
        "an exported function": body => `export function f(): unknown { return ${body}; }`, "a function": body => `function f(): unknown { return ${body}; }`,
        "a default-exported function": body => `export default function (): unknown { return ${body}; }`, "a module function expression": body => `export const f = function (): unknown { return ${body}; };`,
        "an async function": body => `export async function f(): Promise<unknown> { return ${body}; }`, "a generator": body => `export function* f(): Generator<unknown> { yield ${body}; }`,
        "a module arrow": body => `export const f = (): unknown => ${body};`,
    };
    for (const [name, declaration] of Object.entries(state)) for (const [use, fn] of Object.entries(uses)) cases[`module ${name}, used in ${use}`] = one(lines(declaration, fn("v")));
    const statePositions: Record<string, string> = {
        "a type": "export function f(): number { let t: typeof v | undefined; return 1; }", "a property named like it": "export function f(o: { v: number }): number { return o.v; }",
        "a shorthand": "export function f(): unknown { return { v }; }", "a default parameter": "export function f(y: unknown = v): unknown { return y; }",
        "a nested closure": "export function f(): unknown { const g = (): unknown => v; return g(); }", "an extends clause": "export function f(): unknown { return class extends (v as unknown as ObjectConstructor) {}; }",
    };
    for (const [name, fn] of Object.entries(statePositions)) cases[`a module let, used in ${name}`] = one(lines("let v = 1;", fn));
    const stateShadows: Record<string, string> = {
        "a parameter": "export function f(v: number): number { return v; }", "a var": "export function f(): number { var v = 2; return v; }", "a let": "export function f(): number { let v = 2; return v; }",
        "a let in a block": "export function f(): number { { let v = 2; } return v; }", "a for let": "export function f(): number { for (let v = 0; v < 1; v++) {} return v; }", "a catch": "export function f(): unknown { try { return 0; } catch (v) { return v; } }",
        "a nested function's parameter": "export function f(): number { function g(v: number): number { return v; } return g(1); }", "a function declaration": "export function f(): number { function v(): number { return 1; } return v(); }",
        "a class declaration": "export function f(): unknown { class v {} return v; }", "a for-of var": "export function f(): unknown { for (var v of [1]) {} return v; }", "a later var": "export function f(): unknown { const r = v; var v = 2; return r; }",
    };
    for (const [name, fn] of Object.entries(stateShadows)) cases[`a module let shadowed by ${name}`] = one(lines("let v = 1;", fn));
    // Default parameters that aren't literals.
    const defaults: Record<string, string> = {
        "a module let": "let v = 1;\nexport function f(y: number = v): number { return y; }", "a module function": "function v(): number { return 1; }\nexport function f(y: number = v()): number { return y; }",
        "an earlier parameter": "export function f(a: number, b: number = a): number { return b; }", "a closure's outer let": "export function f(): number { let v = 1; const g = (y: number = v): number => y; return g(); }",
        "a closure's outer primitive const": "export function f(): number { const v = 1; const g = (y: number = v): number => y; return g(); }", "an arrow": "export function f(g: () => number = (): number => 1): number { return g(); }",
    };
    for (const [name, source] of Object.entries(defaults)) cases[`a default parameter naming ${name}`] = one(lines(source));
    // Shapes of scope the cases above don't reach.
    const scopes: Record<string, string> = {
        "arguments in a closure": "export function f(): unknown { const g = (): unknown => arguments[0]; return g(); }",
        "a let in a switch case": "export function f(k: number): number { switch (k) { case 1: { let v = 1; const g = (): number => v; return g(); } } return 0; }",
        "a let two functions out": "export function f(): number { let v = 1; const g = (): number => { const h = (): number => v; return h(); }; return g(); }",
        "a parameter two functions out": "export function f(v: number[]): number { const g = (): number => { const h = (): number => v.length; return h(); }; return g(); }",
        "a primitive parameter two functions out": "export function f(v: number): number { const g = (): number => { const h = (): number => v; return h(); }; return g(); }",
        "a recursive const arrow": "export function f(): number { const fact = (n: number): number => n <= 1 ? 1 : n * fact(n - 1); return fact(3); }",
        "a closure in a module object literal's method": "let v = 1;\nexport const o = { m(): number { const g = (): number => v; return g(); } };",
        "a closure in a module class's static field": "let v = 1;\nexport class C { static g = (): number => v; }",
        "a closure in a module class's method": "export class C { m(): number { let v = 1; const g = (): number => v; return g(); } }",
        "a module default-exported arrow": "let v = 1;\nexport default (): number => v;",
        "a const asserted with angle brackets": "export function f(): number { const v = <const>1; const g = (): number => v; return g(); }",
        "a hoisted var read before it": "export function f(): number { const g = (): number => v; var v = 1; return g(); }",
        "a module function used before its declaration": "export function f(): number { return v(); }\nfunction v(): number { return 1; }",
        "a module let shadowed in a nested function only": "let v = 1;\nexport function f(): number { function g(v: number): number { return v; } return g(1) + v; }",
    };
    for (const [name, source] of Object.entries(scopes)) cases[`scope: ${name}`] = one(lines(source));
    return { ...cases, ...importCases(), ...spotCases(), ...syntaxCases() };
}

/** Imports from a repository's own files, through each kind of export, and contracts stated beside imports. */
function importCases(): Record<string, Case> {
    const cases: Record<string, Case> = {};
    const exports: Record<string, string> = {
        "a function": "export function v(x: number): number { return x; }", "an async function": "export async function v(): Promise<number> { return 1; }", "a const arrow": "export const v = (x: number): number => x;",
        "a const primitive": "export const v = 3;", "a const string": "export const v = \"s\";", "a const array": "export const v: number[] = [];", "a let": "export let v = 0;", "a var": "export var v = 0;",
        "a class": "export class v {}", "an enum": "export enum v { A }", "a namespace": "export namespace v { export const a = 1; }", "a declare function": "export declare function v(): number;",
        "a function with state": "let n = 0;\nexport function v(): number { n = n + 1; return n; }", "a function with a contract": "//@ ensures \\result >= 0\nexport function v(x: number): number { return x < 0 ? 0 : x; }",
        "a function with a contract in its body": "export function v(x: number): number {\n  //@ assert x === x\n  return x;\n}", "a function with //@ in a string": "export function v(): string { return \"//@ ensures\"; }",
        "a function with a trailing //@ comment before it": "const a = 1; //@ ensures \\result >= 0\nexport function v(x: number): number { return x + a; }",
        "a list export": "function w(x: number): number { return x; }\nexport { w as v };", "a list export of a let": "let w = 0;\nexport { w as v };", "a list export of a name declared twice": "function w(x: number): number;\nfunction w(x: number): number { return x; }\nexport { w as v };",
        "a re-export": "export { v } from \"./more\";", "a renamed re-export": "export { m as v } from \"./more\";", "an export star": "export * from \"./more\";", "an export star as": "export * as v from \"./more\";",
        "a type-only list export": "function w(x: number): number { return x; }\nexport type { w as v };", "an export default function": "export default function v(x: number): number { return x; }",
        "a const destructured": "export const { v } = { v: 1 };", "an import passed on": "import { v } from \"./more\";\nexport { v };", "an import of a package passed on": "import { v } from \"pkg\";\nexport { v };",
        "a file that doesn't parse": "export function v(: number): number { return 1; }", "a cycle": "import { main } from \"./main\";\nexport function v(): number { return main(); }",
    };
    const more = lines("export function v(x: number): number { return x; }", "export function m(x: number): number { return x; }", "export let counter = 0;");
    const main = (body: string) => lines("import { v } from \"./dep\";", `export function main(): number { return ${body}; }`);
    for (const [name, dep] of Object.entries(exports)) cases[`an import of ${name}`] = { files: { "dep.ts": dep, "more.ts": more, "main.ts": main("Number(v)") }, check: "main.ts", unit: ["main.ts"] };
    cases["an import of a function with a contract, in the unit"] = { files: { "dep.ts": exports["a function with a contract"]!, "main.ts": main("v(1)") }, check: "main.ts", unit: ["main.ts", "dep.ts"] };
    const forms: Record<string, string> = {
        "default": "import v from \"./dep\";", "renamed": "import { w as v } from \"./dep\";", "default and named": "import d, { v } from \"./dep\";", "type-only": "import type { v } from \"./dep\";",
        "type-only element": "import { type v } from \"./dep\";", "namespace": "import * as v from \"./dep\";", "require": "import v = require(\"./dep\");", "side effect": "import \"./dep\";\nconst v = 1;",
        "with attributes": "import { v } from \"./dep\" with { type: \"json\" };", "an escaped specifier": "import { v } from \"./d\\u0065p\";", "a .js specifier": "import { v } from \"./dep.js\";",
    };
    const dep = lines("export default function d(x: number): number { return x; }", "export function v(x: number): number { return x; }", "export function w(x: number): number { return x; }");
    for (const [name, form] of Object.entries(forms)) cases[`an import, ${name}`] = { files: { "dep.ts": dep, "main.ts": lines(form, "export function main(): unknown { return v; }") }, check: "main.ts", unit: ["main.ts"] };
    cases["an import through a tsconfig alias"] = { files: { "tsconfig.json": "{ \"compilerOptions\": { \"baseUrl\": \".\", \"paths\": { \"@lib/*\": [\"lib/*\"] } } }\n", "lib/dep.ts": dep, "main.ts": lines("import { v } from \"@lib/dep\";", "export function main(): unknown { return v; }") }, check: "main.ts", unit: ["main.ts"] };
    const externs: Record<string, string> = {
        "a contract on a function with a body": lines("import v from \"pkg\";", "//@ extern v", "function vContract(): number { return 1; }", "export function main(): number { return v(); }"),
        "a contract with a comment between": lines("import v from \"pkg\";", "//@ extern v", "// the package's", "", "declare function vContract(): number;", "export function main(): number { return v(); }"),
        "a contract on an exported async declaration": lines("import { v } from \"pkg\";", "//@ extern v", "export declare async function vContract(): Promise<number>;", "export function main(): unknown { return v(); }"),
        "a contract on a const": lines("import v from \"pkg\";", "//@ extern v", "declare const vContract: number;", "export function main(): number { return v(); }"),
        "a member contract, used through another member": lines("import * as m from \"pkg\";", "//@ extern m.a", "declare function aContract(): number;", "export function main(): number { return m.b(); }"),
        "a member contract, used with space": lines("import * as m from \"pkg\";", "//@ extern m.a", "declare function aContract(): number;", "export function main(): number { return m . a(); }"),
        "a member contract, used bare": lines("import * as m from \"pkg\";", "//@ extern m.a", "declare function aContract(): number;", "export function main(): unknown { return m; }"),
        "a contract for a name the closure captures": lines("import v from \"pkg\";", "//@ extern v", "declare function vContract(): number;", "export function main(): number { const g = (): number => v(); return g(); }"),
    };
    for (const [name, source] of Object.entries(externs)) cases[`extern: ${name}`] = { files: { "main.ts": source }, check: "main.ts", unit: ["main.ts"] };
    return cases;
}

/** The node:test calls of a SPOT file whose callbacks lsc never reads, and the shapes that aren't one. */
function spotCases(): Record<string, Case> {
    const cases: Record<string, Case> = {};
    const capture = "() => { const xs = [1]; const g = (k: number): number => xs.length + k; assert.equal(g(0), 1); }";
    const imports: Record<string, [string, string]> = {
        "test": ["import { test } from \"node:test\";", "test"], "it": ["import { it } from \"node:test\";", "it"], "describe": ["import { describe } from \"node:test\";", "describe"], "suite": ["import { suite } from \"node:test\";", "suite"],
        "a default import": ["import test from \"node:test\";", "test"], "a renamed test": ["import { test as check } from \"node:test\";", "check"], "before, no runner": ["import { before } from \"node:test\";", "before"],
        "a type-only import": ["import type { test } from \"node:test\";\ndeclare const test: (name: string, run: () => void) => void;", "test"], "test from another module": ["import { test } from \"vitest\";", "test"],
        "a namespace's test": ["import * as t from \"node:test\";", "t.test"], "a namespace's describe.only": ["import * as t from \"node:test\";", "t.describe.only"], "a namespace's before": ["import * as t from \"node:test\";", "t.before"],
    };
    const calls: Record<string, (callee: string) => string> = {
        "a call": callee => `${callee}("x", ${capture});`, "skip": callee => `${callee}.skip("x", ${capture});`, "only": callee => `${callee}.only("x", ${capture});`, "todo": callee => `${callee}.todo("x", ${capture});`,
        "each": callee => `${callee}.each("x", ${capture});`, "no semicolon": callee => `${callee}("x", ${capture})`, "a function expression": callee => `${callee}("x", function () { const xs = [1]; const g = (k: number): number => xs.length + k; assert.equal(g(0), 1); });`,
        "type arguments": callee => `${callee}<void>("x", ${capture});`, "an optional call": callee => `${callee}?.("x", ${capture});`, "awaited": callee => `await ${callee}("x", ${capture});`, "void": callee => `void ${callee}("x", ${capture});`,
        "a //@ in it": callee => `${callee}("x", () => { //@ verify\n  const xs = [1]; const g = (k: number): number => xs.length + k; assert.equal(g(0), 1); });`, "a parenthesized callback": callee => `${callee}("x", (${capture}));`,
        "a comment after": callee => `${callee}("x", ${capture}); // done`, "two statements on a line": callee => `${callee}("x", ${capture}); ${callee}("y", ${capture});`,
    };
    for (const [name, [declaration, callee]] of Object.entries(imports)) {
        for (const [shape, call] of Object.entries(calls)) {
            cases[`spot: ${name}, ${shape}`] = { files: { "spots.test.ts": lines(declaration, "import assert from \"node:assert/strict\";", call(callee)) }, check: "spots.test.ts", unit: [] };
        }
    }
    return cases;
}

/** TypeScript the two parsers may read differently. */
function syntaxCases(): Record<string, Case> {
    const sources: Record<string, string> = {
        "a using declaration": "export function f(): number { using v = { [Symbol.dispose]() {} }; const g = (): unknown => v; return 0; }",
        "an await using declaration": "export async function f(): Promise<number> { await using v = { async [Symbol.asyncDispose]() {} }; return 0; }",
        "a with statement": "export function f(o: { v: number }): number { with (o) { return v; } }", "a decorator": "function d(t: unknown): void {}\n@d class C {}\nexport function f(): unknown { return C; }",
        "an accessor field": "export function f(): unknown { let v = 1; class C { accessor a = (): number => v; } return C; }", "const type parameters": "export function f<const T>(t: T): T { let v = 1; const g = (): number => v; return t; }",
        "a satisfies": "export function f(): unknown { let v = 1; const g = (): unknown => ({ a: v } satisfies { a: number }); return g; }", "an angle-bracket assertion": "export function f(): unknown { let v = 1; const g = (): unknown => <number>v; return g; }",
        "an overload": "export function f(x: number): number;\nexport function f(x: string): string;\nexport function f(x: unknown): unknown { let v = 1; const g = (): number => v; return x; }",
        "export equals": "let v = 1;\nfunction f(): number { return v; }\nexport = f;", "declare module": "declare module \"pkg\" { export const v: number; }\nexport function f(): number { return 1; }",
        "declare global": "declare global { var v: number; }\nexport function f(): number { return v; }", "import meta": "export function f(): string { let v = 1; const g = (): unknown => import.meta.url + v; return \"\"; }",
        "private fields": "export class C { #v = 1; m(): number { const g = (): number => this.#v; return g(); } }", "this in a closure": "export function f(this: { v: number }): number { const g = (): number => this.v; return g(); }",
        "a regular expression with //@": "export function f(): boolean { let v = 1; const g = (): boolean => /a\\/\\/@b/.test(String(v)); return g(); }", "a hashbang": "#!/usr/bin/env node\nlet v = 1;\nexport function f(): number { return v; }",
        "an export on its own line": "let v = 1;\nexport\nfunction f(): number {\n  return v;\n}", "an async arrow in parentheses": "export function f(): unknown { let v = 1; const g = (async () => v); return g; }",
        "a class with a generic base": "class B<T> { t?: T; }\nexport function f(): unknown { class v extends B<number> {} const g = (): unknown => v; return g; }",
        "a JSX file's closure": "export function f(): unknown { let v = 1; const g = (): unknown => <div>{v}</div>; return g; }",
    };
    const cases: Record<string, Case> = {};
    for (const [name, source] of Object.entries(sources)) cases[`syntax: ${name}`] = one(lines(source), name.startsWith("a JSX") ? "case.tsx" : "case.ts");
    return cases;
}

/**
 * Each case where closures.ts says something other than the ast_grep implementation it replaced, and why its reading is
 * the right one: it `refuses` what the old check let pass, `accepts` what the old check refused, or `rewords` the same
 * refusal. Every other case must read the same, line for line and word for word.
 */
const explained: Record<string, { now: "refuses" | "accepts" | "rewords"; why: string }> = {
    "unreadable: a file cut off": { now: "rewords", why: "TypeScript's parser names the syntax error, where tree-sitter said only that the tree holds errors, and reports a file cut off where the file ends" },
    "unreadable: a parameter list with no name": { now: "rewords", why: "TypeScript's parser names the syntax error, where tree-sitter said only that the tree holds errors" },
    "local a destructuring key named v, captured": { now: "accepts", why: "`{ v: w }` binds `w`; the old check read every name in a pattern, its keys and defaults too, as declared, so the closure's `v` matched the key" },
    "a let shadowed by a destructuring key named like it": { now: "refuses", why: "the key `v` of `{ v: w }` declares nothing, so the closure's `v` is the outer `let`; the old check read the key as a declaration of the closure's own" },
    "a let shadowed by a destructuring default naming the outer": { now: "refuses", why: "a default in a pattern reads the outer binding, it declares nothing; the old check read it as a declaration, the miss its module doc stated" },
    "local class implementing an interface, captured": { now: "refuses", why: "the old class patterns had no `implements` form, so such a class bound no name and a closure over it passed" },
    "syntax: a decorator": { now: "refuses", why: "the old class patterns had no form with a decorator, so a decorated class bound no name and a function could use it as a value" },
    "a let, mentioned in a template's text": { now: "accepts", why: "a template's text names nothing; tree-sitter made it a leaf like a name" },
    "a let, mentioned in a type alias inside": { now: "accepts", why: "a type alias is a type, which TypeScript erases; the old check erased only `: T`, `<T>`, `as T` and `satisfies T`" },
    "an import of a function with //@ in a string": { now: "accepts", why: "lsc reads `//@` in comments only; tree-sitter made a string's text a leaf, which the old check took for a contract when it began with `//@`" },
    "syntax: a using declaration": { now: "refuses", why: "a `using` binding is one the old patterns didn't know, so a closure over it passed; the check refuses what it doesn't classify" },
    "syntax: an await using declaration": { now: "refuses", why: "a `using` binding is one the old patterns didn't know, so a closure over it passed; the check refuses what it doesn't classify" },
    "import refused: a helper that types a parameter with //@ type": { now: "rewords", why: "the importing file's Lean takes the helper as an opaque over its TypeScript types, so the axiom of its contract holds for values its //@ type rules out, which can prove anything (upstream LemmaScript#469); the old check refused it only for the contract the unit doesn't prove" },
    "import refused: a helper that types a parameter with //@ type, in the unit": { now: "refuses", why: "the axiom over every Int stands though the unit proves the helper over Nat, which can prove anything (upstream LemmaScript#469); the old check took a contract the unit proves" },
    "syntax: a with statement": { now: "refuses", why: "inside `with`, any name may be a property of its object, which no reading by name can follow" },
};
for (const use of ["an exported function", "a function", "a default-exported function", "a module function expression", "an async function", "a generator", "a module arrow"]) {
    explained[`module dotted namespace, used in ${use}`] = { now: "refuses", why: "the old namespace pattern took one name, so `namespace v.w` bound none and a function could use `v` as a value" };
    explained[`module legacy module, used in ${use}`] = { now: "refuses", why: "`module v { }` declares a namespace as `namespace v { }` does; the old patterns knew only `namespace`, so it bound no name" };
}

/** The fake lsc the new implementation loads its compiler through is a shell script linked as npm links lsc, which the loader can't tie to its package on Windows. */
const skipWithoutShell = process.platform === "win32" ? "the fake lsc is a shell script, and lsc's loader ties no lsc to its package on Windows" : false;

/** What the check says about a case, line and kind and detail, one string per problem. */
const said = (problems: readonly { kind: string; line: number; detail: string }[]) => problems.map(problem => `${problem.kind} ${problem.line}: ${problem.detail}`);

test("closures.ts, on the TypeScript compiler lsc carries, says what the ast_grep implementation it replaced said on today's corpus and on generated cases, except where explained", { skip: needsNativeAddon || skipWithoutShell, timeout: 600_000 }, async t => {
    t.after(await fakeTools());
    const cases = { ...corpus(), ...generated() };
    assert.deepEqual(Object.keys(explained).filter(name => !(name in cases)), [], "each explanation is of a case");
    const unexplained: Record<string, { before: string[]; after: string[] }> = {};
    for (const [name, { files, check, unit }] of Object.entries(cases)) {
        const dir = await mkdtemp(join(tmpdir(), "pdd-kit-closures-differential-"));
        try {
            for (const [path, content] of Object.entries(files)) {
                await mkdir(dirname(join(dir, path)), { recursive: true });
                await writeFile(join(dir, path), content);
            }
            const where = unit === undefined ? {} : { root: dir, unit: unit.map(path => join(dir, path)) };
            const before = said(await astGrepProblems(join(dir, check), AbortSignal.timeout(120_000), where));
            // The scope check is new: the old implementation had none, so only the kinds both have are compared.
            const after = said((await closureProblems(join(dir, check), AbortSignal.timeout(120_000), where)).filter(problem => problem.kind !== "scope"));
            const kinds = (said: string[]) => JSON.stringify(said.map(line => line.split(" ")[0]));
            const now = JSON.stringify(before) === JSON.stringify(after) ? undefined
                : !before.length ? "refuses" : !after.length ? "accepts" : kinds(before) === kinds(after) ? "rewords" : "differs";
            if (now !== explained[name]?.now) unexplained[name] = { before, after };
        } finally {
            await rm(dir, { recursive: true, force: true });
        }
    }
    assert.deepEqual(unexplained, {}, "a case reads differently from the old check, or no longer differs where an explanation says it does");
});
