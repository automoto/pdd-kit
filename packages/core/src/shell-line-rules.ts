/**
 * The decisions shell-lines.ts's `sh` makes, on plain values, proved with LemmaScript: what its POSIX shell reader does
 * with each character of a command, where it refuses a line continuation, where a value may land and when one that
 * starts with `-` is refused, when a word ends a command's options, how long a parameter expansion is, how `sh.path`
 * writes a path, and which words `shellQuote` leaves as they are. shell-lines.ts keeps the reader's frames, the
 * template and the quoting by the proved `shQuote` of shell-words.ts, and asks these rules.
 */

/** What a POSIX shell makes of a word: whether it reads the word as `readArgumentFrom` models, and the text it reads. */
export interface ArgumentReading {
  ok: boolean;
  text: string;
}

/** Whether `c` is a character a shell reads as itself in a word: an ASCII letter or digit, or one of `_@%+=:,./-`. */
//@ pure
export function isPlainChar(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isPlainChar(c)
  return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_@%+=:,./-".indexOf(c) >= 0;
}

/**
 * What a POSIX shell reads from the argument `word`, from index `i`, as quote removal does: `'…'` keeps every character
 * inside it, `\c` outside quotes is the character `c` (but a backslash before a newline joins lines instead), and a
 * plain character is itself. `state` is 0 outside quotes, 1 inside single quotes and 2 after a backslash; `acc` is what
 * was read before `i`. It fails (`ok` false) for anything else, which a shell might expand, split or read as syntax, and
 * for a word that ends inside quotes or after a backslash.
 */
//@ pure
export function readArgumentFrom(word: string, i: number, state: number, acc: string): ArgumentReading {
  //@ type i nat
  //@ decreases word.length - i
  if (i >= word.length) return state === 0 ? { ok: true, text: acc } : { ok: false, text: "" };
  const c = word.slice(i, i + 1);
  if (state === 1) {
    if (c === "'") return readArgumentFrom(word, i + 1, 0, acc);
    return readArgumentFrom(word, i + 1, 1, acc + c);
  }
  if (state === 2) {
    if (c === "\n") return { ok: false, text: "" };
    return readArgumentFrom(word, i + 1, 0, acc + c);
  }
  if (c === "'") return readArgumentFrom(word, i + 1, 1, acc);
  if (c === "\\") return readArgumentFrom(word, i + 1, 2, acc);
  if (isPlainChar(c)) return readArgumentFrom(word, i + 1, 0, acc + c);
  return { ok: false, text: "" };
}

/** What a POSIX shell reads from the whole of the argument `word`. */
//@ pure
export function readArgument(word: string): ArgumentReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readArgument(word)
  return readArgumentFrom(word, 0, 0, "");
}

/** The inside of `text`'s first `n` characters as `shQuote` writes them: each `'` as `'\''`, as in shell-words.ts. */
//@ pure
export function quotedBody(text: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  const c = text.slice(n - 1, n);
  return quotedBody(text, n - 1) + (c === "'" ? "'\\''" : c);
}

/** Whether `shellQuote` leaves `word` as it is: it is not empty, and every character of it is plain. */
export function isPlainWord(word: string): boolean {
  //@ type i nat
  // A word goes unquoted only when it is not empty and every character of it is a letter, a digit or one of _@%+=:,./-
  //@ ensures \result <==> (word.length > 0 && forall(k: nat, k < word.length ==> isPlainChar(word.slice(k, k + 1))))
  let plain = word.length > 0;
  let i = 0;
  while (i < word.length) {
    //@ invariant i <= word.length
    //@ invariant plain <==> (word.length > 0 && forall(k: nat, k < i ==> isPlainChar(word.slice(k, k + 1))))
    //@ decreases word.length - i
    if (!isPlainChar(word.slice(i, i + 1))) plain = false;
    i = i + 1;
  }
  return plain;
}

/**
 * `shellQuote`'s word for `word`: `word` itself when it is plain, else `quoted`, the proved `shQuote(word)`, which
 * shell-words.ts proves is `'`, `quotedBody(word, word.length)` and `'`.
 */
export function shellQuoteWord(word: string, quoted: string): string {
  //@ requires quoted === "'" + quotedBody(word, word.length) + "'"
  // Every word shellQuote writes is one sh argument that the shell reads back as exactly that word
  //@ ensures readArgument(\result).ok && readArgument(\result).text === word
  // Note: which of the two it writes.
  //@ ensures \result === (word.length > 0 && forall(k: nat, k < word.length ==> isPlainChar(word.slice(k, k + 1))) ? word : quoted)
  if (isPlainWord(word)) return word;
  return quoted;
}

