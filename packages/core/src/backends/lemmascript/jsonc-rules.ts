/**
 * The rules tsconfig.json is read by, as functions of plain strings: the text with its comments dropped, as JSON with
 * comments allows, and then with its trailing commas dropped. Both read strings as JSON writes them, so nothing inside
 * a string is ever dropped. The caller reads the file and parses the result as JSON.
 *
 * The functions marked "a rule" state a loop as a recursive definition, one character at a time. The contracts use
 * them; the caller never calls them.
 */

/** The text with its comments dropped, and whether it was readable: false when a block comment never closes. */
export type Stripped = { ok: boolean; text: string };

/** A rule: the text from `at` on, read in `mode` (0 in code, 1 in a string, 2 just after a backslash in one, 3 in a line comment, 4 in a block comment), with each comment outside a string dropped and a line comment's newline kept. */
export function commentRule(text: string, at: number, mode: number): Stripped {
  //@ type at nat
  //@ type mode nat
  //@ decreases text.length - at
  if (at >= text.length) {
    if (mode === 3) return { ok: true, text: "\n" };
    return { ok: mode !== 4, text: "" };
  }
  const c = text.slice(at, at + 1);
  if (mode === 1 || mode === 2) {
    const after = mode === 2 ? 1 : c === "\"" ? 0 : c === "\\" ? 2 : 1;
    const inString = commentRule(text, at + 1, after);
    return { ok: inString.ok, text: c + inString.text };
  }
  if (mode === 3) {
    if (c === "\n") {
      const afterLine = commentRule(text, at + 1, 0);
      return { ok: afterLine.ok, text: "\n" + afterLine.text };
    }
    return commentRule(text, at + 1, 3);
  }
  if (mode === 4) {
    if (text.slice(at, at + 2) === "*/") return commentRule(text, at + 2, 0);
    return commentRule(text, at + 1, 4);
  }
  if (text.slice(at, at + 2) === "//") return commentRule(text, at + 2, 3);
  if (text.slice(at, at + 2) === "/*") return commentRule(text, at + 2, 4);
  const next = c === "\"" ? 1 : 0;
  const rest = commentRule(text, at + 1, next);
  return { ok: rest.ok, text: c + rest.text };
}

/** `text` with each comment outside a string dropped, a line comment through its newline written as one newline, or not readable when a block comment never closes. */
export function withoutComments(text: string): Stripped {
  //@ type at nat
  //@ type mode nat
  // The tsconfig reader drops each comment outside a string, writes a line comment and its newline as one newline, keeps every string as written, and refuses a block comment that never closes
  //@ ensures \result.ok === commentRule(text, 0, 0).ok
  //@ ensures \result.text === commentRule(text, 0, 0).text
  let out = "";
  let mode = 0;
  let at = 0;
  while (at < text.length) {
    //@ invariant at <= text.length
    //@ invariant mode <= 4
    //@ invariant commentRule(text, at, mode).ok === commentRule(text, 0, 0).ok
    //@ invariant out + commentRule(text, at, mode).text === commentRule(text, 0, 0).text
    //@ decreases text.length - at
    const c = text.slice(at, at + 1);
    if (mode === 1 || mode === 2) {
      out = out + c;
      if (mode === 2) mode = 1;
      else if (c === "\"") mode = 0;
      else if (c === "\\") mode = 2;
      at = at + 1;
    } else if (mode === 3) {
      if (c === "\n") {
        out = out + "\n";
        mode = 0;
      }
      at = at + 1;
    } else if (mode === 4) {
      if (text.slice(at, at + 2) === "*/") {
        mode = 0;
        at = at + 2;
      } else {
        at = at + 1;
      }
    } else if (text.slice(at, at + 2) === "//") {
      mode = 3;
      at = at + 2;
    } else if (text.slice(at, at + 2) === "/*") {
      mode = 4;
      at = at + 2;
    } else {
      out = out + c;
      if (c === "\"") mode = 1;
      at = at + 1;
    }
  }
  if (mode === 3) out = out + "\n";
  return { ok: mode !== 4, text: out };
}

