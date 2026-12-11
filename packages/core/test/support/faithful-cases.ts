/**
 * The faithful subset's cases: for each entry of faithful-subset.json, TypeScript it admits and TypeScript it refuses;
 * the regression rows, each a mistranslation of lsc's in its smallest form; and the differential families, programs
 * over the subset with the inputs Node and the Lean lsc generates both run. lemmascript-faithful.test.ts checks every
 * verdict, and lemmascript-faithful-differential.test.ts runs the families and rows through Node and Lean.
 */

/** TypeScript source, one line per argument. */
export const lines = (...source: string[]) => `${source.join("\n")}\n`;

/** A value handed to a function: a JavaScript value, or one Lean writes differently. */
export type Value = number | bigint | string | boolean | undefined | Value[] | { readonly [field: string]: Value } | Some | Variant;
/** An optional parameter's value: `some v` in Lean, `v` in JavaScript. */
export type Some = { readonly some: Value };
/** A string-literal union's member: `Type.member` in Lean, the string in JavaScript. */
export type Variant = { readonly variant: string; readonly of: string };
export const some = (value: Value): Some => ({ some: value });
export const variant = (of: string, member: string): Variant => ({ variant: member, of });

/** One call: the function's name and its arguments. */
export type Call = readonly [name: string, args: readonly Value[]];

/** A program of the subset with the calls that run it: `source` is one file, `files` any others it imports. */
export type Family = { readonly source: string; readonly files?: Record<string, string>; readonly calls: readonly Call[]; readonly file?: string };

// ── Entries: what each admits and refuses ──────────────────────────────────────────────────────────────────────────

