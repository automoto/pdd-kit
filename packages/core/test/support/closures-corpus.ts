/**
 * The closure and module-state corpus: TypeScript that closures.ts refuses or accepts, each in the smallest form that
 * shows it. The closure tests in lemmascript-backend.test.ts check each case's verdict and wording; the differential test
 * runs every case through the ast_grep implementation closures.ts replaced and through closures.ts, and compares them.
 */

/** TypeScript source, one line per argument. */
export const lines = (...source: string[]) => `${source.join("\n")}\n`;
/** One closure that captures what it may not, in the smallest function that does it. */
export const refused: Record<string, string> = {
    "a let nothing reassigns": lines("export function f(): number {", "  let n = 1;", "  const g = (x: number): number => x + n;", "  return g(1);", "}"),
    "a var": lines("export function f(): number {", "  var n = 1;", "  const g = (x: number): number => x + n;", "  return g(1);", "}"),
    "a let reassigned after the closure reads it": lines("export function f(): number {", "  let n = 1;", "  const g = (x: number): number => x + n;", "  n = 5;", "  return g(1);", "}"),
    "a const that holds an array pushed to through a call": lines("function push1(a: number[]): void { a.push(1); }", "export function f(): number {", "  const arr: number[] = [];", "  const g = (k: number): number => arr.length + k;", "  push1(arr);", "  return g(0);", "}"),
    "a const that is a call result": lines("export function f(x: number): number {", "  const n = Math.abs(x);", "  const g = (y: number): number => y + n;", "  return g(1);", "}"),
    "a module-level const": lines("const base = 10;", "export function f(): number {", "  const g = (y: number): number => y + base;", "  return g(1);", "}"),
    "an array parameter": lines("export function f(xs: number[]): number {", "  const g = (y: number): number => y + xs.length;", "  return g(1);", "}"),
    "a parameter with no annotation": lines("export function f(n): number {", "  const g = (y: number): number => y + n;", "  return g(1);", "}"),
};
export const accepted: Record<string, string> = {
    "a const bound to a number literal": lines("export function f(): number {", "  const k = 3;", "  const g = (x: number): number => x + k;", "  return g(1);", "}"),
    "a primitive parameter of the enclosing function": lines("export function f(n: number): number {", "  const g = (x: number): number => x + n;", "  return g(1);", "}"),
    "its own parameters and variables": lines("export function f(): number {", "  const g = (x: number): number => { let t = x; t = t + 1; return t; };", "  return g(1);", "}"),
    "no closure at all": lines("export function f(a: number[]): number {", "  let n = 0;", "  n = n + a.length;", "  return n;", "}"),
};

export const spotFile = lines(
    "import { describe, it, test } from \"node:test\";",
    "import * as runner from \"node:test\";",
    "import assert from \"node:assert/strict\";",
    "import { double } from \"./double.ts\";",
    "",
    "// pdd_spot: 2 doubles to 4.",
    "//@ ensures \\result === 4",
    "export function spotDouble(): number {",
    "  return double(2);",
    "}",
    "test(\"spotDouble\", () => assert.equal(spotDouble(), 4));",
    "test.skip(\"later\", async () => { assert.equal(spotDouble(), 4); });",
    "describe(\"group\", () => { it(\"inner\", function () { assert.equal(spotDouble(), 4); }); });",
    "runner.test.skip(\"through the namespace\", () => assert.equal(spotDouble(), 4));",
);
/** A callback lsc 0.6.6 reads too: the `//@ verify` opens the arrow's full text, its leading comments, though in the statement it follows the comma. */
export const leadingVerify = lines("test(\"z\",//@ verify", "() => {", "  const xs = [1];", "  const g = (k: number): number => xs.length + k;", "  assert.equal(g(0), 1);", "});");
/** A callback lsc 0.6.6 does read: an arrow argument of a module-scope call that carries a `//@ verify` line. */
export const verifiedCallback = lines("test(\"x\", () => {", "  //@ verify", "  const xs = [1];", "  const g = (k: number): number => xs.length + k;", "  assert.equal(g(0), 1);", "});");

