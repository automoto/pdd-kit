/**
 * The rules of the Lean marker scan, as functions of plain values. `blankLean` blanks Lean's comments and strings, and
 * keeps every other character and every newline where it was, so the lines it gives are the file's lines. The other
 * rules read one blanked line: the watched words it uses, and whether it uses a local or scoped instance or a
 * set_option of a watched option. The last reads the file's own line, for a hidden character. markers.ts splits the
 * lines and reports what these find.
 */

/** Where the scan is in Lean source: inside `depth` block comments, in a `mode` of {@link lexStep}'s. */
export type LexState = { depth: number; mode: number };

/** Whether `c` is a character of `\w`: an ASCII letter, a digit or `_`. */
//@ pure
function isWordCharacter(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isWordCharacter(c)
  return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}

/** Whether `c` can be in a word: a character of `\w`, or `'`. */
//@ pure
function isNameCharacter(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isNameCharacter(c)
  return isWordCharacter(c) || c === "'";
}

/**
 * The state after the character `c`, whose next character is `next` ("" at the end), from `state`. Mode 0 is code, or
 * the inside of a block comment when `depth` is above 0; 1 is a line comment; 2 a string; 3 the character after a
 * backslash in a string; and 4 the second character of a block comment's `/-` or `-/`.
 */
//@ pure
function lexStep(state: LexState, c: string, next: string): LexState {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === lexStep(state, c, next)
  if (state.mode === 4) return { depth: state.depth, mode: 0 };
  if (state.mode === 3) return { depth: state.depth, mode: 2 };
  if (state.mode === 2) return { depth: state.depth, mode: c === "\\" ? 3 : c === "\"" ? 0 : 2 };
  if (state.mode === 1) return { depth: state.depth, mode: c === "\n" ? 0 : 1 };
  if (c === "/" && next === "-") return { depth: state.depth + 1, mode: 4 };
  if (state.depth > 0 && c === "-" && next === "/") return { depth: state.depth - 1, mode: 4 };
  if (state.depth > 0) return state;
  if (c === "-" && next === "-") return { depth: state.depth, mode: 1 };
  if (c === "\"") return { depth: state.depth, mode: 2 };
  return state;
}

/** The state before character `k` of `source`. */
//@ pure
export function lexStateAt(source: string, k: number): LexState {
  //@ type k nat
  //@ decreases k
  if (k === 0) return { depth: 0, mode: 0 };
  return lexStep(lexStateAt(source, k - 1), source.slice(k - 1, k), source.slice(k, k + 1));
}

/**
 * What the scan reads in place of the character `c`, whose next character is `next`, in `state`: a newline for a
 * newline; `c` itself in code, where a string's quotes are code; and a space for every other character of a comment or
 * a string.
 */
//@ pure
export function blankCharacter(state: LexState, c: string, next: string): string {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === blankCharacter(state, c, next)
  if (c === "\n") return "\n";
  if (state.mode === 0 && state.depth === 0 && !(c === "/" && next === "-") && !(c === "-" && next === "-")) return c;
  if (state.mode === 2 && c === "\"") return c;
  return " ";
}

/**
 * `source` with its comments and strings blanked, and every other character and every newline where it was. The
 * comments and strings are those {@link lexStep} reads: `--` line comments, nested `/-` `-/` block comments, and `"`
 * strings with backslash escapes. A character literal such as `'"'` is read as code with a string after it, and a raw
 * string such as `r"\"` as an ordinary string, so the scan can miss what follows either.
 */
export function blankLean(source: string): string {
  //@ type i nat
  // The Lean marker scan reports every watched word outside the comments and strings it reads, on the line where it appears
  //@ ensures \result.length === source.length
  //@ ensures forall(k: nat, k < source.length ==> (\result.slice(k, k + 1) === "\n" <==> source.slice(k, k + 1) === "\n"))
  //@ ensures forall(k: nat, k < source.length ==> \result.slice(k, k + 1) === blankCharacter(lexStateAt(source, k), source.slice(k, k + 1), source.slice(k + 1, k + 2)))
  let state: LexState = { depth: 0, mode: 0 };
  let out = "";
  let i = 0;
  while (i < source.length) {
    //@ invariant i <= source.length
    //@ invariant out.length === i
    //@ invariant state === lexStateAt(source, i)
    //@ invariant forall(k: nat, k < i ==> out.slice(k, k + 1) === blankCharacter(lexStateAt(source, k), source.slice(k, k + 1), source.slice(k + 1, k + 2)))
    //@ decreases source.length - i
    const c = source.slice(i, i + 1);
    const next = source.slice(i + 1, i + 2);
    out = out + blankCharacter(state, c, next);
    state = lexStep(state, c, next);
    i = i + 1;
  }
  return out;
}