/** For each entry id, sources it admits, and sources it refuses with the entry (or syntax kind) the refusal names. */
export const entryCases: Record<string, { admits: string[]; refuses: [source: string, construct: string][] }> = {
    "import": {
        admits: [lines("import { double } from \"./double.ts\";", "export function f(x: number): number {", "  return double(x);", "}")],
        refuses: [[lines("import \"./setup.ts\";", "export function f(x: number): number {", "  return x;", "}"), "import"]],
    },
    "type-declaration": {
        admits: [lines("export type Kind = \"file\" | \"link\";", "export interface Entry { name: string; kind: Kind }", "export function f(e: Entry): string {", "  return e.name;", "}")],
        refuses: [[lines("export function f(x: number): number {", "  type T = number;", "  const y: T = x;", "  return y;", "}"), "type-declaration"]],
    },
    "function-declaration": {
        admits: [
            lines("function g(x: number): number {", "  return x + 1;", "}", "export function f(x: number): number {", "  return g(x);", "}"),
            // lsc writes a function with an //@ extern line of its own name as an opaque, translating none of its body.
            lines("// TRUSTED: JavaScript's own parseInt and String.fromCodePoint read the digits as a character.", "//@ extern hexCharacter", "export function hexCharacter(digits: string): string {", "  return String.fromCodePoint(parseInt(digits, 16));", "}"),
            // A declare function with an //@ extern line of its own name is the contract of an opaque of that name.
            lines("// TRUSTED: the digits as a character.", "//@ extern hexCharacter", "declare function hexCharacter(digits: string): string;", "export function f(digits: string): string {", "  return hexCharacter(digits);", "}"),
        ],
        refuses: [
            [lines("// TRUSTED: the digits as a character.", "//@ extern other", "export function hexCharacter(digits: string): string {", "  return String.fromCodePoint(parseInt(digits, 16));", "}"), "function-declaration"],
            [lines("export function hexCharacter(digits: string): string {", "  return digits;", "}", "export function f(digits: string): string {", "  //@ extern hexCharacter", "  return hexCharacter(digits);", "}"), "function-declaration"],
            // lsc's grammar has one space between //@ and extern: it doesn't read this line, so it translates the body.
            [lines("// TRUSTED: the digits as a character.", "//@  extern hexCharacter", "export function hexCharacter(digits: string): string {", "  return String.fromCodePoint(parseInt(digits, 16));", "}"), "property"],
            // The same grammar for a declare function: lsc reads no extern in a line with two spaces, and one naming
            // hexCharacter.of is an opaque of that other name, so neither is a contract of hexCharacter.
            [lines("// TRUSTED: the digits as a character.", "//@  extern hexCharacter", "declare function hexCharacter(digits: string): string;", "export function f(digits: string): string {", "  return hexCharacter(digits);", "}"), "function-declaration"],
            [lines("// TRUSTED: the digits as a character.", "//@ extern hexCharacter.of", "declare function hexCharacter(digits: string): string;", "export function f(digits: string): string {", "  return hexCharacter(digits);", "}"), "function-declaration"],
            [lines("export function f(x: number, n = x + 1): number {", "  return n;", "}"), "function-declaration"],
            [lines("export async function f(x: number): Promise<number> {", "  return x;", "}"), "function-declaration"],
            [lines("export function* f(x: number): Generator<number> {", "  yield x;", "}"), "function-declaration"],
            [lines("export function f(x: number): number {", "  const v = 1;", "  if (x > 0) {", "    const v = 2;", "    return v;", "  }", "  return v;", "}"), "function-declaration"],
            [lines("const i = 10;", "export function f(): number {", "  let s = 0;", "  for (let i = 0; i < 3; i++) {", "    s = s + i;", "  }", "  return s;", "}"), "function-declaration"],
            [lines("export function f({ x }: { x: number }): number {", "  return x;", "}"), "function-declaration"],
            [lines("export function f(...xs: number[]): number {", "  return xs.length;", "}"), "function-declaration"],
        ],
    },
    "module-const": {
        admits: [lines("const LIMIT = 10;", "export function f(x: number): boolean {", "  return x < LIMIT;", "}")],
        refuses: [
            [lines("const log: number[] = [];", "export function f(x: number): number {", "  return x;", "}"), "module-const"],
            [lines("let n = 1;", "export function f(x: number): number {", "  return x;", "}"), "module-const"],
        ],
    },
    "test-call": {
        admits: [lines("import { test } from \"node:test\";", "import assert from \"node:assert/strict\";", "export function spotOne(): number {", "  return 1;", "}", "test(\"spotOne\", () => assert.equal(spotOne(), 1));")],
        refuses: [[lines("import { test } from \"node:test\";", "export function spotOne(): number {", "  return 1;", "}", "spotOne();"), "test-call"]],
    },
    "block": {
        admits: [lines("export function f(x: number): number {", "  if (x > 0) {", "    return 1;", "  }", "  return 0;", "}")],
        refuses: [[lines("export function f(x: number): number {", "  const v = 1;", "  {", "    const w = 2;", "  }", "  return v + x;", "}"), "block"]],
    },
    "return": {
        admits: [lines("export function f(): number {", "  return 1;", "}")],
        refuses: [[lines("export function f(): void {", "  return;", "}"), "return"]],
    },
    "if": {
        admits: [lines("export function f(p: boolean): number {", "  if (p) return 1;", "  else return 2;", "}")],
        refuses: [[lines("export function f(x: number): number {", "  if (x) return 1;", "  return 2;", "}"), "if"]],
    },
    "while": {
        admits: [lines("export function f(n: number): number {", "  //@ requires n >= 0", "  let i = 0;", "  while (i < n) {", "    //@ invariant i <= n", "    //@ decreases n - i", "    i = i + 1;", "  }", "  return i;", "}")],
        refuses: [[lines("export function f(n: number): number {", "  let i = n;", "  while (i) {", "    i = i - 1;", "  }", "  return i;", "}"), "while"]],
    },
    "for": {
        admits: [lines("export function f(n: number): number {", "  let s = 0;", "  for (let i = 0; i < n; i++) {", "    //@ decreases n - i", "    s = s + i;", "  }", "  return s;", "}")],
        refuses: [[lines("export function f(n: number): number {", "  let s = 0;", "  let i = 0;", "  for (; i < n; i++) {", "    s = s + i;", "  }", "  return s;", "}"), "for"]],
    },
    "break": {
        admits: [
            lines("export function f(xs: number[], v: number): number {", "  //@ type i nat", "  let i = 0;", "  while (i < xs.length) {", "    //@ invariant i <= xs.length", "    //@ decreases xs.length - i", "    //@ done_with true", "    if (xs[i]! === v) break;", "    i = i + 1;", "  }", "  return i;", "}"),
            lines("export function f(n: number): number {", "  let s = 0;", "  for (let i = 0; i < n; i++) {", "    //@ decreases n - i", "    //@ done_with true", "    if (s > 10) {", "      s = s + 1;", "      break;", "    }", "    s = s + i;", "  }", "  return s;", "}"),
        ],
        // TypeScript itself refuses a break with no loop around it; the rule refuses it too.
        refuses: [[lines("export function f(): number {", "  break;", "  return 1;", "}"), "break"]],
    },
    "continue": {
        admits: [
            lines("export function f(n: number): number {", "  let s = 0;", "  for (let i = 0; i < n; i++) {", "    //@ decreases n - i", "    if (i === 2) continue;", "    s = s + i;", "  }", "  return s;", "}"),
            lines("export function f(n: number): number {", "  //@ type n nat", "  //@ type i nat", "  let i = 0;", "  let s = 0;", "  while (i < n) {", "    //@ invariant i <= n", "    //@ decreases n - i", "    i = i + 1;", "    if (i === 3) continue;", "    s = s + i;", "  }", "  return s;", "}"),
        ],
        refuses: [[lines("export function f(): number {", "  continue;", "  return 1;", "}"), "continue"]],
    },
    "local-declaration": {
        admits: [
            lines("export function f(x: number): number {", "  const a = x + 1;", "  let b = a;", "  b = b * 2;", "  return b;", "}"),
            // A natural-number name given a value lsc's Lean holds as a natural number: a parameter of a `//@ type nat` alias,
            // a callee's `\\result nat` (with no requires), a `//@ type nat` field, a const bound to one, or `+` of them.
            lines("/** An offset. */", "//@ type nat", "type Index = number;", "export function f(s: string, start: Index): number {", "  //@ type at nat", "  let at = start;", "  at = at + s.length;", "  return at;", "}"),
            lines("function g(s: string): number {", "  //@ type \\result nat", "  return s.length;", "}", "export function f(s: string): number {", "  //@ type k nat", "  //@ type j nat", "  const m = g(s);", "  const k = g(s) + 1;", "  let j = m;", "  j = k * 2;", "  return j;", "}"),
            lines("export interface Span {", "  end: number; //@ type nat", "}", "export function f(span: Span, c: boolean): number {", "  //@ type at nat", "  let at = span.end;", "  at = c ? at + 2 : span.end + 1;", "  return at;", "}"),
            // A `nat[]` type line types an array, not a natural-number name.
            lines("export function f(n: number): number[] {", "  //@ type found nat[]", "  const found: number[] = [];", "  return found;", "}"),
        ],
        refuses: [
            [lines("function g(s: string): number {", "  //@ type \\result nat", "  //@ requires s.length > 0", "  return s.length - 1;", "}", "export function f(s: string): number {", "  //@ type k nat", "  const k = g(s);", "  return k;", "}"), "local-declaration"],
            [lines("export interface Span {", "  end: number;", "}", "export function f(span: Span): number {", "  //@ type at nat", "  let at = span.end;", "  return at;", "}"), "local-declaration"],
            [lines("export function f(x: number): number {", "  var a = x;", "  return a;", "}"), "local-declaration"],
            [lines("export function f(x: number): number {", "  let a: number;", "  a = x;", "  return a;", "}"), "local-declaration"],
            [lines("export function f(xs: number[]): number {", "  const [a] = xs;", "  return a ?? 0;", "}"), "local-declaration"],
        ],
    },
    "assignment": {
        admits: [
            // `while (b)` with b given its value E just before the loop and again last in the body knows what E says.
            lines("function isSpace(c: string): boolean {", "  return c === \" \";", "}", "export function f(s: string, from: number, end: number): number {", "  //@ type from nat", "  //@ type end nat", "  //@ type e nat", "  let e = end;", "  let trailing = e > from && isSpace(s.slice(e - 1, e));", "  while (trailing) {", "    //@ decreases e", "    e = e - 1;", "    trailing = e > from && isSpace(s.slice(e - 1, e));", "  }", "  return e;", "}"),
            lines("export function f(x: number): number {", "  let a = x;", "  a = a + 1;", "  a++;", "  return a;", "}"),
            // A chain of consts of the function, however long, holds a natural number when each step does.
            lines("export interface Span {", "  end: number; //@ type nat", "}", "export function f(span: Span): number {", "  //@ type at nat", "  let at = 0;", "  const a = at + span.end;", "  const b = a + span.end;", "  const c = b + span.end;", "  const d = c + span.end;", "  const e = d + span.end;", "  const g = e + span.end;", "  const h = g + span.end;", "  const k = h + span.end;", "  const m = k + span.end;", "  const n = m + span.end;", "  at = n + 1;", "  return at;", "}"),
            // A `//@ invariant` holds at the top of the loop's body, so `depth >= 1` and the else of `depth === 1` give 2.
            lines("export function f(s: string): number {", "  //@ type depth nat", "  //@ type at nat", "  let depth = 1;", "  let at = 0;", "  while (at < s.length) {", "    //@ invariant depth >= 1", "    //@ decreases s.length - at", "    if (s.slice(at, at + 1) === \"(\") depth = depth + 1;", "    else if (s.slice(at, at + 1) === \")\") {", "      if (depth === 1) at = s.length;", "      else depth = depth - 1;", "    }", "    at = at + 1;", "  }", "  return depth;", "}"),
        ],
        refuses: [
            // A continue skips the last assignment, so the head can see a stale b.
            [lines("function isSpace(c: string): boolean {", "  return c === \" \";", "}", "export function f(s: string, from: number, end: number): number {", "  //@ type from nat", "  //@ type end nat", "  //@ type e nat", "  let e = end;", "  let trailing = e > from && isSpace(s.slice(e - 1, e));", "  while (trailing) {", "    //@ decreases e", "    if (e === 0) continue;", "    e = e - 1;", "    trailing = e > from && isSpace(s.slice(e - 1, e));", "  }", "  return e;", "}"), "assignment"],
            // The last assignment gives b another value than the one before the loop.
            [lines("function isSpace(c: string): boolean {", "  return c === \" \";", "}", "export function f(s: string, from: number, end: number): number {", "  //@ type from nat", "  //@ type end nat", "  //@ type e nat", "  let e = end;", "  let trailing = e > from && isSpace(s.slice(e - 1, e));", "  while (trailing) {", "    //@ decreases e", "    e = e - 1;", "    trailing = e >= from && isSpace(s.slice(e - 1, e));", "  }", "  return e;", "}"), "assignment"],
            // A write of E's name in the body comes before the read.
            [lines("function isSpace(c: string): boolean {", "  return c === \" \";", "}", "export function f(s: string, from: number, end: number): number {", "  //@ type from nat", "  //@ type end nat", "  //@ type e nat", "  let e = end;", "  let trailing = e > from && isSpace(s.slice(e - 1, e));", "  while (trailing) {", "    //@ decreases e", "    e = e - 1;", "    e = e - 1;", "    trailing = e > from && isSpace(s.slice(e - 1, e));", "  }", "  return e;", "}"), "assignment"],
            [lines("//@ type nat", "type Index = number;", "export function f(x: number): number {", "  //@ type at Index", "  let at: Index = 0;", "  at = x;", "  return at;", "}"), "assignment"],
            [lines("export function f(x: number): number {", "  x = x + 1;", "  return x;", "}"), "assignment"],
            // With no invariant, the else of `depth === 1` shows nothing: depth may be 0.
            [lines("export function f(s: string): number {", "  //@ type depth nat", "  //@ type at nat", "  let depth = 1;", "  let at = 0;", "  while (at < s.length) {", "    //@ decreases s.length - at", "    if (s.slice(at, at + 1) === \")\") {", "      if (depth === 1) at = s.length;", "      else depth = depth - 1;", "    }", "    at = at + 1;", "  }", "  return depth;", "}"), "assignment"],
            // A //@ type line comes before the alias it overrides: g's result is an integer in lsc's Lean.
            [lines("//@ type nat", "type Index = number;", "function g(): Index {", "  //@ type \\result int", "  return 0 - 1;", "}", "export function f(): number {", "  //@ type m nat", "  let m = 0;", "  m = g();", "  return m;", "}"), "assignment"],
            // A let of a `//@ type nat` alias is a natural number in lsc's Lean.
            [lines("//@ type nat", "type Index = number;", "export function f(x: number): number {", "  let at: Index = 0;", "  at = 0 - 1;", "  return at + x;", "}"), "assignment"],
            // An imported //@ type nat alias is a natural number in Lean too (offset.ts is a helper file of the cases).
            [lines("import type { Offset } from \"./offset.ts\";", "export function f(x: number): number {", "  let at: Offset = 0;", "  at = x;", "  return at;", "}"), "assignment"],
            // A requires' subtraction is Lean's too: `k - 1 >= 0` holds there for k = 0.
            [lines("export function f(k: number): number {", "  //@ type k nat", "  //@ requires k - 1 >= 0", "  //@ type m nat", "  let m = 0;", "  m = k - 1;", "  return m;", "}"), "assignment"],
            // An invariant's subtraction is Lean's, which stops at 0 for natural numbers: `k - 1 >= 0` holds there for k = 0.
            [lines("export function f(n: number): number {", "  //@ type n nat", "  //@ type k nat", "  //@ type t nat", "  let k = n;", "  let t = 0;", "  while (t < 1) {", "    //@ invariant k - 1 >= 0", "    //@ decreases 1 - t", "    k = k - 1;", "    t = t + 1;", "  }", "  return k;", "}"), "assignment"],
            // An invariant holds only until something it names is written.
            [lines("export function f(n: number): number {", "  //@ type k nat", "  //@ type n nat", "  let k = n;", "  while (k > 1) {", "    //@ invariant k >= 2", "    //@ decreases k", "    k = k - 1;", "    k = k - 1;", "    k = k - 1;", "  }", "  return k;", "}"), "assignment"],
            [lines("export function f(x: number): number {", "  x = x + 1;", "  return x;", "}"), "assignment"],
            // A natural-number name below 0 is 0 in Lean.
            [lines("export function f(): number {", "  //@ type i nat", "  let i = 0;", "  i = 0 - 1;", "  return i;", "}"), "assignment"],
            [lines("export function f(): number {", "  //@ type i nat", "  let i = 0;", "  i--;", "  return i;", "}"), "assignment"],
            [lines("export function f(x: number): number {", "  let a = x;", "  a += 1;", "  return a;", "}"), "assignment"],
        ],
    },
    "identifier": {
        admits: [lines("export function f(x: number): number | undefined {", "  if (x > 0) return x;", "  return undefined;", "}")],
        refuses: [
            [lines("export function f(x: number): boolean {", "  return x === NaN;", "}"), "identifier"],
            [lines("export function f(x: number): number {", "  return Math.max(x, 0);", "}"), "property"],
        ],
    },
    "number-literal": {
        admits: [
            lines("export function f(x: number): number {", "  return x + 9007199254740991;", "}"),
            // lsc reads each of these spellings as Node does, and writes its value in decimal: 1000, 1, 16, 1000 and 0.
            lines("export function f(x: number): number {", "  return x + 1e3 + 1.0 + 0x10 + 1_000 + 0.0;", "}"),
        ],
        refuses: [
            [lines("export function f(x: number): number {", "  return x + 1.5;", "}"), "number-literal"],
            [lines("export function f(x: number): number {", "  return x + 9007199254740992;", "}"), "number-literal"],
            // A legacy octal literal: Node reads 010 as 8, and lsc reads its spelling as 10.
            [lines("export function f(x: number): number {", "  return x + 010;", "}"), "number-literal"],
        ],
    },
    "string-literal": {
        admits: [lines("export function f(s: string): string {", "  return s + \"é☃\";", "}")],
        refuses: [[lines("export function f(s: string): number {", "  return (s + \"😀\").length;", "}"), "string-literal"]],
    },
    "astral-range": {
        admits: [
            lines("export function f(c: string): boolean {", "  return c >= \"\\u{1d49c}\" && c <= \"\\u{1d59f}\";", "}"),
            lines("export function f(c: string): boolean {", "  return \"\\u{1d49b}\" < c && \"\\u{1d5a0}\" > c;", "}"),
            lines("export function f(c: string): boolean {", "  return (c > \"\\u{1d49b}\") && (\"\\u{1d59f}\" >= c);", "}"),
            // As the Lean marker scan reads a letter of Lean's script range: one pair among other tests.
            lines("export function f(u: string): boolean {", "  return (u >= \"\\u{1d49c}\" && u <= \"\\u{1d59f}\") || (u >= \"a\" && u <= \"z\");", "}"),
        ],
        refuses: [
            // One comparison alone: a string that starts in U+E000 to U+FFFF is after it in JavaScript's UTF-16 order and
            // before it in Lean's order of code points.
            [lines("export function f(c: string): boolean {", "  return c >= \"\\u{1d49c}\";", "}"), "astral-range"],
            [lines("export function f(c: string): boolean {", "  return c < \"\\u{1d59f}\";", "}"), "astral-range"],
            // A pair whose other bound is in the BMP, or outside it with a second character.
            [lines("export function f(c: string): boolean {", "  return c >= \"a\" && c <= \"\\u{1d59f}\";", "}"), "astral-range"],
            [lines("export function f(c: string): boolean {", "  return c >= \"\\u{1d49c}\" && c <= \"\\u{1d59f}\\u{1d59f}\";", "}"), "astral-range"],
            // A pair joined by ||, two bounds of the same side, or bounds on two strings.
            [lines("export function f(c: string): boolean {", "  return c < \"\\u{1d49c}\" || c > \"\\u{1d59f}\";", "}"), "astral-range"],
            [lines("export function f(c: string): boolean {", "  return c >= \"\\u{1d49c}\" && c > \"\\u{1d4a0}\";", "}"), "astral-range"],
            [lines("export function f(c: string, d: string): boolean {", "  return c >= \"\\u{1d49c}\" && d <= \"\\u{1d59f}\";", "}"), "astral-range"],
            // A pair inside a longer conjunction, which reads as (x && lo <= c) && c <= hi.
            [lines("export function f(p: boolean, c: string): boolean {", "  return p && c >= \"\\u{1d49c}\" && c <= \"\\u{1d59f}\";", "}"), "astral-range"],
            // Equality, and a character outside the BMP anywhere but a comparison.
            [lines("export function f(c: string): boolean {", "  return c === \"\\u{1d49c}\";", "}"), "astral-range"],
            [lines("export function f(s: string): number {", "  return (s + \"\\u{1d49c}\").length;", "}"), "string-literal"],
        ],
    },
    "boolean-literal": {
        admits: [lines("export function f(p: boolean): boolean {", "  return p === true;", "}")],
        refuses: [],
    },
    "template": {
        admits: [lines("export function f(s: string, n: number): string {", "  return `${s}:${n}`;", "}")],
        refuses: [[lines("export function f(p: boolean): string {", "  return `${p}`;", "}"), "template"]],
    },
    "arithmetic": {
        admits: [
            lines("export function f(x: number, y: number, s: string): string {", "  return s + (x * y - 3) + (x % 4);", "}"),
            // `e - 0` is `e` in Lean, whether lsc types `e` as a Nat or an Int, and in Node.
            lines("function keyOrder(): number[] {", "  return [2, 0, 1];", "}", "export function f(): number {", "  const order = keyOrder();", "  if (order.length < 2) return 0;", "  const p = order[0]! - 0;", "  const q = order[1]! - (0);", "  return p + q;", "}"),
            // A sum is at least its terms' least values: `w !== 0` and w, a natural number, give w >= 1.
            lines("//@ type nat", "type Index = number;", "function width(s: string, at: number): Index {", "  //@ type at nat", "  if (s.slice(at, at + 1) === \"'\") return 1;", "  return s.slice(at, at + 2) === \"b'\" ? 2 : 0;", "}", "export function f(s: string, at: number): number {", "  //@ type at nat", "  const w = width(s, at);", "  if (w === 0) return at;", "  const o = at + w - 1;", "  return o;", "}"),
            // `0 - 1` where lsc's Lean target is an integer: a let it writes as `let mut d : Int`, a value given to one, a return.
            lines("export function f(x: number, c: boolean): number {", "  let d = 0 - 1;", "  if (c) d = 0 - 2;", "  return x > 0 ? x + d : 0 - 1;", "}"),
        ],
        refuses: [
            // The rule admits only `0` as written: not 1, not a name that holds 0, not 0 - e, not -0, and not another spelling of
            // 0 such as 0.0 or 1e-400.
            [lines("function keyOrder(): number[] {", "  return [2, 0, 1];", "}", "export function f(): number {", "  const order = keyOrder();", "  if (order.length < 2) return 0;", "  const p = order[0]! - 1;", "  return p;", "}"), "arithmetic"],
            [lines("function keyOrder(): number[] {", "  return [2, 0, 1];", "}", "export function f(): number {", "  const order = keyOrder();", "  if (order.length < 2) return 0;", "  const z = 0;", "  const p = order[0]! - z;", "  return p;", "}"), "arithmetic"],
            [lines("function keyOrder(): number[] {", "  return [2, 0, 1];", "}", "export function f(): number {", "  const order = keyOrder();", "  if (order.length < 2) return 0;", "  const p = 0 - order[0]!;", "  return p;", "}"), "arithmetic"],
            [lines("function keyOrder(): number[] {", "  return [2, 0, 1];", "}", "export function f(): number {", "  const order = keyOrder();", "  if (order.length < 2) return 0;", "  const p = order[0]! - -0;", "  return p;", "}"), "arithmetic"],
            [lines("function keyOrder(): number[] {", "  return [2, 0, 1];", "}", "export function f(): number {", "  const order = keyOrder();", "  if (order.length < 2) return 0;", "  const p = order[0]! - 0.0;", "  return p;", "}"), "arithmetic"],
            [lines("function keyOrder(): number[] {", "  return [2, 0, 1];", "}", "export function f(): number {", "  const order = keyOrder();", "  if (order.length < 2) return 0;", "  const p = order[0]! - 1e-400;", "  return p;", "}"), "arithmetic"],
            // The element `e - 0` subtracts from is still read only where it is shown to be there.
            [lines("function keyOrder(): number[] {", "  return [2, 0, 1];", "}", "export function f(): number {", "  const order = keyOrder();", "  const p = order[0]! - 0;", "  return p;", "}"), "element-read"],
            // A //@ type line naming a //@ type nat alias makes the name a natural number, as the alias does.
            [lines("//@ type nat", "type Index = number;", "export function g(s: string): Index {", "  //@ type \\result Index", "  return s.length;", "}", "export function f(s: string): number {", "  const d = g(s) - 5;", "  return d;", "}"), "arithmetic"],
            [lines("//@ type nat", "type Index = number;", "export function f(): Index {", "  //@ type \\result Index", "  return 0 - 1;", "}"), "arithmetic"],
            [lines("//@ type nat", "type Index = number;", "function g(x: Index): number {", "  //@ type x Index", "  return x;", "}", "export function f(): number {", "  return g(0 - 1);", "}"), "arithmetic"],
            // An alias's //@ type annotation replaces its TypeScript type: a literal union typed nat is a Nat, and so is an
            // alias typed by a nat alias's name, or a field so typed.
            [lines("//@ type nat", "type A = 1 | 2;", "export function f(a: A): boolean {", "  return a - 2 < 0;", "}"), "arithmetic"],
            [lines("//@ type nat", "type Index = number;", "//@ type Index", "type B = number;", "export function f(b: B): boolean {", "  return b - 2 < 0;", "}"), "arithmetic"],
            [lines("//@ type nat", "type Index = number;", "export interface R {", "  n: number; //@ type Index", "}", "export function f(r: R): boolean {", "  return r.n - 2 < 0;", "}"), "arithmetic"],
            // lsc reads `//@ type` only after exactly one space: `//@  type \result int` overrides nothing.
            [lines("//@ type nat", "type Index = number;", "export function g(s: string): Index {", "  //@  type \\result int", "  return s.length;", "}", "export function f(s: string): number {", "  const d = g(s) - 5;", "  return d;", "}"), "arithmetic"],
            [lines("//@ type nat", "type Index = number;", "function width(s: string, at: number): Index {", "  //@ type at nat", "  if (s.slice(at, at + 1) === \"'\") return 1;", "  return s.slice(at, at + 2) === \"b'\" ? 2 : 0;", "}", "export function f(s: string, at: number): number {", "  //@ type at nat", "  const w = width(s, at);", "  const o = at + w - 1;", "  return o;", "}"), "arithmetic"],
            // lsc's Lean holds a `//@ type nat` alias's value, and a `//@ type nat` field, as natural numbers.
            [lines("//@ type nat", "type Index = number;", "function g(s: string): Index {", "  return s.length;", "}", "export function f(s: string): number {", "  const d = g(s) - 5;", "  return d;", "}"), "arithmetic"],
            [lines("//@ type nat", "type Index = number;", "export function f(start: Index): number {", "  const d = start - 5;", "  return d;", "}"), "arithmetic"],
            [lines("export interface Span {", "  start: number; //@ type nat", "}", "export function f(s: Span): number {", "  const d = s.start - 5;", "  return d;", "}"), "arithmetic"],
            // An element of an array of a `//@ type nat` alias is a natural number too: Lean's `Array Offset` holds Nats.
            [lines("//@ type nat", "type Offset = number;", "export function f(xs: Offset[], i: number): number {", "  //@ requires 0 <= i && i < xs.length", "  const d = xs[i]! - 5;", "  return d;", "}"), "arithmetic"],
            [lines("//@ type nat", "type Offset = number;", "export function f(xs: readonly Offset[]): number {", "  //@ requires xs.length > 0", "  const d = xs[0]! - 5;", "  return d;", "}"), "arithmetic"],
            [lines("import type { Offset } from \"./offset.ts\";", "export function f(xs: Array<Offset>): number {", "  //@ requires xs.length > 0", "  const d = xs[0]! - 5;", "  return d;", "}"), "arithmetic"],
            // A ?: that is an operand of arithmetic or a comparison is elaborated from its branches, a natural number when one is.
            [lines("export function f(c: boolean, s: string, x: number): number {", "  return (c ? s.length - 5 : 0 - 4) + x;", "}"), "arithmetic"],
            [lines("export function f(c: boolean, s: string): number {", "  return (c ? 0 - 3 : s.length) + 1;", "}"), "arithmetic"],
            [lines("export function f(c: boolean, s: string, x: number): boolean {", "  return (c ? s.length - 5 : 0 - 4) < x;", "}"), "arithmetic"],
            [lines("export function f(c: boolean, s: string): number {", "  let d = (c ? s.length - 5 : 0 - 4) + 1;", "  return d;", "}"), "arithmetic"],
            // A const lsc writes with no type, a let of a `//@ pure` function (also written with none), and a natural-number
            // target are no integer targets.
            [lines("//@ pure", "export function f(): boolean {", "  let x = 0 - 1;", "  return x < 0;", "}"), "arithmetic"],
            [lines("export function f(): number {", "  const e = 0 - 1;", "  return e;", "}"), "arithmetic"],
            [lines("export function f(): number {", "  //@ type k nat", "  let k = 0 - 1;", "  return k;", "}"), "local-declaration"],
            [lines("function g(n: number): number {", "  //@ type n nat", "  return n;", "}", "export function f(): number {", "  return g(0 - 1);", "}"), "arithmetic"],
            [lines("export function f(x: number, y: number): number {", "  return x / y;", "}"), "BinaryExpression"],
            [lines("export function f(x: number, y: number): number {", "  return x % y;", "}"), "arithmetic"],
            [lines("export function f(s: string): boolean {", "  return s.length - 3 < 0;", "}"), "arithmetic"],
            [lines("export function f(n: number): boolean {", "  //@ type n nat", "  return n - 1 < 0;", "}"), "arithmetic"],
            // lsc reads a requires' 010 as 10, so n may be 10 there and 9 - n stops at 0, where Node's -1 is below it.
            [lines("export function f(n: number): boolean {", "  //@ type n nat", "  //@ requires n <= 010", "  return 9 - n < 0;", "}"), "arithmetic"],
            // A name bound to a length, a literal or a natural number is one in Lean too.
            [lines("export function f(s: string): boolean {", "  const n = s.length;", "  return n - 3 < 0;", "}"), "arithmetic"],
            [lines("export function f(s: string): boolean {", "  const n = 1 + s.length;", "  return n - 5 < 0;", "}"), "arithmetic"],
            [lines("export function f(s: string, p: boolean): boolean {", "  const n = p ? s.length : 1;", "  return n - 3 < 0;", "}"), "arithmetic"],
            [lines("export function f(i: number): boolean {", "  //@ type i nat", "  const j = i;", "  return j - 3 < 0;", "}"), "arithmetic"],
            // A local array literal has no type written on it in Lean, so its elements are natural numbers there.
            [lines("export function f(): boolean {", "  const xs = [1];", "  return xs[0]! - 3 < 0;", "}"), "arithmetic"],
            [lines("export function f(): boolean {", "  const xs: number[] = [1];", "  return xs[0]! - 3 < 0;", "}"), "arithmetic"],
            [lines("export function f(s: string): boolean {", "  const xs = [s.length];", "  const k = xs[0]!;", "  return k - 3 < 0;", "}"), "arithmetic"],
            // A callback's parameter takes the array's element type, which may be a natural number.
            [lines("export function f(): boolean {", "  const xs = [1];", "  return xs.some(x => x - 3 < 0);", "}"), "arithmetic"],
        ],
    },
    "comparison": {
        admits: [lines("export function f(a: string, b: string, x: number | undefined): boolean {", "  return a < b && a !== b && x === undefined;", "}")],
        refuses: [
            [lines("export function f(a: number[], b: number[]): boolean {", "  return a === b;", "}"), "comparison"],
            [lines("export function f(a: number, b: number): boolean {", "  return a == b;", "}"), "BinaryExpression"],
        ],
    },
    "logical": {
        admits: [lines("export function f(p: boolean, q: boolean): boolean {", "  return p && !q || q;", "}")],
        refuses: [[lines("export function f(s: string, t: string): string {", "  return s || t;", "}"), "logical"]],
    },
    "unary": {
        admits: [lines("export function f(x: number): number {", "  const m = -1;", "  return g(m) + -x;", "}", "function g(x: number): number {", "  return x;", "}")],
        refuses: [
            [lines("export function f(x: number): number {", "  return g(-1) + x;", "}", "function g(x: number): number {", "  return x;", "}"), "unary"],
            [lines("export function f(x: number): number {", "  return +x;", "}"), "unary"],
            // lsc writes the operand after the `-` with no parentheses.
            [lines("export function f(a: number, b: number): number {", "  return -(a - b);", "}"), "unary"],
            [lines("export function f(a: number, b: number): number {", "  return -(a + b);", "}"), "unary"],
            [lines("export function f(p: boolean, a: number, b: number): number {", "  return -(p ? a : b);", "}"), "unary"],
            [lines("export function f(a: number): number {", "  return -(-a);", "}"), "unary"],
        ],
    },
    "bigint-literal": {
        admits: [lines("export function f(): bigint {", "  return 18446744073709551617n;", "}")],
        refuses: [
            [lines("export function f(): bigint {", "  return 0x10n;", "}"), "bigint-literal"],
            [lines("export function f(): bigint {", "  return 1_000n;", "}"), "bigint-literal"],
        ],
    },
    "bigint-arithmetic": {
        admits: [lines("export function f(a: bigint, b: bigint): bigint {", "  return (a + b) * 3n - a / 2n + b % -7n;", "}")],
        refuses: [
            [lines("export function f(a: bigint, b: bigint): bigint {", "  return a / b;", "}"), "bigint-arithmetic"],
            [lines("export function f(a: bigint): bigint {", "  return a % 0n;", "}"), "bigint-arithmetic"],
            [lines("export function f(): bigint {", "  const d = 0n - 3n;", "  return d;", "}"), "bigint-arithmetic"],
            [lines("export function f(a: bigint): bigint {", "  return a ** 2n;", "}"), "BinaryExpression"],
            [lines("export function f(a: bigint, b: bigint): bigint {", "  return a & b;", "}"), "BinaryExpression"],
            [lines("export function f(a: bigint, x: number): bigint {", "  return a + BigInt(x);", "}"), "call"],
            [lines("export function f(a: bigint): number {", "  return Number(a) + 1;", "}"), "call"],
        ],
    },
    "bigint-comparison": {
        admits: [lines("export function f(a: bigint, b: bigint): boolean {", "  return a < b || a === 18446744073709551617n || b >= -3n;", "}")],
        refuses: [[lines("export function f(a: bigint, x: number): boolean {", "  return a < x;", "}"), "bigint-comparison"]],
    },
    "bigint-negation": {
        admits: [lines("export function f(a: bigint): bigint {", "  return -a + -5n;", "}")],
        refuses: [
            [lines("function g(a: bigint): bigint {", "  return a;", "}", "export function f(a: bigint): bigint {", "  return g(-a);", "}"), "bigint-negation"],
            [lines("export function f(a: bigint, b: bigint): bigint {", "  return -(a - b);", "}"), "bigint-negation"],
            [lines("export function f(a: bigint, b: bigint, p: boolean): bigint {", "  return -(p ? a : b);", "}"), "bigint-negation"],
            [lines("export function f(a: bigint): bigint {", "  return -(-2n) + a;", "}"), "bigint-negation"],
        ],
    },
    "conditional": {
        admits: [lines("export function f(x: number): number {", "  return x > 0 ? x : 0;", "}")],
        refuses: [[lines("export function f(s: string): number {", "  return s ? 1 : 0;", "}"), "conditional"]],
    },
    "parenthesized": {
        admits: [lines("export function f(x: number, y: number): number {", "  return x - (y - 1);", "}")],
        refuses: [],
    },
    "property": {
        admits: [
            lines("export function f(s: string, xs: string[]): string {", "  if (s.length < 2) return xs.join(\",\");", "  return s.slice(1, s.length) + s.indexOf(\"a\");", "}"),
            // pop as a statement of its own, on a const array the function makes, empty or not.
            lines("export function f(): number {", "  const xs: number[] = [];", "  xs.pop();", "  xs.push(1);", "  xs.push(2);", "  xs.pop();", "  return xs.length;", "}"),
            // A string's slice at any bound, computed as an integer: JSString.slice counts a negative one back from the end.
            lines("export function f(s: string, k: number): string {", "  return s.slice(k) + s.slice(s.length - 3, s.indexOf(\"a\"));", "}"),
            lines("export function f(s: string): string {", "  //@ type i nat", "  let out = \"\";", "  for (let i = 0; i < s.length; i++) {", "    //@ decreases s.length - i", "    out = out + s.slice(i - 2, i);", "  }", "  return out;", "}"),
        ],
        refuses: [
            // A string's slice at undefined or an optional number: lsc writes `none` or an Option where JSString.slice takes
            // an integer, and its Lean doesn't build.
            [lines("export function f(s: string): string {", "  return s.slice(undefined, 2) + s.slice(1, undefined);", "}"), "property"],
            [lines("export function f(s: string, a: number | undefined): string {", "  return s.slice(a, 2);", "}"), "property"],
            [lines("export function f(s: string, m: Map<string, number>): string {", "  return s.slice(m.get(\"k\"));", "}"), "property"],
            // An element of an array of optional numbers, in range or after `!`: lsc writes it as an Option all the same.
            [lines("export function f(s: string, xs: (number | undefined)[]): string {", "  if (xs.length < 1) return s;", "  return s.slice(xs[0]);", "}"), "property"],
            [lines("export function f(s: string, xs: (number | undefined)[]): string {", "  if (xs.length < 1) return s;", "  return s.slice(1, xs[0]! + 1);", "}"), "property"],
            [lines("export function f(xs: number[], k: number): number[] {", "  return xs.slice(k);", "}"), "property"],
            [lines("export function f(xs: number[]): number[] {", "  return xs.slice(0, xs.length - 3);", "}"), "property"],
            [lines("export function f(): number {", "  const out: number[] = [];", "  const n = out.push(1);", "  return n;", "}"), "property"],
            [lines("export function f(xs: number[]): number {", "  xs.push(1);", "  return xs.length;", "}"), "property"],
            // pop's value used, pop on a parameter, on a field, and on a let another array was bound to.
            [lines("export function f(): number {", "  const xs: number[] = [1];", "  const v = xs.pop();", "  return xs.length + (v === undefined ? 0 : v);", "}"), "property"],
            [lines("export function f(xs: number[]): number {", "  xs.pop();", "  return xs.length;", "}"), "property"],
            [lines("export function f(r: { xs: number[] }): number {", "  r.xs.pop();", "  return r.xs.length;", "}"), "property"],
            [lines("export function f(ys: number[]): number {", "  let xs: number[] = [];", "  xs = ys;", "  xs.pop();", "  return ys.length;", "}"), "property"],
            [lines("export function f(s: string): string {", "  return s.toUpperCase();", "}"), "property"],
            [lines("class Box { get n(): number { return 1; } }", "export function f(b: Box): number {", "  return b.n;", "}"), "ClassDeclaration"],
            [lines("export function f(x: { readonly n: number }): number {", "  return x?.n;", "}"), "property"],
        ],
    },
    "element-read": {
        admits: [
            // A function type's parameter named like a value binding binds nothing: input is the number[] parameter.
            lines("export function f(unused: (input: number) => number, input: number[], i: number): number {", "  //@ requires 0 <= i && i < input.length", "  return input[i]!;", "}"),
            lines("export function f(xs: number[], i: number): number {", "  //@ requires 0 <= i && i < xs.length", "  return xs[i]!;", "}"),
            lines("export function f(xs: string[]): boolean {", "  return xs[0] === \"tool\";", "}"),
            lines("export function f(ok: boolean[]): boolean {", "  return !ok[3];", "}"),
            lines("export function f(xs: number[]): number {", "  let s = 0;", "  for (let i = 0; i < xs.length; i++) {", "    //@ decreases xs.length - i", "    s = s + xs[i]!;", "  }", "  return s;", "}"),
            lines("function within(n: number): number {", "  //@ ensures 0 <= \\result && \\result < 3", "  if (n < 0) return 0;", "  if (n > 2) return 2;", "  return n;", "}",
                "export function f(n: number): number {", "  const xs = [1, 2, 3];", "  const k = within(n);", "  return xs[k]!;", "}"),
            // An element of a slice, at a literal index below where the slice ends and below the array's length.
            lines("export function f(xs: string[], i: number): string {", "  //@ type i nat", "  return i < xs.length ? xs.slice(i, i + 1)[0]! : \"\";", "}"),
            // A while condition's && chain bounds the reads to its right, and a let that only grows from a name stays at
            // least that name.
            lines("export function f(xs: string[], start: number): number {", "  //@ type start nat", "  let end = start;", "  while (end < xs.length && xs.slice(end, end + 1)[0] !== \"x\") {", "    //@ decreases xs.length - end", "    end = end + 1;", "  }", "  return end;", "}"),
            // An index that adds two names is bounded by what is known of each.
            lines("export function f(text: string[], word: string[], p: number, j: number): boolean {", "  //@ type p nat", "  //@ type j nat", "  return p + j < text.length && j < word.length && text[p + j]! === word[j]!;", "}"),
            lines("export function f(text: string[], word: string[], p: number): boolean {", "  //@ type p nat", "  if (word.length === 0 || p + word.length > text.length) return false;", "  return p === 0 || text[p - 1]! !== word[0]!;", "}"),
            // A change in the other branch of an if doesn't reach a read in this one.
            lines("export function f(xs: number[]): number {", "  let s = 0;", "  let i = 0;", "  while (i < xs.length) {", "    //@ decreases xs.length - i", "    if (xs[i]! > 5) {", "      i = i + 2;", "    } else {", "      s = s + xs[i]!;", "      i = i + 1;", "    }", "  }", "  return s;", "}"),
            // A let that only shrinks from a length minus one stays below that length.
            lines("export function f(xs: number[]): number {", "  if (xs.length === 0) return 0;", "  let s = 0;", "  let j = xs.length - 1;", "  while (j > 0) {", "    //@ decreases j", "    s = s + xs[j]!;", "    j = j - 1;", "  }", "  return s;", "}"),
            // A name a //@ type nat alias types is at least 0, as a Lean Nat is.
            lines("//@ type nat", "type Offset = number;", "export function f(units: string[], at: Offset): number {", "  let end: Offset = at;", "  while (end < units.length && units[end] !== \"x\") {", "    //@ decreases units.length - end", "    end = end + 1;", "  }", "  return end;", "}"),
            // A loop's //@ invariant lines hold right after it, until something they name is written: seen.length >= 1.
            lines("export function f(xs: string[]): string {", "  //@ type i nat", "  let seen: string[] = [\"-\"];", "  let i = 0;", "  while (i < xs.length) {", "    //@ invariant seen.length >= 1", "    //@ decreases xs.length - i", "    if (xs[i]! !== \"\") seen = seen.concat([xs[i]!]);", "    i = i + 1;", "  }", "  return seen[seen.length - 1]!;", "}"),
            // And so does its condition's negation: k > 0 is false, so the natural number k is 0.
            lines("export function f(xs: number[], n: number): number {", "  //@ type n nat", "  //@ type k nat", "  //@ requires xs.length >= 1", "  let k = n;", "  while (k > 0) {", "    //@ decreases k", "    k = k - 1;", "  }", "  return xs[k]!;", "}"),
            // `if (b)` just after `b = E` knows what E says.
            lines("export function f(lines: string[], start: number): number {", "  //@ type start nat", "  let k = start;", "  let more = k < lines.length;", "  if (more) more = lines[k]! !== \"[\";", "  while (more) {", "    //@ decreases lines.length - k", "    k = k + 1;", "    more = k < lines.length;", "    if (more) more = lines[k]!.length > 0;", "  }", "  return k;", "}"),
            // A function that returns the element, whose ensures says it is a literal other than 0, \"\" and false: out of
            // range, Lean's default isn't that literal, so no proof of it reads out of range.
            lines("function g(): number[] {", "  return [1, 2, 3];", "}", "export function f(): number {", "  //@ ensures \\result === 3", "  return g()[2]!;", "}"),
            // String literals joined with + are one literal.
            lines("function g(): string[] {", "  return [\"ab\"];", "}", "export function f(): string {", "  //@ ensures \\result === \"a\" + \"b\"", "  return g()[0]!;", "}"),
            // Or a field of it: a record's default in Lean holds its fields' defaults.
            lines("type R = { name: string; size: number };", "function g(): R[] {", "  return [{ name: \"a\", size: 1 }];", "}", "export function f(): string {", "  //@ ensures \\result === \"a\"", "  return g()[0]!.name;", "}"),
            // A non-negative literal times a natural number is a term of its own: at least 0, at least the name when the
            // literal is at least 1, scaled from what bounds the name, and 0 for 0.
            lines("export function f(xs: number[], n: number): number {", "  //@ type n nat", "  //@ type i nat", "  //@ requires 2 * n <= xs.length", "  let s = 0;", "  let i = 0;", "  while (i < n) {", "    //@ invariant i <= n", "    //@ decreases n - i", "    s = s + xs[2 * i]! + xs[i * 2 + 1]! + xs[0 * i]!;", "    i = i + 1;", "  }", "  return s;", "}"),
            lines("export function f(xs: string[], i: number): string {", "  //@ type i nat", "  if (i <= 2 && xs.length >= 7) return xs[3 * i]!;", "  return \"\";", "}"),
        ],
        refuses: [
            // lsc reads a //@ type line only when it is two words: here k is an Int.
            [lines("export function f(xs: number[], k: number): number {", "  //@ type k nat // note", "  //@ requires k < xs.length", "  return xs[k]!;", "}"), "element-read"],
            // A product bounds its index only as a literal times a name shown to be at least 0, and only by what scaling
            // that name's bounds gives: not twice the name below a length, a product of two names, a negative or named factor,
            // or a name not shown to be at least 0.
            [lines("export function f(xs: number[], i: number): number {", "  //@ type i nat", "  if (i < xs.length) return xs[2 * i]!;", "  return 0;", "}"), "element-read"],
            [lines("export function f(xs: number[], i: number, j: number): number {", "  //@ type i nat", "  //@ type j nat", "  if (i < 2 && j < 2 && xs.length >= 4) return xs[i * j]!;", "  return 0;", "}"), "element-read"],
            [lines("export function f(xs: number[], i: number): number {", "  //@ type i nat", "  if (i < 2 && xs.length >= 4) return xs[3 + -1 * i]!;", "  return 0;", "}"), "element-read"],
            [lines("export function f(xs: number[], i: number, k: number): number {", "  //@ type i nat", "  //@ type k nat", "  if (i < 2 && k < 2 && xs.length >= 4) return xs[k * i]!;", "  return 0;", "}"), "element-read"],
            [lines("export function f(xs: number[], i: number): number {", "  if (i < 2 && xs.length >= 4) return xs[2 * i]!;", "  return 0;", "}"), "element-read"],
            // A factor spelled so that lsc reads it otherwise than Node, such as 010, which lsc writes as 10 and Node reads as 8,
            // gives no product: a //@ requires on it shows nothing.
            [lines("export function f(i: number): boolean {", "  //@ type i nat", "  //@ requires 010 * i >= 80", "  return 8 * i - 70 < 0;", "}"), "arithmetic"],
            [lines("//@ type nat", "type Index = number;", "export function f(start: Index, xs: number[]): number {", "  //@ type start int", "  if (start < xs.length) return xs[start]!;", "  return 0;", "}"), "element-read"],
            // Of two //@ type lines for a name, the last is the one lsc reads, as extract.ts's typeOverrideMap keeps it.
            [lines("//@ type start nat", "export function f(start: number, xs: number[]): number {", "  //@ type start int", "  if (start < xs.length) return xs[start]!;", "  return 0;", "}"), "element-read"],
            [lines("export function f(start: number, xs: number[]): number {", "  //@ type start nat", "  //@ type start int", "  if (start < xs.length) return xs[start]!;", "  return 0;", "}"), "element-read"],
            // lsc reads `//@ type` only after exactly one space: `//@  type start nat` overrides nothing.
            [lines("export function f(start: number, xs: number[]): number {", "  //@ type start int", "  //@  type start nat", "  if (start < xs.length) return xs[start]!;", "  return 0;", "}"), "element-read"],
            // A function type's parameter names bind nothing at run time: an alias there bounds no value of that name.
            [lines("//@ type nat", "type Index = number;", "export function f(cb: (i: Index) => number, xs: number[], i: number): number {", "  if (i < xs.length) return xs[i]!;", "  return 0;", "}"), "element-read"],
            // The other way round: a function type's parameter of an array type doesn't make a record's length a length.
            [lines("export interface R {", "  length: number;", "}", "export function f(unused: (r: number[]) => number, xs: number[], r: R): number {", "  //@ requires r.length < xs.length", "  return xs[r.length]!;", "}"), "element-read"],
            // A record's field named length is a number like any other, never below 0 only for a string or an array.
            [lines("export interface Box {", "  length: number;", "}", "export function f(b: Box, xs: number[], k: number): number {", "  //@ requires k >= b.length && k < xs.length", "  return xs[k]!;", "}"), "element-read"],
            [lines("export function f(xs: number[]): number {", "  //@ requires xs.length === 0", "  //@ ensures \\result === 0", "  return xs[3]!;", "}"), "element-read"],
            [lines("export function f(xs: string[]): boolean {", "  return xs[0] === \"\";", "}"), "element-read"],
            // A write between the loop and the read: what held as the loop ended no longer does.
            [lines("export function f(xs: number[], n: number): number {", "  //@ type n nat", "  //@ type k nat", "  //@ requires xs.length >= 1", "  let k = n;", "  while (k > 0) {", "    //@ decreases k", "    k = k - 1;", "  }", "  k = k + 1;", "  return xs[k]!;", "}"), "element-read"],
            [lines("export function f(xs: string[]): string {", "  //@ type i nat", "  let seen: string[] = [\"-\"];", "  let i = 0;", "  while (i < xs.length) {", "    //@ invariant seen.length >= 1", "    //@ decreases xs.length - i", "    i = i + 1;", "  }", "  seen = [];", "  return seen[seen.length - 1]!;", "}"), "element-read"],
            // lsc reads `//@ `, then the keyword up to the first space: with no space after //@, two spaces, or a tab after the
            // keyword, the line is no invariant to lsc, and the check takes no fact from it.
            [lines("export function f(xs: string[]): string {", "  //@ type i nat", "  let seen: string[] = [\"-\"];", "  let i = 0;", "  while (i < xs.length) {", "    //@invariant seen.length >= 1", "    //@ decreases xs.length - i", "    if (xs[i]! !== \"\") seen = seen.concat([xs[i]!]);", "    i = i + 1;", "  }", "  return seen[seen.length - 1]!;", "}"), "element-read"],
            [lines("export function f(xs: string[]): string {", "  //@ type i nat", "  let seen: string[] = [\"-\"];", "  let i = 0;", "  while (i < xs.length) {", "    //@  invariant seen.length >= 1", "    //@ decreases xs.length - i", "    if (xs[i]! !== \"\") seen = seen.concat([xs[i]!]);", "    i = i + 1;", "  }", "  return seen[seen.length - 1]!;", "}"), "element-read"],
            [lines("export function f(xs: string[]): string {", "  //@ type i nat", "  let seen: string[] = [\"-\"];", "  let i = 0;", "  while (i < xs.length) {", "    //@ invariant\tseen.length >= 1", "    //@ decreases xs.length - i", "    if (xs[i]! !== \"\") seen = seen.concat([xs[i]!]);", "    i = i + 1;", "  }", "  return seen[seen.length - 1]!;", "}"), "element-read"],
            // A loop it can leave by a break: neither its condition's negation nor its invariants need hold after it.
            [lines("export function f(xs: number[], n: number): number {", "  //@ type n nat", "  //@ type k nat", "  //@ requires xs.length >= 1", "  let k = n;", "  while (k > 0) {", "    //@ invariant k >= 0", "    //@ decreases k", "    if (xs.length > 5) break;", "    k = k - 1;", "  }", "  return xs[k]!;", "}"), "element-read"],
            [lines("export function f(s: string): string {", "  return s[0]!;", "}"), "element-read"],
            // A negative index reads element 0 in Lean, not a default: a test for truth or a literal doesn't tell it apart.
            [lines("export function f(ok: boolean[], i: number): boolean {", "  return !ok[i];", "}"), "element-read"],
            [lines("export function f(ok: boolean[], i: number): number {", "  if (ok[i]) return 1;", "  return 0;", "}"), "element-read"],
            [lines("export function f(xs: string[], i: number): boolean {", "  return xs[i] === \"tool\";", "}"), "element-read"],
            [lines("export function f(xs: number[], i: number): boolean {", "  return xs[i] === 1;", "}"), "element-read"],
            // A callee's ensures holds only where its requires did.
            [lines("function g(n: number): number {", "  //@ requires n >= 0", "  //@ ensures \\result >= 0", "  return n;", "}", "export function f(xs: number[]): number {", "  const k = g(-1);", "  if (k < xs.length) return xs[k]!;", "  return 0;", "}"), "element-read"],
            // What a callee promises about an array holds only until the array changes.
            [lines("function anyIndex(xs: number[]): number {", "  //@ ensures 0 <= \\result && \\result < xs.length", "  return 0;", "}",
                "export function f(): number {", "  let xs: number[] = [1, 2];", "  const i = anyIndex(xs);", "  xs = [];", "  return xs[i]!;", "}"), "element-read"],
            // A requires after the function's first statement is none of its annotations: the pinned lsc reads it nowhere.
            [lines("export function f(xs: number[], i: number): number {", "  const k = i;", "  //@ requires 0 <= k && k < xs.length", "  return xs[k]!;", "}"), "element-read"],
            // A requires written inside a template is text, not a clause.
            [lines("export function f(xs: number[], i: number): number {", "  const note = `", "//@ requires 0 <= i && i < xs.length", "`;", "  return note.length + xs[i]!;", "}"), "element-read"],
            // A record's field named length is a number like any other: it may be negative, so it bounds no index.
            [lines("export interface R {", "  length: number;", "}", "export function f(xs: number[], r: R): number {", "  //@ requires r.length < xs.length", "  return xs[r.length]!;", "}"), "element-read"],
            // A slice's element past where the slice ends, past the array's end, or at a start that may be negative.
            [lines("export function f(xs: string[], i: number): string {", "  //@ type i nat", "  return i < xs.length ? xs.slice(i, i + 1)[1]! : \"\";", "}"), "element-read"],
            [lines("export function f(xs: string[], i: number): string {", "  //@ type i nat", "  return i <= xs.length ? xs.slice(i, i + 1)[0]! : \"\";", "}"), "element-read"],
            [lines("export function f(xs: string[], i: number): string {", "  return i < xs.length ? xs.slice(i, i + 1)[0]! : \"\";", "}"), "element-read"],
            // A conjunct bounds only what is to its right.
            [lines("export function f(xs: string[], i: number): boolean {", "  //@ type i nat", "  return xs.slice(i, i + 1)[0] === \"\" && i < xs.length;", "}"), "element-read"],
            // A record's field named length may be negative, so a sum that adds it has no lower bound from it.
            [lines("export interface R {", "  length: number;", "}", "export function f(xs: string[], r: R, p: number): string {", "  //@ type p nat", "  return p + r.length < xs.length ? xs[p + r.length]! : \"\";", "}"), "element-read"],
            // A sum is bounded below only when both its names are, and only until one of them changes.
            [lines("export function f(text: string[], p: number, j: number): string {", "  //@ type p nat", "  return p + j < text.length ? text[p + j]! : \"\";", "}"), "element-read"],
            [lines("export function f(text: string[], p: number, j: number): string {", "  //@ type p nat", "  //@ type j nat", "  let k = j;", "  if (p + k < text.length) {", "    k = k + 1;", "    return text[p + k]!;", "  }", "  return \"\";", "}"), "element-read"],
            // A change in the same branch, before the read, reaches it.
            [lines("export function f(xs: number[]): number {", "  let s = 0;", "  let i = 0;", "  while (i < xs.length) {", "    //@ decreases xs.length - i", "    if (xs[i]! > 5) {", "      i = i + 2;", "      s = s + xs[i]!;", "    } else {", "      i = i + 1;", "    }", "  }", "  return s;", "}"), "element-read"],
            // A change in the other branch reaches a read in a later turn of a loop the fact is outside of.
            [lines("export function f(xs: number[], i: number): number {", "  //@ type i nat", "  let s = 0;", "  let at = i;", "  if (at < xs.length) {", "    let k = 0;", "    while (k < 3) {", "      //@ decreases 3 - k", "      if (k === 1) {", "        at = at + 5;", "      } else {", "        s = s + xs[at]!;", "      }", "      k = k + 1;", "    }", "  }", "  return s;", "}"), "element-read"],
            // A let that grows from a name is at least that name only while the name doesn't change.
            [lines("export function f(xs: number[], n: number): number {", "  let lo = n;", "  let b = lo;", "  lo = 0;", "  b = b + 1;", "  if (lo >= 0 && b < xs.length) return xs[b]!;", "  return 0;", "}"), "element-read"],
            // A callback's parameter takes the elements it is handed, signed, whatever alias it is annotated with.
            [lines("//@ type nat", "type Offset = number;", "export function f(values: number[], picks: number[]): boolean {", "  return picks.some((i: Offset) => i < values.length && values[i]! > 0);", "}"), "element-read"],
            // An alias of number with no //@ type nat line types an integer.
            [lines("type Offset = number;", "export function f(units: string[], at: Offset): string {", "  return at < units.length ? units[at]! : \"\";", "}"), "element-read"],
            // A let that may shrink isn't at least where it started.
            [lines("export function f(xs: number[], start: number): number {", "  //@ type start nat", "  let b = start;", "  b = b - 1;", "  if (b < xs.length) return xs[b]!;", "  return 0;", "}"), "element-read"],
            // `if (b)` knows what `b = E` says only just after it.
            [lines("export function f(lines: string[], k: number): string {", "  //@ type k nat", "  let more = k < lines.length;", "  let at = k;", "  at = at + 1;", "  if (more) return lines[at]!;", "  return \"\";", "}"), "element-read"],
            [lines("export function f(lines: string[], k: number): string {", "  //@ type k nat", "  let at = k;", "  let more = at < lines.length;", "  at = at + 1;", "  if (more) return lines[at]!;", "  return \"\";", "}"), "element-read"],
            // An ensures of 0, \"\" or false is what Lean's default gives out of range; and an ensures says nothing of a read
            // the function doesn't return as it is.
            [lines("function g(): number[] {", "  return [1, 2, 3];", "}", "export function f(): number {", "  //@ ensures \\result === 0", "  return g()[5]!;", "}"), "element-read"],
            [lines("function g(): boolean[] {", "  return [true];", "}", "export function f(): boolean {", "  //@ ensures \\result === false", "  return g()[3]!;", "}"), "element-read"],
            [lines("function g(): number[] {", "  return [1, 2, 3];", "}", "export function f(): number {", "  //@ ensures \\result === 4", "  return g()[5]! + 1;", "}"), "element-read"],
            // Lean's default of a string-literal union is its first member, which a comparison doesn't tell apart.
            [lines("type K = \"a\" | \"b\";", "export function f(ks: K[], i: number): boolean {", "  //@ type i nat", "  return ks[i] === \"a\";", "}"), "element-read"],
            [lines("type K = \"a\" | \"b\";", "export function f(ks: K[]): K {", "  //@ ensures \\result === \"b\"", "  return ks[4]!;", "}"), "element-read"],
            [lines("type R = { name: string; size: number };", "function g(): R[] {", "  return [];", "}", "export function f(): number {", "  //@ ensures \\result === 0", "  return g()[0]!.size;", "}"), "element-read"],
            [lines("function g(): string[] {", "  return [];", "}", "export function f(): string {", "  //@ ensures \\result === \"\" + \"\"", "  return g()[0]!;", "}"), "element-read"],
            [lines("function g(): string[] {", "  return [];", "}", "export function f(x: string): string {", "  //@ ensures \\result === \"a\" + x", "  return g()[0]!;", "}"), "element-read"],
            // A //@ skip function's ensures is never proved: lsc leaves it out, and a refuted SPOT's must not prove.
            [lines("function g(): number[] {", "  return [];", "}", "// pdd_refute: none", "//@ skip", "//@ ensures \\result === 3", "export function f(): number {", "  return g()[2]!;", "}"), "element-read"],
            [lines("function g(): number[] {", "  return [];", "}", "//@ skip", "export function f(): number {", "  //@ ensures \\result === 3", "  return g()[2]!;", "}"), "element-read"],
            [lines("type K = \"a\" | \"b\";", "type R = { kind: K };", "export function f(rs: R[]): K {", "  //@ ensures \\result === \"a\"", "  return rs[2]!.kind;", "}"), "element-read"],
        ],
    },
    "non-null": {
        admits: [lines("export function f(xs: number[]): number {", "  if (xs.length > 0) return xs[0]!;", "  return 0;", "}")],
        refuses: [[lines("export function f(x: number | undefined): number {", "  return x!;", "}"), "non-null"]],
    },
    "call": {
        admits: [lines("function g(x: number): number {", "  return x * 2;", "}", "export function f(x: number): number {", "  return g(g(x));", "}")],
        refuses: [
            [lines("export function f(g: (x: number) => number, x: number): number {", "  return g(x);", "}"), "call"],
            [lines("function g(a: number, b: number): number {", "  return a + b;", "}", "export function f(xs: [number, number]): number {", "  return g(...xs);", "}"), "call"],
        ],
    },
    "array-literal": {
        admits: [lines("export function f(xs: number[], x: number): number[] {", "  return [x, ...xs, 2];", "}")],
        refuses: [],
    },
    "object-literal": {
        admits: [lines("export interface P { x: number; y: number }", "export function f(x: number): P {", "  const y = x + 1;", "  return { x, y };", "}")],
        refuses: [
            [lines("export function f(x: number): { n: number } {", "  return { get n() { return x; } };", "}"), "object-literal"],
            [lines("export interface P { x: number; y: number }", "export function f(p: P): P {", "  return { ...p, x: 1 };", "}"), "object-literal"],
        ],
    },
    "new-collection": {
        admits: [lines("export function f(k: string): boolean {", "  const m = new Map<string, number>();", "  m.set(\"a\", 1);", "  return m.has(k);", "}")],
        refuses: [
            [lines("export function f(xs: string[], k: string): boolean {", "  const s = new Set(xs);", "  return s.has(k);", "}"), "new-collection"],
            // Lean compares a key by value, JavaScript an array by reference.
            [lines("export function f(): boolean {", "  const m = new Map<number[], number>();", "  m.set([1], 10);", "  return m.has([1]);", "}"), "property"],
            [lines("export function f(): boolean {", "  const s = new Set<number[]>();", "  s.add([1]);", "  return s.has([1]);", "}"), "property"],
            [lines("interface Map<K, V> {", "  has(key: K): boolean;", "}", "export function f(m: Map<string, number>, k: string): boolean {", "  return m.has(k);", "}"), "property"],
        ],
    },
    "map-get-default": {
        admits: [
            lines("export function f(k: string): number {", "  const m = new Map<string, number>();", "  m.set(\"a\", 1);", "  return m.get(k) ?? 0;", "}"),
            lines("export function f(k: string, d: string): string {", "  const m = new Map<string, string>();", "  m.set(\"a\", \"x\");", "  return m.get(k) ?? d;", "}"),
            lines("export function f(k: number): boolean {", "  const m = new Map<number, boolean>();", "  m.set(1, false);", "  return m.get(k) ?? true;", "}"),
            lines("export function f(k: string): number {", "  const m = new Map<string, number>();", "  m.set(k, (m.get(k) ?? 0) + 1);", "  return m.get(k) ?? -1;", "}"),
        ],
        refuses: [
            // A Map that can hold undefined: JavaScript gives the default at a key that holds undefined, lsc's Lean what it holds.
            [lines("export function f(k: string, v: number | undefined): number {", "  const m = new Map<string, number | undefined>();", "  m.set(\"a\", v);", "  return m.get(k) ?? 0;", "}"), "map-get-default"],
            [lines("export function f(xs: (number | undefined)[]): number {", "  return xs[0] ?? 0;", "}"), "map-get-default"],
            [lines("export function f(k: string, d: number): number {", "  const m = new Map<string, number>();", "  return m.get(k) ?? d + 1;", "}"), "map-get-default"],
            [lines("export function f(k: string): number {", "  const m = new Map<string, number[]>();", "  return (m.get(k) ?? []).length;", "}"), "map-get-default"],
            // A type the code declares under the name Map isn't the built-in one, which is the only Map lsc writes a get for.
            [lines("interface Map<K, V> {", "  get(key: K): V | undefined;", "}", "export function f(m: Map<string, number>, k: string): number {", "  return m.get(k) ?? 0;", "}"), "map-get-default"],
        ],
    },
    "callback": {
        admits: [lines("export function f(xs: string[]): boolean {", "  return xs.some(x => x === \"a\");", "}")],
        refuses: [
            [lines("export function f(x: number): number {", "  let n = 1;", "  const g = (y: number): number => y + n;", "  n = 5;", "  return g(x);", "}"), "callback"],
            [lines("export function f(xs: number[]): number {", "  return xs.findIndex(x => x > 1);", "}"), "property"],
            [lines("export function f(xs: number[]): boolean {", "  return xs.some(async x => x > 1);", "}"), "callback"],
        ],
    },
    "filter-map": {
        admits: [
            lines("function rooted(s: string): boolean {", "  return s.slice(0, 1) === \"/\";", "}", "export function f(xs: string[]): string[] {", "  return xs.filter(rooted);", "}"),
            lines("export function f(xs: string[]): string {", "  return xs.map(x => (x.indexOf(\";\") >= 0 ? \"\\\"\" + x + \"\\\"\" : x)).join(\";\");", "}"),
            lines("export function f(xs: number[]): number {", "  return xs.filter(x => x > 0).length;", "}"),
        ],
        refuses: [
            [lines("export function f(xs: number[]): number[] {", "  return xs.map((x, i) => x + i);", "}"), "filter-map"],
            [lines("export function f(xs: number[]): number[] {", "  return xs.filter(x => {", "    return x > 0;", "  });", "}"), "filter-map"],
            [lines("function pair(x: number, i: number): number {", "  return x + i;", "}", "export function f(xs: number[]): number[] {", "  return xs.map(pair);", "}"), "filter-map"],
            [lines("function big(x: number) {", "  return x > 1;", "}", "export function f(xs: number[]): number[] {", "  return xs.filter(big);", "}"), "filter-map"],
            [lines("export function f(xs: number[], keep: (x: number) => boolean): number[] {", "  return xs.filter(keep);", "}"), "filter-map"],
            [lines("export function f(xs: number[]): Promise<number>[] {", "  return xs.map(async x => x * 2);", "}"), "filter-map"],
        ],
    },
    "math-trunc": {
        admits: [
            lines("export function f(x: number): number {", "  return Math.trunc(x) + 1;", "}"),
            lines("export function f(xs: number[], k: number): number {", "  //@ requires 0 <= k && k < xs.length", "  return Math.trunc(xs[k]!);", "}"),
        ],
        // A trunc of a division isn't one: the subset has no `/`, and lsc's Lean divides integers rounding otherwise than JavaScript.
        refuses: [
            [lines("export function f(x: number): number {", "  return Math.trunc(x / 2);", "}"), "BinaryExpression"],
            // An optional chain anywhere in the call is refused, as lsc refuses it: not the global Math's trunc called plainly.
            [lines("export function f(x: number): number {", "  return Math?.trunc(x);", "}"), "property"],
            [lines("export function f(x: number): number {", "  return Math.trunc?.(x);", "}"), "call"],
            // Only the global object's Math: a parameter of that name is some other object, and so is one a module declares,
            // whatever a directive says of the file.
            [lines("export function f(Math: { trunc(x: number): number }, x: number): number {", "  return Math.trunc(x);", "}"), "property"],
            [lines("/// <reference no-default-lib=\"true\"/>", "declare const Math: { trunc(x: number): number };", "export function f(x: number): number {", "  return Math.trunc(x);", "}"), "property"],
            // A module's own augmentation of the global Math is no declaration of the global scope's, so Math is no longer only that.
            [lines("declare global {", "  interface Math {", "    trunc(x: number): string;", "  }", "}", "export function f(x: number): string {", "  return Math.trunc(x);", "}"), "property"],
        ],
    },
    "math-floor": {
        admits: [
            lines("export function f(n: number): number {", "  //@ type n nat", "  return Math.floor(n / 2);", "}"),
            lines("export function f(s: string, t: string): number {", "  return Math.floor((s.length + t.length) / 3);", "}"),
            // A binary search's midpoint, as derive-rules.ts finds one: a natural-number name given the floored half of a sum.
            lines(
                "export function f(starts: number[], offset: number): number {", "  //@ type low nat", "  //@ type high nat", "  //@ type middle nat",
                "  let low = 0;", "  let high = starts.length;", "  while (low < high) {", "    //@ invariant low <= high && high <= starts.length", "    //@ decreases high - low",
                "    const middle = Math.floor((low + high) / 2);", "    if (middle < starts.length && starts[middle]! <= offset) low = middle + 1;", "    else high = middle;", "  }", "  return low;", "}",
            ),
        ],
        refuses: [
            // A number that may be negative: the subset reads Math.floor of a division only over natural numbers.
            [lines("export function f(x: number): number {", "  return Math.floor(x / 2);", "}"), "math-floor"],
            [lines("export function f(n: number, k: number): number {", "  //@ type n nat", "  //@ type k nat", "  return Math.floor(n / k);", "}"), "math-floor"],
            [lines("export function f(n: number): number {", "  //@ type n nat", "  return Math.floor(n / 0);", "}"), "math-floor"],
            [lines("export function f(n: number): number {", "  //@ type n nat", "  return Math.floor(n / -2);", "}"), "math-floor"],
            [lines("export function f(n: number): number {", "  //@ type n nat", "  return Math.floor(n);", "}"), "math-floor"],
            [lines("export function f(n: number): number {", "  //@ type n nat", "  return Math.floor(n / 2 + 1);", "}"), "math-floor"],
            // Division anywhere but under Math.floor: JavaScript keeps the fraction, and lsc's Lean has none.
            [lines("export function f(n: number): number {", "  //@ type n nat", "  return n / 2;", "}"), "BinaryExpression"],
            [lines("export function f(n: number): number {", "  //@ type n nat", "  return Math.floor(n / 2) + n / 2;", "}"), "BinaryExpression"],
            // A Math that isn't the global one.
            [lines("export function f(Math: { floor(x: number): number }, n: number): number {", "  //@ type n nat", "  return Math.floor(n / 2);", "}"), "property"],
            // A call through `?.`, which the pinned lsc refuses: the call and property rules say why.
            [lines("export function f(n: number): number {", "  //@ type n nat", "  Math?.floor(n / 2);", "  return 0;", "}"), "property"],
            [lines("export function f(n: number): number {", "  //@ type n nat", "  return Math.floor?.(n / 2);", "}"), "call"],
        ],
    },
};

