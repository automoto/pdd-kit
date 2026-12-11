/**
 * The option rule of every `pdd-kit tool` command: which words of a command line are options, what an option of a help
 * screen is called and whether it takes a value, and how a command line's words read against a help screen's options.
 * tool-help.ts writes the messages; this file holds the decisions, and LemmaScript proves it (option-rules.proof.lean).
 *
 * Each character class below is exactly the one the regular expressions this rule replaced used, which
 * test/option-rules-domain.test.ts checks on every UTF-16 code unit.
 */

/** One step of reading a command line: the words one word, or one option and its value, gives the tool, or a refusal. */
export interface OptionStep {
  /** Whether the step reads; `problem` and `name` say why when it doesn't. */
  ok: boolean;
  words: string[];
  /** Whether the step also took the next word, as the option's value. */
  consumesNext: boolean;
  /** "unknown" for an option the help screen doesn't list, "takes-no-value" for a value given to a flag, "needs-value" for a value option without one. */
  problem: string;
  name: string;
}

/** A command line's words as a tool reads them, or the first refusal. */
export interface OptionReading {
  ok: boolean;
  words: string[];
  problem: string;
  name: string;
}

/** Whether `c` is a character JavaScript's `\s` matches: a space, a tab, a line break or another Unicode space. */
//@ pure
export function isSpaceCharacter(c: string): boolean {
  return c === " " || c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r" || c === "\u00a0" || c === "\u1680"
    || c === "\u2000" || c === "\u2001" || c === "\u2002" || c === "\u2003" || c === "\u2004" || c === "\u2005" || c === "\u2006"
    || c === "\u2007" || c === "\u2008" || c === "\u2009" || c === "\u200a" || c === "\u2028" || c === "\u2029" || c === "\u202f"
    || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/** Whether `c` is one of the digits 0 to 9. */
//@ pure
export function isDigitCharacter(c: string): boolean {
  return c === "0" || c === "1" || c === "2" || c === "3" || c === "4" || c === "5" || c === "6" || c === "7" || c === "8" || c === "9";
}

/** Whether `c` is one ASCII letter, A to Z or a to z. */
//@ pure
export function isAsciiLetter(c: string): boolean {
  return c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z"));
}

/** Whether `c` can go on an option's name after its first letter: a letter, a digit, `_` or `-`. */
//@ pure
export function isNameCharacter(c: string): boolean {
  return isAsciiLetter(c) || isDigitCharacter(c) || c === "_" || c === "-";
}

/**
 * Whether `word` reads as an option: a dash or two and then anything but a digit, a dash or a space, in any script, so a
 * misspelled `--çheck` is refused as one, never taken for a path. A lone `-`, a negative number and `--` itself aren't.
 */
//@ pure
export function isOptionWord(word: string): boolean {
  if (word.slice(0, 1) !== "-") return false;
  const second = word.slice(1, 2);
  if (second !== "-") return second !== "" && !isDigitCharacter(second) && !isSpaceCharacter(second);
  const third = word.slice(2, 3);
  return third !== "" && third !== "-" && !isDigitCharacter(third) && !isSpaceCharacter(third);
}

/** Whether `word` can be an option's value: not empty, not `--` and not an option. */
//@ pure
export function isValueWord(word: string): boolean {
  return word !== "" && word !== "--" && !isOptionWord(word);
}

/** The option `word` names: all of it, or the part before its first `=`. */
//@ pure
export function optionPart(word: string): string {
  const equals = word.indexOf("=");
  return equals < 0 ? word : word.slice(0, equals);
}

/** Whether `word` gives its option a value after an `=`. */
//@ pure
export function hasValuePart(word: string): boolean {
  return word.indexOf("=") >= 0;
}

/** The value `word` gives its option after its first `=`. */
//@ pure
export function valuePart(word: string): string {
  return word.slice(word.indexOf("=") + 1, word.length);
}

/** Where a help screen's option term shows its value, at the first `<` or `{`, or -1 when it shows none. */
//@ pure
export function valueStart(term: string): number {
  const angle = term.indexOf("<");
  const brace = term.indexOf("{");
  if (angle < 0) return brace;
  if (brace < 0) return angle;
  return angle < brace ? angle : brace;
}

/** Whether a help screen's option term (`--crate <dir>`, `--kind {spec|code}`) shows a value. */
//@ pure
export function optionTakesValue(term: string): boolean {
  // The option rule takes a value for an option exactly when its help screen term shows one, with <value> or {choices}
  //@ ensures \result <==> term.indexOf("<") >= 0 || term.indexOf("{") >= 0
  return valueStart(term) >= 0;
}

/**
 * The names in `head` from index `p`, each a dash or two, an ASCII letter and then letters, digits, `_` or `-`, as a
 * global match of /-{1,2}[A-Za-z][\w-]*\/ finds them. `inName` says a name started at `start` is being read; `acc`
 * holds the names before `p`.
 */
//@ pure
export function namesFrom(head: string, p: number, inName: boolean, start: number, acc: string[]): string[] {
  //@ type p nat
  //@ type start nat
  //@ decreases head.length - p
  if (inName) {
    if (p >= head.length) return acc.concat([head.slice(start, p)]);
    if (isNameCharacter(head.slice(p, p + 1))) return namesFrom(head, p + 1, true, start, acc);
    return namesFrom(head, p + 1, false, 0, acc.concat([head.slice(start, p)]));
  }
  if (p >= head.length) return acc;
  if (head.slice(p, p + 2) === "--" && isAsciiLetter(head.slice(p + 2, p + 3))) return namesFrom(head, p + 3, true, p, acc);
  if (head.slice(p, p + 1) === "-" && isAsciiLetter(head.slice(p + 1, p + 2))) return namesFrom(head, p + 2, true, p, acc);
  return namesFrom(head, p + 1, false, 0, acc);
}

/** The names an option term goes by (`-h, --help` gives -h and --help), read from the term before its value. */
//@ pure
export function optionNames(term: string): string[] {
  const valueAt = valueStart(term);
  const head = valueAt < 0 ? term : term.slice(0, valueAt);
  return namesFrom(head, 0, false, 0, []);
}

/**
 * How the help screen's option terms before index `t` read the option `name`: 2 for an option that takes a value, 1 for
 * a flag and 0 for one they don't list. The last term that lists the name decides, and -h and --help are flags when
 * no term lists them.
 */
//@ pure
export function optionKindFrom(terms: string[], name: string, t: number): number {
  //@ type t nat
  //@ decreases t
  if (t === 0 || t > terms.length) return name === "-h" || name === "--help" ? 1 : 0;
  const term = terms[t - 1]!;
  if (optionNames(term).includes(name)) return optionTakesValue(term) ? 2 : 1;
  return optionKindFrom(terms, name, t - 1);
}

/** How a help screen with option terms `terms` reads the option `name`: 2 takes a value, 1 a flag, 0 not listed. */
//@ pure
export function optionKind(terms: string[], name: string): number {
  return optionKindFrom(terms, name, terms.length);
}

/**
 * How the word at `i` reads against the help screen's option terms `terms`, and the word after it when the word is a
 * value option without its own value. A command that `forwards` the options it doesn't list keeps those as they are.
 */
//@ pure
export function readOneWord(args: string[], i: number, terms: string[], forwards: boolean): OptionStep {
  //@ type i nat
  //@ requires i < args.length
  // The option reader passes a word that isn't an option to the tool unchanged
  //@ ensures args[i] !== "--" && !isOptionWord(args[i]) ==> \result === { ok: true, words: args.slice(i, i + 1), consumesNext: false, problem: "", name: "" }
  // The option reader refuses -- and an option the help screen doesn't list, unless the command forwards them, and then it passes them on unchanged
  //@ ensures args[i] === "--" ==> \result === (forwards ? { ok: true, words: [args[i]], consumesNext: false, problem: "", name: "" } : { ok: false, words: [], consumesNext: false, problem: "unknown", name: "--" })
  //@ ensures isOptionWord(args[i]) && optionKind(terms, optionPart(args[i])) === 0 ==> \result === (forwards ? { ok: true, words: [args[i]], consumesNext: false, problem: "", name: "" } : { ok: false, words: [], consumesNext: false, problem: "unknown", name: optionPart(args[i]) })
  // The option reader refuses a value given to an option that takes none, and passes the option on alone otherwise
  //@ ensures isOptionWord(args[i]) && optionKind(terms, optionPart(args[i])) === 1 ==> \result === (hasValuePart(args[i]) ? { ok: false, words: [], consumesNext: false, problem: "takes-no-value", name: optionPart(args[i]) } : { ok: true, words: [args[i]], consumesNext: false, problem: "", name: "" })
  // The option reader takes a value option's value from its own --name=value or the next word, and refuses one that is missing, empty, -- or an option
  //@ ensures isOptionWord(args[i]) && optionKind(terms, optionPart(args[i])) === 2 && hasValuePart(args[i]) ==> \result === (isValueWord(valuePart(args[i])) ? { ok: true, words: [optionPart(args[i]), valuePart(args[i])], consumesNext: false, problem: "", name: "" } : { ok: false, words: [], consumesNext: false, problem: "needs-value", name: optionPart(args[i]) })
  //@ ensures isOptionWord(args[i]) && optionKind(terms, optionPart(args[i])) === 2 && !hasValuePart(args[i]) ==> \result === (i + 1 < args.length && isValueWord(args[i + 1]) ? { ok: true, words: [args[i], args[i + 1]], consumesNext: true, problem: "", name: "" } : { ok: false, words: [], consumesNext: false, problem: "needs-value", name: args[i] })
  // The words are read through slices, never as args[i]: the backend admits an element read only with a key it can see
  // is a number by how it is built, and a parameter's value comes from callers it can't all see.
  const word = args.slice(i, i + 1)[0]!;
  if (word === "--") {
    if (forwards) return { ok: true, words: [word], consumesNext: false, problem: "", name: "" };
    return { ok: false, words: [], consumesNext: false, problem: "unknown", name: "--" };
  }
  if (!isOptionWord(word)) return { ok: true, words: [word], consumesNext: false, problem: "", name: "" };
  const name = optionPart(word);
  const kind = optionKind(terms, name);
  if (kind === 0) {
    if (forwards) return { ok: true, words: [word], consumesNext: false, problem: "", name: "" };
    return { ok: false, words: [], consumesNext: false, problem: "unknown", name: name };
  }
  if (kind === 1) {
    if (hasValuePart(word)) return { ok: false, words: [], consumesNext: false, problem: "takes-no-value", name: name };
    return { ok: true, words: [word], consumesNext: false, problem: "", name: "" };
  }
  if (hasValuePart(word)) {
    const value = valuePart(word);
    if (isValueWord(value)) return { ok: true, words: [name, value], consumesNext: false, problem: "", name: "" };
    return { ok: false, words: [], consumesNext: false, problem: "needs-value", name: name };
  }
  if (i + 1 < args.length && isValueWord(args.slice(i + 1, i + 2)[0]!)) return { ok: true, words: [word, args.slice(i + 1, i + 2)[0]!], consumesNext: true, problem: "", name: "" };
  return { ok: false, words: [], consumesNext: false, problem: "needs-value", name: name };
}

/** The reading that stops at a refusal: `problem`, for the option `name`. */
//@ pure
export function refusedReading(problem: string, name: string): OptionReading {
  return { ok: false, words: [], problem: problem, name: name };
}

/** The reading of `args` from index `i` on, after the words `acc` the words before `i` gave: each word's step in turn, to the first refusal. */
//@ pure
export function readOptionsFrom(args: string[], i: number, terms: string[], forwards: boolean, acc: string[]): OptionReading {
  //@ type i nat
  //@ decreases args.length - i
  if (i >= args.length) return { ok: true, words: acc, problem: "", name: "" };
  const step = readOneWord(args, i, terms, forwards);
  if (!step.ok) return refusedReading(step.problem, step.name);
  if (step.consumesNext) return readOptionsFrom(args, i + 2, terms, forwards, acc.concat(step.words));
  return readOptionsFrom(args, i + 1, terms, forwards, acc.concat(step.words));
}

/** `args` read against a help screen's option terms `terms`, one word at a time from the first, to the first refusal. */
export function readOptionWords(args: string[], terms: string[], forwards: boolean): OptionReading {
  //@ type index nat
  // Note: the reading the steps above make, from the first word.
  //@ ensures \result === readOptionsFrom(args, 0, terms, forwards, [])
  let read: string[] = [];
  let index = 0;
  let refused = false;
  let problem = "";
  let refusedName = "";
  while (!refused && index < args.length) {
    //@ invariant index <= args.length
    //@ invariant !refused ==> readOptionsFrom(args, index, terms, forwards, read) === readOptionsFrom(args, 0, terms, forwards, [])
    //@ invariant refused ==> readOptionsFrom(args, 0, terms, forwards, []) === refusedReading(problem, refusedName)
    //@ decreases args.length - index + (refused ? 0 : 1)
    const step = readOneWord(args, index, terms, forwards);
    if (step.ok) {
      read = read.concat(step.words);
      index = step.consumesNext ? index + 2 : index + 1;
    } else {
      refused = true;
      problem = step.problem;
      refusedName = step.name;
    }
  }
  if (refused) return { ok: false, words: [], problem: problem, name: refusedName };
  return { ok: true, words: read, problem: "", name: "" };
}

// The spot functions: exact answers, each proved from the contracts above, and each run by option-rules.test.ts. They sit
// here, beside the helpers their contracts name: lsc 0.6.6 writes an imported function's contract into another module
// with those helpers unqualified and without their module, so a spot in option-rules.test.ts can't build. Each reading
// spot holds a word whose reading turns on whether the command forwards, so it pins that flag as well.

// pdd_spot: words that aren't options pass through unchanged, in order, and a forwarding command passes -- on.
//@ ensures \result === { ok: true, words: ["spec.tla", "-", "-1", "--"], problem: "", name: "" }
export function spotPlainWordsPass(): OptionReading {
  return readOptionWords(["spec.tla", "-", "-1", "--"], ["--config <file>"], true);
}

// pdd_spot: an option the help screen doesn't list is refused by name, its value aside.
//@ ensures \result === { ok: false, words: [], problem: "unknown", name: "--workers" }
export function spotUnknownRefused(): OptionReading {
  return readOptionWords(["--workers=4"], ["--config <file>"], false);
}

// pdd_spot: a command that forwards keeps an option it doesn't list as written, and still reads its own.
//@ ensures \result === { ok: true, words: ["--workers=4", "--config", "a.cfg"], problem: "", name: "" }
export function spotUnknownForwarded(): OptionReading {
  return readOptionWords(["--workers=4", "--config=a.cfg"], ["--config <file>"], true);
}

// pdd_spot: -- is refused when the command doesn't forward.
//@ ensures \result === { ok: false, words: [], problem: "unknown", name: "--" }
export function spotDoubleDashRefused(): OptionReading {
  return readOptionWords(["--", "x"], ["--config <file>"], false);
}

// pdd_spot: a flag given a value is refused, even by a command that forwards the options it doesn't list.
//@ ensures \result === { ok: false, words: [], problem: "takes-no-value", name: "--quiet" }
export function spotFlagValueRefused(): OptionReading {
  return readOptionWords(["--workers", "--quiet=yes"], ["--quiet"], true);
}

// pdd_spot: a value option's --name=value comes back as the name and the value, and its next word as its value.
//@ ensures \result === { ok: true, words: ["--crate", "a", "--crate", "b", "c", "--workers"], problem: "", name: "" }
export function spotValuesRead(): OptionReading {
  return readOptionWords(["--crate=a", "--crate", "b", "c", "--workers"], ["--crate <dir>"], true);
}

// pdd_spot: a value option never takes another option as its value, not even one the command forwards.
//@ ensures \result === { ok: false, words: [], problem: "needs-value", name: "--crate" }
export function spotValueNotAnOption(): OptionReading {
  return readOptionWords(["--workers", "--crate", "--jobs"], ["--crate <dir>"], true);
}

// pdd_spot: a value option at the end of the line has no value.
//@ ensures \result === { ok: false, words: [], problem: "needs-value", name: "--crate" }
export function spotValueMissing(): OptionReading {
  return readOptionWords(["--workers", "x", "--crate"], ["--crate <dir>"], true);
}

// pdd_spot: an empty value after = is no value.
//@ ensures \result === { ok: false, words: [], problem: "needs-value", name: "--crate" }
export function spotValueEmpty(): OptionReading {
  return readOptionWords(["--workers", "--crate="], ["--crate <dir>"], true);
}

// pdd_spot: a negative number is a value, never an option.
//@ ensures \result === { ok: true, words: ["--workers", "--count", "-3"], problem: "", name: "" }
export function spotNegativeValue(): OptionReading {
  return readOptionWords(["--workers", "--count", "-3"], ["--count <n>"], true);
}

// pdd_spot: --help and -h are flags on every help screen.
//@ ensures \result === { ok: true, words: ["-h", "--help", "--workers"], problem: "", name: "" }
export function spotHelpFlags(): OptionReading {
  return readOptionWords(["-h", "--help", "--workers"], [], true);
}

// pdd_spot: the last term that lists a name decides whether it takes a value.
//@ ensures \result === 2
export function spotLastListingWins(): number {
  return optionKind(["--x", "--x <v>"], "--x");
}

// pdd_spot: a term's names are each dash or two and a letter, before its value.
//@ ensures \result === ["-h", "--help"]
export function spotNamesOfHelp(): string[] {
  return optionNames("-h, --help");
}

// pdd_spot: a name never comes from a term's value.
//@ ensures \result === ["--kind"]
export function spotNamesBeforeValue(): string[] {
  return optionNames("--kind {spec|-x}");
}

// pdd_spot: three dashes read as a name of two, as the regular expression reads them.
//@ ensures \result === ["--x"]
export function spotNamesThreeDashes(): string[] {
  return optionNames("---x");
}

// pdd_spot: a misspelled option in another script is still an option, so it is refused, never taken for a path.
//@ ensures \result === true
export function spotAccentedOption(): boolean {
  return isOptionWord("--çheck");
}

// pdd_spot: which words are options: a dash or two and then a letter or a symbol, never a digit, a space or a third dash.
//@ ensures \result === [true, true, true, true, false, false, false, false, false, false, false, false]
export function spotOptionWords(): boolean[] {
  return [isOptionWord("-x"), isOptionWord("--x"), isOptionWord("-="), isOptionWord("--é"), isOptionWord("-1a"), isOptionWord("--1"),
    isOptionWord("---"), isOptionWord("- x"), isOptionWord("--\u3000"), isOptionWord("-"), isOptionWord("--"), isOptionWord("x-")];
}

// pdd_spot: the spaces are exactly the ones \s matches, and a zero-width space and a letter aren't.
//@ ensures \result === [true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, false, false]
export function spotSpaceCharacters(): boolean[] {
  return [isSpaceCharacter(" "), isSpaceCharacter("\t"), isSpaceCharacter("\n"), isSpaceCharacter("\v"), isSpaceCharacter("\f"),
    isSpaceCharacter("\r"), isSpaceCharacter("\u00a0"), isSpaceCharacter("\u1680"), isSpaceCharacter("\u2000"), isSpaceCharacter("\u2001"),
    isSpaceCharacter("\u2002"), isSpaceCharacter("\u2003"), isSpaceCharacter("\u2004"), isSpaceCharacter("\u2005"), isSpaceCharacter("\u2006"),
    isSpaceCharacter("\u2007"), isSpaceCharacter("\u2008"), isSpaceCharacter("\u2009"), isSpaceCharacter("\u200a"), isSpaceCharacter("\u2028"),
    isSpaceCharacter("\u2029"), isSpaceCharacter("\u202f"), isSpaceCharacter("\u205f"), isSpaceCharacter("\u3000"), isSpaceCharacter("\ufeff"),
    isSpaceCharacter("\u200b"), isSpaceCharacter("x")];
}

// pdd_spot: the letters an option's name starts with are A to Z and a to z, and the characters either side of them aren't.
//@ ensures \result === [true, true, true, true, false, false, false, false, false, false, false]
export function spotAsciiLetters(): boolean[] {
  return [isAsciiLetter("A"), isAsciiLetter("Z"), isAsciiLetter("a"), isAsciiLetter("z"), isAsciiLetter("@"), isAsciiLetter("["),
    isAsciiLetter("`"), isAsciiLetter("{"), isAsciiLetter("é"), isAsciiLetter("ab"), isAsciiLetter("")];
}

// pdd_spot: a term's value starts at its first < or {, whichever comes first.
//@ ensures \result === [4, 4, 0, 0, -1]
export function spotValueStarts(): number[] {
  return [valueStart("--a <b> {c}"), valueStart("--a {b} <c>"), valueStart("{b}<a>"), valueStart("<a>{b}"), valueStart("--a")];
}

// pdd_spot: the digits are 0 to 9, and the characters either side of them and other scripts' digits aren't.
//@ ensures \result === [true, true, true, true, true, true, true, true, true, true, false, false, false]
export function spotDigitCharacters(): boolean[] {
  return [isDigitCharacter("0"), isDigitCharacter("1"), isDigitCharacter("2"), isDigitCharacter("3"), isDigitCharacter("4"),
    isDigitCharacter("5"), isDigitCharacter("6"), isDigitCharacter("7"), isDigitCharacter("8"), isDigitCharacter("9"),
    isDigitCharacter("/"), isDigitCharacter(":"), isDigitCharacter("\u0663")];
}

// pdd_spot: a name goes on with letters, digits, _ and -, and stops at anything else.
//@ ensures \result === [true, true, true, true, true, true, false, false, false, false, false]
export function spotNameCharacters(): boolean[] {
  return [isNameCharacter("a"), isNameCharacter("Z"), isNameCharacter("0"), isNameCharacter("9"), isNameCharacter("_"),
    isNameCharacter("-"), isNameCharacter("."), isNameCharacter(" "), isNameCharacter("="), isNameCharacter("<"), isNameCharacter("é")];
}

// pdd_spot: a name keeps its digits, underscores and inner dashes.
//@ ensures \result === ["-v2", "--dry-run", "--foo_bar"]
export function spotNamesWithDigitsAndDashes(): string[] {
  return optionNames("-v2, --dry-run, --foo_bar");
}

// pdd_spot: an option whose term shows {choices} takes a value, from --name=value or the next word, as one with <value> does.
//@ ensures \result === { ok: true, words: ["--kind", "spec", "--kind", "code", "--workers"], problem: "", name: "" }
export function spotChoicesTakeValue(): OptionReading {
  return readOptionWords(["--kind=spec", "--kind", "code", "--workers"], ["--kind {spec|code}"], true);
}

// pdd_spot: an option takes a value when its term shows {choices} or <value>, is a flag when it shows neither, and isn't
// listed when no term names it, but -h, which is a flag.
//@ ensures \result === [2, 2, 1, 0, 1]
export function spotKinds(): number[] {
  return [optionKind(["--kind {spec|code}"], "--kind"), optionKind(["--crate <dir>"], "--crate"), optionKind(["--quiet"], "--quiet"),
    optionKind(["--quiet"], "--x"), optionKind([], "-h")];
}

// pdd_spot: a term that shows {choices} or <value> takes a value, and one that shows neither doesn't. The list is built
// with push, so the proof reads each answer from optionTakesValue's contract rather than from its body.
//@ ensures \result === [true, true, false]
export function spotTermsTakeValue(): boolean[] {
  const values: boolean[] = [];
  values.push(optionTakesValue("--kind {spec|code}"));
  values.push(optionTakesValue("--crate <dir>"));
  values.push(optionTakesValue("--quiet"));
  return values;
}
