/**
 * The rules the Verus trust account reads a Rust attribute by, from its text with comments and literals masked: the
 * attribute rustc reads, whether it names one of the six linking attributes or can't be read, and whether one the build
 * alone applies is taken on trust. They are apart from the I/O around them so that they are proved with LemmaScript.
 * The proofs read strings as Unicode characters and Node reads them as UTF-16 code units. On a well-formed string the
 * two give the same booleans, the same classifications and the same returned text. An index counts characters in the
 * proofs and code units in Node, so after an astral character it differs: `segmentStart("\u{1F600}::Trait")` is 3 in
 * Lean and 4 in Node. justify.ts calls no function that takes or returns an index. The tests check lone surrogates in
 * Node.
 */

/** Whether `c` is an ASCII letter, digit or `_`, a character of an identifier's ASCII spelling. */
//@ pure
export function isWordChar(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isWordChar(c)
  return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_";
}

/** Whether `c` is an ASCII letter or `_`, a character an identifier's ASCII spelling may start with. */
//@ pure
export function isIdentStart(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isIdentStart(c)
  return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";
}

/** Whether `c` is a character JavaScript's `\s` matches, the spaces the account's readings skip. */
//@ pure
export function isSpaceChar(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isSpaceChar(c)
  return c === " " || c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r" || c === "\u00a0" || c === "\u1680" ||
    (c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/** Whether a raw identifier's `r#` starts at `j` of `text`: not after a word character, and before an identifier's start. */
//@ pure
export function rawPrefixAt(text: string, j: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === rawPrefixAt(text, j)
  //@ type j nat
  return text.slice(j, j + 2) === "r#" && isIdentStart(text.slice(j + 2, j + 3)) && (j === 0 || !isWordChar(text.slice(j - 1, j)));
}

/** Whether rustc's reading keeps the character at `k` of `text`: every one but a raw identifier's `r#`. */
//@ pure
export function keptAt(text: string, k: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === keptAt(text, k)
  //@ type k nat
  return !rawPrefixAt(text, k) && (k === 0 || !rawPrefixAt(text, k - 1));
}

/** The first `n` characters of `text` as rustc reads their names: each raw identifier by its plain name, `r#cfg` as `cfg`. */
//@ pure
export function plainPrefix(text: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  return plainPrefix(text, n - 1) + (keptAt(text, n - 1) ? text.slice(n - 1, n) : "");
}

/** An attribute's `text` as rustc reads its names: each raw identifier by its plain name. */
export function plainAttribute(text: string): string {
  //@ type k nat
  // Note: rustc reads `r#path` as `path`, which every rule below reads the attribute by.
  //@ ensures \result === plainPrefix(text, text.length)
  let out = "";
  let k = 0;
  while (k < text.length) {
    //@ invariant k <= text.length
    //@ invariant out === plainPrefix(text, k)
    //@ decreases text.length - k
    if (keptAt(text, k)) out = out + text.slice(k, k + 1);
    k = k + 1;
  }
  return out;
}

/** Whether `name` stands at `i` of `text` as a whole word: no word character just before it or just after it. */
//@ pure
export function wordAt(text: string, i: number, name: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === wordAt(text, i, name)
  //@ type i nat
  return text.slice(i, i + name.length) === name && (i === 0 || !isWordChar(text.slice(i - 1, i))) && !isWordChar(text.slice(i + name.length, i + name.length + 1));
}

/**
 * The name of the linking attribute, one of the six the account lists, `no_mangle`, `export_name`, `link_section`,
 * `global_allocator`, `panic_handler` or `used`, that stands at `i` of `text` as a whole word, or "".
 */
//@ pure
export function linkingNameAt(text: string, i: number): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === linkingNameAt(text, i)
  //@ type i nat
  if (wordAt(text, i, "no_mangle")) return "no_mangle";
  if (wordAt(text, i, "export_name")) return "export_name";
  if (wordAt(text, i, "link_section")) return "link_section";
  if (wordAt(text, i, "global_allocator")) return "global_allocator";
  if (wordAt(text, i, "panic_handler")) return "panic_handler";
  if (wordAt(text, i, "used")) return "used";
  return "";
}

/** The linking attribute's name that stands first in `text` as a whole word, or "" when none does. */
export function firstLinkingName(text: string): string {
  //@ type i nat
  //@ ensures \result === "" ==> forall(j: nat, j < text.length ==> linkingNameAt(text, j) === "")
  //@ ensures \result !== "" ==> exists(j: nat, j < text.length && linkingNameAt(text, j) === \result && forall(k: nat, k < j ==> linkingNameAt(text, k) === ""))
  let found = "";
  let i = 0;
  while (i < text.length && found === "") {
    //@ invariant i <= text.length
    //@ invariant found === "" ==> forall(j: nat, j < i ==> linkingNameAt(text, j) === "")
    //@ invariant found !== "" ==> exists(j: nat, j < i && linkingNameAt(text, j) === found && forall(k: nat, k < j ==> linkingNameAt(text, k) === ""))
    //@ decreases text.length - i
    found = linkingNameAt(text, i);
    i = i + 1;
  }
  return found;
}

/**
 * Whether `text` from `i` reads as an attribute's path, as `^\s*(?:::\s*)?[A-Za-z_][A-Za-z0-9_]*(?:\s*::\s*[A-Za-z_][A-Za-z0-9_]*)*\s*(?:[=([{]|$)`
 * reads it: spaces, an optional leading `::`, identifiers joined by `::`, then the end or `=`, `(`, `[` or `{`. `state` is
 * 0 before the path, 1 where an identifier must start, 2 inside one and 3 in the spaces after one. readsAsPath reads it
 * with a loop.
 */
//@ pure
export function pathFrom(text: string, i: number, state: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === pathFrom(text, i, state)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return state === 2 || state === 3;
  const c = text.slice(i, i + 1);
  if (state === 0 || state === 1) {
    if (isSpaceChar(c)) return pathFrom(text, i + 1, state);
    if (state === 0 && text.slice(i, i + 2) === "::") return pathFrom(text, i + 2, 1);
    if (isIdentStart(c)) return pathFrom(text, i + 1, 2);
    return false;
  }
  if (state === 2 && isWordChar(c)) return pathFrom(text, i + 1, 2);
  if (isSpaceChar(c)) return pathFrom(text, i + 1, 3);
  if (text.slice(i, i + 2) === "::") return pathFrom(text, i + 2, 1);
  return c === "=" || c === "(" || c === "[" || c === "{";
}

/** Whether `text` reads as an attribute's path, as pathFrom reads it from its start, in a loop, so no length exhausts the stack. */
export function readsAsPath(text: string): boolean {
  //@ type i nat
  // Note: the reading that runs.
  //@ ensures \result === pathFrom(text, 0, 0)
  let i = 0;
  let state = 0;
  let done = false;
  let answer = false;
  while (i < text.length && !done) {
    //@ invariant !done ==> pathFrom(text, i, state) === pathFrom(text, 0, 0)
    //@ invariant done ==> answer === pathFrom(text, 0, 0)
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (state === 0 || state === 1) {
      if (isSpaceChar(c)) {
        i = i + 1;
      } else if (state === 0 && text.slice(i, i + 2) === "::") {
        state = 1;
        i = i + 2;
      } else if (isIdentStart(c)) {
        state = 2;
        i = i + 1;
      } else {
        answer = false;
        done = true;
        i = text.length;
      }
    } else if (state === 2 && isWordChar(c)) {
      i = i + 1;
    } else if (isSpaceChar(c)) {
      state = 3;
      i = i + 1;
    } else if (text.slice(i, i + 2) === "::") {
      state = 1;
      i = i + 2;
    } else {
      answer = c === "=" || c === "(" || c === "[" || c === "{";
      done = true;
      i = text.length;
    }
  }
  if (!done) answer = state === 2 || state === 3;
  return answer;
}

/**
 * Whether `text` from `i` reads as the linking attribute `name` itself, as `^\s*(?:unsafe\s*\(\s*)?<name>(?![A-Za-z0-9_])`
 * reads the whole of it: spaces, then `name` as a whole word, or `unsafe`, spaces, `(`, spaces and `name`. `state` is 0
 * before `name` or `unsafe`, 1 after `unsafe` and 2 after its `(`.
 */
//@ pure
export function appliedFrom(text: string, i: number, state: number, name: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === appliedFrom(text, i, state, name)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return false;
  if (isSpaceChar(text.slice(i, i + 1))) return appliedFrom(text, i + 1, state, name);
  if (state === 1) return text.slice(i, i + 1) === "(" && appliedFrom(text, i + 1, 2, name);
  if (wordAt(text, i, name)) return true;
  return state === 0 && text.slice(i, i + 6) === "unsafe" && appliedFrom(text, i + 6, 1, name);
}

/** Whether `text` is the linking attribute `name` itself, as appliedFrom reads it from its start, in a loop. */
export function isAppliedAttribute(text: string, name: string): boolean {
  //@ type i nat
  // Note: the reading that runs.
  //@ ensures \result === appliedFrom(text, 0, 0, name)
  let i = 0;
  let state = 0;
  let done = false;
  let answer = false;
  while (i < text.length && !done) {
    //@ invariant !done ==> appliedFrom(text, i, state, name) === appliedFrom(text, 0, 0, name)
    //@ invariant done ==> answer === appliedFrom(text, 0, 0, name)
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (isSpaceChar(c)) {
      i = i + 1;
    } else if (state === 1 && c === "(") {
      state = 2;
      i = i + 1;
    } else if (state === 1) {
      answer = false;
      done = true;
      i = text.length;
    } else if (wordAt(text, i, name)) {
      answer = true;
      done = true;
      i = text.length;
    } else if (state === 0 && text.slice(i, i + 6) === "unsafe") {
      state = 1;
      i = i + 6;
    } else {
      answer = false;
      done = true;
      i = text.length;
    }
  }
  if (!done) answer = false;
  return answer;
}

/**
 * How an attribute names one of the six linking attributes: `how` is "applied" when it is a linking attribute itself, which rustc
 * applies wherever it stands; "conditional" when a linking attribute's name stands elsewhere in it, as in
 * `cfg_attr(<cfg>, no_mangle)`; "unread" when its path can't be read or it holds a macro's `$`, so it may be any
 * attribute; and "none" otherwise. `name` is the linking attribute's name, or "".
 */
export interface Linking {
  how: string;
  name: string;
}

/** How the attribute whose masked text between its brackets is `text` names one of the six linking attributes, or that it can't be read. */
export function linkingOf(text: string): Linking {
  // An attribute that names one of the six linking attributes as a whole word, or can't be read, is never classed as none
  //@ ensures \result.how === "none" ==> plainPrefix(text, text.length).indexOf("$") < 0 && forall(j: nat, j < plainPrefix(text, text.length).length ==> linkingNameAt(plainPrefix(text, text.length), j) === "")
  // Note: what is listed, and why.
  //@ ensures \result.how === "unread" <==> (plainPrefix(text, text.length).indexOf("$") >= 0 || !pathFrom(plainPrefix(text, text.length), 0, 0))
  //@ ensures \result.how === "none" || \result.how === "unread" || \result.how === "applied" || \result.how === "conditional"
  //@ ensures (\result.how === "applied" || \result.how === "conditional") ==> \result.name !== "" && exists(j: nat, j < plainPrefix(text, text.length).length && linkingNameAt(plainPrefix(text, text.length), j) === \result.name)
  //@ ensures \result.how === "applied" <==> (\result.how !== "unread" && \result.name !== "" && appliedFrom(plainPrefix(text, text.length), 0, 0, \result.name))
  const plain = plainAttribute(text);
  const readable = readsAsPath(plain);
  if (plain.indexOf("$") >= 0 || !readable) return { how: "unread", name: "" };
  const name = firstLinkingName(plain);
  if (name === "") return { how: "none", name: "" };
  const applied = isAppliedAttribute(plain, name);
  return { how: applied ? "applied" : "conditional", name };
}

/**
 * Where the head `cfg_attr(not(verus_keep_ghost),` of `text`, read from `i` with spaces between its tokens, ends: just
 * after its `,`, or -1 when `text` doesn't start so. `state` counts the tokens read: `cfg_attr`, `(`, `not`, `(`,
 * `verus_keep_ghost`, `)`, then the `,`.
 */
//@ pure
export function cfgAttrHeadFrom(text: string, i: number, state: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === cfgAttrHeadFrom(text, i, state)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return 0 - 1;
  if (isSpaceChar(text.slice(i, i + 1))) return cfgAttrHeadFrom(text, i + 1, state);
  if (state === 0 && text.slice(i, i + 8) === "cfg_attr") return cfgAttrHeadFrom(text, i + 8, 1);
  if ((state === 1 || state === 3) && text.slice(i, i + 1) === "(") return cfgAttrHeadFrom(text, i + 1, state + 1);
  if (state === 2 && text.slice(i, i + 3) === "not") return cfgAttrHeadFrom(text, i + 3, 3);
  if (state === 4 && text.slice(i, i + 16) === "verus_keep_ghost") return cfgAttrHeadFrom(text, i + 16, 5);
  if (state === 5 && text.slice(i, i + 1) === ")") return cfgAttrHeadFrom(text, i + 1, 6);
  if (state === 6 && text.slice(i, i + 1) === ",") return i + 1;
  return 0 - 1;
}

/** Where the first `n` characters of `text` end once the spaces at their end are left out. */
//@ pure
export function trailingEnd(text: string, n: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === trailingEnd(text, n)
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  if (isSpaceChar(text.slice(n - 1, n))) return trailingEnd(text, n - 1);
  return n;
}

/** Where the spaces at `i` of `text` end: the first index from `i` that isn't a space, or the end. */
//@ pure
export function leadingEnd(text: string, i: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === leadingEnd(text, i)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return i;
  if (isSpaceChar(text.slice(i, i + 1))) return leadingEnd(text, i + 1);
  return i;
}

/** `text` without the spaces at its start and end, as JavaScript's `trim` leaves it. */
//@ pure
export function trimmed(text: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === trimmed(text)
  return text.slice(leadingEnd(text, 0), trailingEnd(text, text.length));
}

/**
 * Whether the attribute's `text`, as rustc reads it, is `cfg_attr(not(verus_keep_ghost), <payload>)`, one the build alone
 * applies, read as `^\s*cfg_attr\s*\(\s*not\s*\(\s*verus_keep_ghost\s*\)\s*,([^]*)\)\s*$` reads it, and `payload`, the
 * attribute it applies, trimmed: everything between that `,` and the last `)`.
 */
export interface BuildOnly {
  listed: boolean;
  payload: string;
}

/** Whether the attribute's `text` is one the build alone applies, and the attribute it applies. */
//@ pure
export function buildOnlyOf(text: string): BuildOnly {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === buildOnlyOf(text)
  const head = cfgAttrHeadFrom(text, 0, 0);
  const close = trailingEnd(text, text.length);
  if (head < 0 || close - 1 < head || text.slice(close - 1, close) !== ")") return { listed: false, payload: "" };
  return { listed: true, payload: trimmed(text.slice(head, close - 1)) };
}

/**
 * The attribute path that `text` from `i` starts with, as `^((?:::)?[A-Za-z_][A-Za-z0-9_]*(?:\s*::\s*[A-Za-z_][A-Za-z0-9_]*)*)`
 * reads it, with the spaces in it left out, or "" when it starts with none. `acc` is the path read so far; `state` is 0
 * at the start, 1 after a leading `::`, 2 inside an identifier, 3 in the spaces after one, and 4 after a `::` between
 * identifiers and the spaces after it.
 */
//@ pure
export function pathReadFrom(text: string, i: number, state: number, acc: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === pathReadFrom(text, i, state, acc)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return state >= 2 ? acc : "";
  const c = text.slice(i, i + 1);
  if (state === 0 && text.slice(i, i + 2) === "::") return pathReadFrom(text, i + 2, 1, "::");
  if (state <= 1) return isIdentStart(c) ? pathReadFrom(text, i + 1, 2, acc + c) : "";
  if (state === 2 && isWordChar(c)) return pathReadFrom(text, i + 1, 2, acc + c);
  if (state === 4) {
    if (isSpaceChar(c)) return pathReadFrom(text, i + 1, 4, acc);
    return isIdentStart(c) ? pathReadFrom(text, i + 1, 2, acc + "::" + c) : acc;
  }
  if (isSpaceChar(c)) return pathReadFrom(text, i + 1, 3, acc);
  if (text.slice(i, i + 2) === "::") return pathReadFrom(text, i + 2, 4, acc);
  return acc;
}

/** Whether `c` is one of the digits 0 to 9. */
//@ pure
export function isDigit(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isDigit(c)
  return c >= "0" && c <= "9";
}

/**
 * Where the prelude path `path` starts with, `^(?:::)?(?:core|std)::prelude::(?:v1|rust_\d+)::`, ends, read from `i`, or
 * 0 when it starts with none: an attribute written by its prelude path, `::core::prelude::v1::test`, is the same one.
 * `state` is 0 at the start, 1 after a leading `::`, 2 after `core::prelude::` or `std::prelude::` and 3 in an edition's
 * digits.
 */
//@ pure
export function preludeFrom(path: string, i: number, state: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === preludeFrom(path, i, state)
  //@ type i nat
  //@ decreases path.length - i
  if (i >= path.length) return 0;
  if (state === 0 && path.slice(i, i + 2) === "::") return preludeFrom(path, i + 2, 1);
  if (state <= 1 && path.slice(i, i + 15) === "core::prelude::") return preludeFrom(path, i + 15, 2);
  if (state <= 1 && path.slice(i, i + 14) === "std::prelude::") return preludeFrom(path, i + 14, 2);
  if (state === 2 && path.slice(i, i + 4) === "v1::") return i + 4;
  if (state === 2 && path.slice(i, i + 5) === "rust_" && isDigit(path.slice(i + 5, i + 6))) return preludeFrom(path, i + 6, 3);
  if (state === 3 && isDigit(path.slice(i, i + 1))) return preludeFrom(path, i + 1, 3);
  if (state === 3 && path.slice(i, i + 2) === "::") return i + 2;
  return 0;
}

/** The path of the attribute `payload` applies, its spaces and prelude path left out, or "" when it starts with none. */
//@ pure
export function attributePath(payload: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === attributePath(payload)
  const path = pathReadFrom(payload, 0, 0, "");
  return path.slice(preludeFrom(path, 0, 0), path.length);
}

/** Where the head `cfg_attr(not(verus_keep_ghost),` of `text` ends, as cfgAttrHeadFrom reads it from its start, in a loop. */
export function cfgAttrHeadEnd(text: string): number {
  //@ type i nat
  // Note: the reading that runs.
  //@ ensures \result === cfgAttrHeadFrom(text, 0, 0)
  let i = 0;
  let state = 0;
  let done = false;
  let answer = 0 - 1;
  while (i < text.length && !done) {
    //@ invariant !done ==> cfgAttrHeadFrom(text, i, state) === cfgAttrHeadFrom(text, 0, 0)
    //@ invariant done ==> answer === cfgAttrHeadFrom(text, 0, 0)
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (isSpaceChar(c)) {
      i = i + 1;
    } else if (state === 0 && text.slice(i, i + 8) === "cfg_attr") {
      state = 1;
      i = i + 8;
    } else if ((state === 1 || state === 3) && c === "(") {
      state = state + 1;
      i = i + 1;
    } else if (state === 2 && text.slice(i, i + 3) === "not") {
      state = 3;
      i = i + 3;
    } else if (state === 4 && text.slice(i, i + 16) === "verus_keep_ghost") {
      state = 5;
      i = i + 16;
    } else if (state === 5 && c === ")") {
      state = 6;
      i = i + 1;
    } else if (state === 6 && c === ",") {
      answer = i + 1;
      done = true;
      i = text.length;
    } else {
      answer = 0 - 1;
      done = true;
      i = text.length;
    }
  }
  if (!done) answer = 0 - 1;
  return answer;
}

/** Where the first `n` characters of `text` end without the spaces at their end, as trailingEnd reads it, in a loop. */
export function trailingEndOf(text: string, n: number): number {
  //@ type n nat
  //@ type k nat
  // Note: the reading that runs.
  //@ ensures \result === trailingEnd(text, n)
  let k = n;
  let done = false;
  let answer = 0;
  while (k > 0 && !done) {
    //@ invariant !done ==> trailingEnd(text, k) === trailingEnd(text, n)
    //@ invariant done ==> answer === trailingEnd(text, n)
    //@ decreases k
    if (isSpaceChar(text.slice(k - 1, k))) {
      k = k - 1;
    } else {
      answer = k;
      done = true;
      k = 0;
    }
  }
  if (!done) answer = 0;
  return answer;
}

/** Where the spaces at `i` of `text` end, as leadingEnd reads it, in a loop. */
export function leadingEndOf(text: string, i: number): number {
  //@ type i nat
  //@ type k nat
  // Note: the reading that runs.
  //@ ensures \result === leadingEnd(text, i)
  let k = i;
  let done = false;
  let answer = 0;
  while (k < text.length && !done) {
    //@ invariant !done ==> leadingEnd(text, k) === leadingEnd(text, i)
    //@ invariant done ==> answer === leadingEnd(text, i)
    //@ decreases text.length - k
    if (isSpaceChar(text.slice(k, k + 1))) {
      k = k + 1;
    } else {
      answer = k;
      done = true;
      k = text.length;
    }
  }
  if (!done) answer = k;
  return answer;
}

/** `text` without the spaces at its start and end, as trimmed reads it, in loops. */
export function trimText(text: string): string {
  // Note: the reading that runs.
  //@ ensures \result === trimmed(text)
  const from = leadingEndOf(text, 0);
  const to = trailingEndOf(text, text.length);
  return text.slice(from, to);
}

/** Whether the attribute's `text` is one the build alone applies, and the attribute it applies, as buildOnlyOf reads it, in loops. */
export function readBuildOnly(text: string): BuildOnly {
  // Note: the reading that runs.
  //@ ensures \result === buildOnlyOf(text)
  const head = cfgAttrHeadEnd(text);
  if (head < 0) return { listed: false, payload: "" };
  const close = trailingEndOf(text, text.length);
  if (close - 1 < head || text.slice(close - 1, close) !== ")") return { listed: false, payload: "" };
  const payload = trimText(text.slice(head, close - 1));
  return { listed: true, payload };
}

/** The attribute path `text` starts with, as pathReadFrom reads it from its start, in a loop. */
export function readPath(text: string): string {
  //@ type i nat
  // Note: the reading that runs.
  //@ ensures \result === pathReadFrom(text, 0, 0, "")
  let i = 0;
  let state = 0;
  let acc = "";
  let done = false;
  let answer = "";
  while (i < text.length && !done) {
    //@ invariant !done ==> pathReadFrom(text, i, state, acc) === pathReadFrom(text, 0, 0, "")
    //@ invariant done ==> answer === pathReadFrom(text, 0, 0, "")
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (state === 0 && text.slice(i, i + 2) === "::") {
      state = 1;
      acc = "::";
      i = i + 2;
    } else if (state <= 1) {
      if (isIdentStart(c)) {
        state = 2;
        acc = acc + c;
        i = i + 1;
      } else {
        answer = "";
        done = true;
        i = text.length;
      }
    } else if (state === 2 && isWordChar(c)) {
      acc = acc + c;
      i = i + 1;
    } else if (state === 4) {
      if (isSpaceChar(c)) {
        i = i + 1;
      } else if (isIdentStart(c)) {
        state = 2;
        acc = acc + "::" + c;
        i = i + 1;
      } else {
        answer = acc;
        done = true;
        i = text.length;
      }
    } else if (isSpaceChar(c)) {
      state = 3;
      i = i + 1;
    } else if (text.slice(i, i + 2) === "::") {
      state = 4;
      i = i + 2;
    } else {
      answer = acc;
      done = true;
      i = text.length;
    }
  }
  if (!done) answer = state >= 2 ? acc : "";
  return answer;
}

/** Where the prelude path `path` starts with ends, as preludeFrom reads it from its start, in a loop. */
export function preludeEnd(path: string): number {
  //@ type i nat
  // Note: the reading that runs.
  //@ ensures \result === preludeFrom(path, 0, 0)
  let i = 0;
  let state = 0;
  let done = false;
  let answer = 0;
  while (i < path.length && !done) {
    //@ invariant !done ==> preludeFrom(path, i, state) === preludeFrom(path, 0, 0)
    //@ invariant done ==> answer === preludeFrom(path, 0, 0)
    //@ decreases path.length - i
    if (state === 0 && path.slice(i, i + 2) === "::") {
      state = 1;
      i = i + 2;
    } else if (state <= 1 && path.slice(i, i + 15) === "core::prelude::") {
      state = 2;
      i = i + 15;
    } else if (state <= 1 && path.slice(i, i + 14) === "std::prelude::") {
      state = 2;
      i = i + 14;
    } else if (state === 2 && path.slice(i, i + 4) === "v1::") {
      answer = i + 4;
      done = true;
      i = path.length;
    } else if (state === 2 && path.slice(i, i + 5) === "rust_" && isDigit(path.slice(i + 5, i + 6))) {
      state = 3;
      i = i + 6;
    } else if (state === 3 && isDigit(path.slice(i, i + 1))) {
      i = i + 1;
    } else if (state === 3 && path.slice(i, i + 2) === "::") {
      answer = i + 2;
      done = true;
      i = path.length;
    } else {
      answer = 0;
      done = true;
      i = path.length;
    }
  }
  if (!done) answer = 0;
  return answer;
}

/** The path of the attribute `payload` applies, as attributePath reads it, in loops. */
export function attributePathOf(payload: string): string {
  // Note: the reading that runs.
  //@ ensures \result === attributePath(payload)
  const path = readPath(payload);
  const from = preludeEnd(path);
  return path.slice(from, path.length);
}

/**
 * Whether `path` names one of rustc's own attributes that can drop the item or a statement (`cfg`, `test`), give a module
 * another file (`path`), or change what the item links as or how it is laid out.
 */
//@ pure
export function isBuiltinAttribute(path: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isBuiltinAttribute(path)
  return path === "cfg" || path === "cfg_attr" || path === "path" || path === "test" || path === "bench" || path === "ignore" ||
    path === "should_panic" || path === "automatically_derived" || path === "macro_export" || path === "proc_macro" ||
    path === "proc_macro_derive" || path === "proc_macro_attribute" || path === "export_name" || path === "link_section" ||
    path === "no_mangle" || path === "used" || path === "link" || path === "link_name" || path === "link_ordinal" ||
    path === "repr" || path === "target_feature" || path === "global_allocator" || path === "panic_handler" ||
    path === "instruction_set" || path === "naked" || path === "unsafe";
}

/** How deep in brackets `text` is after its first `n` characters: each `(`, `[` or `{` one deeper, each `)`, `]` or `}` one less. */
//@ pure
export function depthAfter(text: string, n: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === depthAfter(text, n)
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  const c = text.slice(n - 1, n);
  if (c === "(" || c === "[" || c === "{") return depthAfter(text, n - 1) + 1;
  if (c === ")" || c === "]" || c === "}") return depthAfter(text, n - 1) - 1;
  return depthAfter(text, n - 1);
}

/** Whether `payload` holds a `,` outside every bracket, so that it names more than one attribute. */
export function hasTopLevelComma(payload: string): boolean {
  //@ type i nat
  //@ ensures \result <==> exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0)
  let depth = 0;
  let comma = false;
  let i = 0;
  while (i < payload.length && !comma) {
    //@ invariant i <= payload.length
    //@ invariant depth === depthAfter(payload, i)
    //@ invariant comma <==> exists(j: nat, j < i && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0)
    //@ decreases payload.length - i
    const c = payload.slice(i, i + 1);
    if (c === "," && depth === 0) comma = true;
    if (c === "(" || c === "[" || c === "{") depth = depth + 1;
    if (c === ")" || c === "]" || c === "}") depth = depth - 1;
    i = i + 1;
  }
  return comma;
}

/** Where the last segment of `text` from `i` starts, `start` so far: just after the last `::`, read from the left as `split` does. */
//@ pure
export function segmentStartFrom(text: string, i: number, start: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === segmentStartFrom(text, i, start)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return start;
  if (text.slice(i, i + 2) === "::") return segmentStartFrom(text, i + 2, i + 2);
  return segmentStartFrom(text, i + 1, start);
}

/**
 * The last segment of a trait or type written in source, as the TRUSTED comment names it: generics left out, the text
 * after its last `::`, and a raw identifier by its plain name; `core::cmp::PartialEq<Q>` is `PartialEq`.
 */
//@ pure
export function lastSegment(text: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === lastSegment(text)
  const angle = text.indexOf("<");
  const generic = angle >= 0 ? text.slice(0, angle) : text;
  const cut = trimmed(generic);
  const last = trimmed(cut.slice(segmentStartFrom(cut, 0, 0), cut.length));
  return last.slice(0, 2) === "r#" ? last.slice(2, last.length) : last;
}

/** The last segments of the comma-separated entries of `text` from `i`, the current one starting at `start`, the empty ones left out. */
//@ pure
export function entryNamesFrom(text: string, i: number, start: number): string[] {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === entryNamesFrom(text, i, start)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) {
    const lastName = lastSegment(text.slice(start, text.length));
    return lastName === "" ? [] : [lastName];
  }
  if (text.slice(i, i + 1) !== ",") return entryNamesFrom(text, i + 1, start);
  const name = lastSegment(text.slice(start, i));
  const rest = entryNamesFrom(text, i + 1, i + 1);
  return name === "" ? rest : [name].concat(rest);
}

