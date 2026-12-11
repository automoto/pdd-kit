/**
 * How `pdd-kit tool verus scaffold` reads a crate's Cargo.toml and where it declares the crate's spec module, kept apart
 * from the files it reads and writes so that it is proved with LemmaScript.
 *
 * Scaffold adds three things to a manifest, each only when it is missing: the `vstd` dependency, `verify = true` under
 * `[package.metadata.verus]`, and the cfg lint under `[lints.rust]`. It reads a manifest by its lines, split at `\n`: a
 * table runs from its header line to the next line whose first character other than white space is `[`. White space is
 * the 25 characters JavaScript's `\s` and `trim` count. The pure functions below are the specification, and run only in
 * this file's proofs; the functions scaffold runs are loops.
 *
 * The rules decide from what they are given: reading and writing the files is scaffold's, and isn't proved. A manifest
 * splits only at `\n`, as TOML's lines do (a CRLF line ends in white space); U+2028 and U+2029 are characters of a
 * line, where the regular expressions scaffold read with before began a new line at them.
 *
 * The proof counts Unicode characters where Node counts UTF-16 code units. The answers carry over when every key, mark
 * and header the callers pass is ASCII, as they are, and `withDeclaration`'s `header` stands at the same place in the
 * text for both: the caller finds it in UTF-16 code units, so on a crate root with an astral character before it the
 * number differs from the proof's, and Node's answer is checked by `test/scaffold-rules-domain.test.ts`. A line with an
 * unpaired surrogate has no value in the proof, and is checked in Node only, by the same test.
 */

/** Which test a line passes: it sets the key, sets it to true, sets it to true and nothing after, or holds the key. */
export type LineTest = "sets" | "true" | "trueLine" | "holds";

/** What scaffold does to a manifest: each thing it adds, and each setting it only notes for a person. */
export interface ManifestPlan {
  addVstd: boolean;
  addVerify: boolean;
  noteVerify: boolean;
  noteWorkspaceLints: boolean;
  addLint: boolean;
  noteUnexpectedCfgs: boolean;
}

/** Whether `c` is one of the 25 characters JavaScript's `\s` and `trim` count as white space. */
//@ pure
export function isSpace(c: string): boolean {
  // Note: a call is the function itself, which the scans' proofs rely on.
  //@ ensures \result === isSpace(c)
  return (
    c === " " ||
    c === "\t" ||
    c === "\n" ||
    c === "\u000b" ||
    c === "\u000c" ||
    c === "\r" ||
    c === "\u00a0" ||
    c === "\u1680" ||
    c === "\u2000" ||
    c === "\u2001" ||
    c === "\u2002" ||
    c === "\u2003" ||
    c === "\u2004" ||
    c === "\u2005" ||
    c === "\u2006" ||
    c === "\u2007" ||
    c === "\u2008" ||
    c === "\u2009" ||
    c === "\u200a" ||
    c === "\u2028" ||
    c === "\u2029" ||
    c === "\u202f" ||
    c === "\u205f" ||
    c === "\u3000" ||
    c === "\ufeff"
  );
}

/** The first index from `i` whose character isn't white space, or the length of `text` when there is none. */
//@ pure
export function spaceEnd(text: string, i: number): number {
  //@ type \result nat
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return i;
  if (isSpace(text.slice(i, i + 1))) return spaceEnd(text, i + 1);
  return i;
}

/** The first index at or before `j` from which every character up to `j` is white space. */
//@ pure
export function spaceStart(text: string, j: number): number {
  //@ type \result nat
  //@ type j nat
  //@ decreases j
  if (j === 0) return 0;
  if (isSpace(text.slice(j - 1, j))) return spaceStart(text, j - 1);
  return j;
}

/** `line` without the white space at either end, as JavaScript's `trim` gives it. */
//@ pure
export function trimmedOf(line: string): string {
  const start = spaceEnd(line, 0);
  const stop = spaceStart(line, line.length);
  return start < stop ? line.slice(start, stop) : "";
}