/**
 * What the shell reader does with the character `c` of a command, `next` the character after it ("" at the end) and
 * `started` whether a word has started:
 * - "single-quote", "double-quote", "escape", "backtick" or "expansion" (`$`) start or continue a word;
 * - "comment" for a `#` that starts a word, "word-end" for a blank, "command-end" for a newline, `;`, `&` or `|`;
 * - "subshell" and "subshell-end" for `(` and `)`;
 * - "here-document" for `<<`, which sh refuses;
 * - "redirection" for `<` or `>`, and "redirection-pair" when `&`, `>` or `|` follows and joins it;
 * - "glob" for `*`, `?`, `[` and `~`, which can expand the word to other names;
 * - "literal" for every other character, which is part of the word as it is.
 */
export function commandAction(c: string, next: string, started: boolean): string {
  // The reader gives each character a POSIX shell reads as syntax in a command its action, and reads every other character as part of a word
  //@ ensures \result === (c === "'" ? "single-quote" : c === "\"" ? "double-quote" : c === "\\" ? "escape" : c === "`" ? "backtick" : c === "$" ? "expansion" : c === "#" && !started ? "comment" : c === " " || c === "\t" ? "word-end" : c === "\n" || c === ";" || c === "&" || c === "|" ? "command-end" : c === "(" ? "subshell" : c === ")" ? "subshell-end" : c === "<" && next === "<" ? "here-document" : (c === "<" || c === ">") && (next === "&" || next === ">" || next === "|") ? "redirection-pair" : c === "<" || c === ">" ? "redirection" : c === "*" || c === "?" || c === "[" || c === "~" ? "glob" : "literal")
  if (c === "'") return "single-quote";
  if (c === "\"") return "double-quote";
  if (c === "\\") return "escape";
  if (c === "`") return "backtick";
  if (c === "$") return "expansion";
  if (c === "#" && !started) return "comment";
  if (c === " " || c === "\t") return "word-end";
  if (c === "\n" || c === ";" || c === "&" || c === "|") return "command-end";
  if (c === "(") return "subshell";
  if (c === ")") return "subshell-end";
  if (c === "<" && next === "<") return "here-document";
  if ((c === "<" || c === ">") && (next === "&" || next === ">" || next === "|")) return "redirection-pair";
  if (c === "<" || c === ">") return "redirection";
  if (c === "*" || c === "?" || c === "[" || c === "~") return "glob";
  return "literal";
}

/**
 * Whether the reader refuses a line continuation at `c`, `next` the character after it ("" at the end), where the frame
 * it reads in is `frame`: "single", "comment" or "escape", or any other.
 */
export function continuationRefused(c: string, next: string, frame: string): boolean {
  // A backslash before a newline is refused wherever the shell removes it, everywhere but inside single quotes, in a comment or right after another backslash
  //@ ensures \result <==> (c === "\\" && next === "\n" && frame !== "single" && frame !== "comment" && frame !== "escape")
  return c === "\\" && next === "\n" && frame !== "single" && frame !== "comment" && frame !== "escape";
}

/**
 * Where a value `sh` inserts lands: "word" where the shell reads a word, "not-a-word" anywhere else, and "option" for a
 * value that starts with `-` (`dash`) where it would start a word. `wordFrame` is whether the reader is in a command,
 * `afterLoneDollar` whether a lone `$` comes right before it, `literal` how many literal characters the word holds since
 * its last expansion, `optionsEnded` whether a `--` word ended the command's options, and `redirect` whether the word is
 * a redirection's operand.
 */
export function insertionVerdict(wordFrame: boolean, afterLoneDollar: boolean, dash: boolean, literal: number, optionsEnded: boolean, redirect: boolean): string {
  // A value lands only where the shell reads a word, never right after a lone $, and one that starts with - only after a literal character or a -- that ended the options
  //@ ensures \result === "not-a-word" <==> (!wordFrame || afterLoneDollar)
  //@ ensures \result === "option" <==> (wordFrame && !afterLoneDollar && dash && literal === 0 && !(optionsEnded && !redirect))
  //@ ensures \result === "word" || \result === "not-a-word" || \result === "option"
  if (!wordFrame || afterLoneDollar) return "not-a-word";
  if (dash && literal === 0 && !(optionsEnded && !redirect)) return "option";
  return "word";
}

/**
 * Whether a command's options have ended once its word `word` ends: `quoted` is whether any of the word was quoted,
 * `redirect` whether it is a redirection's operand, and `optionsEnded` whether they had ended before it.
 */
export function optionsEndAfter(word: string, quoted: boolean, redirect: boolean, optionsEnded: boolean): boolean {
  // A word ends a command's options only when it is an unquoted -- that is not a redirection's operand, and options that ended stay ended
  //@ ensures \result <==> (optionsEnded || (!redirect && !quoted && word === "--"))
  if (redirect) return optionsEnded;
  return optionsEnded || (word === "--" && !quoted);
}

