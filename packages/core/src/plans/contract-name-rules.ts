/**
 * What the plan check decides about the contracts a plan shows, kept apart from ast_grep, the files and JSON parsing so
 * that it is proved: which comment is a LemmaScript clause, which text a PAL clause macro takes, which strings a
 * pal-csharp attribute holds, which call reaches a spec function the plan defines, and which names the Glossary leaves
 * unexplained. Each restates the regular expression the check used, as JavaScript reads one without the `u` flag: `\s`
 * is JavaScript's whitespace, the same characters `trim` drops, and `\w` and `\b` know only ASCII letters, digits and
 * `_`.
 *
 * The functions marked `//@ pure` that recurse over a text or a list are the specification, so they run only in this
 * file's proofs and tests; the loops the caller calls compute the same. JavaScript counts a text in UTF-16 code units and
 * the proof counts it in code points. runEnd, spacesStart, verbatimClose and plainClose, and the specification functions
 * they compute with closingFrom, answer with a position in a text, so the two name the same place in it, at numbers that
 * differ by one for each character outside the Basic Multilingual Plane before it. The functions the caller decides with
 * answer with texts, truth values or positions in a list, and for well-formed text answer the same either way, since
 * each cuts a text only beside an ASCII or whitespace character, and its character tests compare with those.
 */

/** Whether `c` is one character JavaScript's `\s` matches, the same characters `trim` drops. */
//@ pure
export function isSpace(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isSpace(c)
  return c.length === 1 && "\t\n\u000b\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
}

/** Whether `c` is one character of a word as `\w` and `\b` read it: an ASCII letter, a digit or `_`. */
//@ pure
export function isWordChar(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isWordChar(c)
  return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}

/** Whether `c` is one character that can start a name: an ASCII letter or `_`. */
//@ pure
export function isNameStart(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isNameStart(c)
  return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_".indexOf(c) >= 0;
}

/** Whether `c` is one ASCII capital letter. */
//@ pure
export function isCapital(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isCapital(c)
  return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZ".indexOf(c) >= 0;
}

/** Whether `c` is one character JavaScript's `.` doesn't match: a line feed, a carriage return, U+2028 or U+2029. */
//@ pure
export function isLineEnd(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isLineEnd(c)
  return c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029";
}

/** Whether `c` is one character of kind `k`: 0 is whitespace, 1 is any other character, 2 is a word character. */
//@ pure
export function ofKind(c: string, k: number): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === ofKind(c, k)
  if (k === 0) return isSpace(c);
  if (k === 1) return c.length === 1 && !isSpace(c);
  return isWordChar(c);
}

/** The first position from `j` whose character isn't of kind `k`, or the text's end. */
//@ pure
export function runEndFrom(s: string, j: number, k: number): number {
  //@ type j nat
  //@ type \result nat
  //@ decreases s.length - j
  if (j < s.length && ofKind(s.slice(j, j + 1), k)) return runEndFrom(s, j + 1, k);
  return j;
}

/** Where the run of characters of kind `k` from `j` ends. A loop, so a long run needs no stack. */
export function runEnd(s: string, j: number, k: number): number {
  //@ type j nat
  //@ type \result nat
  // Note: the rule itself, which the proofs of the functions that call it apply.
  //@ ensures \result === runEndFrom(s, j, k)
  //@ type i nat
  //@ type stop nat
  let i = j;
  let stop = s.length;
  while (i < stop) {
    //@ invariant runEndFrom(s, i, k) === runEndFrom(s, j, k)
    //@ invariant stop === s.length || (stop === i && !ofKind(s.slice(i, i + 1), k))
    //@ decreases stop - i
    if (ofKind(s.slice(i, i + 1), k)) i = i + 1;
    else stop = i;
  }
  return i;
}

/** The position before `e` that the whitespace just before `e` starts at, or `e` when no whitespace is just before it. */
//@ pure
export function spacesStartFrom(s: string, e: number): number {
  //@ type e nat
  //@ type \result nat
  //@ decreases e
  if (e > 0 && isSpace(s.slice(e - 1, e))) return spacesStartFrom(s, e - 1);
  return e;
}

/** Where the whitespace just before `e` starts. A loop, so a long run needs no stack. */
export function spacesStart(s: string, e: number): number {
  //@ type e nat
  //@ type \result nat
  // Note: the rule itself, which the proofs of the functions that call it apply.
  //@ ensures \result === spacesStartFrom(s, e)
  //@ type i nat
  //@ type stop nat
  let i = e;
  let stop = 0;
  while (i > stop) {
    //@ invariant spacesStartFrom(s, i) === spacesStartFrom(s, e)
    //@ invariant stop === 0 || (stop === i && !isSpace(s.slice(i - 1, i)))
    //@ decreases i - stop
    if (isSpace(s.slice(i - 1, i))) i = i - 1;
    else stop = i;
  }
  return i;
}

/** `s` without the whitespace at its start and its end, as `trim` gives it. */
//@ pure
export function trimmedOf(s: string): string {
  return s.slice(runEndFrom(s, 0, 0), spacesStartFrom(s, s.length));
}

