/**
 * How `pdd-kit tool env` writes a path or a value so a shell reads it back unchanged, proved with LemmaScript.
 *
 * Each runtime function is a loop over the text's characters. The readers below are the specification: what a POSIX
 * shell and what PowerShell make of the words these functions write. The readers run only in this file's proofs and
 * tests.
 */

/** What a shell makes of a word: whether it reads the word as these readers model, and the text it reads. */
export interface WordReading {
  ok: boolean;
  text: string;
}

/**
 * What a POSIX shell reads from `word`, starting at index `i`, as quote removal does: `'…'` keeps every character
 * inside it, `\c` outside quotes is the character `c` (but a backslash before a newline joins lines instead), `:` is
 * itself, and `"$PATH"` is the value `path` of PATH. `state` is 0 outside quotes, 1 inside single quotes and 2 after a
 * backslash; `acc` is what was read before `i`. It fails (`ok` false) for anything else: an unquoted space, `$`, `~`
 * or any other character a shell might expand or split, and a word that ends inside quotes or after a backslash.
 */
//@ pure
export function readShFrom(word: string, i: number, state: number, acc: string, path: string): WordReading {
  //@ type i nat
  //@ decreases word.length - i
  if (i >= word.length) return state === 0 ? { ok: true, text: acc } : { ok: false, text: "" };
  const c = word.slice(i, i + 1);
  if (state === 1) {
    if (c === "'") return readShFrom(word, i + 1, 0, acc, path);
    return readShFrom(word, i + 1, 1, acc + c, path);
  }
  if (state === 2) {
    if (c === "\n") return { ok: false, text: "" };
    return readShFrom(word, i + 1, 0, acc + c, path);
  }
  if (c === "'") return readShFrom(word, i + 1, 1, acc, path);
  if (c === "\\") return readShFrom(word, i + 1, 2, acc, path);
  if (c === ":") return readShFrom(word, i + 1, 0, acc + ":", path);
  if (word.slice(i, i + 7) === "\"$PATH\"") return readShFrom(word, i + 7, 0, acc + path, path);
  return { ok: false, text: "" };
}

/** What a POSIX shell reads from the whole of `word`, with `path` the value of PATH. */
//@ pure
export function readShWord(word: string, path: string): WordReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readShWord(word, path)
  return readShFrom(word, 0, 0, "", path);
}

/** The value an sh line `export PATH=…` gives PATH, when the shell's PATH was `path`. */
//@ pure
export function readShPathLine(line: string, path: string): WordReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readShPathLine(line, path)
  if (line.slice(0, 12) !== "export PATH=") return { ok: false, text: "" };
  return readShFrom(line, 12, 0, "", path);
}

/** PowerShell reads ‘ ’ ‚ ‛ as single quotes too. */
//@ pure
export function isPowershellQuote(c: string): boolean {
  // Note: the call is the function itself, which the quoting loop's proof relies on.
  //@ ensures \result === isPowershellQuote(c)
  return c === "'" || c === "‘" || c === "’" || c === "‚" || c === "‛";
}

/**
 * What PowerShell makes of the expression `expr` from index `i`: single-quoted strings, where two quotes in a row are
 * the second of them, `[IO.Path]::PathSeparator` (the value `separator`) and `$env:PATH` (the value `path`), joined by
 * ` + `. `state` is 0 where a term starts, 1 inside a string and 2 after a term; `acc` is the value so far. It fails
 * (`ok` false) for anything else, and for an expression that doesn't end after a term.
 */
//@ pure
export function readPowershellFrom(expr: string, i: number, state: number, acc: string, separator: string, path: string): WordReading {
  //@ type i nat
  //@ decreases expr.length - i
  if (i >= expr.length) return state === 2 ? { ok: true, text: acc } : { ok: false, text: "" };
  const c = expr.slice(i, i + 1);
  if (state === 1) {
    if (isPowershellQuote(c)) {
      const next = expr.slice(i + 1, i + 2);
      if (isPowershellQuote(next)) return readPowershellFrom(expr, i + 2, 1, acc + next, separator, path);
      return readPowershellFrom(expr, i + 1, 2, acc, separator, path);
    }
    return readPowershellFrom(expr, i + 1, 1, acc + c, separator, path);
  }
  if (state === 2) {
    if (expr.slice(i, i + 3) === " + ") return readPowershellFrom(expr, i + 3, 0, acc, separator, path);
    return { ok: false, text: "" };
  }
  if (isPowershellQuote(c)) return readPowershellFrom(expr, i + 1, 1, acc, separator, path);
  if (expr.slice(i, i + 24) === "[IO.Path]::PathSeparator") return readPowershellFrom(expr, i + 24, 2, acc + separator, separator, path);
  if (expr.slice(i, i + 9) === "$env:PATH") return readPowershellFrom(expr, i + 9, 2, acc + path, separator, path);
  return { ok: false, text: "" };
}

