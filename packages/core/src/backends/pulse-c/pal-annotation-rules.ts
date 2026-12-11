/**
 * How pulse-c's trust gate reads pal.h's annotations in the tokens of a preprocessed C file: which tokens start a PAL
 * annotation, which tokens are left when those annotations are taken out, and where PAL's assert reads as C's. Each
 * token arrives as its text and kind, and `values` holds, at a string literal's index, the value that literal holds, its
 * escapes read; the rules read it there and nowhere else. The caller keeps each token's file and line, and puts back the
 * tokens a plan names.
 *
 * `stringsFrom`, `palValue`, `closeFrom`, `palListFrom`, `gnuGroupEnd`, `digitsStartFrom`, `wordCharsFrom`,
 * `isAnchorName`, `anchorFollows`, `c23GroupEnd`, `statementEnd` and `strippedFrom` are the specification. Those that
 * recurse do so over the tokens or a name, so they run only in this file's proofs and tests; the loops below them
 * compute the same.
 */

/** One token as these rules read it: its text, and its kind, `"string"` for a string literal. */
export type PlainToken = { text: string; kind: string };

/** The text of the token at `i`, or "" past the last token. */
//@ pure
export function textAt(tokens: readonly PlainToken[], i: number): string {
  //@ type i nat
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === textAt(tokens, i)
  const one = tokens.slice(i, i + 1);
  return one.length > 0 ? one[0]!.text : "";
}

/** The kind of the token at `i`, or "" past the last token. */
//@ pure
export function kindAt(tokens: readonly PlainToken[], i: number): string {
  //@ type i nat
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === kindAt(tokens, i)
  const one = tokens.slice(i, i + 1);
  return one.length > 0 ? one[0]!.kind : "";
}

/** The value at `i` of `values`, or "" past its end. */
//@ pure
export function valueAt(values: readonly string[], i: number): string {
  //@ type i nat
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === valueAt(values, i)
  const one = values.slice(i, i + 1);
  return one.length > 0 ? one[0]! : "";
}

/** The texts of the tokens from `from` up to `to`, joined by single spaces. The callers join at most five. */
//@ pure
export function joinedTexts(tokens: readonly PlainToken[], from: number, to: number): string {
  //@ type from nat
  //@ type to nat
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === joinedTexts(tokens, from, to)
  //@ decreases to - from
  if (from >= to || from >= tokens.length) return "";
  if (from + 1 >= to || from + 1 >= tokens.length) return textAt(tokens, from);
  return textAt(tokens, from) + " " + joinedTexts(tokens, from + 1, to);
}

/** The values of the string literals from `i` on, adjacent ones joined as the compiler joins them, or "" when none is there. */
//@ pure
export function stringsFrom(tokens: readonly PlainToken[], values: readonly string[], i: number): string {
  //@ type i nat
  //@ decreases tokens.length - i
  if (i < tokens.length && i < values.length && kindAt(tokens, i) === "string") return valueAt(values, i) + stringsFrom(tokens, values, i + 1);
  return "";
}

/** Whether an annotation's string is one PAL reads: it starts with `pal-`. */
//@ pure
export function isPalValue(value: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isPalValue(value)
  return value.slice(0, 4) === "pal-";
}

/** The string of the PAL annotation at `at`, `annotate (` or `__annotate__ (` and string literals starting with `pal-`, or "" when none is there. */
//@ pure
export function palValue(tokens: readonly PlainToken[], values: readonly string[], at: number): string {
  //@ type at nat
  if (textAt(tokens, at) !== "annotate" && textAt(tokens, at) !== "__annotate__") return "";
  if (textAt(tokens, at + 1) !== "(") return "";
  return isPalValue(stringsFrom(tokens, values, at + 2)) ? stringsFrom(tokens, values, at + 2) : "";
}

/**
 * The index of the bracket that closes the brackets open at `i`, `depth` of them, counting every kind of bracket alike,
 * or 0 when none does. Read from a bracket with `depth` 0, a closing bracket is never at 0.
 */
//@ pure
export function closeFrom(tokens: readonly PlainToken[], i: number, depth: number): number {
  //@ type i nat
  //@ type \result nat
  //@ decreases tokens.length - i
  if (i >= tokens.length) return 0;
  const text = textAt(tokens, i);
  if (text === "(" || text === "[" || text === "{") return closeFrom(tokens, i + 1, depth + 1);
  if (text === ")" || text === "]" || text === "}") {
    if (depth === 1) return i;
    return closeFrom(tokens, i + 1, depth - 1);
  }
  return closeFrom(tokens, i + 1, depth);
}