/** Where the run of word characters (letters, digits, `_` and `'`) that starts at `p` in `line` ends. */
//@ pure
export function nameEnd(line: string, p: number): number {
  //@ type p nat
  //@ decreases line.length - p
  if (p >= line.length || !isNameCharacter(line.slice(p, p + 1))) return p;
  return nameEnd(line, p + 1);
}

/** Whether a word starts at `p` in `line`: a letter or `_` there, after neither a word character nor `.` nor `«`. */
//@ pure
export function wordStartsAt(line: string, p: number): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === wordStartsAt(line, p)
  const c = line.slice(p, p + 1);
  const before = p === 0 ? "" : line.slice(p - 1, p);
  return c !== "" && isWordCharacter(c) && "0123456789".indexOf(c) < 0 && !isNameCharacter(before) && before !== "." && before !== "«";
}

/** The end of the word that starts at `p` in `line`, as {@link nameEnd} says. */
function wordEnd(line: string, p: number): number {
  //@ type p nat
  //@ type end nat
  //@ ensures \result === nameEnd(line, p)
  let end = p;
  let more = end < line.length && isNameCharacter(line.slice(end, end + 1));
  while (more) {
    //@ invariant end >= p
    //@ invariant nameEnd(line, end) === nameEnd(line, p)
    //@ invariant more <==> end < line.length && isNameCharacter(line.slice(end, end + 1))
    //@ decreases line.length - end
    end = end + 1;
    more = end < line.length && isNameCharacter(line.slice(end, end + 1));
  }
  return end;
}

/**
 * The names in `watched` that `line` uses as words, each once, in the order they first appear. A word is what
 * {@link wordStartsAt} and {@link nameEnd} read: ASCII letters, digits, `_` and `'`, starting with a letter or `_`, after
 * neither one of those nor `.` nor `«`. So `Foo.sorry` and `«sorry»` don't use `sorry`, and neither does `x_sorry`.
 */
export function watchedWords(line: string, watched: string[]): string[] {
  //@ type i nat
  // The Lean marker scan reports every watched word outside the comments and strings it reads, on the line where it appears
  //@ ensures forall(j: nat, j < watched.length ==> (\result.includes(watched[j]) <==> exists(p: nat, p < line.length && wordStartsAt(line, p) && line.slice(p, nameEnd(line, p)) === watched[j])))
  // Note: only watched words, each once, so markers.ts reports a word once on a line however often the line uses it.
  //@ ensures forall(j: nat, j < \result.length ==> watched.includes(\result[j]))
  //@ ensures forall(j: nat, j < \result.length ==> forall(m: nat, m < j ==> \result[m] !== \result[j]))
  let found: string[] = [];
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant forall(j: nat, j < watched.length ==> (found.includes(watched[j]) <==> exists(p: nat, p < i && wordStartsAt(line, p) && line.slice(p, nameEnd(line, p)) === watched[j])))
    //@ invariant forall(j: nat, j < found.length ==> watched.includes(found[j]))
    //@ invariant forall(j: nat, j < found.length ==> forall(m: nat, m < j ==> found[m] !== found[j]))
    //@ decreases line.length - i
    if (wordStartsAt(line, i)) {
      const end = wordEnd(line, i);
      const word = line.slice(i, end);
      if (watched.includes(word) && !found.includes(word)) found = [...found, word];
    }
    i = i + 1;
  }
  return found;
}

/** Where the run of characters of `spaces` that starts at `p` in `line` ends. */
//@ pure
export function spaceEnd(line: string, p: number, spaces: string): number {
  //@ type p nat
  //@ decreases line.length - p
  if (p >= line.length || spaces.indexOf(line.slice(p, p + 1)) < 0) return p;
  return spaceEnd(line, p + 1, spaces);
}