/**
 * The names the TRUSTED comment of an item the build alone applies `payload` to must mention: for a `derive`, each trait
 * it derives (`derive(Deserialize)` is `Deserialize`), and otherwise the last segment of the attribute's `path`.
 */
//@ pure
export function buildOnlyNames(payload: string, path: string): string[] {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === buildOnlyNames(payload, path)
  const paren = payload.indexOf("(");
  if (path === "derive" && paren >= 0 && paren < payload.length - 1 && payload.slice(payload.length - 1, payload.length) === ")") {
    const derived = entryNamesFrom(payload.slice(paren + 1, payload.length - 1), 0, 0);
    if (derived.length > 0) return derived;
  }
  return [path === "" ? "?" : lastSegment(path)];
}

/** Where the last segment of `text` starts, as segmentStartFrom reads it from its start, in a loop. */
export function segmentStart(text: string): number {
  //@ type i nat
  // Note: the reading that runs.
  //@ ensures \result === segmentStartFrom(text, 0, 0)
  let i = 0;
  let start = 0;
  while (i < text.length) {
    //@ invariant segmentStartFrom(text, i, start) === segmentStartFrom(text, 0, 0)
    //@ decreases text.length - i
    if (text.slice(i, i + 2) === "::") {
      start = i + 2;
      i = i + 2;
    } else {
      i = i + 1;
    }
  }
  return start;
}