/** What PowerShell makes of the whole of `expr`. */
//@ pure
export function readPowershellExpression(expr: string, separator: string, path: string): WordReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readPowershellExpression(expr, separator, path)
  return readPowershellFrom(expr, 0, 0, "", separator, path);
}

/** The value a PowerShell line `$env:PATH = …` gives PATH, when the path separator is `separator` and PATH was `path`. */
//@ pure
export function readPowershellPathLine(line: string, separator: string, path: string): WordReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readPowershellPathLine(line, separator, path)
  if (line.slice(0, 12) !== "$env:PATH = ") return { ok: false, text: "" };
  return readPowershellFrom(line, 12, 0, "", separator, path);
}

/** The inside of `text`'s first `n` characters as sh quoting writes them: each `'` as `'\''`. */
//@ pure
export function shQuotedPrefix(text: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  const c = text.slice(n - 1, n);
  return shQuotedPrefix(text, n - 1) + (c === "'" ? "'\\''" : c);
}

/** The inside of `text`'s first `n` characters as PowerShell quoting writes them: each quote twice. */
//@ pure
export function powershellQuotedPrefix(text: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  const c = text.slice(n - 1, n);
  return powershellQuotedPrefix(text, n - 1) + (isPowershellQuote(c) ? c + c : c);
}

/** The first `k` folders of an sh PATH line, after `export PATH=`, as `shPathLine` writes them. */
//@ pure
export function shPathPrefix(folders: string[], k: number): string {
  //@ type k nat
  //@ decreases k
  if (k === 0) return "export PATH=";
  const folder = k <= folders.length ? folders[k - 1]! : "";
  return shPathPrefix(folders, k - 1) + (k > 1 ? ":" : "") + "'" + shQuotedPrefix(folder, folder.length) + "'";
}

/** The first `k` folders of a PowerShell PATH line, after `$env:PATH = `, as `powershellPathLine` writes them. */
//@ pure
export function powershellPathPrefix(folders: string[], k: number): string {
  //@ type k nat
  //@ decreases k
  if (k === 0) return "$env:PATH = ";
  const folder = k <= folders.length ? folders[k - 1]! : "";
  return powershellPathPrefix(folders, k - 1) + "'" + powershellQuotedPrefix(folder, folder.length) + "' + [IO.Path]::PathSeparator + ";
}

/** `text` as one sh word: inside single quotes, with each `'` written as `'\''`. */
export function shQuote(text: string): string {
  //@ type i nat
  // The sh quoting turns each path or value into one sh word that sh reads back as exactly that text
  //@ ensures forall(p: string, readShWord(\result, p).ok && readShWord(\result, p).text === text)
  // Note: the exact word, which the PATH line's proof builds on.
  //@ ensures \result === "'" + shQuotedPrefix(text, text.length) + "'"
  let out = "'";
  let i = 0;
  while (i < text.length) {
    //@ invariant i <= text.length
    //@ invariant out === "'" + shQuotedPrefix(text, i)
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (c === "'") out = out + "'\\''";
    else out = out + c;
    i = i + 1;
  }
  return out + "'";
}

/** `text` as one PowerShell string: inside single quotes, with each quote written twice. */
export function powershellQuote(text: string): string {
  //@ type i nat
  // The PowerShell quoting turns each path or value into one string that PowerShell reads back as exactly that text
  //@ ensures forall(s: string, forall(p: string, readPowershellExpression(\result, s, p).ok && readPowershellExpression(\result, s, p).text === text))
  // Note: the exact string, which the PATH line's proof builds on.
  //@ ensures \result === "'" + powershellQuotedPrefix(text, text.length) + "'"
  let out = "'";
  let i = 0;
  while (i < text.length) {
    //@ invariant i <= text.length
    //@ invariant out === "'" + powershellQuotedPrefix(text, i)
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (isPowershellQuote(c)) out = out + c + c;
    else out = out + c;
    i = i + 1;
  }
  return out + "'";
}

/** The sh line that puts `folders` first on PATH, in order, before the PATH the shell had. */
export function shPathLine(folders: string[]): string {
  //@ type k nat
  //@ requires folders.length > 0
  // The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them
  //@ ensures forall(p: string, readShPathLine(\result, p).ok && readShPathLine(\result, p).text === folders.join(":") + ":" + p)
  let out = "export PATH=";
  let k = 0;
  while (k < folders.length) {
    //@ invariant k <= folders.length
    //@ invariant out === shPathPrefix(folders, k)
    //@ decreases folders.length - k
    if (k > 0) out = out + ":";
    out = out + shQuote(folders[k]!);
    k = k + 1;
  }
  return out + ":\"$PATH\"";
}