/** `s` without the whitespace at its start and its end, as `trim` gives it. */
export function trimmed(s: string): string {
  // Note: the rule itself, which the proofs of the functions that call it apply.
  //@ ensures \result === trimmedOf(s)
  return s.slice(runEnd(s, 0, 0), spacesStart(s, s.length));
}

/** What a comment holds as LemmaScript reads one: whether it is a clause, and the clause's expression when it is. */
export type ClauseRead = { read: boolean; clause: string };

/** The text of a trimmed comment after `marker`, lsc's prefix. */
//@ pure
export function afterMarker(comment: string, marker: string): string {
  return trimmedOf(comment).slice(marker.length, trimmedOf(comment).length);
}

/** The first word of `content`: its text up to the first whitespace character, or all of it. */
//@ pure
export function firstWord(content: string): string {
  return content.slice(0, runEndFrom(content, 0, 1));
}

/**
 * Whether lsc reads `comment` as a clause, and the clause's expression: without the whitespace around it, the comment
 * starts with `marker`, then one of `keywords` up to the first whitespace character, and the clause is the text after
 * that keyword.
 */
export function lemmaScriptClause(comment: string, marker: string, keywords: string[]): ClauseRead {
  // The LemmaScript reader takes a comment as a clause exactly when, trimmed, it starts with lsc's prefix and then one of lsc's expression keywords as its first word, and the clause is the rest
  //@ ensures \result.read <==> (trimmedOf(comment).slice(0, marker.length) === marker && keywords.includes(firstWord(afterMarker(comment, marker))))
  //@ ensures \result.read ==> \result.clause === afterMarker(comment, marker).slice(firstWord(afterMarker(comment, marker)).length, afterMarker(comment, marker).length)
  //@ ensures !\result.read ==> \result.clause === ""
  const text = trimmed(comment);
  if (text.slice(0, marker.length) !== marker) return { read: false, clause: "" };
  const content = text.slice(marker.length, text.length);
  const keyword = content.slice(0, runEnd(content, 0, 1));
  if (!keywords.includes(keyword)) return { read: false, clause: "" };
  return { read: true, clause: content.slice(keyword.length, content.length) };
}

/**
 * Where the text inside a parenthesis that is `depth` deep at position `j` ends: at the `)` that closes it, or at the
 * text's end when none does.
 */
//@ pure
export function closingFrom(text: string, j: number, depth: number): number {
  //@ type j nat
  //@ type depth nat
  //@ type \result nat
  //@ decreases text.length - j
  if (j >= text.length) return j;
  const c = text.slice(j, j + 1);
  if (c === "(") return closingFrom(text, j + 1, depth + 1);
  if (c === ")") return depth <= 1 ? j : closingFrom(text, j + 1, depth - 1);
  return closingFrom(text, j + 1, depth);
}

/**
 * The text inside the parenthesis that opens at `paren`, up to the `)` that closes it, or the rest of the text when none
 * does. A loop, so a long text needs no stack.
 */
export function parenthesized(text: string, paren: number): string {
  //@ type paren nat
  // Note: the rule itself, which palClauses' proof applies.
  //@ ensures \result === text.slice(paren + 1, closingFrom(text, paren + 1, 1))
  //@ type j nat
  //@ type depth nat
  let j = paren + 1;
  let depth = 1;
  while (j < text.length && !(text.slice(j, j + 1) === ")" && depth <= 1)) {
    //@ invariant closingFrom(text, j, depth) === closingFrom(text, paren + 1, 1)
    //@ invariant depth >= 1
    //@ decreases text.length - j
    if (text.slice(j, j + 1) === "(") depth = depth + 1;
    else if (text.slice(j, j + 1) === ")") depth = depth - 1;
    j = j + 1;
  }
  return text.slice(paren + 1, j);
}

/**
 * Whether a call of one of `macros` starts at position `p` of `text`: a name that starts a word there, not after a `.`,
 * is one of `macros`, and has only whitespace between it and a `(`.
 */
//@ pure
export function macroCallAt(text: string, macros: string[], p: number): boolean {
  //@ type p nat
  const e = runEndFrom(text, p, 2);
  const f = runEndFrom(text, e, 0);
  const before = p === 0 ? "" : text.slice(p - 1, p);
  return isNameStart(text.slice(p, p + 1)) && !isWordChar(before) && before !== "." && text.slice(f, f + 1) === "("
    && macros.includes(text.slice(p, e));
}

/** The PAL clauses in `text` from position `p` on, after `found`: the text inside the parentheses of each call of one of `macros`. */
//@ pure
export function palClausesFrom(text: string, macros: string[], p: number, found: string[]): string[] {
  //@ type p nat
  //@ decreases text.length - p
  if (p >= text.length) return found;
  if (!macroCallAt(text, macros, p)) return palClausesFrom(text, macros, p + 1, found);
  const f = runEndFrom(text, runEndFrom(text, p, 2), 0);
  return palClausesFrom(text, macros, p + 1, [...found, text.slice(f + 1, closingFrom(text, f + 1, 1))]);
}