/** Where the annotation of the attribute at `index` starts: after `clang ::` in C23's attribute, at `index` in GNU's. */
//@ pure
export function itemStart(index: number, isC23: boolean): number {
  //@ type index nat
  //@ type \result nat
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === itemStart(index, isC23)
  return isC23 ? index + 2 : index;
}

/**
 * Whether the attribute list from `index` up to `to` holds only PAL annotations, each with its arguments and a comma
 * between two of them: pal.h's annotations, which carry the contract and are nothing in a build. `isC23` reads C23's
 * `clang::annotate` or `__clang__::annotate`.
 */
//@ pure
export function palListFrom(tokens: readonly PlainToken[], values: readonly string[], index: number, to: number, isC23: boolean): boolean {
  //@ type index nat
  //@ type to nat
  //@ decreases to - index
  if (index >= to) return true;
  if (isC23 && textAt(tokens, index) !== "clang" && textAt(tokens, index) !== "__clang__") return false;
  if (isC23 && textAt(tokens, index + 1) !== "::") return false;
  if (palValue(tokens, values, itemStart(index, isC23)) === "") return false;
  const close = closeFrom(tokens, itemStart(index, isC23) + 1, 0);
  // A close at or before the item's start is none: its brackets don't close.
  if (close <= index || close >= to) return false;
  if (close + 1 >= to) return palListFrom(tokens, values, close + 1, to, isC23);
  if (textAt(tokens, close + 1) !== ",") return false;
  return palListFrom(tokens, values, close + 2, to, isC23);
}

/** Where the GNU attribute `__attribute__((…))` or `__attribute((…))` at `at` ends when it holds only PAL annotations: its last `)`, or 0. */
//@ pure
export function gnuGroupEnd(tokens: readonly PlainToken[], values: readonly string[], at: number): number {
  //@ type at nat
  //@ type \result nat
  if (textAt(tokens, at) !== "__attribute__" && textAt(tokens, at) !== "__attribute") return 0;
  if (textAt(tokens, at + 1) !== "(" || textAt(tokens, at + 2) !== "(") return 0;
  const inner = closeFrom(tokens, at + 2, 0);
  const outer = closeFrom(tokens, at + 1, 0);
  return outer === inner + 1 && at + 3 < inner && palListFrom(tokens, values, at + 3, inner, false) ? outer : 0;
}

/** Whether `c` is one character of a word as `\w` reads it: an ASCII letter, a digit or `_`. */
//@ pure
export function isAnchorWordChar(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isAnchorWordChar(c)
  return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}

/** Whether `c` is one ASCII digit, as `\d` reads it. */
//@ pure
export function isAnchorDigit(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isAnchorDigit(c)
  return c.length === 1 && "0123456789".indexOf(c) >= 0;
}

/** Where the run of digits that ends at `e` starts: `e` when the character before `e` is no digit. */
//@ pure
export function digitsStartFrom(s: string, e: number): number {
  //@ type e nat
  //@ type \result nat
  //@ decreases e
  if (e > 0 && isAnchorDigit(s.slice(e - 1, e))) return digitsStartFrom(s, e - 1);
  return e;
}

/** Whether every character of `s` from `k` up to `end` is a word character. */
//@ pure
export function wordCharsFrom(s: string, k: number, end: number): boolean {
  //@ type k nat
  //@ type end nat
  //@ decreases end - k
  if (k >= end) return true;
  if (!isAnchorWordChar(s.slice(k, k + 1))) return false;
  return wordCharsFrom(s, k + 1, end);
}

/** Whether `s` names one of pal.h's anchor functions, as `/^__pal_\w+_anchor_\d+$/` reads it. */
//@ pure
export function isAnchorName(s: string): boolean {
  // The anchor name rule accepts a name exactly when it is the anchor prefix, then one or more word characters, then the anchor infix, then one or more digits
  //@ ensures \result <==> exists(w: string, exists(d: string, s === "__pal_" + w + "_anchor_" + d && w.length >= 1 && forall(k: nat, k < w.length ==> isAnchorWordChar(w.slice(k, k + 1))) && d.length >= 1 && forall(k: nat, k < d.length ==> isAnchorDigit(d.slice(k, k + 1)))))
  const d = digitsStartFrom(s, s.length);
  if (d >= s.length || d < 15) return false;
  if (s.slice(0, 6) !== "__pal_" || s.slice(d - 8, d) !== "_anchor_") return false;
  return wordCharsFrom(s, 6, d - 8);
}