// ── Regression rows: lsc's known mistranslations ─────────────────────────────────────────────────────────────────

/**
 * One mistranslation: the smallest TypeScript that shows it, the call Node and Lean answer differently (or the same,
 * once a pin fixes it), what the pinned lsc does now (`diverges`, `agrees`, or `fails` when it refuses the file or its
 * Lean doesn't build, with the error lsc or Lean reports, `failsWith`), the check that refuses it (the faithful subset's entry, or another soundness check's name) and the upstream issue.
 */
export type Row = { source: string; call?: Call; leanArgs?: string; atPin: "diverges" | "agrees" | "fails"; failsWith?: string; refusedBy: string; upstream?: string };

export const regressionRows: Record<string, Row> = {
    "a field two union variants carry, read with no narrowing": {
        source: lines("export type Shape = { kind: \"circle\"; name: string } | { kind: \"square\"; name: string };", "export function f(s: Shape): string {", "  return s.name;", "}"),
        atPin: "agrees", refusedBy: "union-fields",
    },
    "a character of a string read with []": {
        source: lines("export function f(s: string): string {", "  return s[0]!;", "}"),
        call: ["f", ["ab"]], atPin: "agrees", refusedBy: "element-read",
    },
    "a negative number as an argument": {
        source: lines("function g(x: number): number {", "  return x;", "}", "export function f(x: number): number {", "  return g(-1) + x;", "}"),
        call: ["f", [2]], atPin: "agrees", refusedBy: "unary",
    },
    "a negated difference": {
        source: lines("export function f(a: number, b: number): number {", "  return -(a - b);", "}"),
        call: ["f", [1, 3]], atPin: "diverges", refusedBy: "unary",
    },
    "a negated sum": {
        source: lines("export function f(a: number, b: number): number {", "  return -(a + b);", "}"),
        call: ["f", [1, 3]], atPin: "diverges", refusedBy: "unary",
    },
    "a negated choice": {
        source: lines("export function f(p: boolean, a: number, b: number): number {", "  return -(p ? a : b);", "}"),
        call: ["f", [true, 1, 3]], atPin: "agrees", refusedBy: "unary",
    },
    "a negated negation": {
        source: lines("export function f(a: number): number {", "  return -(-a);", "}"),
        call: ["f", [2]], atPin: "agrees", refusedBy: "unary",
    },
    "Math.min and Math.max": {
        source: lines("export function f(x: number, y: number): number {", "  return Math.min(x, y) + Math.max(x, y);", "}"),
        call: ["f", [3, -4]], atPin: "agrees", refusedBy: "property",
    },
    "a bare block that declares a name": {
        source: lines("export function f(): number {", "  const v = 1;", "  {", "    const v = 2;", "  }", "  return v;", "}"),
        call: ["f", []], atPin: "agrees", refusedBy: "function-declaration",
    },
    "a for counter named like a module const": {
        source: lines("const i = 10;", "export function f(): number {", "  //@ type i nat", "  let s = 0;", "  for (let i = 0; i < 0; i++) {", "    //@ decreases 0 - i", "    s = s + i;", "  }", "  return i;", "}"),
        call: ["f", []], atPin: "agrees", refusedBy: "function-declaration",
    },
    "a natural-number name stepped below 0": {
        source: lines("export function f(n: number): number {", "  //@ type n nat", "  //@ type k nat", "  let k = n;", "  k = k - 2;", "  return k;", "}"),
        call: ["f", [1]], atPin: "diverges", refusedBy: "assignment",
    },
    "a natural-number name given an integer below 0": {
        source: lines("export function f(x: number): number {", "  //@ type k nat", "  let k = 0;", "  k = x;", "  return k;", "}"),
        call: ["f", [-3]], atPin: "fails", failsWith: "Type mismatch", refusedBy: "assignment",
    },
    "0 - 1 given to a const, then added to an integer": {
        source: lines("export function f(): number {", "  const e = 0 - 1;", "  let k = 5;", "  k = k + e;", "  return k;", "}"),
        call: ["f", []], atPin: "agrees", refusedBy: "arithmetic",
    },
    "0 - 1 given to a natural-number name": {
        source: lines("export function f(): number {", "  //@ type k nat", "  let k = 0 - 1;", "  return k;", "}"),
        call: ["f", []], atPin: "diverges", refusedBy: "local-declaration",
    },
    "a natural-number alias's result minus a number": {
        source: lines("//@ type nat", "type Index = number;", "function g(s: string): Index {", "  return s.length;", "}", "export function f(s: string): number {", "  const d = g(s) - 5;", "  return d;", "}"),
        call: ["f", ["ab"]], atPin: "diverges", refusedBy: "arithmetic",
    },
    "a natural-number alias's parameter minus a number": {
        source: lines("//@ type nat", "type Index = number;", "export function f(start: Index): number {", "  const d = start - 5;", "  return d;", "}"),
        call: ["f", [2]], atPin: "diverges", refusedBy: "arithmetic",
    },
    "a natural-number field minus a number": {
        source: lines("export interface Span {", "  start: number; //@ type nat", "}", "export function f(s: Span): number {", "  const d = s.start - 5;", "  return d;", "}"),
        call: ["f", [{ start: 2 }]], atPin: "diverges", refusedBy: "arithmetic",
    },
    "an element of an array of a natural-number alias minus a number": {
        source: lines("//@ type nat", "type Offset = number;", "export function f(xs: Offset[], i: number): number {", "  //@ requires 0 <= i && i < xs.length", "  const d = xs[i]! - 5;", "  return d;", "}"),
        call: ["f", [[3], 0]], atPin: "diverges", refusedBy: "arithmetic",
    },
    "a let of a natural-number alias given 0 - 1": {
        source: lines("//@ type nat", "type Index = number;", "export function f(x: number): number {", "  let at: Index = 0;", "  at = 0 - 1;", "  return at + x;", "}"),
        call: ["f", [0]], atPin: "diverges", refusedBy: "assignment",
    },
    "a parameter of a natural-number alias that a //@ type line makes an integer, read as an index": {
        source: lines("//@ type nat", "type Index = number;", "export function f(start: Index, xs: number[]): number {", "  //@ type start int", "  if (start < xs.length) return xs[start]!;", "  return 0;", "}"),
        call: ["f", [-1, [7]]], atPin: "diverges", refusedBy: "element-read",
    },
    "a name whose last //@ type line makes it an integer, read as an index": {
        source: lines("export function f(start: number, xs: number[]): number {", "  //@ type start nat", "  //@ type start int", "  if (start < xs.length) return xs[start]!;", "  return 0;", "}"),
        call: ["f", [-1, [7]]], atPin: "diverges", refusedBy: "element-read",
    },
    "a //@ type line with two spaces after //@, which lsc doesn't read, over an int name read as an index": {
        source: lines("export function f(start: number, xs: number[]): number {", "  //@ type start int", "  //@  type start nat", "  if (start < xs.length) return xs[start]!;", "  return 0;", "}"),
        call: ["f", [-1, [7]]], atPin: "diverges", refusedBy: "element-read",
    },
    "a subtraction from a literal union that //@ type nat makes a Nat": {
        source: lines("//@ type nat", "type A = 1 | 2;", "export function f(a: A): boolean {", "  return a - 2 < 0;", "}"),
        call: ["f", [1]], atPin: "diverges", refusedBy: "arithmetic",
    },
    "a subtraction from an alias typed by a nat alias's name": {
        source: lines("//@ type nat", "type Index = number;", "//@ type Index", "type B = number;", "export function f(b: B): boolean {", "  return b - 2 < 0;", "}"),
        call: ["f", [1]], atPin: "diverges", refusedBy: "arithmetic",
    },
    "a subtraction from an interface field typed by a nat alias's name": {
        source: lines("//@ type nat", "type Index = number;", "export interface R {", "  n: number; //@ type Index", "}", "export function f(r: R): boolean {", "  return r.n - 2 < 0;", "}"),
        call: ["f", [{ n: 1 }]], atPin: "diverges", refusedBy: "arithmetic",
    },
    "0 - 1 given to a let of a //@ pure function": {
        source: lines("//@ pure", "export function f(): boolean {", "  let x = 0 - 1;", "  return x < 0;", "}"),
        call: ["f", []], atPin: "diverges", refusedBy: "arithmetic",
    },
    "a natural-number subtraction in a loop invariant, read as a bound": {
        source: lines("export function f(n: number): number {", "  //@ type n nat", "  //@ type k nat", "  //@ type t nat", "  let k = n;", "  let t = 0;", "  while (t < 1) {", "    //@ invariant k - 1 >= 0", "    //@ decreases 1 - t", "    k = k - 1;", "    t = t + 1;", "  }", "  return k;", "}"),
        call: ["f", [0]], atPin: "diverges", refusedBy: "assignment",
    },
    "a natural-number subtraction in a requires, read as a bound": {
        source: lines("export function f(k: number): number {", "  //@ type k nat", "  //@ requires k - 1 >= 0", "  //@ type m nat", "  let m = 0;", "  m = k - 1;", "  return m;", "}"),
        call: ["f", [0]], atPin: "diverges", refusedBy: "assignment",
    },
    "a record's field named length, read as a length": {
        source: lines("export interface Box {", "  length: number;", "}", "export function f(b: Box, xs: number[], k: number): number {", "  //@ requires k >= b.length && k < xs.length", "  return xs[k]!;", "}"),
        call: ["f", [{ length: -5 }, [7], -1]], atPin: "diverges", refusedBy: "element-read",
    },
    "a ?: of a natural-number subtraction as an operand of +": {
        source: lines("export function f(c: boolean, s: string, x: number): number {", "  return (c ? s.length - 5 : 0 - 4) + x;", "}"),
        call: ["f", [true, "ab", 10]], atPin: "diverges", refusedBy: "arithmetic",
    },
    "a ?: of a negative and a length as an operand of +": {
        source: lines("export function f(c: boolean, s: string): number {", "  return (c ? 0 - 3 : s.length) + 1;", "}"),
        call: ["f", [true, "ab"]], atPin: "diverges", refusedBy: "arithmetic",
    },
    "an element read out of range": {
        source: lines("export function f(xs: number[]): number {", "  return xs[3]!;", "}"),
        call: ["f", [[]]], atPin: "diverges", refusedBy: "element-read", upstream: "midspiral/LemmaScript#463",
    },
    "an array slice at a negative bound": {
        source: lines("export function f(xs: number[]): number[] {", "  return xs.slice(xs.length - 3);", "}"),
        call: ["f", [[1, 2]]], atPin: "diverges", refusedBy: "property",
    },
    "a length minus a number, compared": {
        source: lines("export function f(s: string): boolean {", "  return s.length - 3 < 0;", "}"),
        call: ["f", ["ab"]], atPin: "diverges", refusedBy: "arithmetic", upstream: "midspiral/LemmaScript#429",
    },
    "a closure over a let changed after it": {
        source: lines("export function f(): number {", "  let n = 1;", "  const g = (x: number): number => x + n;", "  n = 5;", "  return g(1);", "}"),
        call: ["f", []], atPin: "diverges", refusedBy: "callback", upstream: "midspiral/LemmaScript#267",
    },
    "a default parameter with a side effect": {
        source: lines("export function f(a: number[], n: number = a.push(9)): number {", "  return a.length;", "}"),
        // lsc drops the default, so its Lean takes the second argument: any value stands for the default's.
        call: ["f", [[1]]], leanArgs: "#[1] 0", atPin: "diverges", refusedBy: "function-declaration", upstream: "midspiral/LemmaScript#436",
    },
    "a change used as a value": {
        source: lines("export function f(): number {", "  const out: number[] = [0];", "  const size = out.push(1);", "  return out.length;", "}"),
        call: ["f", []], atPin: "diverges", refusedBy: "property", upstream: "midspiral/LemmaScript#431",
    },
    "a labeled break": {
        source: lines("export function f(xs: number[], ys: number[]): number {", "  //@ type i nat", "  //@ type j nat", "  let hits = 0;", "  outer: for (let i = 0; i < xs.length; i++) {", "    //@ decreases xs.length - i", "    //@ done_with true", "    for (let j = 0; j < ys.length; j++) {", "      //@ decreases ys.length - j", "      //@ done_with true", "      if (ys[j]! === xs[i]!) break outer;", "      hits = hits + 1;", "    }", "  }", "  return hits;", "}"),
        call: ["f", [[1, 2], [2]]], atPin: "fails", failsWith: "Unsupported statement", refusedBy: "LabeledStatement",
    },
    "a bitwise operator": {
        source: lines("export function f(a: number): number {", "  return a ^ 1;", "}"),
        call: ["f", [4]], atPin: "fails", failsWith: "Unsupported Lean binary operator: ^", refusedBy: "BinaryExpression",
    },
    "an element of a string-literal union out of range, compared with its first member": {
        source: lines("type K = \"a\" | \"b\";", "export function f(ks: K[], i: number): boolean {", "  //@ type i nat", "  return ks[i] === \"a\";", "}"),
        call: ["f", [[], 5]], atPin: "diverges", refusedBy: "element-read",
    },
    "a negated bigint difference": {
        source: lines("export function f(a: bigint, b: bigint): bigint {", "  return -(a - b);", "}"),
        call: ["f", [1n, 3n]], atPin: "diverges", refusedBy: "bigint-negation",
    },
    "a negated bigint sum": {
        source: lines("export function f(a: bigint, b: bigint): bigint {", "  return -(a + b);", "}"),
        call: ["f", [1n, 3n]], atPin: "diverges", refusedBy: "bigint-negation",
    },
    "a bigint divided by 0n": {
        source: lines("export function f(a: bigint, b: bigint): bigint {", "  return a / b;", "}"),
        call: ["f", [7n, 0n]], atPin: "diverges", refusedBy: "bigint-arithmetic",
    },
    "a bigint's remainder by 0n": {
        source: lines("export function f(a: bigint, b: bigint): bigint {", "  return a % b;", "}"),
        call: ["f", [7n, 0n]], atPin: "diverges", refusedBy: "bigint-arithmetic",
    },
    "bigint literals subtracted where nothing makes the Lean an integer": {
        source: lines("export function f(): boolean {", "  const d = 0n - 3n;", "  return d < 0n;", "}"),
        call: ["f", []], atPin: "diverges", refusedBy: "bigint-arithmetic",
    },
    "a string compared with one character outside the BMP alone": {
        source: lines("export function f(c: string): boolean {", "  return c >= \"\\u{1d49c}\";", "}"),
        call: ["f", ["\ue000"]], atPin: "diverges", refusedBy: "astral-range",
    },
    "an array changed through another name": {
        source: lines("function add(xs: number[]): void {", "  xs.push(1);", "}", "export function f(): number {", "  const xs: number[] = [];", "  add(xs);", "  return xs.length;", "}"),
        call: ["f", []], atPin: "diverges", refusedBy: "property", upstream: "midspiral/LemmaScript#461",
    },
    "a name that is a Lean keyword lsc doesn't escape": {
        source: lines("export function f(x: number): number {", "  const prefix = x + 1;", "  return prefix;", "}"),
        call: ["f", [1]], atPin: "fails", failsWith: "unexpected token", refusedBy: "lean-build", upstream: "midspiral/LemmaScript#482",
    },
};