/** A rule: whether only JSON whitespace, spaces, tabs, newlines and carriage returns, lies from `at` to a closing brace or bracket. */
export function closesAfterSpace(text: string, at: number): boolean {
  //@ type at nat
  //@ decreases text.length - at
  if (at >= text.length) return false;
  const c = text.slice(at, at + 1);
  if (c === "}" || c === "]") return true;
  if (c === " " || c === "\t" || c === "\n" || c === "\r") return closesAfterSpace(text, at + 1);
  return false;
}

/** A rule: the text from `at` on, read in `mode` (0 in code, 1 in a string, 2 after a backslash in one), with each comma outside a string that only JSON whitespace separates from a closing brace or bracket dropped. */
export function commaRule(text: string, at: number, mode: number): string {
  //@ type at nat
  //@ type mode nat
  //@ decreases text.length - at
  if (at >= text.length) return "";
  const c = text.slice(at, at + 1);
  if (mode === 1 || mode === 2) {
    const after = mode === 2 ? 1 : c === "\"" ? 0 : c === "\\" ? 2 : 1;
    return c + commaRule(text, at + 1, after);
  }
  if (c === "," && closesAfterSpace(text, at + 1)) return commaRule(text, at + 1, 0);
  const next = c === "\"" ? 1 : 0;
  return c + commaRule(text, at + 1, next);
}

/** Whether only JSON whitespace lies from `at` to a closing brace or bracket. */
export function closesAfter(text: string, at: number): boolean {
  //@ type at nat
  //@ type end nat
  // Note: the rule's loop, so the comma rule can ask it at each comma.
  //@ ensures \result === closesAfterSpace(text, at)
  let end = at;
  while (end < text.length && (text.slice(end, end + 1) === " " || text.slice(end, end + 1) === "\t" || text.slice(end, end + 1) === "\n" || text.slice(end, end + 1) === "\r")) {
    //@ invariant at <= end
    //@ invariant closesAfterSpace(text, end) === closesAfterSpace(text, at)
    //@ decreases text.length - end
    end = end + 1;
  }
  if (end >= text.length) return false;
  const c = text.slice(end, end + 1);
  return c === "}" || c === "]";
}

/** `text` with each comma outside a string that only JSON whitespace separates from a closing brace or bracket dropped. */
export function withoutTrailingCommas(text: string): string {
  //@ type at nat
  //@ type mode nat
  // The tsconfig reader drops a comma outside a string that only JSON whitespace separates from a closing brace or bracket, and keeps every other character as written
  //@ ensures \result === commaRule(text, 0, 0)
  let out = "";
  let mode = 0;
  let at = 0;
  while (at < text.length) {
    //@ invariant at <= text.length
    //@ invariant mode <= 2
    //@ invariant out + commaRule(text, at, mode) === commaRule(text, 0, 0)
    //@ decreases text.length - at
    const c = text.slice(at, at + 1);
    if (mode === 1 || mode === 2) {
      out = out + c;
      if (mode === 2) mode = 1;
      else if (c === "\"") mode = 0;
      else if (c === "\\") mode = 2;
    } else {
      const dropped = c === "," && closesAfter(text, at + 1);
      if (!dropped) {
        out = out + c;
        if (c === "\"") mode = 1;
      }
    }
    at = at + 1;
  }
  return out;
}

// The examples the rules are proved on. They sit beside the rules because their contracts name the rules, which a
// separate tests module can't read; the tests file runs them and holds the refuted ones.

// pdd_spot: a line comment and its newline become one newline.
//@ ensures \result === true
export function spotLineComment(): boolean {
  const stripped = withoutComments("{// c\n\"a\": 1}");
  return stripped.ok && stripped.text === "{\n\"a\": 1}";
}

// pdd_spot: a line comment that ends the text still becomes a newline.
//@ ensures \result === true
export function spotLineCommentAtEnd(): boolean {
  const stripped = withoutComments("1 // c");
  return stripped.ok && stripped.text === "1 \n";
}