/** SPOT-file layouts whose closures lsc does read, by the file each is in: the check flags a closure in each. */
export const spotFlagged: Record<string, [string, string]> = {
    "a closure inside an exported function of a test file": ["capture.test.ts", spotFile + lines("export function spotCount(): number {", "  const xs = [1];", "  const g = (k: number): number => xs.length + k;", "  return g(0);", "}")],
    "a module-scope arrow no node:test call is handed": ["helper.test.ts", spotFile + lines("const check = (): void => assert.equal(spotDouble(), 4);", "check();")],
    "a node:test call inside an exported function": ["inner.test.ts", spotFile + lines("export function spotRun(): number {", "  test(\"x\", () => assert.equal(spotDouble(), 4));", "  return 1;", "}")],
    "a test function of the file's own, not node:test's": ["own.test.ts", lines("import assert from \"node:assert/strict\";", "function test(name: string, run: () => void): void { run(); }", "test(\"x\", () => assert.equal(1, 1));")],
    "node:test callbacks in a file that isn't a test file": ["code.ts", spotFile],
    "a callback with a //@ verify line, which lsc extracts as a function": ["verified.test.ts", spotFile + verifiedCallback],
    "a node:test call that isn't a statement of its own": ["bound.test.ts", spotFile + lines("const run = test(\"y\", () => assert.equal(spotDouble(), 4));")],
    "a //@ verify in the leading comments of the callback, after the comma on the call's line": ["trivia.test.ts", spotFile + leadingVerify],
};