// ── Differential families ────────────────────────────────────────────────────────────────────────────────────────

/** A seeded generator, so a family's programs and inputs are the same on every run. */
export function generator(seed: number) {
    let state = seed >>> 0;
    const next = () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!;
    const int = (low: number, high: number) => low + Math.floor(next() * (high - low + 1));
    return { next, pick, int };
}

/** Strings inside the domain: none holds a character outside the BMP. */
export const texts = ["", "a", "ab", "abc", "b", "é", "☃x", "a\"b", "x\\y", "hello world", "aé", "--", "a-b", ".."];

/** `count` programs over numbers, strings and booleans, each one function of six parameters, from operators the subset admits. */
function expressions(seed: number, count: number, kind: "number" | "boolean" | "string") {
    const g = generator(seed);
    const num = (depth: number): string => {
        if (depth === 0) return g.pick(["x", "y", String(g.int(0, 9)), "s.length", "t.length"]);
        switch (g.int(0, 6)) {
            case 0: return `(${num(depth - 1)} + ${num(depth - 1)})`;
            case 1: return `(${g.pick(["x", "y"])} - ${num(depth - 1)})`;
            case 2: return `(${num(depth - 1)} * ${num(depth - 1)})`;
            case 3: return `(${bool(depth - 1)} ? ${num(depth - 1)} : ${num(depth - 1)})`;
            case 4: return `(${num(depth - 1)} % ${g.pick(["2", "3", "5", "7"])})`;
            case 5: return `(-${g.pick(["x", "y"])})`;
            default: return `s.indexOf(${JSON.stringify(g.pick(["a", "b", "é", "-"]))})`;
        }
    };
    const bool = (depth: number): string => {
        if (depth === 0) return g.pick(["p", "q", "true", "false", "(x < y)", "(s === t)"]);
        switch (g.int(0, 6)) {
            case 0: return `(${num(depth - 1)} ${g.pick(["<", "<=", ">", ">=", "===", "!=="])} ${num(depth - 1)})`;
            case 1: return `(${str(depth - 1)} ${g.pick(["===", "!==", "<", ">="])} ${str(depth - 1)})`;
            case 2: return `!(${bool(depth - 1)})`;
            case 3: return `(${bool(depth - 1)} && ${bool(depth - 1)})`;
            case 4: return `(${bool(depth - 1)} || ${bool(depth - 1)})`;
            case 5: return `(${bool(depth - 1)} === ${bool(depth - 1)})`;
            default: return `(${bool(depth - 1)} ? ${bool(depth - 1)} : ${bool(depth - 1)})`;
        }
    };
    const str = (depth: number): string => {
        if (depth === 0) return g.pick(["s", "t", JSON.stringify(g.pick(texts))]);
        switch (g.int(0, 4)) {
            case 0: return `(${str(depth - 1)} + ${str(depth - 1)})`;
            case 1: return `(${str(depth - 1)} + ${num(depth - 1)})`;
            case 2: return `\`${g.pick(["<", "", "a"])}\${${str(depth - 1)}}:\${${num(depth - 1)}}\``;
            case 3: return `${g.pick(["s", "t"])}.slice(${g.int(0, 3)}, ${g.int(0, 4)})`;
            default: return `(${bool(depth - 1)} ? ${str(depth - 1)} : ${str(depth - 1)})`;
        }
    };
    const body = { number: num, boolean: bool, string: str }[kind];
    const functions: string[] = [];
    const calls: Call[] = [];
    for (let k = 0; k < count; k++) {
        functions.push(lines(`export function g${k}(x: number, y: number, s: string, t: string, p: boolean, q: boolean): ${kind} {`, `  return ${body(g.int(1, 3))};`, "}"));
        for (let n = 0; n < 3; n++) calls.push([`g${k}`, [g.int(-40, 40), g.int(-40, 40), g.pick(texts), g.pick(texts), g.next() < 0.5, g.next() < 0.5]]);
    }
    return { source: functions.join("\n"), calls };
}

/** Bigints as the bigint family's inputs: small ones, negative ones, and ones past 2^53 and 2^64. */
export const bigints = [0n, 1n, -1n, 2n, -7n, 10n, 255n, -256n, 2n ** 53n + 1n, -(2n ** 53n) - 3n, 2n ** 64n + 5n, -(2n ** 64n) - 7n, 123456789012345678901234567890n, -98765432109876543210n];

/**
 * `count` programs over bigints, each one function of two bigints and a boolean, half giving a bigint and half a
 * boolean: + - * of any operands, / and % by literals of either sign (JavaScript's truncate toward zero), negation, and
 * comparisons, over literals past 2^64; then every input through / and % of either sign, a product past 2^128, and
 * negations of names, fields, calls and literals.
 */