/** Whether the tokens after `at` are the anchor function pal.h puts after a C23 annotation: `void __pal_…_anchor_N ( void ) { }`. */
//@ pure
export function anchorFollows(tokens: readonly PlainToken[], at: number): boolean {
  //@ type at nat
  return textAt(tokens, at + 1) === "void" && isAnchorName(textAt(tokens, at + 2)) && joinedTexts(tokens, at + 3, at + 8) === "( void ) { }";
}

/**
 * Where the C23 attribute `[[…]]` at `at` ends when it holds only PAL annotations: its last `]`, or the anchor function's
 * last `}` when one follows it; 0 when it holds anything else.
 */
//@ pure
export function c23GroupEnd(tokens: readonly PlainToken[], values: readonly string[], at: number): number {
  //@ type at nat
  //@ type \result nat
  if (textAt(tokens, at) !== "[" || textAt(tokens, at + 1) !== "[") return 0;
  const inner = closeFrom(tokens, at + 1, 0);
  const outer = closeFrom(tokens, at, 0);
  if (outer !== inner + 1 || at + 2 >= inner || !palListFrom(tokens, values, at + 2, inner, true)) return 0;
  return anchorFollows(tokens, outer) ? outer + 7 : outer;
}

/**
 * Where the statement pal.h's `_assert` or `_ghost_stmt` makes at `at` ends, `( { __attribute__((annotate("pal-assert",
 * …))) { } } )` or the same with `pal-ghost-stmt`: its last `)`, or 0 when none is there.
 */
//@ pure
export function statementEnd(tokens: readonly PlainToken[], values: readonly string[], at: number): number {
  //@ type at nat
  //@ type \result nat
  if (textAt(tokens, at) !== "(" || textAt(tokens, at + 1) !== "{") return 0;
  const group = gnuGroupEnd(tokens, values, at + 2);
  if (group === 0) return 0;
  if (palValue(tokens, values, at + 5) !== "pal-assert" && palValue(tokens, values, at + 5) !== "pal-ghost-stmt") return 0;
  return joinedTexts(tokens, group + 1, group + 5) === "{ } } )" ? group + 4 : 0;
}

/** The plan's entry naming the token at `i`: its index. */
//@ pure
export function entryOf(i: number): number {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === entryOf(i)
  return i;
}

/**
 * The plan for the tokens from `i` on, read left to right: a PAL statement is named by its first token's index alone, a
 * GNU or C23 attribute that holds only PAL annotations is left out (with the anchor function after a C23 one), and
 * every other token is named by its index.
 */
//@ pure
export function strippedFrom(tokens: readonly PlainToken[], values: readonly string[], i: number): number[] {
  //@ type i nat
  //@ decreases tokens.length - i
  if (i >= tokens.length) return [];
  const statement = statementEnd(tokens, values, i);
  if (statement > i) return [entryOf(i)].concat(strippedFrom(tokens, values, statement + 1));
  const gnu = gnuGroupEnd(tokens, values, i);
  if (gnu > i) return strippedFrom(tokens, values, gnu + 1);
  const c23 = c23GroupEnd(tokens, values, i);
  if (c23 > i) return strippedFrom(tokens, values, c23 + 1);
  return [entryOf(i)].concat(strippedFrom(tokens, values, i + 1));
}

/** The values of the string literals from `at` on, joined: `stringsFrom`, as a loop. */
export function stringsAt(tokens: readonly PlainToken[], values: readonly string[], at: number): string {
  //@ type at nat
  //@ type i nat
  //@ ensures \result === stringsFrom(tokens, values, at)
  let value = "";
  let i = at;
  let more = true;
  while (more && i < tokens.length) {
    //@ invariant more ==> value + stringsFrom(tokens, values, i) === stringsFrom(tokens, values, at)
    //@ invariant !more ==> value === stringsFrom(tokens, values, at)
    //@ decreases tokens.length - i + (more ? 1 : 0)
    const kind = kindAt(tokens, i);
    if (i < values.length && kind === "string") {
      value = value + valueAt(values, i);
      i = i + 1;
    } else more = false;
  }
  return value;
}