/** A function that uses module-scope state, which lsc translates as a binding that never changes. */
export const recordProbe = lines("const log: number[] = [];", "//@ ensures \\result === 0", "export function record(n: number): number { log.push(n); return log.length - 1; }");
export const routesProbe = lines(
    "const prepared = new Map<string, \"prepared\" | \"committed\" | \"aborted\">();",
    "export function prepare(txId: string, canCommit: boolean): \"yes\" | \"no\" { if (!canCommit) { prepared.set(txId, \"aborted\"); return \"no\"; } prepared.set(txId, \"prepared\"); return \"yes\"; }",
    "export function commit(txId: string): \"ok\" { if (prepared.get(txId) === \"prepared\") prepared.set(txId, \"committed\"); return \"ok\"; }",
    "export function abort(txId: string): \"ok\" { if (prepared.get(txId) !== \"committed\") prepared.set(txId, \"aborted\"); return \"ok\"; }",
);
export const moduleStateRefused: Record<string, [string, RegExp]> = {
    "a const array pushed to": [recordProbe, /`record` mentions `log`, a module-scope `const` declared on line 1 whose value isn't a primitive literal or a function/],
    "a let counter": [lines("let count = 0;", "export function next(): number { count = count + 1; return count; }"), /`next` mentions `count`, a module-scope `let` declared on line 1/],
    "a let bound to a function and reassigned": [lines("let pick = (x: number): number => x;", "pick = (x: number): number => x + 1;", "export function choose(x: number): number { return pick(x); }"), /`choose` mentions `pick`, a module-scope `let` declared on line 1/],
    "an import no file of the repository answers": [lines("import { items } from \"./store\";", "export function size(): number { return items.length; }"), /`size` mentions `items`, imported on line 1 from `\.\/store`, which no relative path or tsconfig `paths` alias leads to a TypeScript file of the repository/],
    "a binding a nested block shadows only in that block": [lines("const cache = new Map<number, number>();", "export function f(x: number): number {", "  if (x > 0) { const cache = 1; return cache; }", "  return cache.size;", "}"), /`f` mentions `cache`, a module-scope `const`/],
};
export const checkoutReducer = lines(
    "export type Mode = \"editing\" | \"submitting\" | \"error\" | \"done\";",
    "export interface CheckoutState { mode: Mode; requestId: number; lastSent: number; error: string | null; charges: number }",
    "export type CheckoutEvent =",
    "  | { kind: \"submit\" }",
    "  | { kind: \"reply-ok\"; requestId: number }",
    "  | { kind: \"reply-fail\"; requestId: number; message: string }",
    "  | { kind: \"timeout\"; requestId: number }",
    "  | { kind: \"edit\" };",
    "",
    "export const initial: CheckoutState = { mode: \"editing\", requestId: 0, lastSent: 0, error: null, charges: 0 };",
    "",
    "export function checkoutReducer(s: CheckoutState, e: CheckoutEvent): CheckoutState {",
    "  switch (e.kind) {",
    "    case \"submit\":",
    "      if (s.mode === \"submitting\" || s.mode === \"done\") return s;",
    "      return { ...s, mode: \"submitting\", requestId: s.requestId + 1, lastSent: s.requestId + 1, error: null };",
    "    case \"reply-ok\":",
    "      if (s.mode !== \"submitting\" || e.requestId !== s.lastSent) return s;",
    "      return { ...s, mode: \"done\", charges: s.charges + 1 };",
    "    case \"reply-fail\":",
    "    case \"timeout\":",
    "      if (s.mode !== \"submitting\" || e.requestId !== s.lastSent) return s;",
    "      return { ...s, mode: \"error\", error: e.kind === \"timeout\" ? \"The payment service didn't answer.\" : e.message };",
    "    case \"edit\":",
    "      return s.mode === \"submitting\" ? s : { ...s, mode: \"editing\", error: null };",
    "  }",
    "}",
);
export const moduleStateAccepted: Record<string, string> = {
    "a const bound to a primitive literal": lines("const LIMIT = 10;", "export function cap(x: number): number { let r = x; if (r > LIMIT) { r = LIMIT; } return r; }"),
    "a call to a module function": lines("function double(x: number): number { return x * 2; }", "export function quad(x: number): number { return double(double(x)); }"),
    "a call to a module const bound to an arrow function": lines("const double = (x: number): number => x * 2;", "export function quad(x: number): number { return double(double(x)); }"),
    "a class used only as a type": lines("class Box { v: number = 0; }", "export function value(b: Box): number { const c: Box = b; return (c as Box).v; }"),
    "a reducer that uses only its parameters, beside a module const it doesn't mention": checkoutReducer,
    "a parameter or a local named like the module's state": lines("const state = new Map<string, number>();", "export function add(state: number, by: number): number { return state + by; }", "export function size(): number { const state = [1]; return state.length; }"),
};

/** A repository whose src/lib holds helpers of every kind an import can name, with a tsconfig alias `@lib/*` for src/lib. */
export const helperRepository: Record<string, string> = {
    "tsconfig.json": "{\n  // the alias the imports below use\n  \"compilerOptions\": { \"baseUrl\": \".\", \"paths\": { \"@lib/*\": [\"src/lib/*\"] }, },\n}\n",
    "src/lib/helpers.ts": lines(
        "export function clampCount(n: number): number { return n < 0 ? 0 : n; }",
        "export const twice = (x: number): number => x * 2;",
        "export const LIMIT = 3;",
        "export let total = 0;",
        "export const items: number[] = [];",
        "let counter = 0;",
        "export function next(): number { counter = counter + 1; return counter; }",
        "//@ ensures \\result >= 0",
        "export function dec(n: number): number { return n - 1; }",
        "export class Box { v: number = 0; }",
        "//@ ensures \\result.length === count",
        "export function take(xs: number[], count: number): number[] {",
        "  //@ type count nat",
        "  return xs.slice(0, count);",
        "}",
    ),
    "src/lib/index.ts": lines("export { clampCount, next as tick } from \"./helpers\";", "export * from \"./more\";"),
    "src/lib/more.ts": lines("export function more(x: number): number { return x + 1; }"),
    "src/lib/broken.ts": lines("export { gone } from \"./nowhere\";"),
};
export const importsAllowed: Record<string, string> = {
    "a reducer that calls a helper through a relative import": lines("import { clampCount } from \"./lib/helpers\";", "export type State = { count: number };", "export function step(s: State): State { return { count: clampCount(s.count + 1) }; }"),
    "a const arrow function through a tsconfig alias": lines("import { twice } from \"@lib/helpers\";", "export function quad(x: number): number { return twice(twice(x)); }"),
    "a primitive constant, named as the compiled .js": lines("import { LIMIT } from \"./lib/helpers.js\";", "export function cap(x: number): number { return x > LIMIT ? LIMIT : x; }"),
    "functions handed on by an index's re-export and export *": lines("import { clampCount, more } from \"./lib\";", "export function f(x: number): number { return more(clampCount(x)); }"),
    "a type-only import, and a class used only as a type, in a closure too": lines("import type { Box } from \"./lib/helpers\";", "import { Box as Crate } from \"@lib/helpers\";", "export function weigh(b: Box, c: Crate, n: number): number {", "  const g = (x: Box): number => x.v + n;", "  return g(b) + c.v;", "}"),
};
export const importsRefused: Record<string, [string, RegExp]> = {
    "an export let": [lines("import { total } from \"./lib/helpers\";", "export function read(): number { return total; }"), /`read` mentions `total`, imported on line 1 from `\.\/lib\/helpers`, which src\/lib\/helpers\.ts declares as a `let` on line 4, so that module may reassign it/],
    "an exported const array": [lines("import { items } from \"@lib/helpers\";", "export function size(): number { return items.length; }"), /`size` mentions `items`, imported on line 1 from `@lib\/helpers`, which src\/lib\/helpers\.ts declares on line 5 as a `const` whose value isn't a primitive literal or a function/],
    "a helper with state of its own": [lines("import { next } from \"./lib/helpers\";", "export function diff(): number { const a = next(); const b = next(); return a - b; }"), /`diff` mentions `next`, imported on line 1 from `\.\/lib\/helpers`, whose `next` in src\/lib\/helpers\.ts isn't a function of its arguments alone \(line 7: `next` mentions `counter`/],
    "a helper with state, renamed by a re-export": [lines("import { tick } from \"./lib\";", "export function diff(): number { return tick() - tick(); }"), /`diff` mentions `tick`, imported on line 1 from `\.\/lib`, whose `next` in src\/lib\/helpers\.ts isn't a function of its arguments alone/],
    "a helper whose contract the unit doesn't prove": [lines("import { dec } from \"./lib/helpers\";", "export function use(n: number): number { return dec(n); }"), /`use` mentions `dec`, imported on line 1 from `\.\/lib\/helpers`, whose `dec` in src\/lib\/helpers\.ts carries a `\/\/@` contract, which lsc turns into an axiom of the importing file's Lean that nothing in this unit proves: add src\/lib\/helpers\.ts to the unit/],
    "a helper that types a parameter with //@ type": [lines("import { take } from \"./lib/helpers\";", "export function first(xs: number[]): number[] { return take(xs, 1); }"), /`first` mentions `take`, imported on line 1 from `\.\/lib\/helpers`, whose `take` in src\/lib\/helpers\.ts gives its parameter `count` the type `nat` \(line 13\) with a `\/\/@ type` line, which the importing file's Lean drops: lsc writes an opaque `take` over the types TypeScript declares, and its `\/\/@` contract as an axiom over every value of them, values the proof never covered, which can prove anything \(upstream LemmaScript#469\)\. Drop the `\/\/@ type` line and state the bound as a `\/\/@ requires`, or don't import the function/],
    "a package": [lines("import { clamp } from \"lodash\";", "export function f(x: number): number { return clamp(x, 0, 1); }"), /`f` mentions `clamp`, imported on line 1 from `lodash`, which no relative path or tsconfig `paths` alias leads to a TypeScript file of the repository/],
    "a re-export that leads nowhere": [lines("import { gone } from \"./lib/broken\";", "export function f(): number { return gone(); }"), /`f` mentions `gone`, imported on line 1 from `\.\/lib\/broken`, which src\/lib\/broken\.ts re-exports from `\.\/nowhere`, which doesn't lead to a TypeScript file of the repository/],
    "a namespace import": [lines("import * as helpers from \"./lib/helpers\";", "export function f(x: number): number { return helpers.clampCount(x); }"), /`f` mentions `helpers`, imported on line 1 from `\.\/lib\/helpers` as a whole module, whose members the check doesn't follow/],
    "a class used as a value": [lines("import { Box } from \"./lib/helpers\";", "export function f(): number { return new Box().v; }"), /`f` mentions `Box`, imported on line 1 from `\.\/lib\/helpers`, which src\/lib\/helpers\.ts declares as a class on line 10, used here as a value/],
};

/** An import from a package whose contract the file states beside it, as the lemmascript-typescript skill shows: an `//@ extern` on a type-only declaration. */
export const contracted = lines(
    "import roundHalfEven from \"round-half-even\";",
    "",
    "// The package's rounding, which the proof takes on trust: a type-only declaration, so nothing of it ships.",
    "//@ extern roundHalfEven",
    "//@ requires x >= 0",
    "//@ ensures \\result >= 0",
    "declare function roundHalfEvenContract(x: number): number;",
    "",
    "//@ requires priceCents >= 0",
    "//@ ensures \\result >= 0",
    "export function applyDiscount(priceCents: number, percent: number): number {",
    "  const p = percent < 0 ? 0 : percent > 90 ? 90 : percent;",
    "  const discounted = priceCents - p;",
    "  return roundHalfEven(discounted < 0 ? 0 : discounted);",
    "}",
);
/** A named import whose contract the file states beside it. */
export const externNamed = lines("import { v4 } from \"uuid\";", "//@ extern v4", "//@ ensures \\result.length > 0", "declare function v4Contract(): string;", "export function newId(): string { return v4(); }");
/** A namespace import with a contract for its member `clampTo`, and `call` using it. */
export const externMember = (call: string) => lines("import * as m from \"mathlib\";", "//@ extern m.clampTo", "//@ requires hi >= 0", "//@ ensures \\result <= hi", "declare function clampToContract(x: number, hi: number): number;", `export function top(x: number): number { return ${call}; }`);
/** An `//@ extern` that no function declaration carries, so it states nothing lsc reads. */
export const externStray = lines("//@ extern roundHalfEven", "import roundHalfEven from \"round-half-even\";", "export function f(x: number): number { return roundHalfEven(x); }");

/** A name lsc's Lean may tie to another binding than TypeScript does, each with the line the check refuses and a pattern its reason matches. */
export const scopeRefused: Record<string, [string, number, RegExp]> = {
    "a block on its own that hides a local": [lines("export function f(): number {", "  const v = 1;", "  {", "    const v = 2;", "  }", "  return v;", "}"), 3, /^a block on its own, `\{ \}`, declares `v`\. lsc releases before 0\.6\.15 dropped the braces of such a block/],
    "a block on its own that hides a module binding": [lines("const w = 1;", "export function f(k: number): number {", "  {", "    const w = 2;", "    k = k + w;", "  }", "  return w;", "}"), 3, /^a block on its own, `\{ \}`, declares `w`/],
    "a block on its own with a new name": [lines("export function f(k: number): number {", "  {", "    const w = 2;", "    k = k + w;", "  }", "  return k;", "}"), 2, /^a block on its own, `\{ \}`, declares `w`/],
    "a block on its own in a loop": [lines("export function f(k: number): number {", "  let v = 1;", "  for (let i = 0; i < k; i++) {", "    {", "      const w = i;", "      v = v + w;", "    }", "  }", "  return v;", "}"), 4, /^a block on its own, `\{ \}`, declares `w`/],
    "an if body that declares a name again": [lines("export function f(k: number): number {", "  let v = 1;", "  if (k > 0) {", "    let v = 2;", "    v = v + 1;", "  }", "  return v;", "}"), 4, /^`v`, declared on line 4, hides the `v` declared on line 2\./],
    "a for body that declares a name again": [lines("export function f(k: number): number {", "  let v = 1;", "  for (let i = 0; i < k; i++) {", "    const v = i;", "    k = k + v;", "  }", "  return v;", "}"), 4, /^`v`, declared on line 4, hides the `v` declared on line 2\./],
    "a for counter that hides a local": [lines("export function f(k: number): number {", "  let i = 1;", "  for (let i = 0; i < k; i++) {", "    k = k + 1;", "  }", "  return i;", "}"), 3, /^`i`, the counter of the `for` on line 3, has the name of the `i` declared on line 2\. An earlier lsc declared a `for` loop's counter in the scope around the loop/],
    "a for counter named like a module binding": [lines("const i = 10;", "export function f(k: number): number {", "  let t = 0;", "  for (let i = 0; i < k; i++) {", "    t = t + 1;", "  }", "  return i + t - t;", "}"), 4, /^`i`, the counter of the `for` on line 4, has the name of the `i` declared on line 1\./],
    "a catch clause that hides a local": [lines("export function f(k: number): number {", "  const e = 1;", "  try {", "    k = k + 1;", "  } catch (e) {", "    k = 0;", "  }", "  return e + k;", "}"), 5, /^`e`, declared on line 5, hides the `e` declared on line 2\./],
    "a closure parameter that hides a capture": [lines("export function f(k: number): number {", "  const v = 1;", "  const g = (v: number): number => v + 1;", "  return g(k) + v;", "}"), 3, /^`v`, declared on line 3, hides the `v` declared on line 2\./],
    "a closure body that declares a name again": [lines("export function f(k: number): number {", "  const v = 1;", "  const g = (x: number): number => { const v = 2; return x + v; };", "  return g(k) + v;", "}"), 3, /^`v`, declared on line 3, hides the `v` declared on line 2\./],
    "a nested function's parameter that hides a local": [lines("export function f(k: number): number {", "  const v = 1;", "  function g(v: number): number { return v * 2; }", "  return g(k) + v;", "}"), 3, /^`v`, declared on line 3, hides the `v` declared on line 2\./],
    "a switch case's block": [lines("export function f(s: string): number {", "  switch (s) {", "    case \"a\": {", "      const w = 2;", "      return w;", "    }", "    default:", "      return 0;", "  }", "}"), 3, /^a block on its own, `\{ \}`, declares `w`/],
};
/** Scopes lsc keeps as TypeScript does, or names no other binding shares. */
export const scopeAccepted: Record<string, string> = {
    "an if body that declares a new name": lines("export function f(k: number): number {", "  let v = 1;", "  if (k > 0) {", "    const w = 2;", "    v = v + w;", "  }", "  return v;", "}"),
    "a block on its own that declares nothing": lines("export function f(k: number): number {", "  {", "    k = k + 1;", "  }", "  return k;", "}"),
    "two for loops that reuse their counter's name": lines("export function f(k: number): number {", "  let t = 0;", "  for (let i = 0; i < k; i++) { t = t + i; }", "  for (let i = 0; i < k; i++) { t = t + i; }", "  return t;", "}"),
    "a for-of variable named like a module binding": lines("const x = 1;", "export function f(xs: number[]): number {", "  let t = 0;", "  for (const x of xs) { t = t + x; }", "  return t;", "}"),
    "a parameter and a local named like a module binding": lines("const state = new Map<string, number>();", "export function add(state: number, by: number): number { return state + by; }", "export function size(): number { const state = [1]; return state.length; }"),
    "two closures with the same parameter name": lines("export function f(k: number): number {", "  const g = (x: number): number => x + 1;", "  const h = (x: number): number => x * 2;", "  return g(k) + h(k);", "}"),
    "a switch case with no block": lines("export function f(s: string): number {", "  switch (s) {", "    case \"a\":", "      return 2;", "    default:", "      return 0;", "  }", "}"),
};