/** The PowerShell line that puts `folders` first on PATH, in order, before the PATH the shell had. */
export function powershellPathLine(folders: string[]): string {
  //@ type k nat
  //@ requires folders.length > 0
  // The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them
  //@ ensures forall(s: string, forall(p: string, readPowershellPathLine(\result, s, p).ok && readPowershellPathLine(\result, s, p).text === folders.join(s) + s + p))
  let out = "$env:PATH = ";
  let k = 0;
  while (k < folders.length) {
    //@ invariant k <= folders.length
    //@ invariant out === powershellPathPrefix(folders, k)
    //@ decreases folders.length - k
    out = out + powershellQuote(folders[k]!) + " + [IO.Path]::PathSeparator + ";
    k = k + 1;
  }
  return out + "$env:PATH";
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by shell-words.test.ts.
// They sit here, beside the helpers their contracts name: lsc 0.6.6 writes an imported function's contract into another
// module with those helpers unqualified and without their module, so a spot in shell-words.test.ts can't build.

// pdd_spot: an apostrophe ends the quotes, adds an escaped apostrophe and starts them again.
//@ ensures \result === "'it'\\''s'"
export function spotShQuoteApostrophe(): string {
  return shQuote("it's");
}

// pdd_spot: an empty value is still one word, two quotes.
//@ ensures \result === "''"
export function spotShQuoteEmpty(): string {
  return shQuote("");
}

// pdd_spot: a right single quotation mark, which PowerShell reads as a quote, is written twice.
//@ ensures \result === "'a’’b'"
export function spotPowershellQuoteSmartQuote(): string {
  return powershellQuote("a’b");
}

// pdd_spot: sh reads the PATH line as the folders first, in order, then the PATH it had.
//@ ensures \result === "/a b:/c:/usr/bin"
export function spotShPathLineOrder(): string {
  const line = shPathLine(["/a b", "/c"]);
  const reading = readShPathLine(line, "/usr/bin");
  return reading.ok ? reading.text : "refused";
}

// pdd_spot: PowerShell reads its PATH line as the folders first, in order, each followed by the separator, then the PATH it had.
//@ ensures \result === "C:/a;D:/b;C:/Windows"
export function spotPowershellPathLineOrder(): string {
  const line = powershellPathLine(["C:/a", "D:/b"]);
  const reading = readPowershellPathLine(line, ";", "C:/Windows");
  return reading.ok ? reading.text : "refused";
}

// pdd_spot: sh reads a quoted value with an apostrophe and a space back exactly.
//@ ensures \result === "a'b c"
export function spotShQuoteRoundTrip(): string {
  const word = shQuote("a'b c");
  const reading = readShWord(word, "/p");
  return reading.ok ? reading.text : "refused";
}

// pdd_spot: PowerShell reads a quoted value with smart quotes back exactly.
//@ ensures \result === "O‘Neil’s"
export function spotPowershellQuoteRoundTrip(): string {
  const word = powershellQuote("O‘Neil’s");
  const reading = readPowershellExpression(word, ";", "C:/x");
  return reading.ok ? reading.text : "refused";
}

// pdd_spot: one folder is enough for an sh PATH line.
//@ ensures \result === "/x:/usr/bin"
export function spotShPathLineOneFolder(): string {
  const line = shPathLine(["/x"]);
  const reading = readShPathLine(line, "/usr/bin");
  return reading.ok ? reading.text : "refused";
}

// pdd_spot: one folder is enough for a PowerShell PATH line.
//@ ensures \result === "C:/x;C:/Windows"
export function spotPowershellPathLineOneFolder(): string {
  const line = powershellPathLine(["C:/x"]);
  const reading = readPowershellPathLine(line, ";", "C:/Windows");
  return reading.ok ? reading.text : "refused";
}

// pdd_spot: the sh reader refuses an unquoted space, which a shell would split on.
//@ ensures \result === false
export function spotShReaderRefusesSpace(): boolean {
  return readShWord("a b", "").ok;
}

// pdd_spot: the sh PATH line reader refuses a line that sets another variable.
//@ ensures \result === false
export function spotShPathLineReaderRefusesOtherLine(): boolean {
  return readShPathLine("export PATHS='/x'", "/usr/bin").ok;
}

// pdd_spot: the PowerShell PATH line reader refuses a line that sets another variable.
//@ ensures \result === false
export function spotPowershellPathLineReaderRefusesOtherLine(): boolean {
  return readPowershellPathLine("$env:PATHS = '/x'", ";", "C:/Windows").ok;
}

// pdd_spot: the sh reader reads a quoted word, a colon and "$PATH" as the shell does.
//@ ensures \result === "x:/p"
export function spotShReaderPath(): string {
  return readShWord("'x':\"$PATH\"", "/p").text;
}