function bigintExpressions(seed: number, count: number) {
    const g = generator(seed);
    const literals = ["0n", "1n", "3n", "10n", "9007199254740993n", "18446744073709551621n"];
    const divisors = ["2n", "3n", "7n", "10n", "-3n", "-10n", "18446744073709551629n"];
    const big = (depth: number): string => {
        if (depth === 0) return g.pick(["a", "b", "a", "b", g.pick(literals)]);
        switch (g.int(0, 6)) {
            case 0: return `(${big(depth - 1)} + ${big(depth - 1)})`;
            case 1: return `(${g.pick(["a", "b"])} - ${big(depth - 1)})`;
            case 2: return `(${big(depth - 1)} * ${big(depth - 1)})`;
            case 3: return `(${big(depth - 1)} / ${g.pick(divisors)})`;
            case 4: return `(${big(depth - 1)} % ${g.pick(divisors)})`;
            case 5: return `(-${g.pick(["a", "b"])})`;
            default: return `(${test(depth - 1)} ? ${big(depth - 1)} : ${big(depth - 1)})`;
        }
    };
    const test = (depth: number): string => depth === 0 ? g.pick(["p", "(a < b)", "(a === b)"]) : `(${big(depth - 1)} ${g.pick(["<", "<=", ">", ">=", "===", "!=="])} ${big(depth - 1)})`;
    const functions: string[] = [];
    const calls: Call[] = [];
    for (let k = 0; k < count; k++) {
        const kind = k % 2 ? "boolean" : "bigint";
        functions.push(lines(`export function g${k}(a: bigint, b: bigint, p: boolean): ${kind} {`, `  return ${kind === "bigint" ? big(g.int(1, 3)) : test(g.int(1, 3))};`, "}"));
        for (let n = 0; n < 3; n++) calls.push([`g${k}`, [g.pick(bigints), g.pick(bigints), g.next() < 0.5]]);
    }
    // And every input through / and % of either sign, a product past 2^128, and negations of a name, a field, a call and
    // literals wherever an operand goes.
    functions.push(
        lines("interface Span { start: bigint; stop: bigint }", "function twice(x: bigint): bigint {", "  return x * 2n;", "}"),
        lines("export function negations(a: bigint, span: Span): bigint {", "  return -twice(a) - -span.stop * -5n + -span.start;", "}"),
        lines("export function negativeLiterals(a: bigint): boolean {", "  return -3n < a && a !== -7n && a - -3n > a * -5n;", "}"),
        lines("export function quotients(a: bigint): bigint {", "  return a / 7n + a / -7n * 1000n;", "}"),
        lines("export function remainders(a: bigint): bigint {", "  return a % 7n + a % -7n * 1000n;", "}"),
        lines("export function wide(a: bigint, b: bigint): bigint {", "  return a * b * 18446744073709551621n;", "}"),
    );
    for (const [i, a] of bigints.entries()) {
        const b = bigints[(i + 5) % bigints.length]!;
        calls.push(["quotients", [a]], ["remainders", [a]], ["wide", [a, b]], ["negations", [a, { start: b, stop: a }]], ["negativeLiterals", [a]]);
    }
    return { source: functions.join("\n"), calls };
}

