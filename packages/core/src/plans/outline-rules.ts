/**
 * How plan check reads a plan's Markdown: the character references a summary or an attribute value holds, and the
 * HTML tag a line opens with, such as a fold's `<details>`. Proved with LemmaScript.
 *
 * Each pure reader below is the specification of the loop after it: what the regular expressions this file replaced
 * read, written as the grammar they match. The readers run only in this file's proofs and tests; every function plan
 * check runs is a loop, so a long line can't overflow the stack.
 */

/** A count of characters, or a position in a text. */
export interface Count {
  n: number; //@ type nat
}

/**
 * Whether `c` is one character of the class `kind`: 0 a hex digit, 1 a decimal digit, 2 an ASCII letter, 3 a space as
 * the regular expression `\s` reads one, 4 a tag name's character after its first (a letter, a digit, `_` or `-`), 5 an
 * attribute name's first character (a letter, `_` or `:`), 6 an attribute name's character after its first (a letter, a
 * digit, `_`, `:`, `.` or `-`), 7 a character of an unquoted value (anything but a space, `/` or `>`), 8 anything but
 * `"`, 9 anything but `'`.
 */
//@ pure
export function inClass(c: string, kind: number): boolean {
  // Note: a call is the class test itself, which the loops below rely on.
  //@ ensures \result === inClass(c, kind)
  if (c.length !== 1) return false;
  if (kind === 0) return "0123456789abcdefABCDEF".indexOf(c) >= 0;
  if (kind === 1) return "0123456789".indexOf(c) >= 0;
  if (kind === 2) return "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ".indexOf(c) >= 0;
  if (kind === 3) return " \t\n\v\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
  if (kind === 4) return "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-".indexOf(c) >= 0;
  if (kind === 5) return "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_:".indexOf(c) >= 0;
  if (kind === 6) return "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_:.-".indexOf(c) >= 0;
  if (kind === 7) return " \t\n\v\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff/>".indexOf(c) < 0;
  if (kind === 8) return c !== "\"";
  return c !== "'";
}

/** How many characters of the class `kind` run in `text` from `i`. */
//@ pure
export function classRun(text: string, i: number, kind: number): Count {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return { n: 0 };
  if (!inClass(text.slice(i, i + 1), kind)) return { n: 0 };
  return { n: 1 + classRun(text, i + 1, kind).n };
}

/** The same count, as a loop. */
export function runFrom(text: string, start: number, kind: number): Count {
  //@ type start nat
  //@ type i nat
  // Note: the count is the reader's, which every loop below relies on.
  //@ ensures \result === classRun(text, start, kind)
  let i = start;
  let going = i < text.length && inClass(text.slice(i, i + 1), kind);
  while (going) {
    //@ invariant start <= i
    //@ invariant going === (i < text.length && inClass(text.slice(i, i + 1), kind))
    //@ invariant classRun(text, start, kind).n === (i - start) + classRun(text, i, kind).n
    //@ decreases text.length - i
    i = i + 1;
    going = i < text.length && inClass(text.slice(i, i + 1), kind);
  }
  return { n: i - start };
}

/**
 * The length of the character reference that starts at `at` in `text`, or 0 when none does: `&#x` and hex digits, `&#`
 * and decimal digits, or `&` and letters, closed by `;`, with letters in either case.
 */
//@ pure
export function referenceLength(text: string, at: number): Count {
  //@ type at nat
  if (text.slice(at, at + 1) !== "&") return { n: 0 };
  if (text.slice(at + 1, at + 2) === "#") {
    const x = text.slice(at + 2, at + 3);
    const h = classRun(text, at + 3, 0).n;
    if ((x === "x" || x === "X") && h > 0 && text.slice(at + 3 + h, at + 4 + h) === ";") return { n: h + 4 };
    const d = classRun(text, at + 2, 1).n;
    if (d > 0 && text.slice(at + 2 + d, at + 3 + d) === ";") return { n: d + 3 };
    return { n: 0 };
  }
  const l = classRun(text, at + 1, 2).n;
  if (l > 0 && text.slice(at + 1 + l, at + 2 + l) === ";") return { n: l + 2 };
  return { n: 0 };
}