/** The last segment of a trait or type written in source, as lastSegment reads it, in loops. */
export function lastSegmentOf(text: string): string {
  // Note: the reading that runs.
  //@ ensures \result === lastSegment(text)
  const angle = text.indexOf("<");
  const generic = angle >= 0 ? text.slice(0, angle) : text;
  const cut = trimText(generic);
  const from = segmentStart(cut);
  const last = trimText(cut.slice(from, cut.length));
  return last.slice(0, 2) === "r#" ? last.slice(2, last.length) : last;
}

/** The last segments of the comma-separated entries of `text`, the empty ones left out, as entryNamesFrom reads them, in a loop. */
export function entryNames(text: string): string[] {
  //@ type i nat
  // Note: the reading that runs.
  //@ ensures \result === entryNamesFrom(text, 0, 0)
  const names: string[] = [];
  let start = 0;
  let i = 0;
  while (i < text.length) {
    //@ invariant names.concat(entryNamesFrom(text, i, start)) === entryNamesFrom(text, 0, 0)
    //@ decreases text.length - i
    if (text.slice(i, i + 1) === ",") {
      const name = lastSegmentOf(text.slice(start, i));
      if (name !== "") names.push(name);
      start = i + 1;
    }
    i = i + 1;
  }
  const lastName = lastSegmentOf(text.slice(start, text.length));
  if (lastName !== "") names.push(lastName);
  return names;
}

