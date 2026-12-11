/**
 * The F* source scan's mark rules: which names, pragma options and lines the scan marks in what fstar-lexer.ts read as
 * F*'s code, and on which line a mark goes. The lexer finds the tokens, the pragmas and the text with comments and
 * strings blanked; report.ts's scan hands each of them to these rules. The readers above some of the functions are their
 * specification, which runs only in this file's proofs and tests. JavaScript counts a text in UTF-16 code units and the
 * proof counts it in code points; the rules come out the same either way, since every character they compare is in the
 * BMP and neither half of a surrogate pair is one of them.
 */

/** Whether `name` is an escape hatch's name: Prims' admits and coercions, the admitting attributes, the tactics' admits and Pulse's. */
export function isEscapeName(name: string): boolean {
  // The F* escape scan counts a name as an escape hatch exactly when it is one of the escape names.
  //@ ensures \result <==> (name === "admit" || name === "admitted" || name === "admit_termination" || name === "admit1" || name === "admit_all" || name === "admit_dump" || name === "admit_dump_t" || name === "tadmit" || name === "tadmit_t" || name === "magic" || name === "unsafe_coerce" || name === "_assume" || name === "assume" || name === "assume_" || name === "stt_admit" || name === "as_atomic")
  return name === "admit" || name === "admitted" || name === "admit_termination" || name === "admit1" || name === "admit_all" || name === "admit_dump" || name === "admit_dump_t" || name === "tadmit" || name === "tadmit_t" || name === "magic" || name === "unsafe_coerce" || name === "_assume" || name === "assume" || name === "assume_" || name === "stt_admit" || name === "as_atomic";
}

/** Whether `name` hands the solver options of its own from inside a module. */
export function isSolverOverride(name: string): boolean {
  // The F* escape scan counts a name as setting solver options from inside a module exactly when it is one of the solver override names.
  //@ ensures \result <==> (name === "check_with" || name === "set_vconfig" || name === "z3smtopt" || name === "z3cliopt" || name === "set_options")
  return name === "check_with" || name === "set_vconfig" || name === "z3smtopt" || name === "z3cliopt" || name === "set_options";
}

/** Whether `option`, an option's name without its dashes, only tunes the solver or unfolding and admits nothing. */
export function isHarmlessOption(option: string): boolean {
  // The F* escape scan marks every option name a pragma's option string holds but the solver tuning options.
  //@ ensures \result <==> (option === "z3rlimit" || option === "z3rlimit_factor" || option === "z3seed" || option === "fuel" || option === "ifuel" || option === "initial_fuel" || option === "max_fuel" || option === "initial_ifuel" || option === "max_ifuel" || option === "z3refresh" || option === "split_queries")
  return option === "z3rlimit" || option === "z3rlimit_factor" || option === "z3seed" || option === "fuel" || option === "ifuel" || option === "initial_fuel" || option === "max_fuel" || option === "initial_ifuel" || option === "max_ifuel" || option === "z3refresh" || option === "split_queries";
}