/**
 * The clauses of PAL's C in `text`, in order: the text inside the parentheses of each call of one of `macros`, PAL's
 * clause macros, as `/\b([A-Za-z_]\w*)\s*\(/g` finds a call, when no `.` is just before it. A loop, so a long text needs
 * no stack.
 */
export function palClauses(text: string, macros: string[]): string[] {
  // The PAL reader takes, in order, the text inside the parentheses of each clause macro named as a whole word, not after a dot, with only whitespace before its opening parenthesis
  //@ ensures \result === palClausesFrom(text, macros, 0, [])
  //@ type p nat
  const found: string[] = [];
  let p = 0;
  while (p < text.length) {
    //@ invariant palClausesFrom(text, macros, p, found) === palClausesFrom(text, macros, 0, [])
    //@ decreases text.length - p
    const before = p === 0 ? "" : text.slice(p - 1, p);
    if (isNameStart(text.slice(p, p + 1)) && !isWordChar(before) && before !== ".") {
      const e = runEnd(text, p, 2);
      const f = runEnd(text, e, 0);
      if (text.slice(f, f + 1) === "(" && macros.includes(text.slice(p, e))) found.push(parenthesized(text, f));
    }
    p = p + 1;
  }
  return found;
}

/**
 * Where a verbatim string's text that reaches position `q` ends, as `@"((?:[^"]|"")*)"` reads one: at the first quote
 * that no second quote follows, or else at the last pair of quotes seen, `pair`, which is the text's length when there
 * was none.
 */
//@ pure
export function verbatimCloseFrom(s: string, q: number, pair: number): number {
  //@ type q nat
  //@ type pair nat
  //@ type \result nat
  //@ decreases s.length - q
  if (q >= s.length) return pair;
  if (s.slice(q, q + 1) !== "\"") return verbatimCloseFrom(s, q + 1, pair);
  if (s.slice(q + 1, q + 2) === "\"") return verbatimCloseFrom(s, q + 2, q);
  return q;
}

/** Where a verbatim string's text from position `q` ends, or the text's length when it never does. A loop, so a long text needs no stack. */
export function verbatimClose(s: string, q: number): number {
  //@ type q nat
  //@ type \result nat
  // Note: the rule itself, which csharpStrings' proof applies.
  //@ ensures \result === verbatimCloseFrom(s, q, s.length)
  //@ type i nat
  //@ type pair nat
  let i = q;
  let pair = s.length;
  while (i < s.length && !(s.slice(i, i + 1) === "\"" && s.slice(i + 1, i + 2) !== "\"")) {
    //@ invariant verbatimCloseFrom(s, i, pair) === verbatimCloseFrom(s, q, s.length)
    //@ decreases s.length - i
    if (s.slice(i, i + 1) === "\"") {
      pair = i;
      i = i + 2;
    } else i = i + 1;
  }
  return i < s.length ? i : pair;
}

/**
 * Where a string's text from position `q` ends, as `"((?:[^"\\]|\\.)*)"` reads one: at the first quote no backslash
 * escapes, or the text's length when a backslash ends the text or comes before a line end first, or no quote comes.
 */
//@ pure
export function plainCloseFrom(s: string, q: number): number {
  //@ type q nat
  //@ type \result nat
  //@ decreases s.length - q
  if (q >= s.length) return s.length;
  const c = s.slice(q, q + 1);
  if (c === "\"") return q;
  if (c !== "\\") return plainCloseFrom(s, q + 1);
  if (q + 1 < s.length && !isLineEnd(s.slice(q + 1, q + 2))) return plainCloseFrom(s, q + 2);
  return s.length;
}

/** Where a string's text from position `q` ends, or the text's length when it never does. A loop, so a long text needs no stack. */
export function plainClose(s: string, q: number): number {
  //@ type q nat
  //@ type \result nat
  // Note: the rule itself, which csharpStrings' proof applies.
  //@ ensures \result === plainCloseFrom(s, q)
  //@ type i nat
  let i = q;
  while (i < s.length && s.slice(i, i + 1) !== "\"") {
    //@ invariant plainCloseFrom(s, i) === plainCloseFrom(s, q)
    //@ decreases s.length - i
    if (s.slice(i, i + 1) !== "\\") i = i + 1;
    else if (i + 1 < s.length && !isLineEnd(s.slice(i + 1, i + 2))) i = i + 2;
    else i = s.length;
  }
  return i < s.length ? i : s.length;
}

/** A string literal of C# as the clause reader finds one: verbatim (`@"…"`) or not, and its text between the quotes as written. */
export type CsharpString = { verbatim: boolean; raw: string };

/**
 * The string literals in `s` from position `p` on, after `found`, as `/@"((?:[^"]|"")*)"|"((?:[^"\\]|\\.)*)"/g` finds
 * them: a verbatim string tried first at each position, then any other.
 */