/** Whether, after its leading white space, `line` starts with `key`, then white space, then one of `marks`. */
//@ pure
export function setsKey(line: string, key: string, marks: string): boolean {
  const first = spaceEnd(line, 0);
  if (line.slice(first, first + key.length) !== key) return false;
  const after = spaceEnd(line, first + key.length);
  return after < line.length && marks.indexOf(line.slice(after, after + 1)) >= 0;
}

/**
 * Whether, after its leading white space, `line` reads `key`, white space, `=`, white space and `true`; with
 * `wholeLine`, only white space may follow.
 */
//@ pure
export function setsTrue(line: string, key: string, wholeLine: boolean): boolean {
  const first = spaceEnd(line, 0);
  if (line.slice(first, first + key.length) !== key) return false;
  const equals = spaceEnd(line, first + key.length);
  if (line.slice(equals, equals + 1) !== "=") return false;
  const value = spaceEnd(line, equals + 1);
  if (line.slice(value, value + 4) !== "true") return false;
  return !wholeLine || spaceEnd(line, value + 4) === line.length;
}

/** Whether `line` passes `test` for `key`; `marks` are the characters that may follow a key that is set. */
//@ pure
export function lineHas(line: string, test: LineTest, key: string, marks: string): boolean {
  if (test === "sets") return setsKey(line, key, marks);
  if (test === "true") return setsTrue(line, key, false);
  if (test === "trueLine") return setsTrue(line, key, true);
  return line.indexOf(key) >= 0;
}

/** Whether the first character of `line` other than white space is `[`, which opens a table. */
//@ pure
export function opensTable(line: string): boolean {
  const first = spaceEnd(line, 0);
  return line.slice(first, first + 1) === "[";
}

/** The index of the first line from `i` that is `[header]` once trimmed, or -1 when there is none. */
//@ pure
export function headerFrom(lines: string[], header: string, i: number): number {
  //@ type i nat
  //@ decreases lines.length - i
  if (i >= lines.length) return 0 - 1;
  if (trimmedOf(lines[i]!) === "[" + header + "]") return i;
  return headerFrom(lines, header, i + 1);
}

/** The index of the first line from `i` that opens a table, or the number of lines when there is none. */
//@ pure
export function tableEndFrom(lines: string[], i: number): number {
  //@ type \result nat
  //@ type i nat
  //@ decreases lines.length - i
  if (i >= lines.length) return lines.length;
  if (opensTable(lines[i]!)) return i;
  return tableEndFrom(lines, i + 1);
}

/** Whether a line from index `i` up to `j` passes `test` for `key`. */
//@ pure
export function anyLineFrom(lines: string[], i: number, j: number, test: LineTest, key: string, marks: string): boolean {
  //@ type i nat
  //@ type j nat
  //@ decreases j - i
  if (i >= j || i >= lines.length) return false;
  if (lineHas(lines[i]!, test, key, marks)) return true;
  return anyLineFrom(lines, i + 1, j, test, key, marks);
}

/** The first index from `i` whose character isn't white space, or the length of `text`. */
function skipSpace(text: string, i: number): number {
  //@ type \result nat
  //@ type i nat
  //@ type k nat
  //@ ensures \result === spaceEnd(text, i)
  let k = i;
  let more = k < text.length && isSpace(text.slice(k, k + 1));
  while (more) {
    //@ invariant i <= k
    //@ invariant spaceEnd(text, k) === spaceEnd(text, i)
    //@ invariant more === (k < text.length && isSpace(text.slice(k, k + 1)))
    //@ decreases text.length - k
    k = k + 1;
    more = k < text.length && isSpace(text.slice(k, k + 1));
  }
  return k;
}

/** The first index at or before `j` from which every character up to `j` is white space. */
function skipSpaceBack(text: string, j: number): number {
  //@ type \result nat
  //@ type j nat
  //@ type k nat
  //@ ensures \result === spaceStart(text, j)
  let k = j;
  let more = k > 0 && isSpace(text.slice(k - 1, k));
  while (more && k > 0) {
    //@ invariant k <= j
    //@ invariant spaceStart(text, k) === spaceStart(text, j)
    //@ invariant more === (k > 0 && isSpace(text.slice(k - 1, k)))
    //@ decreases k
    k = k - 1;
    more = k > 0 && isSpace(text.slice(k - 1, k));
  }
  return k;
}