/** The string of the PAL annotation at `at`, or "" when none is there. */
export function palAnnotationAt(tokens: readonly PlainToken[], values: readonly string[], at: number): string {
  //@ type at nat
  // A token starts a PAL annotation exactly when it is an annotate keyword, an opening parenthesis follows, and the string literals after that join to a value that starts with pal-
  //@ ensures \result === ((textAt(tokens, at) === "annotate" || textAt(tokens, at) === "__annotate__") && textAt(tokens, at + 1) === "(" && isPalValue(stringsFrom(tokens, values, at + 2)) ? stringsFrom(tokens, values, at + 2) : "")
  //@ ensures \result === palValue(tokens, values, at)
  if (textAt(tokens, at) !== "annotate" && textAt(tokens, at) !== "__annotate__") return "";
  if (textAt(tokens, at + 1) !== "(") return "";
  const value = stringsAt(tokens, values, at + 2);
  return isPalValue(value) ? value : "";
}

/** The index of the bracket that closes the one at `at`, or 0 when none does: `closeFrom` from `at`, as a loop. */
export function closingAt(tokens: readonly PlainToken[], at: number): number {
  //@ type at nat
  //@ type i nat
  //@ type close nat
  //@ type \result nat
  //@ ensures \result === closeFrom(tokens, at, 0)
  //@ ensures \result >= 0
  let found = false;
  let close = 0;
  // The brackets opened and closed since `at`: the ones still open are the first less the second.
  let opened = 0;
  let closed = 0;
  let i = at;
  while (!found && i < tokens.length) {
    //@ invariant !found ==> close === 0 && closeFrom(tokens, i, opened - closed) === closeFrom(tokens, at, 0)
    //@ invariant found ==> close === closeFrom(tokens, at, 0)
    //@ decreases tokens.length - i
    const text = textAt(tokens, i);
    if (text === "(" || text === "[" || text === "{") opened = opened + 1;
    else if (text === ")" || text === "]" || text === "}") {
      if (opened === closed + 1) {
        found = true;
        close = i;
      }
      closed = closed + 1;
    }
    i = i + 1;
  }
  return close;
}

/** Whether the attribute list from `from` up to `to` holds only PAL annotations: `palListFrom`, as a loop. */
export function palListAt(tokens: readonly PlainToken[], values: readonly string[], from: number, to: number, isC23: boolean): boolean {
  //@ type from nat
  //@ type to nat
  //@ type index nat
  //@ type next nat
  //@ ensures \result === palListFrom(tokens, values, from, to, isC23)
  let listed = true;
  let index = from;
  let more = index < to;
  while (more) {
    //@ invariant more === (listed && index < to)
    //@ invariant (listed && palListFrom(tokens, values, index, to, isC23)) === palListFrom(tokens, values, from, to, isC23)
    //@ decreases to - index
    let next = index;
    if (!isC23 || (textAt(tokens, index) === "clang" || textAt(tokens, index) === "__clang__") && textAt(tokens, index + 1) === "::") {
      const item = itemStart(index, isC23);
      const value = palAnnotationAt(tokens, values, item);
      if (value !== "") {
        const close = closingAt(tokens, item + 1);
        if (close > index && close < to && (close + 1 >= to || textAt(tokens, close + 1) === ",")) {
          if (close + 1 < to) next = close + 2;
          else next = close + 1;
        }
      }
    }
    if (next === index) {
      listed = false;
      index = to;
    } else index = next;
    more = listed && index < to;
  }
  return listed;
}

/** Where the GNU attribute at `at` ends when it holds only PAL annotations, or 0: `gnuGroupEnd`, with its scans as loops. */
export function gnuGroupEndAt(tokens: readonly PlainToken[], values: readonly string[], at: number): number {
  //@ type at nat
  //@ type \result nat
  //@ ensures \result === gnuGroupEnd(tokens, values, at)
  if (textAt(tokens, at) !== "__attribute__" && textAt(tokens, at) !== "__attribute") return 0;
  if (textAt(tokens, at + 1) !== "(" || textAt(tokens, at + 2) !== "(") return 0;
  const inner = closingAt(tokens, at + 2);
  const outer = closingAt(tokens, at + 1);
  if (outer !== inner + 1 || at + 3 >= inner) return 0;
  const listed = palListAt(tokens, values, at + 3, inner, false);
  return listed ? outer : 0;
}