/** Each family: one file of programs over the entries it backs, and the calls that run them. */
export const families: Record<string, Family> = {
    "arithmetic": expressions(1, 12, "number"),
    "comparisons": expressions(2, 12, "boolean"),
    "logic": expressions(3, 12, "boolean"),
    "strings": expressions(4, 12, "string"),
    "bigint": bigintExpressions(5, 16),
    "statements": {
        source: lines(
            "export function sign(x: number): number {", "  if (x > 0) {", "    return 1;", "  } else if (x < 0) {", "    return -1;", "  }", "  return 0;", "}",
            "export function steps(x: number, y: number): number {", "  const a = x + y;", "  let b = a * 2;", "  if (b > 10) b = b - 10;", "  else {", "    b = b + 1;", "  }", "  b++;", "  return b - a;", "}",
            "export function words(s: string, t: string): string {", "  let out = s;", "  if (t !== \"\") out = out + \"-\" + t;", "  return out;", "}",
        ),
        calls: [-3, 0, 4, 11, -12, 7, 1].flatMap((x, i) => [["sign", [x]], ["steps", [x, i - 3]], ["words", [texts[i]!, texts[i + 2]!]]] as Call[]),
    },
    "loops": {
        source: lines(
            "export function sumTo(n: number): number {", "  //@ type n nat", "  //@ type i nat", "  let s = 0;", "  let i = 0;", "  while (i < n) {", "    //@ invariant i <= n", "    //@ decreases n - i", "    s = s + i;", "    i = i + 1;", "  }", "  return s;", "}",
            "export function count(s: string, c: string): number {", "  //@ type i nat", "  let k = 0;", "  for (let i = 0; i < s.length; i++) {", "    //@ decreases s.length - i", "    if (s.slice(i, i + 1) === c) k = k + 1;", "  }", "  return k;", "}",
            "export function total(xs: number[]): number {", "  //@ type i nat", "  let s = 0;", "  for (let i = 0; i < xs.length; i++) {", "    //@ decreases xs.length - i", "    s = s + xs[i]!;", "  }", "  return s;", "}",
            // A return inside a loop, then more after the loop: the loop's count, and a call.
            "function bump(x: number): number {", "  return x + 100;", "}",
            "export function findOr(xs: number[], v: number): number {", "  //@ type i nat", "  let seen = 0;", "  let i = 0;", "  while (i < xs.length) {", "    //@ invariant i <= xs.length", "    //@ decreases xs.length - i", "    //@ done_with true", "    if (xs[i]! === v) return i;", "    seen = seen + 1;", "    i = i + 1;", "  }", "  return bump(seen);", "}",
        ),
        calls: [0, 1, 2, 5, 9].flatMap((n, i) => [["sumTo", [n]], ["count", [texts[i + 8]!, "l"]], ["count", ["a-b--", "-"]], ["total", [[n, -i, 3, n * 2].slice(0, i)]], ["findOr", [[n, 3, -i, 7].slice(0, i), 3]], ["findOr", [[1, 2], n]]] as Call[]),
    },
    "breaks": {
        source: lines(
            // A break out of a while, after a test.
            "export function firstOver(xs: number[], limit: number): number {", "  //@ type i nat", "  let i = 0;", "  while (i < xs.length) {", "    //@ invariant i <= xs.length", "    //@ decreases xs.length - i", "    //@ done_with true", "    if (xs[i]! > limit) break;", "    i = i + 1;", "  }", "  return i;", "}",
            // A break out of a for: its step doesn't run after the break.
            "export function countUntil(xs: number[], stop: number): number {", "  //@ type i nat", "  let n = 0;", "  for (let i = 0; i < xs.length; i++) {", "    //@ decreases xs.length - i", "    //@ done_with true", "    if (xs[i]! === stop) break;", "    n = n + 1;", "  }", "  return n;", "}",
            // A continue in a for: its step still runs.
            "export function sumSkipping(xs: number[], skip: number): number {", "  //@ type i nat", "  let s = 0;", "  for (let i = 0; i < xs.length; i++) {", "    //@ decreases xs.length - i", "    if (xs[i]! === skip) continue;", "    s = s + xs[i]!;", "  }", "  return s;", "}",
            // A continue in a while, after its step.
            "export function sumSkippingEvens(n: number): number {", "  //@ type n nat", "  //@ type i nat", "  let i = 0;", "  let s = 0;", "  while (i < n) {", "    //@ invariant i <= n", "    //@ decreases n - i", "    i = i + 1;", "    if (i === 2 || i === 4 || i === 6) continue;", "    s = s + i;", "  }", "  return s;", "}",
            // An early break after a count.
            "export function firstK(xs: number[], k: number): number {", "  //@ type i nat", "  let taken = 0;", "  let s = 0;", "  for (let i = 0; i < xs.length; i++) {", "    //@ decreases xs.length - i", "    //@ done_with true", "    if (taken === k) break;", "    s = s + xs[i]!;", "    taken = taken + 1;", "  }", "  return s;", "}",
            // A break inside a nested if, out of the inner of two loops only.
            "export function matchCount(xs: number[], ys: number[]): number {", "  //@ type i nat", "  //@ type j nat", "  let hits = 0;", "  for (let i = 0; i < xs.length; i++) {", "    //@ decreases xs.length - i", "    for (let j = 0; j < ys.length; j++) {", "      //@ decreases ys.length - j", "      //@ done_with true", "      if (ys[j]! === xs[i]!) {", "        hits = hits + 1;", "        break;", "      }", "    }", "  }", "  return hits;", "}",
            // A continue inside a nested if, with statements after it in the loop.
            "export function positivesCapped(xs: number[]): number {", "  //@ type i nat", "  let s = 0;", "  for (let i = 0; i < xs.length; i++) {", "    //@ decreases xs.length - i", "    if (xs[i]! > 0) {", "      if (xs[i]! > 10) continue;", "      s = s + 100;", "    }", "    s = s + xs[i]!;", "  }", "  return s;", "}",
            // A continue in a for that steps by 2, and a continue in an inner while inside a for.
            "export function stepSkip(n: number): number {", "  //@ type n nat", "  //@ type i nat", "  let s = 0;", "  for (let i = 0; i < n; i = i + 2) {", "    //@ decreases n - i", "    if (i === 4) continue;", "    s = s + i;", "  }", "  return s;", "}",
            "export function innerSkip(xs: number[]): number {", "  //@ type i nat", "  //@ type j nat", "  let s = 0;", "  for (let i = 0; i < xs.length; i++) {", "    //@ decreases xs.length - i", "    let j = 0;", "    while (j < 3) {", "      //@ invariant j <= 3", "      //@ decreases 3 - j", "      j = j + 1;", "      if (j === 2) continue;", "      s = s + xs[i]! * j;", "    }", "  }", "  return s;", "}",
            // A continue and a break in one loop, the break in an else.
            "export function untilNegative(xs: number[]): number {", "  //@ type i nat", "  let s = 0;", "  let i = 0;", "  while (i < xs.length) {", "    //@ invariant i <= xs.length", "    //@ decreases xs.length - i", "    //@ done_with true", "    const x = xs[i]!;", "    i = i + 1;", "    if (x === 0) continue;", "    if (x > 0) {", "      s = s + x;", "    } else {", "      break;", "    }", "  }", "  return s;", "}",
        ),
        calls: [[], [5], [0, 3], [1, 2, 3], [4, 0, -1, 7], [12, -3, 0, 2, 9], [2, 2, 11, 0, 5, 1]].flatMap((xs, i) => [
            ["firstOver", [xs, i]], ["countUntil", [xs, 2]], ["sumSkipping", [xs, 0]], ["sumSkippingEvens", [i * 2]], ["firstK", [xs, i % 3]],
            ["matchCount", [xs, [2, 0, 5]]], ["positivesCapped", [xs]], ["stepSkip", [i * 2]], ["innerSkip", [xs]], ["untilNegative", [xs]],
        ] as Call[]),
    },
    "functions": {
        source: lines(
            "function double(x: number): number {", "  return x * 2;", "}",
            "function clamp(x: number, lo: number, hi: number): number {", "  if (x < lo) return lo;", "  if (x > hi) return hi;", "  return x;", "}",
            "export function f(x: number, y: number): number {", "  return clamp(double(x), y, y + 10);", "}",
            "export function down(n: number): number {", "  //@ type n nat", "  //@ decreases n", "  if (n === 0) return 0;", "  return n + down(n - 1);", "}",
            "export function lenMinus(s: string): number {", "  return s.length - 3;", "}",
            "export function backBy(s: string): number {", "  return clamp(s.length - 3, 0, 5);", "}",
            "export function prev(n: number): number {", "  //@ type n nat", "  return n - 1;", "}",
        ),
        calls: [[0, 0], [3, 1], [-4, -20], [20, 3], [7, 7], [-1, 5], [100, -100], [2, -2], [-9, 9], [12, 30]].flatMap(([x, y], i) => [["f", [x!, y!]], ["down", [i * 3]], ["lenMinus", [texts[i]!]], ["backBy", [texts[i + 1]!]], ["prev", [i % 3]]] as Call[]),
    },
    "constants": {
        source: lines("const LIMIT = 10;", "const NAME = \"pdd\";", "const NEGATIVE = -3;", "const ON = true;", "export function f(x: number, s: string): string {", "  if (ON && x < LIMIT) return NAME + s + (x + NEGATIVE);", "  return s;", "}"),
        calls: [[0, "a"], [9, ""], [10, "b"], [11, "c"], [-5, "é"], [3, "x\\y"], [100, ".."], [9, "--"], [-40, "ab"], [2, "a\"b"]].flatMap(([x, s]) => [["f", [x!, s!]]] as Call[]).concat([[0, "z"], [5, "y"], [6, "w"], [7, "v"], [8, "u"], [12, "t"], [-1, "s"], [1, "r"], [4, "q"], [13, "p"]].map(([x, s]) => ["f", [x!, s!]] as Call)),
    },
    // Each spelling lsc reads as Node does: an exponent, a fraction of 0, hexadecimal, `_`s, and 0.0, in code and in a bound.
    "literal-spellings": {
        source: lines(
            "export function spelled(x: number): number {", "  return x + 1e3 + 1.0 + 0x10 + 1_000 + 0.0;", "}",
            "export function scaled(x: number): number {", "  return x * 0x10 - 1_000;", "}",
            "export function under(x: number): boolean {", "  return x < 1e3 && x >= 0.0;", "}",
        ),
        calls: [-1000, -17, -1, 0, 1, 16, 999, 1000, 1001, 123456].flatMap(x => [["spelled", [x]], ["scaled", [x]], ["under", [x]]] as Call[]),
    },
    "records": {
        source: lines(
            "export type Kind = \"file\" | \"link\";",
            "export interface Entry { name: string; kind: Kind; size: number }",
            "export function make(name: string, size: number): Entry {", "  return { name, kind: size > 0 ? \"file\" : \"link\", size };", "}",
            "export function describe(e: Entry): string {", "  if (e.kind === \"file\") return e.name + \":\" + e.size;", "  return e.name + \"->\";", "}",
            "export function grow(e: Entry, by: number): Entry {", "  return { name: e.name, kind: e.kind, size: e.size + by };", "}",
        ),
        calls: [["a", 3], ["b", 0], ["é", -2], ["", 7], ["x\\y", 1]].flatMap(([n, s]) => {
            const kind = (s as number) > 0 ? "file" : "link";
            const entry = { name: n!, kind: variant("Kind", kind), size: s! };
            return [["make", [n!, s!]], ["describe", [entry]], ["grow", [entry, 5]], ["grow", [entry, -9]]] as Call[];
        }),
    },
    "arrays": {
        source: lines(
            "export function around(xs: number[], x: number): number[] {", "  return [x, ...xs, x + 1];", "}",
            "export function has(xs: string[], s: string): boolean {", "  return xs.includes(s);", "}",
            "export function joined(xs: string[]): string {", "  return xs.join(\"/\");", "}",
            "export function both(xs: string[], ys: string[]): string[] {", "  return xs.concat(ys).slice(1, 3);", "}",
            "export function anyEmpty(xs: string[]): boolean {", "  return xs.some(x => x === \"\");", "}",
            "export function allShort(xs: string[]): boolean {", "  return xs.every(x => x.length < 3);", "}",
            "export function upTo(n: number): number[] {", "  //@ type n nat", "  //@ type i nat", "  const out: number[] = [];", "  let i = 0;", "  while (i < n) {", "    //@ invariant i <= n", "    //@ decreases n - i", "    out.push(i * i);", "    i = i + 1;", "  }", "  return out;", "}",
            // pop as a statement: on an empty array, past every element pushed, and between pushes and length reads.
            "export function popEmpty(): number {", "  const out: number[] = [];", "  out.pop();", "  out.pop();", "  out.push(7);", "  return out.length;", "}",
            "export function lastAfter(xs: number[], k: number): number {", "  //@ type k nat", "  //@ type i nat", "  //@ type j nat", "  const out: number[] = [];", "  let i = 0;", "  while (i < xs.length) {", "    //@ invariant i <= xs.length", "    //@ decreases xs.length - i", "    out.push(xs[i]!);", "    i = i + 1;", "  }", "  let j = 0;", "  while (j < k) {", "    //@ invariant j <= k", "    //@ decreases k - j", "    out.pop();", "    j = j + 1;", "  }", "  if (out.length > 0) return out[out.length - 1]!;", "  return -1 - out.length;", "}",
            "export function seesaw(n: number): string {", "  //@ type n nat", "  //@ type i nat", "  const out: number[] = [];", "  let seen = \"\";", "  let i = 0;", "  while (i < n) {", "    //@ invariant i <= n", "    //@ decreases n - i", "    out.push(i);", "    out.push(i + 1);", "    out.pop();", "    seen = seen + out.length + \",\";", "    out.pop();", "    out.pop();", "    seen = seen + out.length + \";\";", "    out.push(i);", "    i = i + 1;", "  }", "  return seen;", "}",
        ),
        calls: [[], ["a"], ["a", ""], ["abc", "é", "x"], ["--", ".."]].flatMap((xs, i) => [
            ["around", [xs.map((_, k) => k - i), i]], ["has", [xs, "a"]], ["joined", [xs]], ["both", [xs, ["z", "y"]]], ["anyEmpty", [xs]], ["allShort", [xs]], ["upTo", [i * 2]],
            ["popEmpty", []], ["lastAfter", [xs.map((_, k) => k * 3 - i), i]], ["lastAfter", [xs.map((_, k) => k - 2), 0]], ["lastAfter", [xs.map((_, k) => k + i), xs.length + 1]], ["seesaw", [i * 2]],
        ] as Call[]),
    },
    "maps": {
        source: lines(
            "function rooted(s: string): boolean {", "  return s.slice(0, 1) === \"/\";", "}",
            "export function keepRooted(xs: string[]): string[] {", "  return xs.filter(rooted);", "}",
            "export function keepShort(xs: string[]): string[] {", "  return xs.filter(x => x.length < 3);", "}",
            "export function quoted(xs: string[]): string {", "  return xs.map(x => (x.indexOf(\";\") >= 0 ? \"\\\"\" + x + \"\\\"\" : x)).join(\";\");", "}",
            "export function shifted(xs: number[], d: number): number[] {", "  return xs.map(x => x * 2 - d);", "}",
            "export function positives(xs: number[]): number {", "  return xs.filter(x => x > 0).length;", "}",
            "export interface Found { verbatim: boolean; raw: string }",
            "export function shown(found: Found[]): string[] {", "  return found.map(f => (f.verbatim ? \"@\" : \"\") + f.raw);", "}",
        ),
        calls: [[], ["/a"], ["a", "/b", ""], ["abc", "é", "x;y", "/"], ["--", "..", "a;b", "/c;d", "hello world", "a\"b"]].flatMap((xs, i) => [
            ["keepRooted", [xs]], ["keepShort", [xs]], ["quoted", [xs]], ["shifted", [xs.map(x => x.length - i), i]],
            ["positives", [xs.map((_, k) => k - i)]], ["shown", [xs.map((x, k) => ({ verbatim: k % 2 === 0, raw: x }))]],
        ] as Call[]),
    },
    "trunc": {
        source: lines(
            "export function truncated(x: number): number {", "  return Math.trunc(x) + 1;", "}",
            "export function difference(x: number, y: number): number {", "  return Math.trunc(x - y) * 2;", "}",
            "export function sumAt(xs: number[], keys: number[]): number {", "  //@ type k nat", "  let s = 0;", "  let k = 0;", "  while (k < keys.length) {", "    //@ invariant k <= keys.length", "    //@ decreases keys.length - k", "    const at = Math.trunc(keys[k]!);", "    if (at >= 0 && at < xs.length) s = s + xs[at]!;", "    k = k + 1;", "  }", "  return s;", "}",
        ),
        // Every result stays within ±(2^53 - 1), and none is -0, which the subset's domain leaves out.
        calls: [[-7, 3], [0, 0], [12, -40], [4503599627370000, 495], [-4503599627370000, -495], [5, 5], [1, -1]].flatMap(([x, y], i) => [
            ["truncated", [x!]], ["difference", [x!, y!]], ["sumAt", [[3, -4, 10, 2], [i - 2, 0, 3, i, 7]]],
        ] as Call[]),
    },
    "elements": {
        source: lines(
            "export function elementAt(xs: number[], i: number): number {", "  //@ requires 0 <= i && i < xs.length", "  return xs[i]!;", "}",
            "export function first(xs: string[]): boolean {", "  return xs[0] === \"tool\";", "}",
            "export function notSet(ok: boolean[], i: number): boolean {", "  //@ requires i >= 0", "  return !ok[i];", "}",
            "export function last(xs: number[]): number {", "  if (xs.length > 0) return xs[xs.length - 1]!;", "  return -1;", "}",
            "export function step(n: number): number {", "  const steps = [1, 2, 5, 10];", "  const k = n <= 0 ? 0 : n >= 3 ? 3 : n;", "  return steps[k]!;", "}",
            "export function below(xs: number[]): boolean {", "  if (xs.length > 0) return xs[0]! - 3 < 0;", "  return false;", "}",
            // An element of a slice at a literal index.
            "export function charAt(xs: string[], i: number): string {", "  //@ type i nat", "  return i < xs.length ? xs.slice(i, i + 1)[0]! : \"\";", "}",
            // A while condition's && chain. (A loop's measure is a Lean Nat, so its counter is typed nat.)
            "export function scanTo(xs: string[], start: number): number {", "  //@ type start nat", "  //@ type end nat", "  let end = start;", "  while (end < xs.length && xs.slice(end, end + 1)[0] !== \"x\") {", "    //@ decreases xs.length - end", "    end = end + 1;", "  }", "  return end;", "}",
            // Sums of two names, from conditions and from an early return.
            "export function occursAt(text: string[], word: string[], p: number, j: number): boolean {", "  //@ type p nat", "  //@ type j nat", "  return p + j < text.length && j < word.length && text[p + j]! === word[j]!;", "}",
            "export function startsWord(text: string[], word: string[], p: number): boolean {", "  //@ type p nat", "  if (word.length === 0 || p + word.length > text.length) return false;", "  return p === 0 || text[p - 1]! !== word[0]!;", "}",
            // A change in the other branch of an if.
            "export function skipBig(xs: number[]): number {", "  //@ type i nat", "  let s = 0;", "  let i = 0;", "  while (i < xs.length) {", "    //@ decreases xs.length - i", "    if (xs[i]! > 5) {", "      i = i + 2;", "    } else {", "      s = s + xs[i]!;", "      i = i + 1;", "    }", "  }", "  return s;", "}",
            // Lets that only grow or only shrink from where they start.
            "export function afterStart(xs: number[], start: number): number {", "  //@ type start nat", "  let at = start;", "  if (xs.length > 3) at = at + 2;", "  at = at + 1;", "  return at < xs.length ? xs[at]! : -1;", "}",
            "export function beforeEnd(xs: number[], k: number): number {", "  //@ requires k < xs.length", "  let at = k;", "  if (xs.length > 2) at--;", "  if (k > 3) at--;", "  return at >= 0 ? xs[at]! : -1;", "}",
            "export function sumDown(xs: number[]): number {", "  //@ type j nat", "  if (xs.length === 0) return 0;", "  let s = 0;", "  let j = xs.length - 1;", "  while (j > 0) {", "    //@ decreases j", "    s = s + xs[j]!;", "    j = j - 1;", "  }", "  return s;", "}",
            // `if (b)` just after `b = E`.
            "export function firstFilled(lines: string[], start: number): number {", "  //@ type start nat", "  //@ type k nat", "  let k = start;", "  let more = k < lines.length;", "  if (more) more = lines[k]! === \"\";", "  while (more) {", "    //@ decreases lines.length - k", "    k = k + 1;", "    more = k < lines.length;", "    if (more) more = lines[k]! === \"\";", "  }", "  return k;", "}",
            // `while (b)` with b given its value just before the loop and again last in the body.
            "function isSpace(c: string): boolean {", "  return c === \" \";", "}",
            "export function trimEnd(s: string, from: number, end: number): number {", "  //@ type from nat", "  //@ type end nat", "  //@ type e nat", "  let e = end;", "  let trailing = e > from && isSpace(s.slice(e - 1, e));", "  while (trailing) {", "    //@ decreases e", "    e = e - 1;", "    trailing = e > from && isSpace(s.slice(e - 1, e));", "  }", "  return e;", "}",
            // A read returned as it is by a function whose ensures says it is a literal other than 0, "" and false.
            "function digits(): number[] {", "  return [7, 8, 9];", "}",
            "export function third(): number {", "  //@ ensures \\result === 9", "  return digits()[2]!;", "}",
            // A loop's //@ invariant lines and its false condition hold right after it.
            "export function lastKept(xs: string[]): string {", "  //@ type i nat", "  let seen: string[] = [\"-\"];", "  let i = 0;", "  while (i < xs.length) {", "    //@ invariant seen.length >= 1", "    //@ decreases xs.length - i", "    if (xs[i]! !== \"\") seen = seen.concat([xs[i]!]);", "    i = i + 1;", "  }", "  return seen[seen.length - 1]!;", "}",
            "export function afterCountdown(xs: number[], n: number): number {", "  //@ type n nat", "  //@ type k nat", "  //@ requires xs.length >= 1", "  let k = n;", "  while (k > 0) {", "    //@ decreases k", "    k = k - 1;", "  }", "  return xs[k]!;", "}",
            // A name a //@ type nat alias types.
            "//@ type nat", "type Offset = number;",
            "export function lineEndAt(units: string[], at: Offset): number {", "  let end: Offset = at;", "  while (end < units.length && units[end] !== \"x\") {", "    //@ decreases units.length - end", "    end = end + 1;", "  }", "  return end;", "}",
            "type Entry = { name: string; size: number };",
            "function entries(): Entry[] {", "  return [{ name: \"a\", size: 1 }, { name: \"b\", size: 2 }];", "}",
            "export function secondName(): string {", "  //@ ensures \\result === \"b\"", "  return entries()[1]!.name;", "}",
            "export function firstJoined(): string {", "  //@ ensures \\result === \"a\" + \"b\"", "  return [\"ab\", \"c\"][0]!;", "}",
            // A literal times a natural number: 2 * i under i < n with 2 * n <= the length, i * 2 + 1, 0 * i, and 3 * i under
            // i <= 2 with the length at least 7.
            "export function pairs(xs: number[], n: number): number {", "  //@ type n nat", "  //@ type i nat", "  //@ requires 2 * n <= xs.length", "  let s = 0;", "  let i = 0;", "  while (i < n) {", "    //@ invariant i <= n", "    //@ decreases n - i", "    s = s * 3 + xs[2 * i]! - xs[i * 2 + 1]! + xs[0 * i]!;", "    i = i + 1;", "  }", "  return s;", "}",
            "export function thirds(xs: string[], i: number): string {", "  //@ type i nat", "  if (i <= 2 && xs.length >= 7) return xs[3 * i]!;", "  return \"-\";", "}",
        ),
        calls: [[], [4], [4, -2], [1, 2, 3], [9, 8, 7, 6]].flatMap((xs, i) => [
            ...(xs.length ? [["elementAt", [xs, xs.length - 1]] as Call] : []),
            ["first", [i % 2 ? ["tool", "x"] : xs.map(String)]], ["notSet", [xs.map(x => x > 3), i]], ["last", [xs]], ["step", [i - 2]], ["step", [i + 1]], ["below", [xs]],
            ["skipBig", [xs.concat(i * 3)]], ["sumDown", [xs]], ["afterStart", [xs, i % 3]], ...(xs.length ? [["beforeEnd", [xs, xs.length - 1]], ["beforeEnd", [xs, 0]]] as Call[] : []),
        ] as Call[]).concat([
            ["charAt", [["a", "b"], 0]], ["charAt", [["a", "b"], 1]], ["charAt", [["a", "b"], 2]], ["charAt", [[], 0]], ["charAt", [["é", "x", "y"], 5]],
            ["scanTo", [["a", "x"], 0]], ["scanTo", [["a", "b"], 0]], ["scanTo", [["x"], 1]], ["scanTo", [[], 0]], ["scanTo", [["a", "b", "x"], 1]], ["scanTo", [["a"], 4]],
            ["occursAt", [["a", "b", "c"], ["b", "c"], 1, 0]], ["occursAt", [["a", "b", "c"], ["b", "c"], 1, 1]], ["occursAt", [["a", "b", "c"], ["b", "c"], 2, 1]], ["occursAt", [[], ["a"], 0, 0]], ["occursAt", [["a"], [], 0, 0]], ["occursAt", [["a", "b"], ["a", "b"], 0, 3]],
            ["startsWord", [["a", "b"], ["b"], 1]], ["startsWord", [["b", "b"], ["b"], 1]], ["startsWord", [["a"], [], 0]], ["startsWord", [["a", "b"], ["a", "b", "c"], 0]], ["startsWord", [["x", "a"], ["a"], 1]], ["startsWord", [["a", "b"], ["b"], 0]],
            ["firstFilled", [["", "", "a"], 0]], ["firstFilled", [["a"], 0]], ["firstFilled", [[], 0]], ["firstFilled", [["", ""], 1]], ["firstFilled", [["", "b"], 5]],
            ["trimEnd", ["", 0, 0]], ["trimEnd", ["   ", 0, 3]], ["trimEnd", ["   ", 1, 3]], ["trimEnd", ["ab  ", 0, 4]], ["trimEnd", ["ab  ", 3, 4]], ["trimEnd", [" a ", 0, 3]], ["trimEnd", ["x", 0, 1]], ["trimEnd", ["  ", 0, 1]], ["trimEnd", ["abc", 0, 3]], ["trimEnd", [" ", 0, 1]],
            ["third", []], ["secondName", []], ["firstJoined", []],
            ["lastKept", [[]]], ["lastKept", [[""]]], ["lastKept", [["a"]]], ["lastKept", [["a", ""]]], ["lastKept", [["", "b", "c"]]], ["lastKept", [["é", "😀"]]],
            ["afterCountdown", [[5], 0]], ["afterCountdown", [[5], 3]], ["afterCountdown", [[1, 2], 7]], ["afterCountdown", [[-3, 4, 9], 1]], ["afterCountdown", [[0], 12]],
            ["lineEndAt", [["a", "x"], 0]], ["lineEndAt", [["a", "b"], 1]], ["lineEndAt", [[], 0]], ["lineEndAt", [["x"], 0]], ["lineEndAt", [["a", "b", "x"], 2]], ["lineEndAt", [["a"], 3]],
            ["pairs", [[], 0]], ["pairs", [[4, -2], 0]], ["pairs", [[4, -2], 1]], ["pairs", [[1, 2, 3], 1]], ["pairs", [[9, 8, 7, 6], 1]], ["pairs", [[9, 8, 7, 6], 2]], ["pairs", [[5, -1, 4, 2, 3, 0, 7, 8], 4]], ["pairs", [[5, -1, 4, 2, 3, 0, 7, 8, 1], 3]],
            ["thirds", [["a", "b", "c", "d", "e", "f", "g"], 0]], ["thirds", [["a", "b", "c", "d", "e", "f", "g"], 1]], ["thirds", [["a", "b", "c", "d", "e", "f", "g"], 2]], ["thirds", [["a", "b", "c", "d", "e", "f", "g"], 3]], ["thirds", [["a", "b"], 1]], ["thirds", [["é", "", "x", "y", "z", "w", "v", "u"], 2]],
        ] as Call[]),
    },
    "optionals": {
        source: lines(
            "export function positive(x: number): number | undefined {", "  if (x > 0) return x;", "  return undefined;", "}",
            "export function orZero(x: number | undefined): number {", "  if (x === undefined) return 0;", "  return x;", "}",
            "export function isGiven(x: string | undefined): boolean {", "  return x !== undefined;", "}",
        ),
        calls: [-2, 0, 1, 5, -40, 33, 7].flatMap((x, i) => [["positive", [x]], ["orZero", [x > 0 ? some(x) : undefined]], ["isGiven", [i % 2 ? some(texts[i]!) : undefined]]] as Call[]),
    },
    "collections": {
        source: lines(
            "export function lookup(k: string): number {", "  const m = new Map<string, number>();", "  m.set(\"a\", 1);", "  m.set(\"b\", 2);", "  const v = m.get(k);", "  return v === undefined ? -1 : v;", "}",
            "export function seen(k: string): boolean {", "  const s = new Set<string>();", "  s.add(\"x\");", "  s.add(\"é\");", "  return s.has(k);", "}",
        ),
        calls: texts.flatMap(k => [["lookup", [k]], ["seen", [k]]] as Call[]).concat([["lookup", ["a"]], ["seen", ["x"]]]),
    },
    "map-defaults": {
        source: lines(
            "export function counted(keys: string[], k: string): number {", "  //@ type i nat", "  const m = new Map<string, number>();", "  let i = 0;", "  while (i < keys.length) {", "    //@ invariant i <= keys.length", "    //@ decreases keys.length - i", "    const key = keys[i]!;", "    m.set(key, (m.get(key) ?? 0) + 1);", "    i = i + 1;", "  }", "  return m.get(k) ?? 0;", "}",
            "export function named(keys: string[], k: string, d: string): string {", "  //@ type i nat", "  const m = new Map<string, string>();", "  let i = 0;", "  while (i < keys.length) {", "    //@ invariant i <= keys.length", "    //@ decreases keys.length - i", "    const key = keys[i]!;", "    m.set(key, key + \"!\");", "    i = i + 1;", "  }", "  return m.get(k) ?? d;", "}",
            "export function flagged(keys: number[], k: number): boolean {", "  //@ type i nat", "  const m = new Map<number, boolean>();", "  let i = 0;", "  while (i < keys.length) {", "    //@ invariant i <= keys.length", "    //@ decreases keys.length - i", "    const key = keys[i]!;", "    m.set(key, key > 2);", "    i = i + 1;", "  }", "  return m.get(k) ?? true;", "}",
        ),
        // Each key present once, present more than once, and absent, the empty string and non-ASCII keys among them.
        calls: [[], ["a"], ["a", "b", "a"], ["é", "😀", "é"], ["", "x", ""]].flatMap((keys, i) => [
            ...["a", "é", "", "z"].map(k => ["counted", [keys, k]] as Call),
            ["named", [keys, keys[0] ?? "q", "none"]], ["named", [keys, "absent", ""]],
            ["flagged", [keys.map((_, j) => j + i), i]], ["flagged", [keys.map((_, j) => j + i), 9]],
        ] as Call[]),
    },
    "imports": {
        // An imported function's contract is an axiom in lsc's Lean, with no body to run (the closures check decides which
        // imports a function may use), so this family shows only that the import itself changes nothing.
        source: lines("import { twice } from \"./helper.ts\";", "export function f(x: number): number {", "  return x * 2 + 1;", "}", "export function g(x: number): boolean {", "  return x > 0;", "}"),
        files: { "helper.ts": lines("export function twice(x: number): number {", "  return x * 2;", "}") },
        calls: [-5, -1, 0, 1, 2, 3, 9, 12, 40, -40, 7, 6, 5, 4, 8, 10, 11, -2, -3, -4].map((x, i) => [i % 2 ? "g" : "f", [x]] as Call),
    },
    // A range whose bounds are each one character outside the BMP, in each form the astral-range entry admits, on strings
    // on both sides of the two orders' split: the empty string, ASCII, the last BMP character before the surrogates and
    // the first and last after them, characters outside the BMP below, at, inside, at the top of and above the range,
    // and longer strings that start with one of them. Unlike the other families, these inputs hold characters outside the
    // BMP, which is what the entry is about; none holds a lone surrogate, which Lean's String can't hold.
    "astral-ranges": {
        source: lines(
            "export function inRange(c: string): boolean {", "  return c >= \"\\u{1d49c}\" && c <= \"\\u{1d59f}\";", "}",
            "export function inOpenRange(c: string): boolean {", "  return \"\\u{1d49b}\" < c && \"\\u{1d5a0}\" > c;", "}",
            "export function inMixedRange(c: string): boolean {", "  return (c > \"\\u{1d49b}\") && (\"\\u{1d59f}\" >= c);", "}",
            "export function letterLike(u: string): boolean {", "  return (u >= \"\\u{1d49c}\" && u <= \"\\u{1d59f}\") || (u >= \"a\" && u <= \"z\");", "}",
        ),
        calls: ["", "a", "z", "~", "\ud7ff", "\ue000", "\uffff", "\u{10000}", "\u{1d49b}", "\u{1d49c}", "\u{1d500}", "\u{1d59f}", "\u{1d5a0}", "\u{1f600}",
            "\u{1d49c}x", "\u{1d59f}a", "\u{1d49b}\u{1d500}", "\u{1d49c}\ue000", "a\u{1d49c}", "\ue000\u{1d49c}", "\u{1d500}\u{1d500}", "\uffff\uffff"]
            .flatMap(c => [["inRange", [c]], ["inOpenRange", [c]], ["inMixedRange", [c]], ["letterLike", [c]]] as Call[]),
    },
    // Natural-number names (`//@ type x nat`) given values and subtracted from, as the units do: from another natural
    // number, a callee's natural-number result or a field its ensures bounds; plus a length or a conditional step; down
    // by one under a loop invariant, a guard or `x === 1`'s else; and `0 - 1` where the name it goes to is an integer.
    "naturals": {
        source: lines(
            "export function lastIndex(s: string, c: string): number {", "  //@ type i nat", "  let found = 0 - 1;", "  let i = 0;", "  while (i < s.length) {", "    //@ invariant i <= s.length", "    //@ decreases s.length - i", "    if (s.slice(i, i + 1) === c) found = i;", "    i = i + 1;", "  }", "  return found;", "}",
            "export function orMinusOne(x: number): number {", "  return x > 0 ? x : 0 - 1;", "}",
            "function skipSpaces(s: string, from: number): number {", "  //@ type from nat", "  //@ type at nat", "  //@ type \\result nat", "  //@ ensures \\result >= from", "  let at = from;", "  while (at < s.length && s.slice(at, at + 1) === \" \") {", "    //@ invariant at >= from", "    //@ decreases s.length - at", "    at = at + 1;", "  }", "  return at;", "}",
            "export function wordAfter(s: string, from: number): number {", "  //@ type from nat", "  //@ type w nat", "  //@ type e nat", "  const w = skipSpaces(s, from);", "  let e = w;", "  while (e < s.length && s.slice(e, e + 1) !== \" \") {", "    //@ invariant e >= w", "    //@ decreases s.length - e", "    e = e + 1;", "  }", "  return e - w;", "}",
            "export interface Step {", "  end: number; //@ type nat", "  depth: number; //@ type nat", "}",
            "function stepAt(s: string, at: number, depth: number): Step {", "  //@ type at nat", "  //@ type depth nat", "  //@ ensures \\result.end > at && \\result.depth >= 0", "  const c = s.slice(at, at + 1);", "  if (c === \"(\") return { end: at + 1, depth: depth + 1 };", "  if (c === \")\" && depth > 0) return { end: at + 1, depth: depth - 1 };", "  return { end: at + 1, depth };", "}",
            "export function deepest(s: string): number {", "  //@ type at nat", "  //@ type depth nat", "  //@ type most nat", "  let at = 0;", "  let depth = 0;", "  let most = 0;", "  while (at < s.length) {", "    //@ decreases s.length - at", "    const step = stepAt(s, at, depth);", "    depth = step.depth;", "    at = step.end;", "    if (depth > most) most = depth;", "  }", "  return most;", "}",
            "export function escapedCount(s: string): number {", "  //@ type scan nat", "  //@ type n nat", "  let scan = 0;", "  let n = 0;", "  while (scan < s.length) {", "    //@ decreases s.length - scan", "    scan = s.slice(scan, scan + 1) === \"\\\\\" ? scan + 2 : scan + 1;", "    n = n + 1;", "  }", "  return n;", "}",
            "export function lengths(s: string, t: string): number {", "  //@ type p nat", "  let p = 0;", "  p = p + s.length;", "  p = p + (t === \"\" ? 1 : t.length);", "  return p;", "}",
            "export function closeAt(s: string): number {", "  //@ type depth nat", "  //@ type at nat", "  let depth = 1;", "  let at = 0;", "  let end = 0 - 1;", "  let open = true;", "  while (at < s.length && open) {", "    //@ invariant depth >= 1", "    //@ decreases s.length - at", "    const c = s.slice(at, at + 1);", "    if (c === \"(\") depth = depth + 1;", "    else if (c === \")\") {", "      if (depth === 1) {", "        open = false;", "        end = at;", "      } else depth = depth - 1;", "    }", "    at = at + 1;", "  }", "  return end;", "}",
            "export function countDown(n: number): number {", "  //@ type n nat", "  //@ type k nat", "  let k = n;", "  let steps = 0;", "  while (k > 0) {", "    //@ decreases k", "    k = k - 1;", "    steps = steps + 1;", "  }", "  return steps;", "}",
            "export function spaceStart(s: string, j: number): number {", "  //@ type j nat", "  //@ type k nat", "  //@ requires j <= s.length", "  let k = j;", "  while (k > 0 && s.slice(k - 1, k) === \" \") {", "    //@ invariant k <= j", "    //@ decreases k", "    k = k - 1;", "  }", "  return k;", "}",
            "export function before(at: number): number {", "  //@ type at nat", "  if (at > 0) return at - 1;", "  return 0;", "}",
            "/** A position. */", "//@ type nat", "type Index = number;",
            "export function advance(s: string, start: Index): number {", "  let at: Index = start;", "  at = at + s.length;", "  return start > 0 ? at - start + (start - 1) : at;", "}",
            "function width(s: string, at: number): Index {", "  //@ type at nat", "  if (s.slice(at, at + 1) === \"(\") return 1;", "  return s.slice(at, at + 2) === \"a \" ? 2 : 0;", "}",
            "export function opener(s: string, at: number): number {", "  //@ type at nat", "  const w = width(s, at);", "  if (w === 0) return at;", "  const o = at + w - 1;", "  return o;", "}",
        ),
        calls: ["", "a", "a b", "  x", "x  ", "(a)", "((b)c)", "a\\b", "\\\\x", "(()", ")(", "ab  cd", "é é"].flatMap((s, i) => [
            ["lastIndex", [s, i % 2 ? " " : "("]], ["orMinusOne", [i - 6]], ["wordAfter", [s, i % 3]], ["deepest", [s]], ["escapedCount", [s]],
            ["lengths", [s, texts[i]!]], ["closeAt", [s]], ["countDown", [i]], ["spaceStart", [s, Math.min(i % 4, s.length)]], ["before", [i % 3]],
            ["advance", [s, i % 3]], ["opener", [s, i % 3]],
        ] as Call[]),
    },
    // Math.floor of a natural number over an integer literal above 0: zero, odd and even sums, by 1, 2 and 3; a halved
    // count given to a natural-number name; and a binary search's midpoint, as derive-rules.ts finds one.
    "halves": {
        source: lines(
            "export function half(n: number): number {", "  //@ type n nat", "  return Math.floor(n / 2);", "}",
            "export function third(n: number): number {", "  //@ type n nat", "  return Math.floor(n / 3);", "}",
            "export function whole(n: number): number {", "  //@ type n nat", "  return Math.floor(n / 1);", "}",
            "export function mean(s: string, t: string): number {", "  return Math.floor((s.length + t.length) / 2);", "}",
            "export function twice(n: number): number {", "  //@ type n nat", "  //@ type h nat", "  const h = Math.floor((n + 1) / 2);", "  return h + h;", "}",
            "export function search(starts: number[], offset: number): number {", "  //@ type low nat", "  //@ type high nat", "  //@ type middle nat",
            "  let low = 0;", "  let high = starts.length;", "  while (low < high) {", "    //@ invariant low <= high && high <= starts.length", "    //@ decreases high - low",
            "    const middle = Math.floor((low + high) / 2);", "    if (middle < starts.length && starts[middle]! <= offset) low = middle + 1;", "    else high = middle;", "  }", "  return low;", "}",
        ),
        calls: [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 99, 100].flatMap((n, i) => [
            ["half", [n]], ["third", [n]], ["whole", [n]], ["twice", [n]], ["mean", [texts[i]!, texts[(i * 5) % texts.length]!]],
            ["search", [[0, 2, 2, 5, 9, 9, 14].slice(0, i % 8), n % 16 - 1]],
        ] as Call[]),
    },
    "spots": {
        file: "case.test.ts",
        source: lines(
            "import { test } from \"node:test\";", "import assert from \"node:assert/strict\";",
            "export function spotLen(s: string): number {", "  return s.length;", "}",
            "test(\"spotLen\", () => assert.equal(spotLen(\"ab\"), 2));",
        ),
        calls: texts.map(s => ["spotLen", [s]] as Call).concat([["spotLen", ["abcdef"]], ["spotLen", ["é☃"]], ["spotLen", ["    "]], ["spotLen", ["x"]], ["spotLen", ["--x--"]], ["spotLen", ["\\"]], ["spotLen", ["\""]]]),
    },
    // A string's slice at negative, reversed and past-the-end bounds, and at bounds computed from a length, an indexOf
    // (-1 when it finds nothing) or a //@ type nat counter: lsc writes JSString.slice, whose bounds Lean computes as
    // integers.
    "slices": {
        source: lines(
            "export function cut(s: string, a: number, b: number): string {", "  return s.slice(a, b);", "}",
            "export function rest(s: string, a: number): string {", "  return s.slice(a);", "}",
            "export function last(s: string, k: number): string {", "  return s.slice(s.length - k);", "}",
            "export function drop(s: string, k: number): string {", "  return s.slice(0, s.length - k);", "}",
            "export function after(s: string, c: string): string {", "  return s.slice(s.indexOf(c) + 1);", "}",
            "export function before(s: string, c: string): string {", "  return s.slice(0, s.indexOf(c));", "}",
            "export function back(s: string): string {", "  return s.slice(0 - 2, 0 - 1) + \"|\" + s.slice(s.length - 1 - 3);", "}",
            "export function around(s: string, c: string): string {", "  const p = s.indexOf(c);", "  return s.slice(p - 1, p + 2);", "}",
            "export function steps(s: string): string {", "  //@ type i nat", "  let out = \"\";", "  for (let i = 0; i < s.length; i++) {", "    //@ decreases s.length - i", "    out = out + s.slice(i - 2, i + 1) + \"|\";", "  }", "  return out;", "}",
        ),
        calls: texts.flatMap((s, i) => {
            const ints = [-7, -3, -2, -1, 0, 1, 2, 3, 5, 12];
            return [
                ["cut", [s, ints[i % 10]!, ints[(i * 3 + 1) % 10]!]], ["cut", [s, ints[(i + 5) % 10]!, ints[(i * 7 + 2) % 10]!]], ["rest", [s, ints[(i * 2) % 10]!]],
                ["last", [s, [0, 1, 2, 5, 9][i % 5]!]], ["drop", [s, [0, 1, 2, 5, 9][(i + 2) % 5]!]],
                ["after", [s, ["a", "b", "-", "z", ""][i % 5]!]], ["before", [s, ["a", "-", "z", "b", ""][i % 5]!]],
                ["back", [s]], ["around", [s, ["a", "b", "-", "z"][i % 4]!]], ["steps", [s]],
            ] as Call[];
        }),
    },
    // `e - 0` on a //@ type nat name, on an integer, negative ones among them, and on the elements of an array a call
    // returns, integers and natural numbers: e itself, in Lean as in Node.
    "zero-subtractions": {
        source: lines(
            "//@ type nat", "type Offset = number;",
            "function keyOrder(n: number): number[] {", "  return [n, 0 - n, 2];", "}",
            "function offsets(n: Offset): Offset[] {", "  return [n, n + 1];", "}",
            "export function natLess(n: Offset): number {", "  return n - 0;", "}",
            "export function intLess(x: number): number {", "  return x - 0;", "}",
            "export function firstTwo(n: number): number {", "  const order = keyOrder(n);", "  if (order.length < 2) return 0;", "  const p = order[0]! - 0;", "  const q = order[1]! - (0);", "  return p * 10 + q;", "}",
            "export function natFirst(n: Offset): number {", "  const os = offsets(n);", "  if (os.length < 1) return -1;", "  return os[0]! - 0;", "}",
        ),
        calls: [
            ...[0, 1, 5, 123].map(n => ["natLess", [n]] as Call),
            ...[-7, -1, 0, 1, 7, 9007199254740991].map(x => ["intLess", [x]] as Call),
            ...[-4, -1, 0, 3, 9, 40].map(n => ["firstTwo", [n]] as Call),
            ...[0, 2, 8, 1000].map(n => ["natFirst", [n]] as Call),
        ],
    },
};