/** `line` without the white space at either end. */
export function trimmed(line: string): string {
  // The trim rule takes off the white space at both ends of a line that JavaScript's trim takes off, and nothing else
  //@ ensures \result === trimmedOf(line)
  const start = skipSpace(line, 0);
  const stop = skipSpaceBack(line, line.length);
  return start < stop ? line.slice(start, stop) : "";
}

/** Whether `line` passes `test` for `key`, with `marks` the characters that may follow a key that is set. */
export function passes(line: string, test: LineTest, key: string, marks: string): boolean {
  // The line rule reads a key at the start of a line after white space, and a value after white space and =, as the manifest regular expressions read one line
  //@ ensures \result === lineHas(line, test, key, marks)
  if (test === "holds") return line.indexOf(key) >= 0;
  const first = skipSpace(line, 0);
  if (line.slice(first, first + key.length) !== key) return false;
  const after = skipSpace(line, first + key.length);
  if (test === "sets") return after < line.length && marks.indexOf(line.slice(after, after + 1)) >= 0;
  if (line.slice(after, after + 1) !== "=") return false;
  const value = skipSpace(line, after + 1);
  if (line.slice(value, value + 4) !== "true") return false;
  return test === "true" || skipSpace(line, value + 4) === line.length;
}

/** The index of the line that is `[header]` once trimmed, the first one, or -1 when there is none. */
export function tableStart(lines: string[], header: string): number {
  //@ type k nat
  // The table rule finds a table at the first line that is its header once trimmed
  //@ ensures \result === headerFrom(lines, header, 0)
  let k = 0;
  let more = k < lines.length;
  if (more) more = trimmed(lines[k]!) !== "[" + header + "]";
  while (more) {
    //@ invariant k <= lines.length
    //@ invariant headerFrom(lines, header, k) === headerFrom(lines, header, 0)
    //@ invariant more === (k < lines.length && trimmedOf(lines[k]) !== "[" + header + "]")
    //@ decreases lines.length - k
    k = k + 1;
    more = k < lines.length;
    if (more) more = trimmed(lines[k]!) !== "[" + header + "]";
  }
  return k < lines.length ? k : 0 - 1;
}

/** Whether the first character of `line` other than white space is `[`. */
function opensTableNow(line: string): boolean {
  //@ ensures \result === opensTable(line)
  const first = skipSpace(line, 0);
  return line.slice(first, first + 1) === "[";
}

/** The index of the first line after `start` that opens a table, or the number of lines. */
export function tableEnd(lines: string[], start: number): number {
  //@ type start nat
  //@ type k nat
  //@ requires start < lines.length
  // The table rule ends a table at the next line whose first character other than white space is [, or at the end
  //@ ensures \result === tableEndFrom(lines, start + 1)
  let k = start + 1;
  let more = k < lines.length;
  if (more) more = !opensTableNow(lines[k]!);
  while (more) {
    //@ invariant start + 1 <= k && k <= lines.length
    //@ invariant tableEndFrom(lines, k) === tableEndFrom(lines, start + 1)
    //@ invariant more === (k < lines.length && !opensTable(lines[k]))
    //@ decreases lines.length - k
    k = k + 1;
    more = k < lines.length;
    if (more) more = !opensTableNow(lines[k]!);
  }
  return k;
}

/** Whether a line from index `start` up to `stop` passes `test` for `key`. */
export function anyLine(lines: string[], start: number, stop: number, test: LineTest, key: string, marks: string): boolean {
  //@ type start nat
  //@ type stop nat
  //@ type k nat
  //@ ensures \result === anyLineFrom(lines, start, stop, test, key, marks)
  let k = start;
  let more = k < stop && k < lines.length;
  if (more) more = !passes(lines[k]!, test, key, marks);
  while (more) {
    //@ invariant start <= k
    //@ invariant anyLineFrom(lines, k, stop, test, key, marks) === anyLineFrom(lines, start, stop, test, key, marks)
    //@ invariant more === (k < stop && k < lines.length && !lineHas(lines[k], test, key, marks))
    //@ decreases stop - k
    k = k + 1;
    more = k < stop && k < lines.length;
    if (more) more = !passes(lines[k]!, test, key, marks);
  }
  return k < stop && k < lines.length;
}