/** Where the run of digits that ends `s` starts: `digitsStartFrom` from the end, as a loop. */
export function digitsStart(s: string): number {
  //@ type e nat
  //@ type \result nat
  //@ ensures \result === digitsStartFrom(s, s.length)
  //@ ensures \result >= 0
  let e = s.length;
  let digit = e > 0 && isAnchorDigit(s.slice(e - 1, e));
  while (e > 0 && digit) {
    //@ invariant digit === (e > 0 && isAnchorDigit(s.slice(e - 1, e)))
    //@ invariant digitsStartFrom(s, e) === digitsStartFrom(s, s.length)
    //@ decreases e
    e = e - 1;
    digit = e > 0 && isAnchorDigit(s.slice(e - 1, e));
  }
  return e;
}

/** Whether every character of `s` from `k` up to `end` is a word character: `wordCharsFrom`, as a loop. */
export function allWordChars(s: string, k: number, end: number): boolean {
  //@ type k nat
  //@ type end nat
  //@ type j nat
  //@ ensures \result === wordCharsFrom(s, k, end)
  let all = true;
  let j = k;
  while (all && j < end) {
    //@ invariant (all && wordCharsFrom(s, j, end)) === wordCharsFrom(s, k, end)
    //@ decreases end - j
    if (!isAnchorWordChar(s.slice(j, j + 1))) all = false;
    j = j + 1;
  }
  return all;
}

/** Whether `s` names one of pal.h's anchor functions: `isAnchorName`, with its scans as loops. */
export function anchorNameAt(s: string): boolean {
  //@ ensures \result === isAnchorName(s)
  const d = digitsStart(s);
  if (d >= s.length || d < 15) return false;
  if (s.slice(0, 6) !== "__pal_" || s.slice(d - 8, d) !== "_anchor_") return false;
  return allWordChars(s, 6, d - 8);
}

/** Whether pal.h's anchor function follows `at`: `anchorFollows`, with its scans as loops. */
export function anchorFollowsAt(tokens: readonly PlainToken[], at: number): boolean {
  //@ type at nat
  //@ ensures \result === anchorFollows(tokens, at)
  if (textAt(tokens, at + 1) !== "void") return false;
  const named = anchorNameAt(textAt(tokens, at + 2));
  return named && joinedTexts(tokens, at + 3, at + 8) === "( void ) { }";
}

/** Where the C23 attribute at `at` ends when it holds only PAL annotations, or 0: `c23GroupEnd`, with its scans as loops. */
export function c23GroupEndAt(tokens: readonly PlainToken[], values: readonly string[], at: number): number {
  //@ type at nat
  //@ type \result nat
  //@ ensures \result === c23GroupEnd(tokens, values, at)
  if (textAt(tokens, at) !== "[" || textAt(tokens, at + 1) !== "[") return 0;
  const inner = closingAt(tokens, at + 1);
  const outer = closingAt(tokens, at);
  if (outer !== inner + 1 || at + 2 >= inner) return 0;
  const listed = palListAt(tokens, values, at + 2, inner, true);
  if (!listed) return 0;
  const anchored = anchorFollowsAt(tokens, outer);
  return anchored ? outer + 7 : outer;
}

/** Where the PAL statement at `at` ends, or 0: `statementEnd`, with its scans as loops. */
export function statementEndAt(tokens: readonly PlainToken[], values: readonly string[], at: number): number {
  //@ type at nat
  //@ type \result nat
  //@ ensures \result === statementEnd(tokens, values, at)
  if (textAt(tokens, at) !== "(" || textAt(tokens, at + 1) !== "{") return 0;
  const group = gnuGroupEndAt(tokens, values, at + 2);
  if (group === 0) return 0;
  const value = palAnnotationAt(tokens, values, at + 5);
  if (value !== "pal-assert" && value !== "pal-ghost-stmt") return 0;
  return joinedTexts(tokens, group + 1, group + 5) === "{ } } )" ? group + 4 : 0;
}

/**
 * The plan that takes pal.h's annotations out of `tokens`, so they read as a build reads them: the indexes of the tokens
 * that stay, in order. Each GNU or C23 attribute that holds only PAL annotations is left out, with the anchor function
 * pal.h puts after a C23 one, and the statement `_assert` or `_ghost_stmt` makes is named by its first token's index
 * alone, where the caller puts the `((void)0)` it is in a build: the one index in the plan whose `statementEndAt` is
 * past it.
 */