//@ pure
export function csharpStringsFrom(s: string, p: number, found: CsharpString[]): CsharpString[] {
  //@ type p nat
  //@ decreases s.length - p
  if (p >= s.length) return found;
  // Note: a literal found at p ends after p; saying so lets the proof see the scan moves on.
  if (s.slice(p, p + 2) === "@\"" && p < verbatimCloseFrom(s, p + 2, s.length) && verbatimCloseFrom(s, p + 2, s.length) < s.length) {
    const x = verbatimCloseFrom(s, p + 2, s.length);
    return csharpStringsFrom(s, x + 1, [...found, { verbatim: true, raw: s.slice(p + 2, x) }]);
  }
  if (s.slice(p, p + 1) === "\"" && p < plainCloseFrom(s, p + 1) && plainCloseFrom(s, p + 1) < s.length) {
    const y = plainCloseFrom(s, p + 1);
    return csharpStringsFrom(s, y + 1, [...found, { verbatim: false, raw: s.slice(p + 1, y) }]);
  }
  return csharpStringsFrom(s, p + 1, found);
}

/** The string literals in a C# argument list, in order, verbatim or not, each with its text as written. A loop, so a long text needs no stack. */
export function csharpStrings(s: string): CsharpString[] {
  // The C# reader takes, in order, each string literal of an attribute's arguments, verbatim or not, from its opening quote to the quote that closes it
  //@ ensures \result === csharpStringsFrom(s, 0, [])
  //@ type p nat
  const found: CsharpString[] = [];
  let p = 0;
  while (p < s.length) {
    //@ invariant csharpStringsFrom(s, p, found) === csharpStringsFrom(s, 0, [])
    //@ decreases s.length - p
    const x = s.slice(p, p + 2) === "@\"" ? verbatimClose(s, p + 2) : s.length;
    if (p < x && x < s.length) {
      found.push({ verbatim: true, raw: s.slice(p + 2, x) });
      p = x + 1;
    } else {
      const y = s.slice(p, p + 1) === "\"" ? plainClose(s, p + 1) : s.length;
      if (p < y && y < s.length) {
        found.push({ verbatim: false, raw: s.slice(p + 1, y) });
        p = y + 1;
      } else p = p + 1;
    }
  }
  return found;
}

/** `raw` from position `i` on, after `out`, with each pair of quotes, taken from the left, as one quote. */
//@ pure
export function unpairedFrom(raw: string, i: number, out: string): string {
  //@ type i nat
  //@ decreases raw.length - i
  if (i >= raw.length) return out;
  if (raw.slice(i, i + 2) === "\"\"") return unpairedFrom(raw, i + 2, out + "\"");
  return unpairedFrom(raw, i + 1, out + raw.slice(i, i + 1));
}

/** The text a verbatim string's `raw` text stands for: each pair of quotes, taken from the left, as one quote. A loop, so a long text needs no stack. */
export function verbatimText(raw: string): string {
  // The C# reader reads a verbatim string's text with each pair of quotes, taken from the left, as one quote
  //@ ensures \result === unpairedFrom(raw, 0, "")
  //@ type i nat
  let out = "";
  let i = 0;
  while (i < raw.length) {
    //@ invariant unpairedFrom(raw, i, out) === unpairedFrom(raw, 0, "")
    //@ decreases raw.length - i
    if (raw.slice(i, i + 2) === "\"\"") {
      out = out + "\"";
      i = i + 2;
    } else {
      out = out + raw.slice(i, i + 1);
      i = i + 1;
    }
  }
  return out;
}

/** An attribute's name as written, without the whitespace around it, then without `ns` and a dot before it, then without `Attribute` at its end. */
//@ pure
export function attributeNameOf(written: string, ns: string): string {
  const name = trimmedOf(written);
  const bare = name.slice(0, ns.length + 1) === ns + "." ? name.slice(ns.length + 1, name.length) : name;
  return bare.length >= 9 && bare.slice(bare.length - 9, bare.length) === "Attribute" ? bare.slice(0, bare.length - 9) : bare;
}

/** An attribute's name as written, without the whitespace around it, `ns` and a dot before it, or `Attribute` at its end: `Requires`. */
export function attributeName(written: string, ns: string): string {
  // Note: the rule itself, which takesClauses' proof applies.
  //@ ensures \result === attributeNameOf(written, ns)
  const name = trimmed(written);
  const bare = name.slice(0, ns.length + 1) === ns + "." ? name.slice(ns.length + 1, name.length) : name;
  return bare.length >= 9 && bare.slice(bare.length - 9, bare.length) === "Attribute" ? bare.slice(0, bare.length - 9) : bare;
}

/**
 * Whether an attribute written `written` holds clauses: its name, without the whitespace around it, then without
 * `ns`, pal-csharp's namespace, and a dot before it, then without `Attribute` at its end, is one of `attributes`, the
 * attributes pal-csharp defines with a string parameter.
 */
export function takesClauses(written: string, ns: string, attributes: string[]): boolean {
  // The C# reader takes an attribute's strings as clauses exactly when its name, trimmed, without the namespace pal-csharp declares and without the suffix Attribute, is one pal-csharp gives a string
  //@ ensures \result <==> attributes.includes(attributeNameOf(written, ns))
  return attributes.includes(attributeName(written, ns));
}