/** Whether `c` starts a parameter's name: an ASCII letter or `_`. */
//@ pure
export function isNameStart(c: string): boolean {
  // Note: the call is the function itself, which the proofs rely on.
  //@ ensures \result === isNameStart(c)
  return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_".indexOf(c) >= 0;
}

/** Whether `c` goes on in a parameter's name: an ASCII letter, a digit or `_`. */
//@ pure
export function isNameChar(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isNameChar(c)
  return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}

/** Whether `c` is a special parameter or a positional one: a digit, or one of `@*#?$!-`. */
//@ pure
export function isSpecialParameter(c: string): boolean {
  // Note: the call is the function itself, which the proofs rely on.
  //@ ensures \result === isSpecialParameter(c)
  return c !== "" && "0123456789@*#?$!-".indexOf(c) >= 0;
}

/** Where the name that runs from `j` in `text` ends: the first index from `j` on that holds no name character. */
//@ pure
export function nameEnd(text: string, j: number): number {
  //@ type j nat
  //@ decreases text.length - j
  if (j >= text.length) return j;
  if (!isNameChar(text.slice(j, j + 1))) return j;
  return nameEnd(text, j + 1);
}

/** How many characters the parameter expansion `$name`, `$1` or `$@` at `text[i]` takes; a lone `$` counts as one. */
export function parameterLength(text: string, i: number): number {
  //@ type i nat
  //@ type j nat
  // A parameter expansion takes its $, then a name's letters, digits and underscores, or one special or positional character, and nothing more
  //@ ensures \result === (isNameStart(text.slice(i + 1, i + 2)) ? nameEnd(text, i + 2) - i : isSpecialParameter(text.slice(i + 1, i + 2)) ? 2 : 1)
  const first = text.slice(i + 1, i + 2);
  if (isNameStart(first)) {
    let j = i + 2;
    // The test is isNameChar's, written out: lsc reads a call in a loop's condition as a method's.
    while (j < text.length && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(text.slice(j, j + 1)) >= 0) {
      //@ invariant i + 2 <= j
      //@ invariant nameEnd(text, j) === nameEnd(text, i + 2)
      //@ decreases text.length - j
      j = j + 1;
    }
    return j - i;
  }
  if (isSpecialParameter(first)) return 2;
  return 1;
}

/** The operand `sh.path` writes for `path`: `./` before a path that starts with `-`, and the path itself otherwise. */
export function pathOperand(path: string): string {
  // A path sh.path writes never starts with -: one that does gets ./ before it, and any other stays as it is
  //@ ensures \result.slice(0, 1) !== "-"
  //@ ensures \result === (path.slice(0, 1) === "-" ? "./" + path : path)
  if (path.slice(0, 1) === "-") return "./" + path;
  return path;
}

// The spot functions sit here, beside the helpers the contracts name: lsc writes an imported function's contract into the
// tests module without those helpers, so a spot there couldn't build. shell-line-rules.test.ts runs them in Node, and its
// refuted spots claim a wrong answer from a spot's proved contract.

// pdd_spot: a plain word goes unquoted.
//@ ensures \result === "Z_9@%+=:,./-"
export function spotPlainWordStays(): string {
  return shellQuoteWord("Z_9@%+=:,./-", "'Z_9@%+=:,./-'");
}

// pdd_spot: a word with a space is quoted.
//@ ensures \result === "'a b'"
export function spotSpaceQuoted(): string {
  return shellQuoteWord("a b", "'a b'");
}

// pdd_spot: the empty word is quoted.
//@ ensures \result === "''"
export function spotEmptyQuoted(): string {
  return shellQuoteWord("", "''");
}

// pdd_spot: a word with a quote reads back through the shell.
//@ ensures \result === "it's"
export function spotQuoteReadsBack(): string {
  const word = shellQuoteWord("it's", "'it'\\''s'");
  const read = readArgument(word);
  return read.text;
}

// pdd_spot: a $ is not plain.
//@ ensures \result === false
export function spotDollarNotPlain(): boolean {
  return isPlainWord("$x");
}

// pdd_spot: a shell reads an unquoted $ as an expansion, not as the word.
//@ ensures \result === false
export function spotDollarExpands(): boolean {
  return readArgument("$x").ok;
}

// pdd_spot: a ~ is not plain.
//@ ensures \result === false
export function spotTildeNotPlain(): boolean {
  return isPlainWord("~");
}

// pdd_spot: a quote starts a quoted part of a word.
//@ ensures \result === "single-quote"
export function spotSingleQuote(): string {
  return commandAction("'", "a", false);
}