/** Whether `c` is one ASCII letter, digit or underscore: what `\w` matches. */
//@ pure
export function isWordChar(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isWordChar(c)
  return c.length === 1 && ((c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_");
}

/** Whether `c` is a character JavaScript's `\s` matches: its white space and line ends. */
//@ pure
export function isSpace(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isSpace(c)
  return c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/** Whether `c` makes a line read differently from how it renders: a bidirectional control, or a white space character outside ASCII. */
//@ pure
export function isHiddenChar(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isHiddenChar(c)
  return c === "\u061c" || c === "\u200e" || c === "\u200f" || (c.length === 1 && c >= "\u202a" && c <= "\u202e") || (c.length === 1 && c >= "\u2066" && c <= "\u2069") || c === "\u0085" || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/**
 * How the pragma reader reads `text` from its character `k` on, with `names` read so far: when `inWord`, it is inside a
 * name that starts at `start`, which the first character that isn't a word character ends; otherwise a name starts
 * after each `--` that a word character follows.
 */
export function optionsFrom(text: string, k: number, names: string[], start: number, inWord: boolean): string[] {
  //@ type k nat
  //@ type start nat
  //@ decreases text.length - k
  if (k >= text.length) return inWord ? [...names, text.slice(start, text.length)] : names;
  if (inWord && isWordChar(text.slice(k, k + 1))) return optionsFrom(text, k + 1, names, start, true);
  const read = inWord ? [...names, text.slice(start, k)] : names;
  if (text.slice(k, k + 2) === "--" && isWordChar(text.slice(k + 2, k + 3))) return optionsFrom(text, k + 3, read, k + 2, true);
  return optionsFrom(text, k + 1, read, start, false);
}

/** The option names in `text`, a pragma's option string, in order: the word characters after each `--`. */
export function optionNames(text: string): string[] {
  //@ type k nat
  //@ type start nat
  // The F* pragma reader reads as an option name the word characters after each -- in a pragma's option string that a word character follows, in order.
  //@ ensures \result === optionsFrom(text, 0, [], 0, false)
  const names: string[] = [];
  let k = 0;
  let start = 0;
  let inWord = false;
  while (k < text.length) {
    //@ invariant k <= text.length
    //@ invariant optionsFrom(text, k, names, start, inWord) === optionsFrom(text, 0, [], 0, false)
    //@ decreases text.length - k
    if (inWord && isWordChar(text.slice(k, k + 1))) {
      k = k + 1;
    } else {
      if (inWord) names.push(text.slice(start, k));
      if (text.slice(k, k + 2) === "--" && isWordChar(text.slice(k + 2, k + 3))) {
        start = k + 2;
        inWord = true;
        k = k + 3;
      } else {
        inWord = false;
        k = k + 1;
      }
    }
  }
  if (inWord) names.push(text.slice(start, text.length));
  return names;
}

/** Where the white space at the start of `line` from its character `k` on ends. */
export function spacesEnd(line: string, k: number): number {
  //@ type k nat
  //@ decreases line.length - k
  if (k < line.length && isSpace(line.slice(k, k + 1))) return spacesEnd(line, k + 1);
  return k;
}

/** Where the white space at the start of `line` ends, as {@link spacesEnd} says. */
export function leadingSpaces(line: string): number {
  //@ type k nat
  //@ ensures \result === spacesEnd(line, 0)
  //@ ensures \result >= 0
  let k = 0;
  let more = k < line.length && isSpace(line.slice(k, k + 1));
  while (more) {
    //@ invariant spacesEnd(line, k) === spacesEnd(line, 0)
    //@ invariant more <==> k < line.length && isSpace(line.slice(k, k + 1))
    //@ decreases line.length - k
    k = k + 1;
    more = k < line.length && isSpace(line.slice(k, k + 1));
  }
  return k;
}

/** Whether a blanked line starts with white space and then `#lang-`. */
export function isIndentedLang(line: string): boolean {
  // The F* escape scan marks a blanked line that starts with white space and then #lang-, a candidate for a directive a grammar reads as opaque.
  //@ ensures \result <==> (spacesEnd(line, 0) > 0 && line.slice(spacesEnd(line, 0), spacesEnd(line, 0) + 6) === "#lang-")
  const k = leadingSpaces(line);
  return k > 0 && line.slice(k, k + 6) === "#lang-";
}

/** Whether a blanked line starts, after any white space, with three backticks. */
export function isFenceLine(line: string): boolean {
  // The F* escape scan marks a blanked line that starts, after any white space, with three backticks, a candidate for a fenced block.
  //@ ensures \result <==> line.slice(spacesEnd(line, 0), spacesEnd(line, 0) + 3) === "```"
  const k = leadingSpaces(line);
  return k >= 0 && line.slice(k, k + 3) === "```";
}

/** Whether `line` holds a hidden character. */
export function hasHiddenChar(line: string): boolean {
  //@ type k nat
  // The F* escape scan marks each line that holds a bidirectional control or a white space character outside ASCII.
  //@ ensures \result <==> exists(k: nat, k < line.length && isHiddenChar(line.slice(k, k + 1)))
  let found = false;
  let k = 0;
  while (k < line.length) {
    //@ invariant k <= line.length
    //@ invariant found <==> exists(j: nat, j < k && isHiddenChar(line.slice(j, j + 1)))
    //@ decreases line.length - k
    if (isHiddenChar(line.slice(k, k + 1))) found = true;
    k = k + 1;
  }
  return found;
}

/**
 * The line, counted from 1, that the source position `at` is on, where `feeds` holds where each of the source's line
 * feeds is, in order: one more than the number of line feeds before `at`. It gallops: from the first feed not known to
 * be before `at`, it tries a jump that doubles while the feed it lands on is before `at` too, and steps one feed at a
 * time after a jump that lands too far, so it reads about the square of the logarithm of the feeds it passes.
 */
export function lineOf(feeds: number[], at: number): number {
  //@ requires forall(a: nat, forall(b: nat, a < b && b < feeds.length ==> feeds[a] <= feeds[b]))
  // The F* escape scan puts a mark on the line one more than the number of the source's line feeds before where the mark starts.
  //@ ensures 1 <= \result && \result <= feeds.length + 1
  //@ ensures forall(j: nat, j + 1 < \result ==> feeds[j] < at)
  //@ ensures forall(j: nat, j + 1 >= \result && j < feeds.length ==> feeds[j] >= at)
  let lo = 0;
  let step = 1;
  while (0 <= lo && lo < feeds.length && feeds[lo]! < at) {
    //@ invariant 0 <= lo && lo <= feeds.length && 1 <= step
    //@ invariant forall(j: nat, j < lo ==> feeds[j] < at)
    //@ decreases (feeds.length - lo).toNat
    const next = lo + step;
    if (0 <= next && next < feeds.length && feeds[next]! < at) {
      lo = next + 1;
      step = step * 2;
    } else {
      lo = lo + 1;
      step = 1;
    }
  }
  return lo + 1;
}

/**
 * Whether a name is a record's field, which names no escape hatch: right after `dot`, the token before it, with no
 * space between (`touchesName`), and that token right after another (`touchesBefore`) that isn't a capitalized name
 * (`beforeCapitalized`). `x.admit` and `(f x).admit` are fields; `Prims.admit` and `Prims .admit` aren't.
 */
export function isFieldName(dot: string, touchesName: boolean, touchesBefore: boolean, beforeCapitalized: boolean): boolean {
  // The F* escape scan leaves out a name right after a dot that comes right after a token other than a capitalized name, a record's field.
  //@ ensures \result <==> (dot === "." && touchesName && touchesBefore && !beforeCapitalized)
  return dot === "." && touchesName && touchesBefore && !beforeCapitalized;
}

// The spot functions: exact answers, each proved and each run by fstar-scan-rules.test.ts.

// pdd_spot: admit is an escape name.
//@ ensures \result === true
export function spotAdmitIsEscape(): boolean {
  return isEscapeName("admit");
}

// pdd_spot: a name that only starts like an escape name, or differs in case, isn't one.
//@ ensures \result === false
export function spotNearNameIsNoEscape(): boolean {
  return isEscapeName("admits") || isEscapeName("Admit") || isEscapeName("_admit");
}

// pdd_spot: z3smtopt sets solver options from inside a module, and set_option doesn't.
//@ ensures \result === [true, false]
export function spotSolverOverride(): boolean[] {
  return [isSolverOverride("z3smtopt"), isSolverOverride("set_option")];
}

// pdd_spot: z3rlimit only tunes the solver, and admit_smt_queries admits.
//@ ensures \result === [true, false]
export function spotHarmlessOption(): boolean[] {
  return [isHarmlessOption("z3rlimit"), isHarmlessOption("admit_smt_queries")];
}

// pdd_spot: each -- that a word character follows names an option, and a dash or space ends it.
//@ ensures \result === ["x", "a", "b"]
export function spotOptionNames(): string[] {
  return optionNames("---x --a--b -- --");
}

// pdd_spot: an option at the end of the text is read to its end.
//@ ensures \result === ["lax"]
export function spotOptionAtEnd(): string[] {
  return optionNames(" --lax");
}

// pdd_spot: a single dash names no option.
//@ ensures \result.length === 0
export function spotSingleDash(): string[] {
  return optionNames("-x - -y");
}

// pdd_spot: #lang- after white space is marked, and at the start of the line it isn't.
//@ ensures \result === [true, false]
export function spotIndentedLang(): boolean[] {
  return [isIndentedLang(" \t#lang-pulse"), isIndentedLang("#lang-pulse")];
}

// pdd_spot: three backticks at a line's start or after white space start a fence, and after other text they don't.
//@ ensures \result === [true, true, false]
export function spotFenceLine(): boolean[] {
  return [isFenceLine("```pulse"), isFenceLine("  ```"), isFenceLine("x ```")];
}

// pdd_spot: a right-to-left override is a hidden character, and a tab isn't.
//@ ensures \result === true
export function spotHiddenChar(): boolean {
  return hasHiddenChar("a\u202eb") && !hasHiddenChar("a\tb");
}

// pdd_spot: a no-break space is white space outside ASCII, so it is a hidden character.
//@ ensures \result === true
export function spotNoBreakSpaceHidden(): boolean {
  return hasHiddenChar("a\u00a0b");
}

// pdd_spot: a vertical tab is white space inside ASCII, so it isn't a hidden character.
//@ ensures \result === false
export function spotVerticalTabNotHidden(): boolean {
  return hasHiddenChar("a\u000bb");
}

// pdd_spot: a position on a line feed is on the line that feed ends, one after it on the next line, and one after the last on the last line.
//@ ensures \result === [1, 2, 3]
export function spotLineOf(): number[] {
  return [lineOf([3, 7], 3), lineOf([3, 7], 4), lineOf([3, 7], 9)];
}

// pdd_spot: with no line feeds, every position is on line 1.
//@ ensures \result === 1
export function spotLineOfNoFeeds(): number {
  return lineOf([], 5);
}

// pdd_spot: a name after a dot after a lowercase name or a bracket is a field, and after a capitalized name or a space it isn't.
//@ ensures \result === [true, false, false, false, false]
export function spotFieldName(): boolean[] {
  return [isFieldName(".", true, true, false), isFieldName(".", true, true, true), isFieldName(".", true, false, false), isFieldName(".(", true, true, false), isFieldName(".", false, true, false)];
}