/** Whether `receiver`, without the whitespace around it, is a type's name: a capital letter, then only word characters. */
//@ pure
export function isTypeNameOf(receiver: string): boolean {
  const name = trimmedOf(receiver);
  return name.length >= 1 && isCapital(name.slice(0, 1)) && runEndFrom(name, 1, 2) === name.length;
}

/** Whether `receiver`, without the whitespace around it, is a type's name: a capital letter, then only word characters. */
export function isTypeName(receiver: string): boolean {
  // Note: the rule itself, which callReaches' proof applies.
  //@ ensures \result === isTypeNameOf(receiver)
  const name = trimmed(receiver);
  if (name.length < 1) return false;
  if (!isCapital(name.slice(0, 1))) return false;
  return runEnd(name, 1, 2) === name.length;
}

/**
 * Whether a call reaches a spec function the plan defines, by their shapes, in the grammar whose files end in
 * `extension`: in Verus's (`rs`), a method call reaches only a method and a free call only a free function; in C#'s
 * (`cs`), a call with no receiver reaches either, and a call through `receiver`, a type's name as in `Specs.IsSorted(…)`
 * or not, reaches only a static method or only a method; in any other, a free call reaches only a free function.
 */
export function callReaches(extension: string, hasReceiver: boolean, receiver: string, isMethod: boolean): boolean {
  // The plan check counts a call as one of a spec function the plan defines only in the call's shape: a method call a method, a free call a free function, and in C# a call through a type a static one
  //@ ensures (extension === "rs" || extension === "go") ==> (\result <==> hasReceiver === isMethod)
  //@ ensures extension === "cs" ==> (\result <==> (!hasReceiver || isTypeNameOf(receiver) !== isMethod))
  //@ ensures (extension !== "rs" && extension !== "go" && extension !== "cs") ==> (\result <==> (!hasReceiver && !isMethod))
  if (extension === "rs" || extension === "go") return hasReceiver === isMethod;
  if (extension !== "cs") return !hasReceiver && !isMethod;
  if (!hasReceiver) return true;
  return isTypeName(receiver) !== isMethod;
}

/**
 * The bold texts in `text` from position `i` on, after `found`, as the regular expression `\*\*([^*]+)\*\*` with the `g`
 * flag finds them: `inside` when a `**` and a character other than `*` have begun one at `start`.
 */
//@ pure
export function boldFrom(text: string, i: number, inside: boolean, start: number, found: string[]): string[] {
  //@ type i nat
  //@ type start nat
  //@ decreases text.length - i
  if (i >= text.length) return found;
  const star = text.slice(i, i + 1) === "*";
  if (inside && star && text.slice(i + 1, i + 2) === "*") return boldFrom(text, i + 2, false, start, [...found, text.slice(start, i)]);
  if (inside && star) return boldFrom(text, i + 1, false, start, found);
  if (inside) return boldFrom(text, i + 1, true, start, found);
  if (text.slice(i, i + 2) === "**" && text.slice(i + 2, i + 3) !== "*") return boldFrom(text, i + 2, true, i + 2, found);
  return boldFrom(text, i + 1, false, start, found);
}

/** The bold texts in `text`, in order: each text between `**` and `**` that holds no `*`. A loop, so a long text needs no stack. */
export function boldTexts(text: string): string[] {
  // The plan check takes as the Glossary's terms, in order, each text it sets in bold between two asterisks and two asterisks with no asterisk inside
  //@ ensures \result === boldFrom(text, 0, false, 0, [])
  //@ type i nat
  //@ type start nat
  const found: string[] = [];
  let i = 0;
  let inside = false;
  let start = 0;
  while (i < text.length) {
    //@ invariant boldFrom(text, i, inside, start, found) === boldFrom(text, 0, false, 0, [])
    //@ decreases text.length - i
    const star = text.slice(i, i + 1) === "*";
    if (inside && star && text.slice(i + 1, i + 2) === "*") {
      found.push(text.slice(start, i));
      inside = false;
      i = i + 2;
    } else if (inside && star) {
      inside = false;
      i = i + 1;
    } else if (inside) i = i + 1;
    else if (text.slice(i, i + 2) === "**" && text.slice(i + 2, i + 3) !== "*") {
      inside = true;
      start = i + 2;
      i = i + 2;
    } else i = i + 1;
  }
  return found;
}

/**
 * The code spans in `text` from position `i` on, after `found`, as /`([^`]+)`/g finds them: `inside` when a backtick at
 * `start` has begun one.
 */
//@ pure
export function codeFrom(text: string, i: number, inside: boolean, start: number, found: string[]): string[] {
  //@ type i nat
  //@ type start nat
  //@ decreases text.length - i
  if (i >= text.length) return found;
  const tick = text.slice(i, i + 1) === "`";
  if (inside && tick && i > start + 1) return codeFrom(text, i + 1, false, start, [...found, text.slice(start + 1, i)]);
  if (tick) return codeFrom(text, i + 1, true, i, found);
  return codeFrom(text, i + 1, inside, start, found);
}