/** The same length, with loops. */
export function referenceAt(text: string, at: number): Count {
  //@ type at nat
  // Note: the length is the reader's, which decoding relies on.
  //@ ensures \result === referenceLength(text, at)
  if (text.slice(at, at + 1) !== "&") return { n: 0 };
  if (text.slice(at + 1, at + 2) === "#") {
    const x = text.slice(at + 2, at + 3);
    const hex = runFrom(text, at + 3, 0);
    const h = hex.n;
    if ((x === "x" || x === "X") && h > 0 && text.slice(at + 3 + h, at + 4 + h) === ";") return { n: h + 4 };
    const decimal = runFrom(text, at + 2, 1);
    const d = decimal.n;
    if (d > 0 && text.slice(at + 2 + d, at + 3 + d) === ";") return { n: d + 3 };
    return { n: 0 };
  }
  const letters = runFrom(text, at + 1, 2);
  const l = letters.n;
  if (l > 0 && text.slice(at + 1 + l, at + 2 + l) === ";") return { n: l + 2 };
  return { n: 0 };
}

/** Whether `name` is the lowercase `word` written in any mix of cases, comparing from position `i`. */
//@ pure
export function namesWord(name: string, word: string, i: number): boolean {
  //@ type i nat
  //@ decreases word.length - i
  if (i >= word.length) return name.length === word.length;
  const c = name.slice(i, i + 1);
  const lower = word.slice(i, i + 1);
  const letter = "abcdefghijklmnopqrstuvwxyz".indexOf(lower);
  if (c !== lower && !(letter >= 0 && c === "ABCDEFGHIJKLMNOPQRSTUVWXYZ".slice(letter, letter + 1))) return false;
  return namesWord(name, word, i + 1);
}

/** The character the entity `name` stands for, or `whole`, the reference as written, for a name HTML doesn't give here. */
//@ pure
export function namedCharacter(name: string, whole: string): string {
  if (namesWord(name, "quot", 0)) return "\"";
  if (namesWord(name, "amp", 0)) return "&";
  if (namesWord(name, "lt", 0)) return "<";
  if (namesWord(name, "gt", 0)) return ">";
  if (namesWord(name, "apos", 0)) return "'";
  if (namesWord(name, "nbsp", 0)) return "\u00a0";
  return whole;
}

// TRUSTED: JavaScript's own parseInt and String.fromCodePoint read hex digits as the character of that code point. For D800 to DFFF that is a lone surrogate, which no Lean string holds, so the proof covers references to the other code points; above U+10FFFF String.fromCodePoint throws a RangeError, as decoding always has.
//@ extern hexCharacter
export function hexCharacter(digits: string): string {
  return String.fromCodePoint(parseInt(digits, 16));
}

// TRUSTED: JavaScript's own Number and String.fromCodePoint read decimal digits as the character of that code point. For 55296 to 57343 that is a lone surrogate, which no Lean string holds, so the proof covers references to the other code points; above 1114111 String.fromCodePoint throws a RangeError, as decoding always has.
//@ extern decimalCharacter
export function decimalCharacter(digits: string): string {
  return String.fromCodePoint(Number(digits));
}

/** What the reference of length `n` that starts at `at` in `text` stands for. */
//@ pure
function referenceText(text: string, at: number, n: number): string {
  //@ type at nat
  //@ type n nat
  // Note: a call is the reader itself, which decoding relies on.
  //@ ensures \result === referenceText(text, at, n)
  if (text.slice(at + 1, at + 2) !== "#") return namedCharacter(text.slice(at + 1, at + n - 1), text.slice(at, at + n));
  const x = text.slice(at + 2, at + 3);
  if (x === "x" || x === "X") return hexCharacter(text.slice(at + 3, at + n - 1));
  return decimalCharacter(text.slice(at + 2, at + n - 1));
}

/** `text` from `i` on as the reader sees it: each character reference read as what it stands for. */
//@ pure
export function decodedFrom(text: string, i: number): string {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return "";
  const n = referenceLength(text, i).n;
  if (n > 0) return referenceText(text, i, n) + decodedFrom(text, i + n);
  return text.slice(i, i + 1) + decodedFrom(text, i + 1);
}

/** Text as the reader sees it, with each entity (`&quot;`, `&#38;`, `&#x22;`) read as the character it stands for. */
export function decodeEntities(text: string): string {
  //@ type i nat
  // Decoding a plan's text replaces each numeric reference, and each of the six names it supports in any case, with its character in one pass, and keeps every other character as written
  //@ ensures \result === decodedFrom(text, 0)
  let out = "";
  let i = 0;
  while (i < text.length) {
    //@ invariant out + decodedFrom(text, i) === decodedFrom(text, 0)
    //@ decreases text.length - i
    const reference = referenceAt(text, i);
    const n = reference.n;
    if (n > 0) {
      out = out + referenceText(text, i, n);
      i = i + n;
    } else {
      out = out + text.slice(i, i + 1);
      i = i + 1;
    }
  }
  return out;
}

/**
 * A tag that opens a line. `ok` is false when the line opens no tag, or its tag runs on past the line. `names` and
 * `values` are its attributes in order, repeats included: each value decoded once, and "" for a name with no `=`.
 * `rest` is what follows the tag on the line.
 */
