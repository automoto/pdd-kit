// The decisions behind reading what lsc prints and what it generates: which lines of its output are its warnings and
// errors, the text each carries, and which generated Lean files differ from the project's copies. lsc.ts runs lsc,
// splits its output into lines and reads the files; this file only decides, so LemmaScript proves it
// (drift-rules.proof.lean). Its trim is String.prototype.trim's: the 25 UTF-16 code units in `isTrimmed`, every one in
// the Basic Multilingual Plane. `trimmed` defines it by recursion, for the contracts to read; `trimText`, which the
// readers run, finds the same text with loops, so no length of padding exhausts the stack.

/** A file `lsc gen` wrote: its name, the text it generated, and whether the project held the file before and with what text. */
export interface GeneratedFile {
  name: string;
  text: string;
  committed: boolean;
  committedText: string;
}

/** Whether `c` is one character that trim removes from either end: a tab, a line terminator, a space of any kind, or a byte order mark. */
//@ pure
export function isTrimmed(c: string): boolean {
  return c.length === 1 && "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
}

/** Where the text trim keeps starts, looking from `at`: the first character there or later that trim doesn't remove, or the text's length. */
export function keptFrom(text: string, at: number): number {
  //@ type at nat
  //@ decreases text.length - at
  return at < text.length && isTrimmed(text.slice(at, at + 1)) ? keptFrom(text, at + 1) : at;
}

/** Where the text trim keeps ends, looking back from `at`: just after the last character before `at` that trim doesn't remove, or 0. */
export function keptTo(text: string, at: number): number {
  //@ type at nat
  //@ decreases at
  return at > 0 && isTrimmed(text.slice(at - 1, at)) ? keptTo(text, at - 1) : at;
}

/** `text` without the characters trim removes from its start and its end: the definition the contracts read. */
export function trimmed(text: string): string {
  return text.slice(keptFrom(text, 0), keptTo(text, text.length));
}

/** `text` trimmed as `trimmed` defines it, found with two loops rather than recursion, so padding of any length is trimmed. */
export function trimText(text: string): string {
  //@ ensures \result === trimmed(text)
  //@ type start nat
  //@ type end nat
  let start = 0;
  let skip = start < text.length && isTrimmed(text.slice(start, start + 1));
  while (skip) {
    //@ invariant start <= text.length
    //@ invariant keptFrom(text, start) === keptFrom(text, 0)
    //@ invariant skip <==> start < text.length && isTrimmed(text.slice(start, start + 1))
    //@ decreases text.length - start
    start = start + 1;
    skip = start < text.length && isTrimmed(text.slice(start, start + 1));
  }
  let end = text.length;
  let drop = end > 0 && isTrimmed(text.slice(end - 1, end));
  while (drop && end > 0) {
    //@ invariant end <= text.length
    //@ invariant keptTo(text, end) === keptTo(text, text.length)
    //@ invariant drop <==> end > 0 && isTrimmed(text.slice(end - 1, end))
    //@ decreases end
    end = end - 1;
    drop = end > 0 && isTrimmed(text.slice(end - 1, end));
  }
  return text.slice(start, end);
}

/** Whether `text` begins with `start`. */
export function beginsWith(text: string, start: string): boolean {
  return text.slice(0, start.length) === start;
}

/** Whether `line` of lsc's output, trimmed, begins with `marker`, such as `WARNING:`. */
export function isMarked(line: string, marker: string): boolean {
  return beginsWith(trimmed(line), marker);
}

/** What a marked line says: the text after `marker` in the trimmed line, trimmed. */
export function markedText(line: string, marker: string): string {
  return trimmed(trimmed(line).slice(marker.length));
}

/** What each of `lines` from the one at `from` on says, in order, one text per line `marker` marks: the list markedTexts returns. */
export function markedFrom(lines: string[], marker: string, from: number): string[] {
  //@ type from nat
  //@ decreases lines.length - from
  return from < lines.length
    ? (isMarked(lines[from]!, marker) ? [markedText(lines[from]!, marker)] : []).concat(markedFrom(lines, marker, from + 1))
    : [];
}

/** What each of `lines` that `marker` marks says, in order. */
export function markedTexts(lines: string[], marker: string): string[] {
  // Each line of lsc's output that begins with the marker once trimmed is reported once, in order, with the trimmed text after the marker, and no other line is
  //@ ensures \result === markedFrom(lines, marker, 0)
  //@ type i nat
  const texts: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    //@ invariant i <= lines.length
    //@ invariant texts.concat(markedFrom(lines, marker, i)) === markedFrom(lines, marker, 0)
    //@ decreases lines.length - i
    const line = trimText(lines[i]!);
    if (beginsWith(line, marker)) texts.push(trimText(line.slice(marker.length)));
  }
  return texts;
}

/** Why a run of lsc failed: what its error lines say, joined with semicolons, or `fallback`, how the process ended, when it printed none. */
export function reasonOf(errors: string[], fallback: string): string {
  // A failed run's reason is what its error lines say, joined with semicolons, or how the process ended when it printed none
  //@ ensures errors.length === 0 ==> \result === fallback
  //@ ensures errors.length !== 0 ==> \result === errors.join("; ")
  return errors.length === 0 ? fallback : errors.join("; ");
}