/** The families whose programs aren't generated: each source must also carry 20 calls. */
export const handWritten = ["statements", "loops", "breaks", "functions", "constants", "literal-spellings", "records", "arrays", "maps", "trunc", "elements", "optionals", "collections", "imports", "spots", "slices", "zero-subtractions", "astral-ranges", "naturals", "halves"];

// ── Clauses ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** For each clause entry, files whose `//@` clauses it admits, and files with a clause it refuses. */
export const clauseCases: Record<string, { admits: string[]; refuses: string[] }> = {
    "clause-element-read": {
        admits: [
            lines("export function f(xs: string[]): string {", "  //@ ensures xs.length > 0 ==> \\result === xs[0]", "  if (xs.length > 0) return xs[0]!;", "  return \"\";", "}"),
            lines("export function f(xs: number[]): boolean {", "  //@ ensures \\result <==> forall(k: nat, k < xs.length ==> xs[k] !== 3)", "  return !xs.includes(3);", "}"),
            lines("export function f(xs: string[]): boolean {", "  //@ requires xs.length >= 2", "  //@ ensures \\result <==> xs[1] === \"b\"", "  return xs[1] === \"b\";", "}"),
            lines("export function f(ok: boolean[]): boolean {", "  //@ ensures \\result <==> !ok[0]", "  return !ok[0];", "}"),
            // An element or a field read through a path of elements at linear indices is a term: a bound on it holds of it.
            lines("export interface Backend { claims: string[] }", "export function f(backends: Backend[]): boolean {", "  //@ ensures \\result <==> forall(j: nat, j < backends.length ==> forall(d: nat, d < backends[j].claims.length ==> backends[j].claims[d] !== \"\"))", "  return backends.every(b => b.claims.every(c => c !== \"\"));", "}"),
            lines("export function f(rows: number[][]): boolean {", "  //@ ensures \\result <==> forall(j: nat, j < rows.length ==> forall(d: nat, d < rows[j].length ==> rows[j][d] > 0))", "  return rows.every(row => row.every(x => x > 0));", "}"),
            lines("export interface Spot { at: number; ok: boolean }", "export function f(xs: string[]): Spot {", "  //@ ensures \\result.ok ==> 0 <= \\result.at && \\result.at < xs.length && xs[\\result.at] === \"a\"", "  return { at: 0, ok: xs.length > 0 && xs[0] === \"a\" };", "}"),
            // A clause of the group, or a requires, `forall(k, guard ==> body)` gives its body at a name a read's index
            // reads, where the guard holds of that name; under `outer ==>`, where the outer guard holds too.
            lines("export function f(xs: number[], idx: number[]): boolean {", "  //@ requires forall(k: nat, k < idx.length ==> 0 <= idx[k] && idx[k] < xs.length)", "  //@ ensures \\result <==> forall(k: nat, k < idx.length ==> xs[idx[k]] !== 3)", "  return idx.every(i => xs[i] !== 3);", "}"),
            lines("export function f(xs: number[]): number[] {", "  //@ ensures forall(k: nat, k < \\result.length ==> 0 <= \\result[k] && \\result[k] < xs.length)", "  //@ ensures forall(m: nat, m < \\result.length ==> xs[\\result[m]] === 3)", "  return xs.length > 0 && xs[0] === 3 ? [0] : [];", "}"),
            lines("export function f(xs: number[], idx: number[]): boolean {", "  //@ ensures \\result ==> forall(k: nat, k < idx.length ==> 0 <= idx[k] && idx[k] < xs.length)", "  //@ ensures \\result ==> forall(k: nat, k < idx.length ==> xs[idx[k]] > 0)", "  return idx.length === 0;", "}"),
            // ... at a name of the clause the read's index doesn't name, where another fact ties the two.
            lines("export function f(xs: number[], idx: number[]): boolean {", "  //@ requires forall(k: nat, k < idx.length ==> 0 <= idx[k] && idx[k] < xs.length)", "  //@ ensures \\result <==> forall(k: nat, forall(s: nat, k < idx.length && s === idx[k] ==> xs[s] > 0))", "  return true;", "}"),
            // A call of a spec function is a term: one call has one value in a clause.
            lines("//@ pure", "export function dashAt(parts: string[], i: number): number {", "  //@ type i nat", "  //@ type \\result nat", "  //@ decreases parts.length - i", "  if (i >= parts.length) return i;", "  if (parts[i] === \"-\") return i;", "  return dashAt(parts, i + 1);", "}", "export function f(parts: string[]): boolean {", "  //@ ensures \\result <==> (parts.length > dashAt(parts, 0) + 1 && parts[dashAt(parts, 0) + 1] === \"\")", "  return true;", "}"),
            // An element of an element is read through the path of the element it is in, at a name or a linear index: plan
            // check's unknown-test rule, and a loop that has read declared[f - 1] (H-1278).
            lines("//@ pure", "export function isLastPart(name: string, part: string): boolean {", "  return name === part;", "}", "export function isUnknownTest(tags: string[], ran: string[], names: string[], declared: string[][]): boolean {", "  //@ ensures \\result <==> (names.length === 1 && exists(i: nat, i < tags.length && ran.includes(tags[i])) && forall(g: nat, g < declared.length ==> !exists(i: nat, i < declared[g].length && (declared[g][i] === names[0] || isLastPart(declared[g][i], names[0])))))", "  return names.length === 1 && tags.some(t => ran.includes(t)) && !declared.some(row => row.includes(names[0]!));", "}"),
            lines("export function anyDeclared(declared: string[][], name: string): boolean {", "  //@ type f nat", "  let f = 0;", "  let anywhere = false;", "  while (f < declared.length && !anywhere) {", "    //@ invariant f <= declared.length", "    //@ invariant anywhere ==> f >= 1 && exists(i: nat, i < declared[f - 1].length && declared[f - 1][i] === name)", "    //@ decreases declared.length - f", "    anywhere = declared[f]!.includes(name);", "    f = f + 1;", "  }", "  return anywhere;", "}"),
            // A conjunct `b <==> E` before a read gives E's facts where b holds, and not E's where b doesn't: dispatch-rules.ts's
            // planCall, as one clause inside a forall and as two clauses of a group (H-1291).
            lines("export interface Plan {", "  hasRepo: boolean;", "  repo: string;", "}", "export function planOf(words: string[]): Plan {", "  //@ ensures forall(p: nat, p < words.length && words[p] === \"--repo\" && forall(k: nat, k < p ==> words[k] !== \"--repo\") ==> (\\result.hasRepo <==> p + 1 < words.length) && (\\result.hasRepo ==> \\result.repo === words[p + 1]))", "  return { hasRepo: false, repo: \"\" };", "}"),
            lines("export interface Plan {", "  hasRepo: boolean;", "  repo: string;", "}", "export function repoAt(words: string[], p: number): Plan {", "  //@ type p nat", "  //@ ensures (\\result.hasRepo <==> p + 1 < words.length) && (\\result.hasRepo ==> \\result.repo === words[p + 1])", "  if (p + 1 < words.length) return { hasRepo: true, repo: words[p + 1]! };", "  return { hasRepo: false, repo: \"\" };", "}"),
            lines("export function f(xs: string[], b: boolean, y: string): boolean {", "  //@ ensures (b <==> 2 < xs.length) ==> (!b || xs[2] === y)", "  return true;", "}"),
            // ... and where b doesn't hold, the facts of E's negation: here xs.length > 2.
            lines("export function f(xs: string[], b: boolean, y: string): boolean {", "  //@ ensures (b <==> xs.length <= 2) ==> (b || xs[2] === y)", "  return true;", "}"),
        ],
        refuses: [
            // A biconditional gives its other side's facts only where it holds and before the read: not under !b, where the
            // other side is false, and not from a conjunct after the read (H-1291).
            lines("export interface Plan {", "  hasRepo: boolean;", "  repo: string;", "}", "export function f(words: string[], p: number): Plan {", "  //@ type p nat", "  //@ ensures (\\result.hasRepo <==> p + 1 < words.length) && (!\\result.hasRepo ==> \\result.repo === words[p + 1])", "  return { hasRepo: false, repo: \"\" };", "}"),
            lines("export interface Plan {", "  hasRepo: boolean;", "  repo: string;", "}", "export function f(words: string[]): Plan {", "  //@ ensures forall(p: nat, p < words.length ==> (\\result.hasRepo ==> \\result.repo === words[p + 1]) && (\\result.hasRepo <==> p + 1 < words.length))", "  return { hasRepo: false, repo: \"\" };", "}"),
            // A quantifier's name is a new one, which lsc names p': a biconditional about the parameter p says nothing of it.
            lines("export function f(xs: string[], b: boolean, p: number, y: string): boolean {", "  //@ type p nat", "  //@ ensures (b <==> p + 1 < xs.length) && forall(p: nat, p < 3 ==> (b ==> xs[p + 1] === y))", "  return true;", "}"),
            // A side whose truth no list of facts says exactly gives nothing: a sum, whose facts a weaker comparison also
            // gives, a !==, whose facts p <= 3 doesn't make true, and an || on the other side.
            lines("export function f(xs: string[], ys: string[], zs: string[], ws: string[], p: number, y: string): boolean {", "  //@ type p nat", "  //@ ensures (xs.length >= ys.length + zs.length <==> p + 1 < ws.length) && (ys.length <= xs.length && zs.length <= xs.length ==> ws[p + 1] === y)", "  return true;", "}"),
            lines("export function f(xs: string[], p: number, y: string): boolean {", "  //@ type p nat", "  //@ ensures (p !== 3 <==> p + 1 < xs.length) && (p <= 3 ==> xs[p + 1] === y)", "  return true;", "}"),
            lines("export function f(xs: string[], b: boolean, p: number, q: number, y: string): boolean {", "  //@ type p nat", "  //@ ensures (b <==> (p + 1 < xs.length || q < 0)) && (b ==> xs[p + 1] === y)", "  return true;", "}"),
            // The element read through holds only where the element it is in does: declared[g] with g < 5, not g < declared.length,
            // a three-level read whose middle element isn't bounded, and an element's length read where the element isn't.
            lines("export function f(declared: string[][], name: string): boolean {", "  //@ ensures \\result <==> exists(g: nat, g < 5 && exists(i: nat, i < declared[g].length && declared[g][i] === name))", "  return declared.some(row => row.includes(name));", "}"),
            lines("export function f(a: string[][][]): boolean {", "  //@ ensures \\result <==> forall(g: nat, g < a.length ==> forall(h: nat, h < 3 ==> forall(i: nat, i < a[g][h].length ==> a[g][h][i] !== \"\")))", "  return true;", "}"),
            lines("export function f(text: string, marks: string[]): boolean {", "  //@ ensures \\result <==> exists(i: nat, i < 9 && marks[i].length <= text.length && text.length - marks[i].length < 2)", "  return true;", "}"),
            // A record's field named length is a number like any other: it bounds no index, and may be negative.
            lines("export interface R {", "  length: number;", "}", "export function f(xs: number[], r: R): boolean {", "  //@ ensures \\result <==> (r.length < xs.length ==> xs[r.length] === 3)", "  return true;", "}"),
            // Lean's default of a string-literal union is its first member, which a comparison with it doesn't tell apart.
            lines("type K = \"a\" | \"b\";", "export function f(ks: K[]): boolean {", "  //@ ensures \\result <==> ks[0] === \"a\"", "  return ks.length > 0 && ks[0] === \"a\";", "}"),
            lines("export function f(xs: number[]): number {", "  //@ ensures \\result === xs[0]", "  if (xs.length > 0) return xs[0]!;", "  return 0;", "}"),
            // A negative index is element 0 in Lean: a literal or a test for truth doesn't tell it from undefined.
            lines("export function f(xs: string[], i: number): boolean {", "  //@ ensures \\result === (xs[i] === \"tool\")", "  return i >= 0 && i < xs.length && xs[i] === \"tool\";", "}"),
            lines("export function f(ok: boolean[], i: number): boolean {", "  //@ ensures \\result === !ok[i]", "  return !(i >= 0 && i < ok.length && ok[i]!);", "}"),
            // A quantifier's name is a new one: a requires about a parameter of the same name says nothing of it.
            lines("export function f(xs: number[], k: number): boolean {", "  //@ requires 0 <= k && k < xs.length", "  //@ ensures \\result <==> exists(k: int, k < 5 && xs[k] === 3)", "  return xs.includes(3);", "}"),
            lines("export function f(xs: boolean[]): boolean {", "  //@ ensures \\result === false ==> xs[2] === false", "  return true;", "}"),
            // A loop in an arm of a match lsc makes is checked too: here the rest of the body, after an early return on
            // an optional, which lsc reads as the someBody of a someMatch.
            lines("export function f(x: number | undefined, xs: number[]): number {", "  if (x === undefined) return 0;", "  let i = 0;", "  while (i < xs.length) {", "    //@ invariant xs[0] === 0 || i <= xs.length", "    //@ decreases xs.length - i", "    i = i + 1;", "  }", "  return i + x;", "}"),
            // A bound on one path says nothing of another, and a quantifier that binds an index's name again hides it. (A
            // comparison with a literal that isn't the default, as `!== 3`, reads the same out of range in both.)
            lines("export function f(rows: number[][]): boolean {", "  //@ ensures \\result <==> forall(j: nat, j < rows.length ==> forall(d: nat, d < rows[0].length ==> rows[j][d] > 0))", "  return true;", "}"),
            lines("export function f(rows: number[][]): boolean {", "  //@ ensures \\result <==> forall(j: nat, j < rows.length ==> forall(d: nat, d < rows[j].length ==> forall(j: nat, j < rows.length ==> rows[j][d] > 0)))", "  return true;", "}"),
            // A schema gives only what it states: no lower bound, a guard the read's name isn't shown to meet, an outer
            // guard that doesn't hold at the read, or a bound by a name nothing ties to the array read.
            lines("export function f(xs: number[], idx: number[]): boolean {", "  //@ requires forall(k: nat, k < idx.length ==> idx[k] < xs.length)", "  //@ ensures \\result <==> forall(k: nat, k < idx.length ==> xs[idx[k]] !== 3)", "  return true;", "}"),
            lines("export function f(xs: number[], idx: number[]): boolean {", "  //@ requires forall(k: nat, k < idx.length ==> 0 <= idx[k] && idx[k] < xs.length)", "  //@ ensures \\result <==> forall(k: nat, k <= idx.length ==> xs[idx[k]] !== 3)", "  return true;", "}"),
            lines("export function f(xs: number[], idx: number[]): boolean {", "  //@ ensures \\result ==> forall(k: nat, k < idx.length ==> 0 <= idx[k] && idx[k] < xs.length)", "  //@ ensures forall(k: nat, k < idx.length ==> xs[idx[k]] > 0)", "  return idx.length === 0;", "}"),
            lines("export function f(xs: number[], idx: number[], n: number): boolean {", "  //@ requires forall(k: nat, k < idx.length ==> 0 <= idx[k] && idx[k] < n)", "  //@ ensures \\result <==> forall(k: nat, k < idx.length ==> xs[idx[k]] !== n)", "  return true;", "}"),
            // A schema comes only from a clause admitted in an earlier round: two that each need the other's are refused.
            lines("export function f(xs: number[], ys: number[], idx: number[]): boolean {", "  //@ requires forall(k: nat, k < idx.length ==> 0 <= ys[idx[k]] && ys[idx[k]] < xs.length)", "  //@ requires forall(k: nat, k < idx.length ==> 0 <= idx[k] && idx[k] < ys.length && xs[ys[idx[k]]] > 0)", "  return true;", "}"),
            // A requires the subset refuses gives no schema, so it can't vouch for an ensures.
            lines("export function f(xs: number[], ys: number[], idx: number[]): boolean {", "  //@ requires forall(k: nat, k < idx.length ==> 0 <= idx[k] && idx[k] < xs.length && ys[k] > 0)", "  //@ ensures \\result <==> forall(k: nat, k < idx.length ==> xs[idx[k]] !== 3)", "  return true;", "}"),
            // A schema over natural numbers is read only at a name shown not to be negative: Lean reads idx[-1] as idx[0].
            lines("export function f(xs: number[], idx: number[]): boolean {", "  //@ requires forall(k: nat, k < idx.length ==> 0 <= idx[k] && idx[k] < xs.length)", "  //@ ensures \\result <==> forall(i: int, i < idx.length ==> xs[idx[i]] !== 3)", "  return true;", "}"),
            // A bound on one call says nothing of a call with other arguments.
            lines("//@ pure", "export function dashAt(parts: string[], i: number): number {", "  //@ type i nat", "  //@ type \\result nat", "  //@ decreases parts.length - i", "  if (i >= parts.length) return i;", "  if (parts[i] === \"-\") return i;", "  return dashAt(parts, i + 1);", "}", "export function f(parts: string[]): boolean {", "  //@ ensures \\result <==> (parts.length > dashAt(parts, 1) + 1 && parts[dashAt(parts, 0) + 1] === \"\")", "  return true;", "}"),
            // A natural number's fact holds only under its own binding: not for a sibling quantifier's name, nor for an
            // outer one's that an inner quantifier binds again.
            lines("export function f(xs: number[]): boolean {", "  //@ ensures (forall(j: nat, j >= 0)) ==> forall(j: number, j < xs.length ==> xs[j] === 0)", "  return true;", "}"),
            lines("export function f(xs: number[]): boolean {", "  //@ ensures forall(j: number, (forall(j: nat, j >= 0)) ==> (j < xs.length ==> xs[j] === 0))", "  return true;", "}"),
        ],
    },
    "clause-subtraction": {
        admits: [
            lines("export function f(s: string): boolean {", "  //@ ensures s !== \"\" ==> \\result === (s.length - 1 < 3)", "  return s.length > 0 && s.length < 4;", "}"),
            lines("export function f(s: string): boolean {", "  //@ ensures \\result <==> s.length < 3", "  return s.length < 3;", "}"),
            // A bound of a string's slice is an integer in lsc's Lean, as in JavaScript, which counts one below 0 from the end.
            lines("export function f(s: string, w: number): boolean {", "  //@ type w nat", "  //@ ensures \\result <==> s.slice(w - 3, w) === \"});\"", "  return s.slice(w - 3, w) === \"});\";", "}"),
            lines("export function f(s: string): string {", "  //@ ensures \\result === s.slice(0, s.length - 4) + \".cfg\"", "  return s.slice(0, s.length - 4) + \".cfg\";", "}"),
            lines("export function f(x: number): boolean {", "  //@ ensures \\result === (x - 3 < 0)", "  return x - 3 < 0;", "}"),
            // A parameter of a type that names a natural number (`abbrev Index := Nat` in lsc's Lean) is one.
            lines("//@ type nat", "type Index = number;", "export function f(s: string, start: Index): Index {", "  //@ ensures \\result === s.length || (start + 2 <= \\result && \\result - 2 < s.length)", "  return s.length;", "}"),
            // A sum at most a length is each summand when the other is a length, which is never negative.
            lines("export function f(s: string, head: string, tail: string): boolean {", "  //@ ensures \\result <==> (s.length >= head.length + tail.length && s.length - tail.length >= head.length)", "  return true;", "}"),
            // A name lsc types as a natural number is never negative: `stop !== 0` and `stop === i` make i at least 1.
            lines("export function f(s: string, e: number): number {", "  //@ type e nat", "  //@ type i nat", "  //@ type stop nat", "  let i = e;", "  let stop = 0;", "  while (i > stop) {", "    //@ invariant stop === 0 || (stop === i && i - 1 < s.length)", "    //@ decreases i - stop", "    if (s.slice(i - 1, i) === \" \") i = i - 1;", "    else stop = i;", "  }", "  return i;", "}"),
            // A field lsc types as a natural number is never negative.
            lines("export interface Span {", "  lo: number; //@ type nat", "  hi: number; //@ type nat", "}", "export function f(s: string, sp: Span): boolean {", "  //@ ensures \\result <==> (sp.hi === sp.lo + 1 && sp.hi - 1 < s.length)", "  return true;", "}"),
            // An element of the result is of the type lsc writes for the result, here an integer, so Lean computes 0 - 1 beside it.
            lines("export function f(xs: number[]): number[] {", "  //@ ensures forall(k: nat, k < \\result.length ==> \\result[k] >= 0 - 1)", "  return xs;", "}"),
            // An element's length is a length (H-1279): a fact about marks[i].length bounds a subtraction of it, in a
            // comparison and in a slice's bound, as plan check's endsWithOne writes it.
            lines("export function f(text: string, marks: string[]): boolean {", "  //@ ensures \\result <==> exists(i: nat, i < marks.length && marks[i].length <= text.length && text.length - marks[i].length < 2)", "  return marks.some(m => m.length <= text.length && text.length - m.length < 2);", "}"),
            lines("export function endsWithOne(text: string, marks: string[]): boolean {", "  //@ ensures \\result <==> exists(i: nat, i < marks.length && marks[i].length <= text.length && text.slice(text.length - marks[i].length, text.length) === marks[i])", "  return marks.some(m => m.length <= text.length && text.slice(text.length - m.length, text.length) === m);", "}"),
        ],
        refuses: [
            // A fact about one element's length says nothing of another's.
            lines("export function f(text: string, marks: string[]): boolean {", "  //@ ensures \\result <==> exists(i: nat, i < marks.length && exists(j: nat, j < marks.length && marks[j].length <= text.length && text.length - marks[i].length < 2))", "  return true;", "}"),
            lines("export function f(s: string): boolean {", "  //@ ensures \\result <==> s.length - 3 < 0", "  return s.length < 3;", "}"),
            // A const lsc writes with no type takes its value's: a length is a natural number in Lean, whatever lsc's IR says.
            lines("export function f(s: string): boolean {", "  const n = s.length;", "  //@ assert n - 3 >= 0", "  return true;", "}"),
            lines("export function f(s: string): number {", "  const n = s.length;", "  //@ type i nat", "  let i = 0;", "  while (i < 3) {", "    //@ invariant n - 3 >= 0 || i <= 3", "    //@ decreases 3 - i", "    i = i + 1;", "  }", "  return i;", "}"),
            // Two copies of one unfaithful clause can't vouch for each other: each is refused.
            lines("export function f(s: string): boolean {", "  //@ ensures s.length - 1 >= 0", "  //@ ensures s.length - 1 >= 0", "  return true;", "}"),
            lines("export function f(s: string): boolean {", "  //@ requires s.length - 1 >= 0", "  //@ requires s.length - 1 >= 0", "  return true;", "}"),
            lines("//@ type nat", "type Index = number;", "export function f(s: string, start: number): Index {", "  //@ ensures \\result === s.length || (start + 2 <= \\result && \\result - 2 < s.length)", "  return s.length;", "}"),
            // Only a length is dropped from a sum, and a sum on the larger side bounds neither summand.
            lines("export function f(s: string, n: number, tail: string): boolean {", "  //@ ensures \\result <==> (s.length >= n + tail.length && s.length - tail.length > 0)", "  return true;", "}"),
            lines("export function f(s: string, head: string, tail: string): boolean {", "  //@ ensures \\result <==> (s.length + head.length >= tail.length && s.length - tail.length > 0)", "  return true;", "}"),
            lines("export function f(s: string, e: number): number {", "  //@ type e nat", "  //@ type i nat", "  let i = e;", "  let stop = 0;", "  while (i > stop) {", "    //@ invariant stop === 5 || (stop === i && i - 1 < s.length)", "    //@ decreases i - stop", "    if (s.slice(i - 1, i) === \" \") i = i - 1;", "    else stop = i;", "  }", "  return i;", "}"),
            lines("export interface Span {", "  lo: number;", "  hi: number; //@ type nat", "}", "export function f(s: string, sp: Span): boolean {", "  //@ ensures \\result <==> (sp.hi === sp.lo + 1 && sp.hi - 1 < s.length)", "  return true;", "}"),
            // A result whose elements lsc types as natural numbers subtracts them as natural numbers.
            lines("//@ type nat", "type Index = number;", "export function f(xs: Index[]): Index[] {", "  //@ ensures forall(k: nat, k < \\result.length ==> \\result[k] - 1 >= 0 - 1)", "  return xs;", "}"),
        ],
    },
};