/** The names the TRUSTED comment of a build-only attribute must mention, as buildOnlyNames reads them, in loops. */
export function namesOf(payload: string, path: string): string[] {
  // Note: the reading that runs.
  //@ ensures \result === buildOnlyNames(payload, path)
  const paren = payload.indexOf("(");
  if (path === "derive" && paren >= 0 && paren < payload.length - 1 && payload.slice(payload.length - 1, payload.length) === ")") {
    const derived = entryNames(payload.slice(paren + 1, payload.length - 1));
    if (derived.length > 0) return derived;
  }
  if (path === "") return ["?"];
  const last = lastSegmentOf(path);
  return [last];
}

/**
 * Why the attribute `payload`, which the build alone applies to what follows it, can't be taken on trust, or "" when it
 * can: "several" when it names more than one attribute or none, "builtin" when it is one of rustc's own, and
 * "statement" when it isn't on an item, so it could change a statement or an expression.
 */
export function buildOnlyRefusal(payload: string, path: string, onItem: boolean): string {
  // A build-only attribute that is rustc's own, names several attributes or none, or isn't on an item is refused
  //@ ensures \result === "" <==> (!exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) && payload !== "" && path !== "" && !isBuiltinAttribute(path) && onItem)
  // Note: which refusal it is.
  //@ ensures \result === "several" <==> (exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) || payload === "" || path === "")
  //@ ensures \result === "builtin" <==> (!exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) && payload !== "" && path !== "" && isBuiltinAttribute(path))
  //@ ensures \result === "statement" <==> (!exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) && payload !== "" && path !== "" && !isBuiltinAttribute(path) && !onItem)
  if (hasTopLevelComma(payload) || payload === "" || path === "") return "several";
  if (isBuiltinAttribute(path)) return "builtin";
  if (!onItem) return "statement";
  return "";
}