/** The end of the run of characters of `spaces` that starts at `p` in `line`, as {@link spaceEnd} says. */
function spacesEnd(line: string, p: number, spaces: string): number {
  //@ type p nat
  //@ type end nat
  //@ ensures \result === spaceEnd(line, p, spaces)
  let end = p;
  while (end < line.length && spaces.indexOf(line.slice(end, end + 1)) >= 0) {
    //@ invariant end >= p
    //@ invariant spaceEnd(line, end, spaces) === spaceEnd(line, p, spaces)
    //@ decreases line.length - end
    end = end + 1;
  }
  return end;
}

/** Whether `keyword` starts at `p` in `line`, after a character that isn't one of `\w`, and spaces follow it. */
//@ pure
function keywordAt(line: string, p: number, keyword: string, spaces: string): boolean {
  //@ type p nat
  return line.slice(p, p + keyword.length) === keyword && (p === 0 || !isWordCharacter(line.slice(p - 1, p))) && spaceEnd(line, p + keyword.length, spaces) > p + keyword.length;
}

/** Whether `keyword`, then spaces, then the word `instance` start at `p` in `line`. */
//@ pure
export function instanceAfterAt(line: string, p: number, keyword: string, spaces: string): boolean {
  //@ type p nat
  const after = spaceEnd(line, p + keyword.length, spaces);
  return keywordAt(line, p, keyword, spaces) && line.slice(after, after + 8) === "instance" && !isWordCharacter(line.slice(after + 8, after + 9));
}

/** Whether `keyword`, then spaces, then the word `instance` start at `p` in `line`, as {@link instanceAfterAt} says. */
function instanceFollows(line: string, p: number, keyword: string, spaces: string): boolean {
  //@ type p nat
  //@ ensures \result === instanceAfterAt(line, p, keyword, spaces)
  if (line.slice(p, p + keyword.length) !== keyword || !(p === 0 || !isWordCharacter(line.slice(p - 1, p)))) return false;
  const after = spacesEnd(line, p + keyword.length, spaces);
  return after > p + keyword.length && line.slice(after, after + 8) === "instance" && !isWordCharacter(line.slice(after + 8, after + 9));
}

/**
 * Whether `line` uses a local or scoped instance: `local` or `scoped`, then spaces, then the word `instance`, all on
 * this one line, with `spaces` the characters that `\s` reads as spaces.
 */
export function usesLocalInstance(line: string, spaces: string): boolean {
  //@ type i nat
  // The Lean marker scan flags each line with a local or scoped instance or a watched set_option, outside the comments and strings it reads
  //@ ensures \result <==> exists(p: nat, p < line.length && (instanceAfterAt(line, p, "local", spaces) || instanceAfterAt(line, p, "scoped", spaces)))
  let found = false;
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant found <==> exists(p: nat, p < i && (instanceAfterAt(line, p, "local", spaces) || instanceAfterAt(line, p, "scoped", spaces)))
    //@ decreases line.length - i
    if (instanceFollows(line, i, "local", spaces) || instanceFollows(line, i, "scoped", spaces)) found = true;
    i = i + 1;
  }
  return found;
}

/**
 * Whether a watched option starts at `p` in `line`: `debug.skipKernelTC`, `maxRecDepth`, `autoImplicit`, or any option
 * whose name starts with `pp.` or `linter.`. Each changes what Lean checks or how it shows a statement.
 */
//@ pure
function watchedOptionAt(line: string, p: number): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === watchedOptionAt(line, p)
  return line.slice(p, p + 18) === "debug.skipKernelTC" || line.slice(p, p + 11) === "maxRecDepth" || line.slice(p, p + 12) === "autoImplicit" || line.slice(p, p + 3) === "pp." || line.slice(p, p + 7) === "linter.";
}

/** Whether `set_option`, then spaces, then a watched option start at `p` in `line`. */
//@ pure
export function setOptionAt(line: string, p: number, spaces: string): boolean {
  //@ type p nat
  return keywordAt(line, p, "set_option", spaces) && watchedOptionAt(line, spaceEnd(line, p + 10, spaces));
}