export interface TagReading {
  ok: boolean;
  name: string;
  names: string[];
  values: string[];
  selfClosing: boolean;
  rest: string;
}

/** How many characters after the quote at `v` in `line` run before the same quote closes the value. */
//@ pure
export function quotedRun(line: string, v: number): Count {
  //@ type v nat
  if (line.slice(v, v + 1) === "\"") return classRun(line, v + 1, 8);
  return classRun(line, v + 1, 9);
}

/** The same count, as a loop. */
export function quotedRunAt(line: string, v: number): Count {
  //@ type v nat
  // Note: the count is the reader's, which the tag loop relies on.
  //@ ensures \result === quotedRun(line, v)
  if (line.slice(v, v + 1) === "\"") return runFrom(line, v + 1, 8);
  return runFrom(line, v + 1, 9);
}

/** The reading of a line that opens no tag. */
//@ pure
export function noTag(): TagReading {
  // Note: a call is the reading itself, which the tag loop relies on.
  //@ ensures \result === noTag()
  return { ok: false, name: "", names: [], values: [], selfClosing: false, rest: "" };
}

/**
 * The rest of tag `name` from `at` in `line`, after the attributes `names` and `values`: spaces, then `/>` or `>`, or an
 * attribute (a name, and then, after `=`, a quoted value that holds any character up to its closing quote, or an
 * unquoted one) and the rest after it.
 */
//@ pure
export function attributesFrom(line: string, at: number, name: string, names: string[], values: string[]): TagReading {
  //@ type at nat
  //@ decreases line.length - at
  if (at >= line.length) return noTag();
  const p = at + classRun(line, at, 3).n;
  if (line.slice(p, p + 2) === "/>") return { ok: true, name: name, names: names, values: values, selfClosing: true, rest: line.slice(p + 2, line.length) };
  if (line.slice(p, p + 1) === ">") return { ok: true, name: name, names: names, values: values, selfClosing: false, rest: line.slice(p + 1, line.length) };
  if (!inClass(line.slice(p, p + 1), 5)) return noTag();
  const e = p + 1 + classRun(line, p + 1, 6).n;
  const attrName = line.slice(p, e);
  const q = e + classRun(line, e, 3).n;
  if (line.slice(q, q + 1) !== "=") return attributesFrom(line, q, name, names.concat([attrName]), values.concat([""]));
  const v = q + 1 + classRun(line, q + 1, 3).n;
  const quote = line.slice(v, v + 1);
  if (quote === "\"" || quote === "'") {
    const close = v + 1 + quotedRun(line, v).n;
    if (close >= line.length) return noTag();
    return attributesFrom(line, close + 1, name, names.concat([attrName]), values.concat([decodedFrom(line.slice(v + 1, close), 0)]));
  }
  const u = v + classRun(line, v, 7).n;
  return attributesFrom(line, u, name, names.concat([attrName]), values.concat([decodedFrom(line.slice(v, u), 0)]));
}

/** The tag `line` opens with: after any spaces, `<`, a letter, then letters, digits, `_` and `-`, and its attributes. */
//@ pure
export function tagOf(line: string): TagReading {
  const s = classRun(line, 0, 3).n;
  if (line.slice(s, s + 1) !== "<" || !inClass(line.slice(s + 1, s + 2), 2)) return noTag();
  const e = s + 2 + classRun(line, s + 2, 4).n;
  return attributesFrom(line, e, line.slice(s + 1, e), [], []);
}

/** The reading of tag `name` with the attributes `names` and `values`, when `ok`; the reading of no tag otherwise. */
//@ pure
export function tagRead(ok: boolean, name: string, names: string[], values: string[], selfClosing: boolean, rest: string): TagReading {
  // Note: a call is the reading itself, which the tag loop relies on.
  //@ ensures \result === tagRead(ok, name, names, values, selfClosing, rest)
  if (!ok) return noTag();
  return { ok: true, name: name, names: names, values: values, selfClosing: selfClosing, rest: rest };
}