// pdd_spot: a block comment is dropped whole.
//@ ensures \result === true
export function spotBlockComment(): boolean {
  const stripped = withoutComments("a/* c */b");
  return stripped.ok && stripped.text === "ab";
}

// pdd_spot: a block comment and then a line comment are both dropped.
//@ ensures \result === true
export function spotBlockThenLine(): boolean {
  const stripped = withoutComments("/**/1// x");
  return stripped.ok && stripped.text === "1\n";
}

// pdd_spot: a block comment that never closes makes the text unreadable.
//@ ensures \result === false
export function spotUnclosedBlock(): boolean {
  const stripped = withoutComments("a/* c");
  return stripped.ok;
}

// pdd_spot: the star that opens a block comment doesn't also close it.
//@ ensures \result === false
export function spotBlockNotClosedByItsOwnStar(): boolean {
  const stripped = withoutComments("/*/");
  return stripped.ok;
}

// pdd_spot: comment openers inside a string are kept.
//@ ensures \result === true
export function spotOpenersInString(): boolean {
  const stripped = withoutComments("\"// x /* y\"");
  return stripped.ok && stripped.text === "\"// x /* y\"";
}

// pdd_spot: an escaped quote doesn't close a string.
//@ ensures \result === true
export function spotEscapedQuote(): boolean {
  const stripped = withoutComments("\"a\\\"//b\"");
  return stripped.ok && stripped.text === "\"a\\\"//b\"";
}

// pdd_spot: an escaped backslash leaves the next quote closing the string.
//@ ensures \result === true
export function spotEscapedBackslash(): boolean {
  const stripped = withoutComments("\"a\\\\\"//b");
  return stripped.ok && stripped.text === "\"a\\\\\"\n";
}

// pdd_spot: a string that never closes runs to the end of the text.
//@ ensures \result === true
export function spotUnclosedString(): boolean {
  const stripped = withoutComments("\"a // b");
  return stripped.ok && stripped.text === "\"a // b";
}

// pdd_spot: spaces, tabs, carriage returns and newlines before a closing brace close it.
//@ ensures \result === true
export function spotClosesAfterSpaces(): boolean {
  return closesAfter(" \t\r\n}", 0);
}

// pdd_spot: any other character before a closing bracket doesn't.
//@ ensures \result === false
export function spotNotClosedByOther(): boolean {
  return closesAfter(" x]", 0);
}

// pdd_spot: whitespace up to the end of the text closes nothing.
//@ ensures \result === false
export function spotNotClosedAtEnd(): boolean {
  return closesAfter("  ", 0);
}

// pdd_spot: a trailing comma in an array is dropped.
//@ ensures \result === true
export function spotTrailingCommaArray(): boolean {
  return withoutTrailingCommas("[1,]") === "[1]";
}

// pdd_spot: a trailing comma before whitespace and a closing brace is dropped.
//@ ensures \result === true
export function spotTrailingCommaObject(): boolean {
  return withoutTrailingCommas("{\"a\": 1,\n}") === "{\"a\": 1\n}";
}

// pdd_spot: a comma and a closing bracket inside a string are kept.
//@ ensures \result === true
export function spotCommaInString(): boolean {
  return withoutTrailingCommas("[\"a,]\"]") === "[\"a,]\"]";
}

// pdd_spot: a comma before another value is kept.
//@ ensures \result === true
export function spotCommaBeforeValue(): boolean {
  return withoutTrailingCommas("[1, 2]") === "[1, 2]";
}

// pdd_spot: of two commas before a closing bracket only the last is dropped.
//@ ensures \result === true
export function spotDoubleComma(): boolean {
  return withoutTrailingCommas("[1,,]") === "[1,]";
}

// pdd_spot: a comma after an escaped quote is still inside the string.
//@ ensures \result === true
export function spotCommaAfterEscapedQuote(): boolean {
  return withoutTrailingCommas("[\"a\\\",]\"]") === "[\"a\\\",]\"]";
}