/** The code spans in `text`, in order: each text between backticks that holds at least one character. A loop, so a long text needs no stack. */
export function codeSpans(text: string): string[] {
  // Note: the rule itself, which explained's proof applies.
  //@ ensures \result === codeFrom(text, 0, false, 0, [])
  //@ type i nat
  //@ type start nat
  const found: string[] = [];
  let i = 0;
  let inside = false;
  let start = 0;
  while (i < text.length) {
    //@ invariant codeFrom(text, i, inside, start, found) === codeFrom(text, 0, false, 0, [])
    //@ decreases text.length - i
    const tick = text.slice(i, i + 1) === "`";
    if (inside && tick && i > start + 1) {
      found.push(text.slice(start + 1, i));
      inside = false;
    } else if (tick) {
      inside = true;
      start = i;
    }
    i = i + 1;
  }
  return found;
}

/** Whether `name` is in `span` at a position from `i` on as a whole word: no word character just before it or just after it. */
//@ pure
export function wordFrom(span: string, name: string, i: number): boolean {
  //@ type i nat
  //@ decreases span.length + 1 - i
  if (i > span.length) return false;
  const after = i + name.length;
  if (span.slice(i, after) === name && (i === 0 || !isWordChar(span.slice(i - 1, i))) && !isWordChar(span.slice(after, after + 1))) return true;
  return wordFrom(span, name, i + 1);
}

/** Whether `name` is in `span` as a whole word. A loop, so a long text needs no stack. */
export function hasWord(span: string, name: string): boolean {
  // Note: the rule itself, which showsInCode's proof applies.
  //@ ensures \result === wordFrom(span, name, 0)
  //@ type i nat
  let hit = false;
  let i = 0;
  while (i <= span.length) {
    //@ invariant (hit || wordFrom(span, name, i)) <==> wordFrom(span, name, 0)
    //@ decreases span.length + 1 - i
    const after = i + name.length;
    if (span.slice(i, after) === name && (i === 0 || !isWordChar(span.slice(i - 1, i))) && !isWordChar(span.slice(after, after + 1))) {
      hit = true;
      i = span.length + 1;
    } else i = i + 1;
  }
  return hit;
}

/** Whether one of `spans` from its `k`th on has `name` as a whole word. */
//@ pure
export function anyWordFrom(spans: string[], name: string, k: number): boolean {
  //@ type k nat
  //@ decreases spans.length - k
  if (k >= spans.length) return false;
  return wordFrom(spans[k]!, name, 0) || anyWordFrom(spans, name, k + 1);
}

/** Whether one of `terms` from its `k`th on explains `name`: shows it as a whole word in code, or is `name` itself without the whitespace around it. */
//@ pure
export function explainedFrom(terms: string[], name: string, k: number): boolean {
  //@ type k nat
  //@ decreases terms.length - k
  if (k >= terms.length) return false;
  return anyWordFrom(codeFrom(terms[k]!, 0, false, 0, []), name, 0) || trimmedOf(terms[k]!) === name || explainedFrom(terms, name, k + 1);
}

/** Whether `term` shows `name` as a whole word in one of its code spans. A loop, so a long term needs no stack. */
export function showsInCode(term: string, name: string): boolean {
  // Note: the rule itself, which explained's proof applies.
  //@ ensures \result === anyWordFrom(codeFrom(term, 0, false, 0, []), name, 0)
  //@ type m nat
  const spans = codeSpans(term);
  let hit = false;
  let m = 0;
  while (m < spans.length && !hit) {
    //@ invariant spans === codeFrom(term, 0, false, 0, [])
    //@ invariant (hit || anyWordFrom(spans, name, m)) <==> anyWordFrom(spans, name, 0)
    //@ decreases spans.length - m
    if (hasWord(spans[m]!, name)) hit = true;
    m = m + 1;
  }
  return hit;
}

/** Whether one of `terms`, the Glossary's terms, explains `name`. A loop, so a long Glossary needs no stack. */
export function explained(terms: string[], name: string): boolean {
  // The plan check takes a name as explained exactly when a Glossary term shows it as a whole word in code, or is that name itself, trimmed
  //@ ensures \result === explainedFrom(terms, name, 0)
  //@ type k nat
  let hit = false;
  let k = 0;
  while (k < terms.length && !hit) {
    //@ invariant (hit || explainedFrom(terms, name, k)) <==> explainedFrom(terms, name, 0)
    //@ decreases terms.length - k
    if (showsInCode(terms[k]!, name) || trimmed(terms[k]!) === name) hit = true;
    k = k + 1;
  }
  return hit;
}

/** A position in the list of names the plan's shown contracts call. */
//@ type nat
export type Position = number;

/** The positions of `names` from the `k`th on, after `found`, whose name no earlier position holds and no term of `terms` explains. */
//@ pure
export function unexplainedFrom(names: string[], terms: string[], k: number, found: number[]): number[] {
  //@ type k nat
  //@ type found nat[]
  //@ type \result nat[]
  //@ decreases names.length - k
  if (k >= names.length) return found;
  if (names.slice(0, k).includes(names[k]!) || explainedFrom(terms, names[k]!, 0)) return unexplainedFrom(names, terms, k + 1, found);
  return unexplainedFrom(names, terms, k + 1, [...found, k]);
}