/** The tag `line` opens with, as a loop. */
export function readTag(line: string): TagReading {
  //@ type at nat
  //@ type restFrom nat
  // A tag is read only when it closes within the one line it is given, and a quoted value is read up to its closing quote and then decoded
  //@ ensures \result === tagOf(line)
  const leading = runFrom(line, 0, 3);
  const s = leading.n;
  if (line.slice(s, s + 1) !== "<" || !inClass(line.slice(s + 1, s + 2), 2)) return noTag();
  const nameRun = runFrom(line, s + 2, 4);
  let at = s + 2 + nameRun.n;
  const name = line.slice(s + 1, at);
  const names: string[] = [];
  const values: string[] = [];
  let ok = false;
  let selfClosing = false;
  let restFrom = 0;
  let done = false;
  while (at < line.length) {
    //@ invariant done ==> tagRead(ok, name, names, values, selfClosing, line.slice(restFrom, line.length)) === tagOf(line)
    //@ invariant !done ==> attributesFrom(line, at, name, names, values) === tagOf(line)
    //@ invariant done ==> at === line.length
    //@ invariant !done ==> !ok && !selfClosing
    //@ decreases line.length - at
    const spaces = runFrom(line, at, 3);
    const p = at + spaces.n;
    if (line.slice(p, p + 2) === "/>") {
      ok = true;
      selfClosing = true;
      restFrom = p + 2;
      done = true;
      at = line.length;
    } else if (line.slice(p, p + 1) === ">") {
      ok = true;
      restFrom = p + 1;
      done = true;
      at = line.length;
    } else if (!inClass(line.slice(p, p + 1), 5)) {
      done = true;
      at = line.length;
    } else {
      const nameTail = runFrom(line, p + 1, 6);
      const e = p + 1 + nameTail.n;
      const attrName = line.slice(p, e);
      const gap = runFrom(line, e, 3);
      const q = e + gap.n;
      if (line.slice(q, q + 1) !== "=") {
        names.push(attrName);
        values.push("");
        at = q;
      } else {
        const afterEquals = runFrom(line, q + 1, 3);
        const v = q + 1 + afterEquals.n;
        const quote = line.slice(v, v + 1);
        if (quote === "\"" || quote === "'") {
          const inside = quotedRunAt(line, v);
          const close = v + 1 + inside.n;
          if (close >= line.length) {
            done = true;
            at = line.length;
          } else {
            const quotedValue = decodeEntities(line.slice(v + 1, close));
            names.push(attrName);
            values.push(quotedValue);
            at = close + 1;
          }
        } else {
          const unquoted = runFrom(line, v, 7);
          const u = v + unquoted.n;
          const bareValue = decodeEntities(line.slice(v, u));
          names.push(attrName);
          values.push(bareValue);
          at = u;
        }
      }
    }
  }
  if (done) return tagRead(ok, name, names, values, selfClosing, line.slice(restFrom, line.length));
  return noTag();
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by outline-rules.test.ts.
// They sit here, beside the readers their contracts name: lsc 0.6.6 writes an imported function's contract into another
// module with those readers unqualified and without their module, so a spot in outline-rules.test.ts can't build.

// pdd_spot: each named reference is read once, in any case, and a reference that names none of HTML's is kept as written.
//@ ensures \result === "<b> &amp; &copy; &constructor;"
export function spotDecodeNamed(): string {
  return decodeEntities("&lt;b&GT; &Amp;amp; &copy; &constructor;");
}

// pdd_spot: an ampersand that starts no whole reference is kept as written.
//@ ensures \result === "& ; &#x; &#12a; &a1; &;"
export function spotDecodeNoReference(): string {
  return decodeEntities("& ; &#x; &#12a; &a1; &;");
}

// pdd_spot: a fold's tag, its attribute with no value, and what follows it on the line.
//@ ensures \result === "details|open||rest"
export function spotTagNoValue(): string {
  const tag = readTag("  <details open>rest");
  return tag.ok ? tag.name + "|" + tag.names.join(",") + "|" + tag.values.join(",") + "|" + tag.rest : "none";
}

// pdd_spot: a quoted value keeps a `>` and a space, and is decoded once.
//@ ensures \result === "a|title,x|b > &lt;,c|t"
export function spotTagQuotedValue(): string {
  const tag = readTag("<a title='b > &amp;lt;' x = c>t");
  return tag.ok ? tag.name + "|" + tag.names.join(",") + "|" + tag.values.join(",") + "|" + tag.rest : "none";
}

// pdd_spot: a tag that closes itself.
//@ ensures \result === "br|true|x"
export function spotTagSelfClosing(): string {
  const tag = readTag("<br/>x");
  return tag.ok ? tag.name + "|" + (tag.selfClosing ? "true" : "false") + "|" + tag.rest : "none";
}

// pdd_spot: a quoted value that runs past the line opens no tag.
//@ ensures \result === false
export function spotTagUnclosedQuote(): boolean {
  const tag = readTag("<details class=\"x>");
  return tag.ok;
}

// pdd_spot: a line that starts with text opens no tag.
//@ ensures \result === false
export function spotTagAfterText(): boolean {
  const tag = readTag("see <details>");
  return tag.ok;
}