/**
 * Clauses the subset admits, each with Node's reading of it as a JavaScript predicate: the differential test evaluates
 * the clause's Lean on the Lean method's result and the predicate on Node's, for each input, and finds them the same. The
 * last function's clause is outside the subset, and its readings differ.
 */
/** A result of repoAfter and repoFlag in clauseFamily: whether a word follows the flag, and which. */
interface RepoAt {
    hasRepo: boolean;
    repo: string;
}

export const clauseFamily = {
    source: lines(
        "export function firstOr(xs: string[]): string {",
        "  //@ ensures xs.length > 0 ==> \\result === xs[0]",
        "  //@ ensures xs.length === 0 ==> \\result === \"none\"",
        "  if (xs.length > 0) return xs[0]!;",
        "  return \"none\";",
        "}",
        "export function endsWithDot(s: string): boolean {",
        "  //@ ensures \\result <==> (s !== \"\" && s.slice(s.length - 1, s.length) === \".\")",
        "  if (s.length < 1) return false;",
        "  return s.slice(s.length - 1, s.length) === \".\";",
        "}",
        "export function noThree(xs: number[]): boolean {",
        "  //@ ensures \\result <==> forall(k: nat, k < xs.length ==> xs[k] !== 3)",
        "  return !xs.includes(3);",
        "}",
        "export function bothSet(ok: boolean[]): boolean {",
        "  //@ ensures \\result <==> (ok.length >= 2 && ok[0] && ok[1])",
        "  return ok.length >= 2 && ok[0]! && ok[1]!;",
        "}",
        "export function signOf(b: boolean): number {",
        "  //@ ensures \\result === 0 - 1 || \\result === 1",
        "  return b ? 1 : 0 - 1;",
        "}",
        // Reads through a path of elements and fields, bounded by the clause, by a schema of the group or under an outer
        // guard, and a subtraction of a parameter whose type names a natural number.
        "export interface Claimant { claims: string[] }",
        "export function claimsFilled(backends: Claimant[]): boolean {",
        "  //@ ensures \\result <==> forall(j: nat, j < backends.length ==> forall(d: nat, d < backends[j].claims.length ==> backends[j].claims[d] !== \"\"))",
        "  return backends.every(b => b.claims.every(c => c !== \"\"));",
        "}",
        "export function rowsPositive(rows: number[][]): boolean {",
        "  //@ ensures \\result <==> forall(j: nat, j < rows.length ==> forall(d: nat, d < rows[j].length ==> rows[j][d] > 0))",
        "  return rows.every(row => row.every(x => x > 0));",
        "}",
        "export function hitsOf(xs: number[], v: number): number[] {",
        "  //@ ensures forall(k: nat, k < \\result.length ==> 0 <= \\result[k] && \\result[k] < xs.length)",
        "  //@ ensures forall(k: nat, k < \\result.length ==> xs[\\result[k]] === v)",
        "  //@ type i nat",
        "  const out: number[] = [];",
        "  for (let i = 0; i < xs.length; i++) {",
        "    //@ decreases xs.length - i",
        "    if (xs[i]! === v) out.push(i);",
        "  }",
        "  return out;",
        "}",
        "export function allPicked(xs: number[], idx: number[]): boolean {",
        "  //@ ensures \\result ==> forall(k: nat, k < idx.length ==> 0 <= idx[k] && idx[k] < xs.length)",
        "  //@ ensures \\result ==> forall(k: nat, k < idx.length ==> xs[idx[k]] > 0)",
        "  //@ ensures \\result ==> forall(k: nat, k < idx.length ==> forall(s: nat, s < 10 ==> (s === idx[k] ==> xs[s] > 0)))",
        "  //@ type k nat",
        "  let ok = true;",
        "  for (let k = 0; k < idx.length; k++) {",
        "    //@ decreases idx.length - k",
        "    const i = idx[k]!;",
        "    if (!(i >= 0 && i < xs.length && xs[i]! > 0)) ok = false;",
        "  }",
        "  return ok;",
        "}",
        "export interface Spot { at: number; ok: boolean }",
        "export function firstA(xs: string[]): Spot {",
        "  //@ ensures \\result.ok ==> 0 <= \\result.at && \\result.at < xs.length && xs[\\result.at] === \"a\"",
        "  //@ ensures !\\result.ok ==> \\result.at === 0 - 1",
        "  if (xs.length > 0 && xs[0]! === \"a\") return { at: 0, ok: true };",
        "  if (xs.length > 1 && xs[1]! === \"a\") return { at: 1, ok: true };",
        "  return { at: 0 - 1, ok: false };",
        "}",
        "//@ type nat",
        "type Index = number;",
        "export function closeAt(s: string, start: Index): Index {",
        "  //@ ensures \\result === s.length || (start + 2 <= \\result && \\result - 2 >= start && s.slice(\\result - 2, \\result) === \"*)\")",
        "  if (start + 2 <= s.length && s.slice(start, start + 2) === \"*)\") return start + 2;",
        "  return s.length;",
        "}",
        "//@ pure",
        "export function dashAt(parts: string[], i: number): number {",
        "  //@ type i nat",
        "  //@ type \\result nat",
        "  //@ decreases parts.length - i",
        "  if (i >= parts.length) return i;",
        "  if (parts[i] === \"-\") return i;",
        "  return dashAt(parts, i + 1);",
        "}",
        "export function emptyAfterDash(parts: string[]): boolean {",
        "  //@ ensures \\result <==> (parts.length > dashAt(parts, 0) + 1 && parts[dashAt(parts, 0) + 1] === \"\")",
        "  return parts.length > dashAt(parts, 0) + 1 && parts[dashAt(parts, 0) + 1] === \"\";",
        "}",
        "export function endsWithTail(s: string, head: string, tail: string): boolean {",
        "  //@ ensures \\result <==> (s.length >= head.length + tail.length && s.length - tail.length >= head.length && s.slice(s.length - tail.length, s.length) === tail)",
        "  return s.length >= head.length + tail.length && s.slice(s.length - tail.length, s.length) === tail;",
        "}",
        "export interface Span {",
        "  lo: number; //@ type nat",
        "  hi: number; //@ type nat",
        "}",
        "export function markAt(s: string, sp: Span): boolean {",
        "  //@ ensures \\result <==> (sp.hi === sp.lo + 1 && sp.hi - 1 === sp.lo && s.slice(sp.hi - 1, sp.hi) === \"x\")",
        "  return sp.hi === sp.lo + 1 && s.slice(sp.hi - 1, sp.hi) === \"x\";",
        "}",
        // A bound of a string's slice below 0 counts from the end in both, where a natural number's subtraction would stop
        // at 0; the code reaches each slice from a bound at least 0, so only the clause slices at w - 3.
        "export function sliceBack(s: string, w: number): string {",
        "  //@ type w nat",
        "  //@ ensures \\result === s.slice(w - 3, w)",
        "  if (w >= 3) return s.slice(w - 3, w);",
        "  if (s.length + w >= 3) return s.slice(s.length + w - 3, w);",
        "  return s.slice(0, w);",
        "}",
        // Each element of the result is an integer, so 0 - 1 is -1 beside it in Lean, as in JavaScript.
        "export function lastSeen(xs: boolean[]): number[] {",
        "  //@ ensures \\result.length === xs.length",
        "  //@ ensures forall(k: nat, k < \\result.length ==> \\result[k] >= 0 - 1 && \\result[k] <= k)",
        "  //@ type k nat",
        "  const out: number[] = [];",
        "  let last = 0 - 1;",
        "  for (let k = 0; k < xs.length; k++) {",
        "    //@ decreases xs.length - k",
        "    if (xs[k]!) last = k;",
        "    out.push(last);",
        "  }",
        "  return out;",
        "}",
        // Reads of an element of an element, through the element they are in, and an element's length as a length (H-1278, H-1279).
        "export function declaredAnywhere(declared: string[][], name: string): boolean {",
        "  //@ ensures \\result <==> exists(g: nat, g < declared.length && exists(i: nat, i < declared[g].length && declared[g][i] === name))",
        "  return declared.some(row => row.includes(name));",
        "}",
        "export function allFilled(a: string[][][]): boolean {",
        "  //@ ensures \\result <==> forall(g: nat, g < a.length ==> forall(h: nat, h < a[g].length ==> forall(i: nat, i < a[g][h].length ==> a[g][h][i] !== \"\")))",
        "  return a.every(x => x.every(y => y.every(z => z !== \"\")));",
        "}",
        "export function withinOne(text: string, marks: string[]): boolean {",
        "  //@ ensures \\result <==> exists(i: nat, i < marks.length && marks[i].length <= text.length && text.length - marks[i].length < 2)",
        "  return marks.some(m => m.length <= text.length && text.length - m.length < 2);",
        "}",
        "export function endsWithOne(text: string, marks: string[]): boolean {",
        "  //@ ensures \\result <==> exists(i: nat, i < marks.length && marks[i].length <= text.length && text.slice(text.length - marks[i].length, text.length) === marks[i])",
        "  return marks.some(m => m.length <= text.length && text.slice(text.length - m.length, text.length) === m);",
        "}",
        // A conjunct `b <==> E` gives E's facts where b holds: dispatch-rules.ts's planCall, as two clauses of a group and
        // as one clause inside a forall (H-1291).
        "export interface RepoAt {",
        "  hasRepo: boolean;",
        "  repo: string;",
        "}",
        "export function repoAfter(words: string[], p: number): RepoAt {",
        "  //@ type p nat",
        "  //@ ensures (\\result.hasRepo <==> p + 1 < words.length) && (\\result.hasRepo ==> \\result.repo === words[p + 1])",
        "  if (p + 1 < words.length) return { hasRepo: true, repo: words[p + 1]! };",
        "  return { hasRepo: false, repo: \"\" };",
        "}",
        "export function repoFlag(words: string[]): RepoAt {",
        "  //@ ensures forall(p: nat, p < words.length && words[p] === \"--repo\" && forall(k: nat, k < p ==> words[k] !== \"--repo\") ==> (\\result.hasRepo <==> p + 1 < words.length) && (\\result.hasRepo ==> \\result.repo === words[p + 1]))",
        "  //@ type p nat",
        "  let p = 0;",
        "  while (p < words.length && words[p] !== \"--repo\") {",
        "    //@ decreases words.length - p",
        "    p = p + 1;",
        "  }",
        "  if (p + 1 < words.length) return { hasRepo: true, repo: words[p + 1]! };",
        "  return { hasRepo: false, repo: \"\" };",
        "}",
        "export interface Third {",
        "  short: boolean;",
        "  third: string;",
        "}",
        "export function thirdOf(xs: string[]): Third {",
        "  //@ ensures (\\result.short <==> xs.length <= 2) && (\\result.short || \\result.third === xs[2])",
        "  if (xs.length <= 2) return { short: true, third: \"\" };",
        "  return { short: false, third: xs[2]! };",
        "}",
        "export function head(xs: number[]): number {",
        "  //@ ensures \\result === xs[0]",
        "  if (xs.length > 0) return xs[0]!;",
        "  return 0;",
        "}",
    ),
    checks: [
        ...[[], ["a"], ["b", "c"], [""], ["x", "y", "z"]].flatMap(xs => [
            { fn: "firstOr", ensures: 1, args: [xs], node: (r: unknown) => !(xs.length > 0) || r === xs[0] },
            { fn: "firstOr", ensures: 2, args: [xs], node: (r: unknown) => !(xs.length === 0) || r === "none" },
        ]),
        ...["", ".", "a.", "a", "..b", "é."].map(s => ({ fn: "endsWithDot", ensures: 1, args: [s], node: (r: unknown) => r === (s !== "" && s.slice(s.length - 1, s.length) === ".") })),
        ...[[], [3], [1, 2], [1, 3, 5], [0]].map(xs => ({ fn: "noThree", ensures: 1, args: [xs], node: (r: unknown) => r === xs.every(x => x !== 3) })),
        ...[[], [true], [true, true], [true, false], [false, true, true]].map(ok => ({ fn: "bothSet", ensures: 1, args: [ok], node: (r: unknown) => r === (ok.length >= 2 && ok[0]! && ok[1]!) })),
        ...[true, false].map(b => ({ fn: "signOf", ensures: 1, args: [b], node: (r: unknown) => r === 0 - 1 || r === 1 })),
        ...[[], [{ claims: [] }], [{ claims: ["a"] }, { claims: ["b", ""] }], [{ claims: ["x", "y"] }, { claims: [] }], [{ claims: [""] }]].map(backends => ({ fn: "claimsFilled", ensures: 1, args: [backends], node: (r: unknown) => r === backends.every(b => b.claims.every(c => c !== "")) })),
        ...[[], [[]], [[1, 2], [0]], [[4], [5, 6]], [[1], [], [2, 0 - 3]]].map(rows => ({ fn: "rowsPositive", ensures: 1, args: [rows], node: (r: unknown) => r === rows.every(row => row.every(x => x > 0)) })),
        ...([[[], 1], [[1], 1], [[1, 2, 1], 1], [[3, 4], 5], [[0, 0, 7], 0]] as [number[], number][]).flatMap(([xs, v]) => [
            { fn: "hitsOf", ensures: 1, args: [xs, v], node: (r: unknown) => (r as number[]).every(k => 0 <= k && k < xs.length) },
            { fn: "hitsOf", ensures: 2, args: [xs, v], node: (r: unknown) => (r as number[]).every(k => xs[k] === v) },
        ]),
        ...([[[1, 2], [0, 1]], [[1, 0], [1]], [[5], [0 - 1]], [[5], [3]], [[], []]] as [number[], number[]][]).flatMap(([xs, idx]) => [
            { fn: "allPicked", ensures: 1, args: [xs, idx], node: (r: unknown) => !r || idx.every(k => 0 <= k && k < xs.length) },
            { fn: "allPicked", ensures: 2, args: [xs, idx], node: (r: unknown) => !r || idx.every(k => xs[k]! > 0) },
            { fn: "allPicked", ensures: 3, args: [xs, idx], node: (r: unknown) => !r || idx.every(k => k < 0 || k >= 10 || xs[k]! > 0) },
        ]),
        ...[[], ["a"], ["b", "a"], ["b", "c"], ["c", "b", "a"]].flatMap(xs => [
            { fn: "firstA", ensures: 1, args: [xs], node: (r: unknown) => { const spot = r as { at: number; ok: boolean }; return !spot.ok || (0 <= spot.at && spot.at < xs.length && xs[spot.at] === "a"); } },
            { fn: "firstA", ensures: 2, args: [xs], node: (r: unknown) => (r as { ok: boolean }).ok || (r as { at: number }).at === 0 - 1 },
        ]),
        ...[[], ["-"], ["a", "-", ""], ["a", "-", "b"], ["-", "", "x"], ["a", "b"]].map(parts => ({ fn: "emptyAfterDash", ensures: 1, args: [parts], node: (r: unknown) => { const d = parts.indexOf("-") < 0 ? parts.length : parts.indexOf("-"); return r === (parts.length > d + 1 && parts[d + 1] === ""); } })),
        ...([["abc", "a", "c"], ["ab", "ab", "b"], ["", "", ""], ["xyz", "", "yz"], ["x", "x", "y"]] as [string, string, string][]).map(([text, head, tail]) => ({ fn: "endsWithTail", ensures: 1, args: [text, head, tail], node: (r: unknown) => r === (text.length >= head.length + tail.length && text.length - tail.length >= head.length && text.slice(text.length - tail.length, text.length) === tail) })),
        ...([["x", 0, 1], ["ax", 1, 2], ["ab", 1, 2], ["x", 0, 0], ["", 0, 1]] as [string, number, number][]).map(([text, lo, hi]) => ({ fn: "markAt", ensures: 1, args: [text, { lo, hi }], node: (r: unknown) => r === (hi === lo + 1 && hi - 1 === lo && text.slice(hi - 1, hi) === "x") })),
        ...([["*)", 0], ["a*)", 1], ["ab", 0], ["(* x *)", 5], ["", 0], ["*)", 1]] as [string, number][]).map(([text, start]) => ({ fn: "closeAt", ensures: 1, args: [text, start], node: (r: unknown) => r === text.length || (start + 2 <= (r as number) && (r as number) - 2 >= start && text.slice((r as number) - 2, r as number) === "*)") })),
        ...["", "a", "ab", "});", "abcdef"].flatMap(text => [0, 1, 2, 3, 4, 5, 6].map(w => ({ fn: "sliceBack", ensures: 1, args: [text, w], node: (r: unknown) => r === text.slice(w - 3, w) }))),
        ...[[], [false], [true], [false, true, false], [true, false, true], [false, false]].map(xs => ({ fn: "lastSeen", ensures: 2, args: [xs], node: (r: unknown) => (r as number[]).every((v, k) => v >= 0 - 1 && v <= k) })),
        ...([[[], "x"], [[[]], "x"], [[["a"], []], "a"], [[[], ["", "x"]], ""], [[["x"], ["y"]], "z"], [[[], []], ""]] as [string[][], string][]).map(([declared, name]) => ({ fn: "declaredAnywhere", ensures: 1, args: [declared, name], node: (r: unknown) => r === declared.some(row => row.includes(name)) })),
        ...([[], [[]], [[[]]], [[["a"], []], [["b", "c"]]], [[["a", ""]]], [[[], [""]], [["x"]]]] as string[][][][]).map(a => ({ fn: "allFilled", ensures: 1, args: [a], node: (r: unknown) => r === a.every(x => x.every(y => y.every(z => z !== ""))) })),
        ...([["", []], ["", [""]], ["abc", ["ab", ""]], ["abc", ["abcd"]], ["c", ["", "c"]], ["ab", ["a"]], ["abc", ["a"]]] as [string, string[]][]).flatMap(([text, marks]) => [
            { fn: "withinOne", ensures: 1, args: [text, marks], node: (r: unknown) => r === marks.some(m => m.length <= text.length && text.length - m.length < 2) },
            { fn: "endsWithOne", ensures: 1, args: [text, marks], node: (r: unknown) => r === marks.some(m => m.length <= text.length && text.slice(text.length - m.length, text.length) === m) },
        ]),
        ...([[[], 0], [["--repo"], 0], [["--repo", "x"], 0], [["a", "--repo", "b"], 1], [["a", "--repo", "b"], 2], [["x", ""], 0], [["x", ""], 3]] as [string[], number][]).flatMap(([words, p]) => [
            { fn: "repoAfter", ensures: 1, args: [words, p], node: (r: unknown) => (r as RepoAt).hasRepo === p + 1 < words.length },
            { fn: "repoAfter", ensures: 2, args: [words, p], node: (r: unknown) => !(r as RepoAt).hasRepo || (r as RepoAt).repo === words[p + 1] },
        ]),
        ...[[], ["a"], ["a", "b"], ["a", "b", "c"], ["a", "b", ""], ["", "", "", "d"]].flatMap(xs => [
            { fn: "thirdOf", ensures: 1, args: [xs], node: (r: unknown) => (r as { short: boolean }).short === xs.length <= 2 },
            { fn: "thirdOf", ensures: 2, args: [xs], node: (r: unknown) => (r as { short: boolean }).short || (r as { third: string }).third === xs[2] },
        ]),
        ...[[], ["--repo"], ["--repo", "x"], ["a", "--repo", "b"], ["--repo", "--repo", "y"], ["a", "b"], ["a", "--repo"], ["--repo", ""]].map(words => ({
            fn: "repoFlag",
            ensures: 1,
            args: [words],
            node: (r: unknown) => words.every((w, p) => !(w === "--repo" && words.slice(0, p).every(k => k !== "--repo")) || (((r as RepoAt).hasRepo === p + 1 < words.length) && (!(r as RepoAt).hasRepo || (r as RepoAt).repo === words[p + 1]))),
        })),
    ] as { fn: string; ensures: number; args: Value[]; node: (result: unknown) => boolean }[],
    /** The clause outside the subset, on an input where Lean's reading and Node's differ. */
    divergent: { fn: "head", ensures: 1, args: [[]] as Value[], node: (r: unknown) => r === ([] as number[])[0] },
};

/**
 * The calls of the families whose Lean, as the pinned lsc writes it, doesn't build, each as its function and arguments
 * (JSON), with the error Lean reports in its program. The differential test holds the list exact: a call that stops
 * answering, or starts, changes it, and so does one whose program fails for another reason.
 */
export const notBuilt: Record<string, { error: string; calls: string[] }> = {
    // A conditional with a length on one side and an integer on the other, and a string plus a computed number: lsc
    // writes Lean whose types don't meet, which Lean refuses.
    arithmetic: {
        error: "Type mismatch",
        calls: [
            "g7(11, 9, \"\", \"\", true, true)",
            "g7(14, 12, \"--\", \"hello world\", false, false)",
            "g7(-39, 30, \"a-b\", \"\", false, false)",
        ],
    },
    logic: {
        error: "Application type mismatch",
        calls: [
            "g0(-6, 17, \"ab\", \"é\", false, true)",
            "g0(-40, -2, \"a-b\", \"x\\\\y\", false, false)",
            "g0(7, 7, \"\", \"é\", false, false)",
        ],
    },
    strings: {
        error: "failed to synthesize instance of type class",
        calls: [
            "g1(4, 39, \"b\", \"aé\", true, true)",
            "g1(16, -40, \"abc\", \"a\\\"b\", false, false)",
            "g1(-35, -3, \"x\\\\y\", \"..\", false, true)",
            "g3(-32, 13, \"--\", \"ab\", true, false)",
            "g3(-10, 40, \"a-b\", \"\", false, true)",
            "g3(32, 1, \"\", \"hello world\", true, false)",
            "g4(-34, 21, \"a\", \"--\", true, true)",
            "g4(10, -29, \"a-b\", \"☃x\", false, false)",
            "g4(24, 33, \"b\", \"☃x\", false, false)",
            "g5(-25, -11, \"hello world\", \"é\", true, false)",
            "g5(31, -2, \"x\\\\y\", \"é\", false, true)",
            "g5(-11, 31, \"\", \"a\", true, true)",
        ],
    },
};