/** Whether `name` stands in `text` as a whole word, as `(?<![A-Za-z0-9_])<name>(?![A-Za-z0-9_])` finds it. */
export function mentions(text: string, name: string): boolean {
  //@ type i nat
  //@ ensures \result <==> exists(j: nat, j <= text.length && wordAt(text, j, name))
  let found = false;
  let i = 0;
  while (i <= text.length && !found) {
    //@ invariant i <= text.length + 1
    //@ invariant found <==> exists(j: nat, j < i && wordAt(text, j, name))
    //@ decreases text.length + 1 - i
    if (wordAt(text, i, name)) found = true;
    i = i + 1;
  }
  return found;
}

/** Whether `comment` mentions each of `names` as a whole word. */
export function mentionsAll(comment: string, names: string[]): boolean {
  //@ type k nat
  //@ ensures \result <==> forall(j: nat, j < names.length ==> exists(i: nat, i <= comment.length && wordAt(comment, i, names[j])))
  let all = true;
  let k = 0;
  while (k < names.length && all) {
    //@ invariant k <= names.length
    //@ invariant all <==> forall(j: nat, j < k ==> exists(i: nat, i <= comment.length && wordAt(comment, i, names[j])))
    //@ decreases names.length - k
    if (!mentions(comment, names[k]!)) all = false;
    k = k + 1;
  }
  return all;
}