/**
 * The positions in `names`, the names the plan's shown contracts call in the order the plan shows them, of each name
 * at its first call, in order, that none of `terms`, the Glossary's terms, explains. A loop, so a long plan needs no
 * stack.
 */
export function unexplained(names: string[], terms: string[]): number[] {
  //@ type \result nat[]
  // The plan check names, once and at its first call, each spec function a shown contract calls that no Glossary term explains
  //@ ensures \result === unexplainedFrom(names, terms, 0, [])
  //@ type k nat
  //@ type found nat[]
  // The names met so far, each once, so a plan that calls a few names many times is read in time linear in its calls.
  const found: number[] = [];
  const met: string[] = [];
  let k = 0;
  while (k < names.length) {
    //@ invariant k <= names.length
    //@ invariant unexplainedFrom(names, terms, k, found) === unexplainedFrom(names, terms, 0, [])
    //@ invariant forall(x: string, met.includes(x) <==> names.slice(0, k).includes(x))
    //@ decreases names.length - k
    if (!met.includes(names[k]!)) {
      met.push(names[k]!);
      if (!explained(terms, names[k]!)) found.push(k);
    }
    k = k + 1;
  }
  return found;
}

// The spot functions: answers at exact inputs, each proved from the contracts above alone, and each run by
// contract-name-rules.test.ts. They sit here, beside the functions their contracts name: lsc 0.6.6 writes an imported
// function's contract into a test module with those functions unqualified and without their module, so a spot in
// contract-name-rules.test.ts can't build.

// pdd_spot: every whitespace character JavaScript's trim drops goes from both ends.
//@ ensures \result === "x"
export function spotTrimEverySpace(): string {
  return trimmed("\t\n\u000b\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeffx\t\n\u000b\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff");
}

// pdd_spot: whitespace inside the text stays.
//@ ensures \result === "a b"
export function spotTrimKeepsInside(): string {
  return trimmed(" a b ");
}

// pdd_spot: an ensures comment, with whitespace around it, is a clause, and its expression is the text after the keyword.
//@ ensures \result.read && \result.clause === " x > 0"
export function spotEnsuresClause(): ClauseRead {
  return lemmaScriptClause("  //@ ensures x > 0 ", "//@ ", ["requires", "ensures"]);
}

// pdd_spot: a keyword is a whole first word, so ensuresx is none.
//@ ensures !\result.read && \result.clause === ""
export function spotKeywordWholeWord(): ClauseRead {
  return lemmaScriptClause("//@ ensuresx > 0", "//@ ", ["requires", "ensures"]);
}

// pdd_spot: a comment that only holds the prefix further on is no clause.
//@ ensures !\result.read
export function spotPrefixInsideNotClause(): ClauseRead {
  return lemmaScriptClause("/* //@ ensures x */", "//@ ", ["requires", "ensures"]);
}

// pdd_spot: an annotation whose keyword states no expression is no clause.
//@ ensures !\result.read
export function spotTypeNotClause(): ClauseRead {
  return lemmaScriptClause("//@ type i nat", "//@ ", ["requires", "ensures"]);
}

// pdd_spot: a clause macro's text runs to the parenthesis that closes it, inner parentheses kept.
//@ ensures \result === ["f(x) && (y)"]
export function spotPalNested(): string[] {
  return palClauses("_requires(f(x) && (y))", ["_requires"]);
}

// pdd_spot: a macro after a dot, or inside a longer name, is no call; whitespace before its parenthesis is.
//@ ensures \result === ["c"]
export function spotPalWholeName(): string[] {
  return palClauses("s._requires(a) x_requires(b) _requires (c)", ["_requires"]);
}

// pdd_spot: a macro's text that never closes runs to the end.
//@ ensures \result === ["a(b"]
export function spotPalUnclosed(): string[] {
  return palClauses("_ensures(a(b", ["_ensures"]);
}

// pdd_spot: each call of a clause macro gives its clause, in order.
//@ ensures \result === ["a", "b"]
export function spotPalTwoCalls(): string[] {
  return palClauses("_requires(a) _ensures(b)", ["_requires", "_ensures"]);
}

// pdd_spot: a macro whose name starts with a capital letter is called as any other is.
//@ ensures \result === ["x"]
export function spotPalCapitalName(): string[] {
  return palClauses("Assert(x)", ["Assert"]);
}

// pdd_spot: a name has at least one character, so a parenthesis alone is no call, even of a macro named by no characters.
//@ ensures \result.length === 0
export function spotPalNoName(): string[] {
  return palClauses(" (x)", [""]);
}

// pdd_spot: a verbatim string keeps its paired quotes as written, and a plain one its escaped quote; each is shown with @ before it when it is verbatim.
//@ ensures \result === ["@a\"\"b", "c\\\"d"]
export function spotCsharpStrings(): string[] {
  return csharpStrings("@\"a\"\"b\", \"c\\\"d\"").map(found => (found.verbatim ? "@" : "") + found.raw);
}