export function strippedPlan(tokens: readonly PlainToken[], values: readonly string[]): number[] {
  //@ type i nat
  // The stripping plan lists, in increasing order, the index of each token outside every PAL annotation group and PAL statement, and the first index of each PAL statement
  //@ ensures \result === strippedFrom(tokens, values, 0)
  //@ ensures forall(k: nat, k < \result.length ==> \result[k] >= 0 && \result[k] < tokens.length)
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k] < \result[k + 1])
  const kept: number[] = [];
  let i = 0;
  while (i < tokens.length) {
    //@ invariant kept.concat(strippedFrom(tokens, values, i)) === strippedFrom(tokens, values, 0)
    //@ decreases tokens.length - i
    const statement = statementEndAt(tokens, values, i);
    if (statement > i) {
      kept.push(i);
      i = statement + 1;
    } else {
      const gnu = gnuGroupEndAt(tokens, values, i);
      if (gnu > i) i = gnu + 1;
      else {
        const c23 = c23GroupEndAt(tokens, values, i);
        if (c23 > i) i = c23 + 1;
        else {
          kept.push(i);
          i = i + 1;
        }
      }
    }
  }
  return kept;
}

/** Whether the token at `i` is the `__pal_c_assert` pal.h gives PAL, called: the trust gate reads it as `assert`. */
//@ pure
export function palAssertAt(tokens: readonly PlainToken[], i: number): boolean {
  //@ type i nat
  // PAL's assert reads as C's assert exactly at a PAL assert token that an opening parenthesis follows
  //@ ensures \result <==> (textAt(tokens, i) === "__pal_c_assert" && textAt(tokens, i + 1) === "(")
  return textAt(tokens, i) === "__pal_c_assert" && textAt(tokens, i + 1) === "(";
}

// The spot functions: exact answers on small token lists, each proved from the contracts above alone. They live here
// because lsc writes a contract that names a helper of this file into an importing module with those helpers
// unqualified and without their module, so a spot in pal-annotation-rules.test.ts can't build. The refuted spots there
// claim wrong answers from these.

/** A token that isn't a string literal. */
//@ pure
function word(text: string): PlainToken {
  // Note: a call is the function itself, which the spots' proofs rely on.
  //@ ensures \result === word(text)
  return { text: text, kind: "identifier" };
}

/** A string literal that holds `value`, written with no escape. */
//@ pure
function literal(value: string): PlainToken {
  // Note: a call is the function itself, which the spots' proofs rely on.
  //@ ensures \result === literal(value)
  return { text: "\"" + value + "\"", kind: "string" };
}

/** The values of `tokens`' string literals from `i` on, written with no escape, and "" for every other token. */
//@ pure
function quotedValuesFrom(tokens: readonly PlainToken[], i: number): string[] {
  //@ type i nat
  //@ decreases tokens.length - i
  if (i >= tokens.length) return [];
  const text = tokens[i]!.text;
  const value = tokens[i]!.kind === "string" && text.length >= 2 ? text.slice(1, text.length - 1) : "";
  return [value].concat(quotedValuesFrom(tokens, i + 1));
}

/** The values of `tokens`' string literals, written with no escape, at their indexes, and "" at every other token's. */
//@ pure
function quotedValues(tokens: readonly PlainToken[]): string[] {
  // Note: a call is the function itself, which the spots' proofs rely on.
  //@ ensures \result === quotedValues(tokens)
  return quotedValuesFrom(tokens, 0);
}

// pdd_spot: annotate, a parenthesis and a string starting with pal- read as that annotation.
//@ ensures \result === "pal-requires"
export function spotAnnotation(): string {
  const tokens = [word("annotate"), word("("), literal("pal-requires"), word(")")];
  return palAnnotationAt(tokens, quotedValues(tokens), 0);
}

// pdd_spot: __annotate__ reads the same, its adjacent strings joined.
//@ ensures \result === "pal-ensures"
export function spotJoinedStrings(): string {
  const tokens = [word("__annotate__"), word("("), literal("pal-"), literal("ensures"), word(","), word("1"), word(")")];
  return palAnnotationAt(tokens, quotedValues(tokens), 0);
}

// pdd_spot: an empty stretch of tokens joins to no text.
//@ ensures \result === ""
export function spotJoinedTextsEmpty(): string {
  return joinedTexts([word("a")], 0, 0);
}