/**
 * What scaffold does to a manifest, from what it holds: whether `[dependencies]` sets vstd, whether
 * `[package.metadata.verus]` sets verify to true or to anything, whether `[lints]` takes the workspace's lints, and
 * whether there is a `[lints.rust]`, it already names the cfg refuted tests use, or it sets unexpected_cfgs.
 */
export function manifestPlan(hasVstd: boolean, verifyTrue: boolean, verifySet: boolean, workspaceLints: boolean, hasRustLints: boolean, mentionsRefute: boolean, setsUnexpectedCfgs: boolean): ManifestPlan {
  // The scaffold rule adds vstd, verify = true and the cfg lint only where each is missing, and only notes a verify or lint setting that is there already
  //@ ensures \result.addVstd === !hasVstd
  //@ ensures \result.addVerify === (!verifyTrue && !verifySet)
  //@ ensures \result.noteVerify === (!verifyTrue && verifySet)
  //@ ensures \result.noteWorkspaceLints === workspaceLints
  //@ ensures \result.addLint === (!workspaceLints && (!hasRustLints || (!mentionsRefute && !setsUnexpectedCfgs)))
  //@ ensures \result.noteUnexpectedCfgs === (!workspaceLints && hasRustLints && !mentionsRefute && setsUnexpectedCfgs)
  const lintsOwn = !workspaceLints;
  const freshLint = !hasRustLints || (!mentionsRefute && !setsUnexpectedCfgs);
  return {
    addVstd: !hasVstd,
    addVerify: !verifyTrue && !verifySet,
    noteVerify: !verifyTrue && verifySet,
    noteWorkspaceLints: workspaceLints,
    addLint: lintsOwn && freshLint,
    noteUnexpectedCfgs: lintsOwn && hasRustLints && !mentionsRefute && setsUnexpectedCfgs,
  };
}

/**
 * The crate root `text` with `declaration` after its header, which ends at index `header`: first, with a blank line
 * after it, when `header` is 0; otherwise after the line the header ends on, with a blank line before it and one after
 * it unless one is there.
 */