/** Whether `set_option`, then spaces, then a watched option start at `p` in `line`, as {@link setOptionAt} says. */
function setOptionFollows(line: string, p: number, spaces: string): boolean {
  //@ type p nat
  //@ ensures \result === setOptionAt(line, p, spaces)
  if (line.slice(p, p + 10) !== "set_option" || !(p === 0 || !isWordCharacter(line.slice(p - 1, p)))) return false;
  const after = spacesEnd(line, p + 10, spaces);
  return after > p + 10 && watchedOptionAt(line, after);
}

/**
 * Whether `line` uses a set_option of a watched option: `set_option`, then spaces, then an option {@link watchedOptionAt}
 * names, all on this one line, with `spaces` the characters that `\s` reads as spaces.
 */
export function usesSetOption(line: string, spaces: string): boolean {
  //@ type i nat
  // The Lean marker scan flags each line with a local or scoped instance or a watched set_option, outside the comments and strings it reads
  //@ ensures \result <==> exists(p: nat, p < line.length && setOptionAt(line, p, spaces))
  let found = false;
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant found <==> exists(p: nat, p < i && setOptionAt(line, p, spaces))
    //@ decreases line.length - i
    if (setOptionFollows(line, i, spaces)) found = true;
    i = i + 1;
  }
  return found;
}

/** Whether `line` holds a character of `hidden`, the characters that make a file read differently from how it renders. */
export function hasHiddenCharacter(line: string, hidden: string): boolean {
  //@ type i nat
  // The Lean marker scan reports each line that holds a hidden or non-ASCII whitespace character, in comments and strings too
  //@ ensures \result <==> exists(k: nat, k < line.length && hidden.indexOf(line.slice(k, k + 1)) >= 0)
  let found = false;
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant found <==> exists(k: nat, k < i && hidden.indexOf(line.slice(k, k + 1)) >= 0)
    //@ decreases line.length - i
    if (hidden.indexOf(line.slice(i, i + 1)) >= 0) found = true;
    i = i + 1;
  }
  return found;
}

// The spot functions: exact answers, each proved and each run by marker-rules.test.ts. They sit here, beside the helpers
// the contracts above name: lsc 0.6.6 writes an imported function's contract into another module without those helpers,
// so a spot in the test file couldn't build.

// pdd_spot: a line comment is blanked to the end of its line, and the next line is kept.
//@ ensures \result === "x         \ny"
export function spotLineCommentBlanked(): string {
  return blankLean("x -- sorry\ny");
}

// pdd_spot: a block comment inside a block comment is blanked, up to the end of the outer one.
//@ ensures \result === "                     x"
export function spotNestedBlockBlanked(): string {
  return blankLean("/- a /- b -/ sorry -/x");
}

// pdd_spot: a string is blanked between its quotes.
//@ ensures \result === "s := \"     \""
export function spotStringBlanked(): string {
  return blankLean("s := \"sorry\"");
}

// pdd_spot: a string gap, a backslash and then a newline, keeps the newline, so the sorry after it stays on its own line.
//@ ensures \result === "\"  \n \"\nsorry"
export function spotStringGapKeepsLine(): string {
  return blankLean("\"a\\\nb\"\nsorry");
}

// pdd_spot: in /-/ the - opens the comment and the / after it doesn't close it.
//@ ensures \result === "         "
export function spotOpenThenSlashStaysOpen(): string {
  return blankLean("/-/ sorry");
}

// pdd_spot: a watched word the line uses is reported.
//@ ensures \result === true
export function spotWatchedWordUsed(): boolean {
  return watchedWords("axiom a : sorry = sorry", ["sorry", "admit", "axiom"]).includes("sorry");
}

// pdd_spot: a watched word the line doesn't use isn't reported.
//@ ensures \result === false
export function spotUnusedWordNotReported(): boolean {
  return watchedWords("axiom a : sorry = sorry", ["sorry", "admit", "axiom"]).includes("admit");
}

// pdd_spot: a name after a dot or a «, a longer name, and one with a prime aren't the watched word.
//@ ensures \result === false
export function spotLongerNamesNotReported(): boolean {
  return watchedWords("Foo.sorry «sorry» sorry' x_sorry sorry_x", ["sorry"]).includes("sorry");
}