/** Whether the project lacks `file` or holds it with other text. */
export function drifts(file: GeneratedFile): boolean {
  return !file.committed || file.committedText !== file.text;
}

/** The names of `files` from the one at `from` on that drift, in order, one per file: the list driftedNames returns. */
export function driftedFrom(files: GeneratedFile[], from: number): string[] {
  //@ type from nat
  //@ decreases files.length - from
  return from < files.length ? (drifts(files[from]!) ? [files[from]!.name] : []).concat(driftedFrom(files, from + 1)) : [];
}

/** The names of `files` that the project lacks or holds with other text, in order. */
export function driftedNames(files: GeneratedFile[]): string[] {
  // Drift is reported once, in order, for each generated Lean file the project lacks or holds with other text, and for no other file
  //@ ensures \result === driftedFrom(files, 0)
  //@ type i nat
  const names: string[] = [];
  for (let i = 0; i < files.length; i++) {
    //@ invariant i <= files.length
    //@ invariant names.concat(driftedFrom(files, i)) === driftedFrom(files, 0)
    //@ decreases files.length - i
    const file = files[i]!;
    if (drifts(file)) names.push(file.name);
  }
  return names;
}

// pdd_spot: trim removes each of its 25 characters from both ends: tab, the line terminators, every space and the byte order mark.
//@ ensures \result === "x"
export function spotTrimmedCharacters(): string {
  return trimText("\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
    + "x" + "\ufeff\u3000\u205f\u202f\u2029\u2028\u200a\u2009\u2008\u2007\u2006\u2005\u2004\u2003\u2002\u2001\u2000\u1680\u00a0 \r\f\v\n\t");
}

// pdd_spot: trim keeps the next line character, the zero width space, the word joiner and the Mongolian vowel separator.
//@ ensures \result === 9
export function spotKeptCharacters(): number {
  const kept = trimText("\u0085\u200b\u2060\u180ea\u0085\u200b\u2060\u180e");
  return kept.length;
}

// pdd_spot: trim removes tabs, spaces and a carriage return from both ends and keeps the spaces inside.
//@ ensures \result === "WARNING: x y"
export function spotTrimmedLine(): string {
  return trimText("\t WARNING: x y \r");
}

// pdd_spot: a line of nothing but characters trim removes trims to nothing.
//@ ensures \result === ""
export function spotTrimmedBlank(): string {
  return trimText(" \t\u3000\r ");
}

// pdd_spot: an indented warning and one after a byte order mark are reported, in order, with the text after the marker trimmed.
//@ ensures \result.length === 2
//@ ensures \result[0] === "=== on objects"
//@ ensures \result[1] === "x"
export function spotWarningsReported(): string[] {
  return markedTexts(["note: fine", "  WARNING:   === on objects  ", "\ufeffWARNING:x"], "WARNING:");
}

// pdd_spot: two warnings that say the same, with another between them, are each reported, in the order they came.
//@ ensures \result.length === 3
//@ ensures \result[0] === "a"
//@ ensures \result[1] === "b"
//@ ensures \result[2] === "a"
export function spotWarningsInOrder(): string[] {
  return markedTexts(["WARNING: a", "note", "WARNING: b", "  WARNING:a "], "WARNING:");
}

// pdd_spot: a lower-case warning, a marker after other text, and a marker without its colon are not warnings.
//@ ensures \result.length === 0
export function spotNotWarnings(): string[] {
  return markedTexts(["warning: lower case", "a WARNING: later", "WARNING"], "WARNING:");
}

// pdd_spot: a warning with nothing after the marker is still reported, as an empty text.
//@ ensures \result.length === 1
//@ ensures \result[0] === ""
export function spotEmptyWarning(): string[] {
  return markedTexts(["WARNING:   "], "WARNING:");
}

// pdd_spot: a failed run's error lines are joined with semicolons.
//@ ensures \result === "a; b"
export function spotErrorsJoined(): string {
  return reasonOf(["a", "b"], "exited 1");
}

// pdd_spot: a failed run with one error line is explained by that line alone.
//@ ensures \result === "a"
export function spotOneError(): string {
  return reasonOf(["a"], "exited 1");
}

// pdd_spot: a failed run that printed no error line is explained by how it ended.
//@ ensures \result === "exited 1"
export function spotReasonFallback(): string {
  return reasonOf([], "exited 1");
}

// pdd_spot: files the project lacks drift though their text is what was generated, an edited file drifts, a file held as generated doesn't, and two files with one name are both reported, in order.
//@ ensures \result.length === 3
//@ ensures \result[0] === "a.def.lean"
//@ ensures \result[1] === "a.types.lean"
//@ ensures \result[2] === "a.def.lean"
export function spotDrifted(): string[] {
  return driftedNames([
    { name: "a.def.lean", text: "x", committed: false, committedText: "x" },
    { name: "b.def.lean", text: "x", committed: true, committedText: "x" },
    { name: "a.types.lean", text: "x", committed: true, committedText: "x " },
    { name: "a.def.lean", text: "", committed: false, committedText: "" },
  ]);
}

// pdd_spot: generated files the project holds with the same text don't drift, even when that text is empty.
//@ ensures \result.length === 0
export function spotNotDrifted(): string[] {
  return driftedNames([
    { name: "a.def.lean", text: "x", committed: true, committedText: "x" },
    { name: "a.types.lean", text: "", committed: true, committedText: "" },
  ]);
}