export function withDeclaration(text: string, header: number, declaration: string): string {
  //@ type header nat
  //@ requires header <= text.length
  // The spec module rule puts the declaration first in a root with no header, and otherwise right after the line its doc comments and inner attributes end on, keeping the text around it
  //@ ensures header === 0 ==> \result === declaration + "\n" + text
  //@ ensures header !== 0 && text.slice(header).indexOf("\n") < 0 ==> \result === text + "\n" + declaration + "\n"
  //@ ensures header !== 0 && text.slice(header).indexOf("\n") >= 0 && text.slice(header + text.slice(header).indexOf("\n") + 1, header + text.slice(header).indexOf("\n") + 2) === "\n" ==> \result === text.slice(0, header + text.slice(header).indexOf("\n") + 1) + "\n" + declaration + text.slice(header + text.slice(header).indexOf("\n") + 1)
  //@ ensures header !== 0 && text.slice(header).indexOf("\n") >= 0 && text.slice(header + text.slice(header).indexOf("\n") + 1, header + text.slice(header).indexOf("\n") + 2) !== "\n" ==> \result === text.slice(0, header + text.slice(header).indexOf("\n") + 1) + "\n" + declaration + "\n" + text.slice(header + text.slice(header).indexOf("\n") + 1)
  if (header === 0) return declaration + "\n" + text;
  const lineEnd = text.slice(header).indexOf("\n");
  if (lineEnd < 0) return text + "\n" + declaration + "\n";
  const cut = header + lineEnd + 1;
  return text.slice(0, cut) + "\n" + declaration + (text.slice(cut, cut + 1) === "\n" ? "" : "\n") + text.slice(cut);
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by scaffold-rules.test.ts.
// They sit here, beside the pure functions the contracts name, as process-stat-rules.ts's do, so the contracts never
// have to be carried into another module.

// pdd_spot: a header line is found with white space, a tab and a no-break space around it.
//@ ensures \result === "[lints]"
export function spotTrimmedHeader(): string {
  return trimmed("\t [lints] \u00a0");
}

// pdd_spot: a line of white space trims to nothing.
//@ ensures \result === ""
export function spotTrimmedBlank(): string {
  return trimmed("  \t ");
}

// pdd_spot: the table starts at its header line, indented and with white space after it.
//@ ensures \result === 2
export function spotTableStart(): number {
  const lines = ["[package]", "name = \"shop\"", " [dependencies] ", "serde = \"1\""];
  return tableStart(lines, "dependencies");
}

// pdd_spot: a manifest with no such table gives -1.
//@ ensures \result === 0 - 1
export function spotNoTable(): number {
  const lines = ["[package]", "name = \"shop\""];
  return tableStart(lines, "dependencies");
}

// pdd_spot: with the header twice, the table is the first one.
//@ ensures \result === 0
export function spotFirstOfTwoHeaders(): number {
  const lines = ["[dependencies]", "serde = \"1\"", "[dependencies]", "vstd = \"0.0\""];
  return tableStart(lines, "dependencies");
}

// pdd_spot: a table ends at the next line that opens one, after its white space.
//@ ensures \result === 2
export function spotTableEnd(): number {
  const lines = ["[dependencies]", "serde = \"1\"", "  [lints]", "workspace = true"];
  return tableEnd(lines, 0);
}

// pdd_spot: the last table ends at the end of the manifest.
//@ ensures \result === 2
export function spotLastTableEnd(): number {
  const lines = ["[dependencies]", "serde = \"1\""];
  return tableEnd(lines, 0);
}

// pdd_spot: vstd is set with = or with a dotted key, after white space.
//@ ensures \result === true
export function spotVstdSet(): boolean {
  return passes("  vstd = { git = \"x\" }", "sets", "vstd", "=.") && passes("vstd.workspace = true", "sets", "vstd", "=.");
}

// pdd_spot: a longer key, a comment and a key with no value don't set vstd.
//@ ensures \result === false
export function spotVstdNotSet(): boolean {
  return passes("vstdx = \"1\"", "sets", "vstd", "=.") || passes("# vstd = \"1\"", "sets", "vstd", "=.") || passes("vstd", "sets", "vstd", "=.");
}

// pdd_spot: verify = true counts with white space after it, and not with a comment after it or set to false.
//@ ensures \result === true
export function spotVerifyTrue(): boolean {
  return passes("verify = true \t", "trueLine", "verify", "") && !passes("verify = true # on", "trueLine", "verify", "") && !passes("verify = false", "trueLine", "verify", "");
}

// pdd_spot: workspace = true counts with a comment after it.
//@ ensures \result === true
export function spotWorkspaceTrue(): boolean {
  return passes("workspace = true # inherit", "true", "workspace", "");
}

// pdd_spot: the lint table mentions pdd_refute anywhere in a line.
//@ ensures \result === true
export function spotMentionsRefute(): boolean {
  return passes("unexpected_cfgs = { check-cfg = ['cfg(pdd_refute, values(any()))'] }", "holds", "pdd_refute", "");
}

// pdd_spot: a line sets vstd inside the dependencies table, and none does in the lines after it.
//@ ensures \result === true
export function spotVstdInTable(): boolean {
  const lines = ["[dependencies]", "vstd = \"0.0\"", "[lints]", "x = 1"];
  return anyLine(lines, 1, 2, "sets", "vstd", "=.") && !anyLine(lines, 2, 4, "sets", "vstd", "=.");
}

// pdd_spot: a line that sets vstd just past the range isn't read.
//@ ensures \result === false
export function spotLineAtEndNotRead(): boolean {
  const lines = ["[dependencies]", "serde = \"1\"", "vstd = \"0.0\""];
  return anyLine(lines, 1, 2, "sets", "vstd", "=.");
}

// pdd_spot: a manifest with none of the three gets all three, and no note.
//@ ensures \result === true
export function spotFreshManifest(): boolean {
  const plan = manifestPlan(false, false, false, false, false, false, false);
  return plan.addVstd && plan.addVerify && plan.addLint && !plan.noteVerify && !plan.noteWorkspaceLints && !plan.noteUnexpectedCfgs;
}

// pdd_spot: a manifest set up already gets nothing, and no note.
//@ ensures \result === true
export function spotSetUpManifest(): boolean {
  const plan = manifestPlan(true, true, true, false, true, true, false);
  return !plan.addVstd && !plan.addVerify && !plan.addLint && !plan.noteVerify && !plan.noteWorkspaceLints && !plan.noteUnexpectedCfgs;
}

// pdd_spot: verify set to false is noted, never set to true.
//@ ensures \result === true
export function spotVerifyFalseNoted(): boolean {
  const plan = manifestPlan(true, false, true, false, true, true, false);
  return !plan.addVerify && plan.noteVerify;
}

// pdd_spot: a crate that takes its workspace's lints gets a note and no lint table.
//@ ensures \result === true
export function spotWorkspaceLintsNoted(): boolean {
  const plan = manifestPlan(true, true, true, true, false, false, false);
  return !plan.addLint && plan.noteWorkspaceLints && !plan.noteUnexpectedCfgs;
}

// pdd_spot: a [lints.rust] that sets unexpected_cfgs without pdd_refute is noted, never edited.
//@ ensures \result === true
export function spotUnexpectedCfgsNoted(): boolean {
  const plan = manifestPlan(true, true, true, false, true, false, true);
  return !plan.addLint && plan.noteUnexpectedCfgs;
}

// pdd_spot: a [lints.rust] that mentions pdd_refute is left as it is, though it sets unexpected_cfgs too.
//@ ensures \result === true
export function spotRefuteMentionedKept(): boolean {
  const plan = manifestPlan(true, true, true, false, true, true, true);
  return !plan.addLint && !plan.noteUnexpectedCfgs;
}

// pdd_spot: the workspace's lints come first: only they are noted, whatever [lints.rust] holds.
//@ ensures \result === true
export function spotWorkspaceLintsFirst(): boolean {
  const plan = manifestPlan(true, true, true, true, true, false, true);
  return plan.noteWorkspaceLints && !plan.noteUnexpectedCfgs && !plan.addLint;
}

// pdd_spot: a [lints.rust] with neither pdd_refute nor unexpected_cfgs gets the lint.
//@ ensures \result === true
export function spotRustLintsWithoutCfgs(): boolean {
  const plan = manifestPlan(true, true, true, false, true, false, false);
  return plan.addLint && !plan.noteUnexpectedCfgs;
}

// pdd_spot: a root with no header gets the declaration first.
//@ ensures \result === "#[cfg(verus_only)]\nmod verus_specs;\n\npub mod handlers;\n"
export function spotNoHeader(): string {
  return withDeclaration("pub mod handlers;\n", 0, "#[cfg(verus_only)]\nmod verus_specs;\n");
}

// pdd_spot: the declaration goes after the line an inner attribute ends on, with a blank line on each side.
//@ ensures \result === "//! Shop.\n#![allow(dead_code)]\n\n#[cfg(verus_only)]\nmod verus_specs;\n\npub mod handlers;\n"
export function spotAfterAttribute(): string {
  return withDeclaration("//! Shop.\n#![allow(dead_code)]\npub mod handlers;\n", 30, "#[cfg(verus_only)]\nmod verus_specs;\n");
}

// pdd_spot: a blank line already after the header isn't doubled.
//@ ensures \result === "//! Shop.\n\n#[cfg(verus_only)]\nmod verus_specs;\n\npub mod handlers;\n"
export function spotBlankLineKept(): string {
  return withDeclaration("//! Shop.\n\npub mod handlers;\n", 9, "#[cfg(verus_only)]\nmod verus_specs;\n");
}

// pdd_spot: a root that is all header gets the declaration at its end.
//@ ensures \result === "#![no_std]\n#[cfg(verus_only)]\nmod verus_specs;\n\n"
export function spotHeaderOnly(): string {
  return withDeclaration("#![no_std]", 10, "#[cfg(verus_only)]\nmod verus_specs;\n");
}