// pdd_spot: an annotation whose string doesn't start with pal- is none of PAL's.
//@ ensures \result === ""
export function spotOtherAnnotation(): string {
  const tokens = [word("annotate"), word("("), literal("hot"), word(")")];
  return palAnnotationAt(tokens, quotedValues(tokens), 0);
}

// pdd_spot: annotate without its parenthesis is no annotation.
//@ ensures \result === ""
export function spotAnnotateWithoutParenthesis(): string {
  const tokens = [word("annotate"), literal("pal-requires")];
  return palAnnotationAt(tokens, quotedValues(tokens), 0);
}

// pdd_spot: pal.h's anchor name reads as one.
//@ ensures \result === true
export function spotAnchorName(): boolean {
  return anchorNameAt("__pal_requires_anchor_12");
}

// pdd_spot: an anchor name whose word holds A, Z, a, z, 0, 9 and _ and whose counter holds 0 and 9 reads as one.
//@ ensures \result === true
export function spotAnchorNameEdgeCharacters(): boolean {
  return anchorNameAt("__pal_AZaz09__anchor_09");
}

// pdd_spot: an anchor name with no word between __pal_ and _anchor_ doesn't.
//@ ensures \result === false
export function spotAnchorNameWithoutWord(): boolean {
  return anchorNameAt("__pal__anchor_1");
}

// pdd_spot: an anchor name that ends in a letter doesn't.
//@ ensures \result === false
export function spotAnchorNameEndingInLetter(): boolean {
  return anchorNameAt("__pal_x_anchor_1a");
}

// pdd_spot: a name that starts _pal_ rather than __pal_ is no anchor name.
//@ ensures \result === false
export function spotAnchorNameWithoutPrefix(): boolean {
  return anchorNameAt("_pal__x_anchor_1");
}

// pdd_spot: a name with no _anchor_ before its digits is no anchor name.
//@ ensures \result === false
export function spotAnchorNameWithoutInfix(): boolean {
  return anchorNameAt("__pal_x_other__1");
}

// pdd_spot: a name whose word holds a dash is no anchor name.
//@ ensures \result === false
export function spotAnchorNameWithDash(): boolean {
  return anchorNameAt("__pal_x-y_anchor_1");
}

// pdd_spot: a name with no digits after _anchor_ is no anchor name.
//@ ensures \result === false
export function spotAnchorNameWithoutDigits(): boolean {
  return anchorNameAt("__pal_x_anchor_");
}

// pdd_spot: a GNU attribute holding only a PAL annotation goes, and the declaration around it stays.
//@ ensures \result === [0, 10, 11]
export function spotGnuAttributeGoes(): number[] {
  const tokens = [word("int"), word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(")"), word(")"), word("f"), word(";")];
  return strippedPlan(tokens, quotedValues(tokens));
}

// pdd_spot: a GNU attribute holding two PAL annotations goes whole.
//@ ensures \result === [14]
export function spotTwoAnnotationsGo(): number[] {
  const tokens = [word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(","), word("annotate"), word("("), literal("pal-ensures"), word(")"), word(")"), word(")"), word("x")];
  return strippedPlan(tokens, quotedValues(tokens));
}

// pdd_spot: a GNU attribute mixing a PAL annotation with another attribute stays whole.
//@ ensures \result === [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
export function spotMixedAttributeStays(): number[] {
  const tokens = [word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(","), word("noinline"), word(")"), word(")")];
  return strippedPlan(tokens, quotedValues(tokens));
}

// pdd_spot: a GNU attribute whose brackets never close stays whole.
//@ ensures \result === [0, 1, 2, 3, 4, 5, 6, 7]
export function spotUnclosedAttributeStays(): number[] {
  const tokens = [word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(")")];
  return strippedPlan(tokens, quotedValues(tokens));
}

// pdd_spot: a C23 attribute holding a PAL annotation goes with the anchor function after it.
//@ ensures \result === [17]
export function spotC23AttributeAndAnchorGo(): number[] {
  const tokens = [word("["), word("["), word("clang"), word("::"), word("annotate"), word("("), literal("pal-type"), word(")"), word("]"), word("]"), word("void"), word("__pal_type_anchor_7"), word("("), word("void"), word(")"), word("{"), word("}"), word("int")];
  return strippedPlan(tokens, quotedValues(tokens));
}