// pdd_spot: a verbatim string that reaches the end without a lone quote ends at its last pair of quotes.
//@ ensures \result === ["@a"]
export function spotVerbatimLastPair(): string[] {
  return csharpStrings("@\"a\"\"").map(found => (found.verbatim ? "@" : "") + found.raw);
}

// pdd_spot: a backslash before a line end ends no plain string.
//@ ensures \result.length === 0
export function spotPlainLineEnd(): CsharpString[] {
  return csharpStrings("\"a\\\nb\"");
}

// pdd_spot: each pair of quotes in a verbatim string's text is one quote.
//@ ensures \result === "a\"\"b"
export function spotVerbatimText(): string {
  return verbatimText("a\"\"\"\"b");
}

// pdd_spot: an attribute's name loses its whitespace, pal-csharp's namespace and the Attribute suffix.
//@ ensures \result === "Requires"
export function spotAttributeName(): string {
  return attributeName(" PalLang.RequiresAttribute ", "PalLang");
}

// pdd_spot: another namespace stays.
//@ ensures \result === "Other.Requires"
export function spotOtherNamespace(): string {
  return attributeName("Other.Requires", "PalLang");
}

// pdd_spot: an attribute pal-csharp gives a string holds clauses, under its namespace too.
//@ ensures \result === true
export function spotTakesClauses(): boolean {
  return takesClauses("PalLang.Ensures", "PalLang", ["Requires", "Ensures"]);
}

// pdd_spot: an attribute under another namespace holds no clauses, though its last name is one pal-csharp gives a string.
//@ ensures \result === false
export function spotOtherNamespaceNoClauses(): boolean {
  return takesClauses("Other.Requires", "PalLang", ["Requires", "Ensures"]);
}

// pdd_spot: in C#, a call through a type's name reaches a static spec function.
//@ ensures \result === true
export function spotCsharpThroughType(): boolean {
  return callReaches("cs", true, "Specs", false);
}

// pdd_spot: in C#, a call through an object reaches no static spec function.
//@ ensures \result === false
export function spotCsharpThroughObject(): boolean {
  return callReaches("cs", true, "s", false);
}

// pdd_spot: in Verus, a free call reaches no method.
//@ ensures \result === false
export function spotVerusFreeCallMethod(): boolean {
  return callReaches("rs", false, "", true);
}

// pdd_spot: in LemmaScript, a method call reaches no spec function.
//@ ensures \result === false
export function spotLemmaScriptMethodCall(): boolean {
  return callReaches("ts", true, "x", false);
}

// pdd_spot: in Verus, a method call reaches a spec method.
//@ ensures \result === true
export function spotVerusMethodCallMethod(): boolean {
  return callReaches("rs", true, "x", true);
}

// pdd_spot: in Verus, a free call reaches a free spec function.
//@ ensures \result === true
export function spotVerusFreeCallFree(): boolean {
  return callReaches("rs", false, "", false);
}

// pdd_spot: in Verus, a method call reaches no free spec function.
//@ ensures \result === false
export function spotVerusMethodCallFree(): boolean {
  return callReaches("rs", true, "x", false);
}

// pdd_spot: in C#, a call with no receiver reaches a spec method of the same object.
//@ ensures \result === true
export function spotCsharpBareCallMethod(): boolean {
  return callReaches("cs", false, "", true);
}

// pdd_spot: in C#, a call through an object reaches a spec method.
//@ ensures \result === true
export function spotCsharpObjectCallMethod(): boolean {
  return callReaches("cs", true, "s", true);
}

// pdd_spot: in C#, a call through a type's name reaches no spec method of an object.
//@ ensures \result === false
export function spotCsharpTypeCallMethod(): boolean {
  return callReaches("cs", true, "Specs", true);
}

// pdd_spot: in LemmaScript, a free call reaches a free spec function.
//@ ensures \result === true
export function spotLemmaScriptFreeCall(): boolean {
  return callReaches("ts", false, "", false);
}

// pdd_spot: in PAL's C, a free call reaches no spec method.
//@ ensures \result === false
export function spotPalFreeCallMethod(): boolean {
  return callReaches("c", false, "", true);
}

// pdd_spot: the bold texts are each between two asterisks and two, a third asterisk before one left out.
//@ ensures \result === ["`f`", "g", "h"]
export function spotBoldTexts(): string[] {
  return boldTexts("**`f`** f.\n**g** and ***h** **i*j**");
}

// pdd_spot: a term that shows a name as a whole word in code explains it.
//@ ensures \result === true
export function spotExplainedInCode(): boolean {
  return explained(["`len(x)` the length"], "len");
}

// pdd_spot: a longer word in code explains no shorter name.
//@ ensures \result === false
export function spotLongerWordNotExplained(): boolean {
  return explained(["`length`", "len plain"], "len");
}

// pdd_spot: a term that is the name itself, with whitespace around it, explains it.
//@ ensures \result === true
export function spotTermIsName(): boolean {
  return explained([" len "], "len");
}

// pdd_spot: each name no term explains is named once, at its first call.
//@ ensures \result === [0, 3]
export function spotUnexplainedOnce(): Position[] {
  return unexplained(["f", "g", "f", "h"], ["`g`"]);
}