/**
 * Whether an attribute the build alone applies is taken on trust: it isn't refused (`refusal` is ""), and one of the
 * TRUSTED `comments` on its item mentions each of the `names` it must.
 */
export function takenOnTrust(refusal: string, comments: string[], names: string[]): boolean {
  //@ type k nat
  // A build-only attribute is taken on trust only when it isn't refused and one TRUSTED comment on its item names it
  //@ ensures \result <==> (refusal === "" && exists(c: nat, c < comments.length && forall(j: nat, j < names.length ==> exists(i: nat, i <= comments[c].length && wordAt(comments[c], i, names[j])))))
  if (refusal !== "") return false;
  let any = false;
  let k = 0;
  while (k < comments.length && !any) {
    //@ invariant k <= comments.length
    //@ invariant any <==> exists(c: nat, c < k && forall(j: nat, j < names.length ==> exists(i: nat, i <= comments[c].length && wordAt(comments[c], i, names[j]))))
    //@ decreases comments.length - k
    if (mentionsAll(comments[k]!, names)) any = true;
    k = k + 1;
  }
  return any;
}

// pdd_spot: rustc reads a raw identifier by its plain name.
//@ ensures \result === "cfg(a)"
export function spotRawIdentifierPlain(): string {
  return plainAttribute("r#cfg(a)");
}