// pdd_spot: a C23 attribute holding a PAL annotation goes, and a function after it that isn't an anchor stays.
//@ ensures \result === [10, 11, 12, 13, 14, 15, 16]
export function spotC23AttributeBeforeFunction(): number[] {
  const tokens = [word("["), word("["), word("clang"), word("::"), word("annotate"), word("("), literal("pal-type"), word(")"), word("]"), word("]"), word("void"), word("g"), word("("), word("void"), word(")"), word("{"), word("}")];
  return strippedPlan(tokens, quotedValues(tokens));
}

// pdd_spot: the statement pal.h's _assert makes becomes ((void)0) at its first token, and the semicolon after it stays.
//@ ensures \result === [0, 17]
export function spotAssertStatementPlaces(): number[] {
  const tokens = [word("("), word("{"), word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-assert"), word(","), word("1"), word(")"), word(")"), word(")"), word("{"), word("}"), word("}"), word(")"), word(";")];
  return strippedPlan(tokens, quotedValues(tokens));
}

// pdd_spot: of those two entries, the statement's ends at its last ), where the caller puts ((void)0), and the semicolon's ends nowhere.
//@ ensures \result === [16, 0]
export function spotAssertStatementEnds(): number[] {
  const tokens = [word("("), word("{"), word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-assert"), word(","), word("1"), word(")"), word(")"), word(")"), word("{"), word("}"), word("}"), word(")"), word(";")];
  const values = quotedValues(tokens);
  return [statementEndAt(tokens, values, 0), statementEndAt(tokens, values, 17)];
}

// pdd_spot: the statement pal.h's _ghost_stmt makes ends at its last ), as _assert's does.
//@ ensures \result === [16, 0]
export function spotGhostStatementEnds(): number[] {
  const tokens = [word("("), word("{"), word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-ghost-stmt"), word(","), word("1"), word(")"), word(")"), word(")"), word("{"), word("}"), word("}"), word(")"), word(";")];
  const values = quotedValues(tokens);
  return [statementEndAt(tokens, values, 0), statementEndAt(tokens, values, 17)];
}

// pdd_spot: a statement-shaped block whose attribute holds another PAL annotation is no PAL statement: its attribute goes and the rest stays.
//@ ensures \result === [0, 1, 11, 12, 13, 14, 15]
export function spotStatementShapedOtherAnnotation(): number[] {
  const tokens = [word("("), word("{"), word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(")"), word(")"), word("{"), word("}"), word("}"), word(")"), word(";")];
  return strippedPlan(tokens, quotedValues(tokens));
}

// pdd_spot: the __attribute spelling of a GNU attribute holding only a PAL annotation goes too.
//@ ensures \result === [9]
export function spotShortAttributeSpellingGoes(): number[] {
  const tokens = [word("__attribute"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(")"), word(")"), word("x")];
  return strippedPlan(tokens, quotedValues(tokens));
}

// pdd_spot: a C23 attribute naming __clang__::annotate goes as clang::annotate does.
//@ ensures \result === [10]
export function spotUnderscoredClangGoes(): number[] {
  const tokens = [word("["), word("["), word("__clang__"), word("::"), word("annotate"), word("("), literal("pal-type"), word(")"), word("]"), word("]"), word("int")];
  return strippedPlan(tokens, quotedValues(tokens));
}

// pdd_spot: a C23 attribute mixing a PAL annotation with another attribute stays whole.
//@ ensures \result === [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
export function spotC23MixedAttributeStays(): number[] {
  const tokens = [word("["), word("["), word("clang"), word("::"), word("annotate"), word("("), literal("pal-type"), word(")"), word(","), word("nodiscard"), word("]"), word("]"), word("int")];
  return strippedPlan(tokens, quotedValues(tokens));
}

// pdd_spot: a GNU attribute with an empty list holds no PAL annotation and stays.
//@ ensures \result === [0, 1, 2, 3, 4, 5]
export function spotEmptyAttributeStays(): number[] {
  const tokens = [word("__attribute__"), word("("), word("("), word(")"), word(")"), word("x")];
  return strippedPlan(tokens, quotedValues(tokens));
}

// pdd_spot: __pal_c_assert called reads as assert.
//@ ensures \result === true
export function spotPalAssert(): boolean {
  return palAssertAt([word("__pal_c_assert"), word("("), word("x"), word(")")], 0);
}

// pdd_spot: __pal_c_assert as the last token, never called, doesn't.
//@ ensures \result === false
export function spotPalAssertNotCalled(): boolean {
  return palAssertAt([word("x"), word("__pal_c_assert")], 1);
}