// pdd_spot: a # where a word starts begins a comment.
//@ ensures \result === "comment"
export function spotHashStartsComment(): string {
  return commandAction("#", "c", false);
}

// pdd_spot: a # inside a word is part of it.
//@ ensures \result === "literal"
export function spotHashInWord(): string {
  return commandAction("#", "c", true);
}

// pdd_spot: a ; ends the command.
//@ ensures \result === "command-end"
export function spotSemicolonEndsCommand(): string {
  return commandAction(";", " ", true);
}

// pdd_spot: << is a here-document.
//@ ensures \result === "here-document"
export function spotHereDocument(): string {
  return commandAction("<", "<", false);
}

// pdd_spot: >& is one redirection operator.
//@ ensures \result === "redirection-pair"
export function spotRedirectionPair(): string {
  return commandAction(">", "&", true);
}

// pdd_spot: > alone is a redirection.
//@ ensures \result === "redirection"
export function spotRedirection(): string {
  return commandAction(">", "", true);
}

// pdd_spot: a ~ can expand the word.
//@ ensures \result === "glob"
export function spotTildeGlob(): string {
  return commandAction("~", "/", false);
}

// pdd_spot: a line continuation inside double quotes is refused.
//@ ensures \result === true
export function spotContinuationInDouble(): boolean {
  return continuationRefused("\\", "\n", "double");
}

// pdd_spot: inside single quotes a backslash and a newline are text.
//@ ensures \result === false
export function spotContinuationInSingle(): boolean {
  return continuationRefused("\\", "\n", "single");
}

// pdd_spot: a value lands where a word starts.
//@ ensures \result === "word"
export function spotValueInWord(): string {
  return insertionVerdict(true, false, false, 0, false, false);
}

// pdd_spot: a value inside quotes is not a word.
//@ ensures \result === "not-a-word"
export function spotValueInQuotes(): string {
  return insertionVerdict(false, false, false, 3, true, false);
}

// pdd_spot: a value right after a lone $ is not a word.
//@ ensures \result === "not-a-word"
export function spotValueAfterLoneDollar(): string {
  return insertionVerdict(true, true, false, 0, false, false);
}

// pdd_spot: a value that starts with - where a word starts is refused.
//@ ensures \result === "option"
export function spotDashStartsWord(): string {
  return insertionVerdict(true, false, true, 0, false, false);
}

// pdd_spot: after a --, a - value is a word.
//@ ensures \result === "word"
export function spotDashAfterOptionsEnd(): string {
  return insertionVerdict(true, false, true, 0, true, false);
}

// pdd_spot: a - value as a redirection's operand is still refused.
//@ ensures \result === "option"
export function spotDashAsRedirectionOperand(): string {
  return insertionVerdict(true, false, true, 0, true, true);
}

// pdd_spot: after a literal character, a - value is inside the word.
//@ ensures \result === "word"
export function spotDashAfterLiteral(): string {
  return insertionVerdict(true, false, true, 1, false, false);
}

// pdd_spot: an unquoted -- ends the options.
//@ ensures \result === true
export function spotDoubleDashEnds(): boolean {
  return optionsEndAfter("--", false, false, false);
}

// pdd_spot: a quoted -- ends nothing.
//@ ensures \result === false
export function spotQuotedDoubleDash(): boolean {
  return optionsEndAfter("--", true, false, false);
}

// pdd_spot: a -- that is a redirection's operand ends nothing.
//@ ensures \result === false
export function spotRedirectionDoubleDash(): boolean {
  return optionsEndAfter("--", false, true, false);
}

// pdd_spot: options that ended stay ended.
//@ ensures \result === true
export function spotOptionsStayEnded(): boolean {
  return optionsEndAfter("x", true, true, true);
}

// pdd_spot: $name takes the $ and its name.
//@ ensures \result === 5
export function spotNameParameter(): number {
  return parameterLength("$name rest", 0);
}

// pdd_spot: $1x takes the $ and one digit.
//@ ensures \result === 2
export function spotPositionalParameter(): number {
  return parameterLength("$1x", 0);
}

// pdd_spot: a $ before a space counts one.
//@ ensures \result === 1
export function spotLoneDollar(): number {
  return parameterLength("$ x", 0);
}

// pdd_spot: ${ counts one: the brace opens an expansion the reader reads on.
//@ ensures \result === 1
export function spotBraceParameter(): number {
  return parameterLength("${x}", 0);
}

// pdd_spot: a path that starts with - gets ./ before it.
//@ ensures \result === "./-rf"
export function spotDashPath(): string {
  return pathOperand("-rf");
}

// pdd_spot: another path stays as it is.
//@ ensures \result === "/a b"
export function spotPlainPath(): string {
  return pathOperand("/a b");
}