// pdd_spot: local instance is reported.
//@ ensures \result === true
export function spotLocalInstance(): boolean {
  return usesLocalInstance("local instance : Inhabited Nat", " ");
}

// pdd_spot: scoped instance is reported after any run of spaces.
//@ ensures \result === true
export function spotScopedInstance(): boolean {
  return usesLocalInstance("scoped\t instance foo", " \t");
}

// pdd_spot: a longer word than instance isn't an instance.
//@ ensures \result === false
export function spotLocalInstancesIsNone(): boolean {
  return usesLocalInstance("local instances", " ");
}

// pdd_spot: local inside a longer word isn't local.
//@ ensures \result === false
export function spotNonlocalIsNone(): boolean {
  return usesLocalInstance("nonlocal instance", " ");
}

// pdd_spot: set_option maxRecDepth is reported.
//@ ensures \result === true
export function spotSetOptionMaxRecDepth(): boolean {
  return usesSetOption("set_option maxRecDepth 1000", " ");
}

// pdd_spot: a set_option that changes nothing checked isn't reported.
//@ ensures \result === false
export function spotSetOptionTraceIsNone(): boolean {
  return usesSetOption("set_option trace.Meta true", " ");
}

// pdd_spot: set_option needs a space before its option.
//@ ensures \result === false
export function spotSetOptionNoSpaceIsNone(): boolean {
  return usesSetOption("set_optionmaxRecDepth", " ");
}

// pdd_spot: a line with a hidden character is reported.
//@ ensures \result === true
export function spotHiddenCharacter(): boolean {
  return hasHiddenCharacter("a|b", "|");
}

// pdd_spot: a line with no hidden character isn't.
//@ ensures \result === false
export function spotNoHiddenCharacter(): boolean {
  return hasHiddenCharacter("ab", "|");
}

// pdd_spot: a single minus is code, not the start of a line comment.
//@ ensures \result === "a-b sorry"
export function spotMinusIsCode(): string {
  return blankLean("a-b sorry");
}

// pdd_spot: an empty string ends at its second quote, and the code after it is kept.
//@ ensures \result === "\"\" sorry"
export function spotEmptyStringThenCode(): string {
  return blankLean("\"\" sorry");
}

// pdd_spot: an escaped quote doesn't end a string, so the sorry after it is blanked with the string.
//@ ensures \result === "\"        \" x"
export function spotEscapedQuoteStaysInString(): string {
  return blankLean("\"a\\\"sorry\" x");
}

// pdd_spot: a watched word at the start of a line is reported.
//@ ensures \result === true
export function spotWordAtLineStart(): boolean {
  return watchedWords("sorry", ["sorry"]).includes("sorry");
}

// pdd_spot: a capital letter or a digit next to a watched word makes it another word.
//@ ensures \result === false
export function spotLetterOrDigitBesideIsNone(): boolean {
  return watchedWords("Xsorry 0sorry sorryX sorry0", ["sorry"]).includes("sorry");
}

// pdd_spot: a word never starts with a digit.
//@ ensures \result === false
export function spotDigitStartsNoWord(): boolean {
  return watchedWords("1sorry", ["1sorry"]).includes("1sorry");
}

// pdd_spot: local instance at the end of a line is reported.
//@ ensures \result === true
export function spotLocalInstanceAtLineEnd(): boolean {
  return usesLocalInstance("local instance", " ");
}

// pdd_spot: set_option debug.skipKernelTC is reported.
//@ ensures \result === true
export function spotSetOptionSkipKernelTC(): boolean {
  return usesSetOption("set_option debug.skipKernelTC true", " ");
}

// pdd_spot: set_option autoImplicit is reported.
//@ ensures \result === true
export function spotSetOptionAutoImplicit(): boolean {
  return usesSetOption("set_option autoImplicit false", " ");
}

// pdd_spot: a set_option of any pp. option is reported.
//@ ensures \result === true
export function spotSetOptionPp(): boolean {
  return usesSetOption("set_option pp.all true", " ");
}

// pdd_spot: a set_option of any linter. option is reported.
//@ ensures \result === true
export function spotSetOptionLinter(): boolean {
  return usesSetOption("set_option linter.unusedVariables false", " ");
}