// pdd_spot: an r# after a word character is no raw identifier's.
//@ ensures \result === "br#x"
export function spotRawAfterWordKept(): string {
  return plainAttribute("br#x");
}

// pdd_spot: a linking attribute written raw is the linking attribute itself.
//@ ensures \result === "applied"
export function spotRawUsedApplied(): string {
  const found = linkingOf("r#used");
  return found.how;
}

// pdd_spot: a linking attribute inside unsafe(…) is the linking attribute itself.
//@ ensures \result === "applied"
export function spotUnsafeUsedApplied(): string {
  const found = linkingOf("unsafe(used)");
  return found.how;
}

// pdd_spot: a linking attribute through cfg_attr is listed, though the build may not apply it.
//@ ensures \result === "conditional"
export function spotCfgAttrUsedConditional(): string {
  const found = linkingOf("cfg_attr(a,used)");
  return found.how;
}

// pdd_spot: an attribute a macro's variable stands for can't be read, so it is listed.
//@ ensures \result === "unread"
export function spotMacroVariableUnread(): string {
  const found = linkingOf("$a");
  return found.how;
}

// pdd_spot: a longer name that holds a linking attribute's is none.
//@ ensures \result === "none"
export function spotUnusedNone(): string {
  const found = linkingOf("unused");
  return found.how;
}

// pdd_spot: the build-only head is read with spaces between its tokens, and the payload trimmed.
//@ ensures \result === "x"
export function spotBuildOnlyPayload(): string {
  const found = readBuildOnly("cfg_attr( not(verus_keep_ghost) , x )");
  return found.payload;
}

// pdd_spot: a path written by its prelude path is the attribute itself.
//@ ensures \result === "test"
export function spotPreludePath(): string {
  return attributePathOf("::std::prelude::v1::test");
}

// pdd_spot: rustc's own path attribute is refused as built in.
//@ ensures \result === "builtin"
export function spotPathRefused(): string {
  return buildOnlyRefusal("path = x", "path", true);
}

// pdd_spot: an attribute that names two attributes is refused.
//@ ensures \result === "several"
export function spotTwoAttributesRefused(): string {
  return buildOnlyRefusal("a, b", "a", true);
}

// pdd_spot: a comma inside brackets names one attribute only, and a framework's macro on an item may be trusted.
//@ ensures \result === ""
export function spotBracketedCommaKept(): string {
  return buildOnlyRefusal("x(a, b)", "x", true);
}

// pdd_spot: a derive names each trait it derives by its last segment, generics left out.
//@ ensures \result.length === 2 && \result[0] === "B" && \result[1] === "C"
export function spotDeriveNames(): string[] {
  return namesOf("derive(a::B, C<T>)", "derive");
}

// pdd_spot: a TRUSTED comment that names the attribute takes it on trust.
//@ ensures \result === true
export function spotNamedTaken(): boolean {
  return takenOnTrust("", ["// TRUSTED: x"], ["x"]);
}

// pdd_spot: a TRUSTED comment that doesn't name the attribute takes nothing on trust.
//@ ensures \result === false
export function spotUnnamedNotTaken(): boolean {
  return takenOnTrust("", ["// TRUSTED: r"], ["path"]);
}

// pdd_spot: a refused attribute is never taken on trust, whatever its comment says.
//@ ensures \result === false
export function spotRefusedNotTaken(): boolean {
  return takenOnTrust("builtin", ["// TRUSTED: path"], ["path"]);
}

// pdd_spot: comments that each name some of the attribute's names, none of them all, take nothing on trust.
//@ ensures \result === false
export function spotSplitNamesNotTaken(): boolean {
  return takenOnTrust("", ["// TRUSTED: B", "// TRUSTED: C"], ["B", "C"]);
}

// pdd_spot: each of rustc's own attributes that can drop an item, give a module another file, or change what it links as is built in.
//@ ensures \result === true
export function spotEveryBuiltin(): boolean {
  return isBuiltinAttribute("cfg") &&
    isBuiltinAttribute("cfg_attr") &&
    isBuiltinAttribute("path") &&
    isBuiltinAttribute("test") &&
    isBuiltinAttribute("bench") &&
    isBuiltinAttribute("ignore") &&
    isBuiltinAttribute("should_panic") &&
    isBuiltinAttribute("automatically_derived") &&
    isBuiltinAttribute("macro_export") &&
    isBuiltinAttribute("proc_macro") &&
    isBuiltinAttribute("proc_macro_derive") &&
    isBuiltinAttribute("proc_macro_attribute") &&
    isBuiltinAttribute("export_name") &&
    isBuiltinAttribute("link_section") &&
    isBuiltinAttribute("no_mangle") &&
    isBuiltinAttribute("used") &&
    isBuiltinAttribute("link") &&
    isBuiltinAttribute("link_name") &&
    isBuiltinAttribute("link_ordinal") &&
    isBuiltinAttribute("repr") &&
    isBuiltinAttribute("target_feature") &&
    isBuiltinAttribute("global_allocator") &&
    isBuiltinAttribute("panic_handler") &&
    isBuiltinAttribute("instruction_set") &&
    isBuiltinAttribute("naked") &&
    isBuiltinAttribute("unsafe");
}

// pdd_spot: each linking attribute's name, standing alone, reads as that linking attribute.
//@ ensures \result === true
export function spotEveryLinkingName(): boolean {
  return linkingNameAt("no_mangle", 0) === "no_mangle" &&
    linkingNameAt("export_name", 0) === "export_name" &&
    linkingNameAt("link_section", 0) === "link_section" &&
    linkingNameAt("global_allocator", 0) === "global_allocator" &&
    linkingNameAt("panic_handler", 0) === "panic_handler" &&
    linkingNameAt("used", 0) === "used";
}

// pdd_spot: the character classes' edges: a to z, A to Z and _ start an identifier, 0 to 9 are digits and word characters but start none, and JavaScript's whitespace, U+1680 to U+FEFF included, is space.
//@ ensures \result === true
export function spotCharacterClasses(): boolean {
  return isIdentStart("a") && isIdentStart("z") && isIdentStart("A") && isIdentStart("Z") && isIdentStart("_") &&
    !isIdentStart("0") && !isIdentStart("9") && !isIdentStart("$") && !isIdentStart("{") &&
    isWordChar("0") && isWordChar("9") && isWordChar("z") && !isWordChar("$") && !isWordChar(":") &&
    isDigit("0") && isDigit("9") && !isDigit("a") && !isDigit("/") &&
    isSpaceChar(" ") && isSpaceChar("\u1680") && isSpaceChar("\u2000") && isSpaceChar("\u200a") && isSpaceChar("\u2028") &&
    isSpaceChar("\u3000") && isSpaceChar("\ufeff") && !isSpaceChar("\u200b") && !isSpaceChar("a");
}

// pdd_spot: a raw identifier after a bracket is read by its plain name too.
//@ ensures \result === "x(cfg)"
export function spotRawAfterBracket(): string {
  return plainAttribute("x(r#cfg)");
}
