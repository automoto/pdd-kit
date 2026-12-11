/**
 * The rules of what F* prints when it checks a file with `--message_format json`, as plain functions of text with no
 * regular expression, so each is proved as written: how its output splits into lines, what each line is before any JSON
 * is read, and the lines a report writes for what was read. readers/fstar.ts reads F*'s output through them, and
 * backends/fstar-kit/report.ts writes its report through them. JSON.parse, and the check that a line holds an issue in
 * F*'s own shape, stay in readers/fstar.ts.
 *
 * The functions marked "a rule" restate a loop as a recursive definition; the contracts use them, and the callers never
 * call them.
 *
 * The domain: any text with no lone surrogate, and issue numbers and lines that are safe integers, as readers/fstar.ts
 * checks them. The proof counts a text in code points, and JavaScript in UTF-16 code units; the results are the same
 * either way in the domain, since every character these rules look for is in the Basic Multilingual Plane and the
 * split only cuts at a line feed. test/fstar-rules-domain.test.ts checks the edges in Node, lone surrogates included,
 * against the regular expressions these rules replace.
 */

/** A rule: how JavaScript splits `text` at each line feed from its character `i` on, with `line` read so far and `lines` before it. */
//@ pure
export function piecesFrom(text: string, i: number, line: string, lines: string[]): string[] {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return [...lines, line];
  const c = text.slice(i, i + 1);
  if (c === "\n") return piecesFrom(text, i + 1, "", [...lines, line]);
  return piecesFrom(text, i + 1, line + c, lines);
}

/** `text` split at each line feed and only there, as JavaScript's split at a line feed gives it. */
export function splitPieces(text: string): string[] {
  //@ type i nat
  //@ type start nat
  //@ ensures \result === piecesFrom(text, 0, "", [])
  const pieces: string[] = [];
  let start = 0;
  let i = 0;
  while (i < text.length) {
    //@ invariant start <= i && i <= text.length
    //@ invariant piecesFrom(text, i, text.slice(start, i), pieces) === piecesFrom(text, 0, "", [])
    //@ decreases text.length - i
    if (text.slice(i, i + 1) === "\n") {
      pieces.push(text.slice(start, i));
      start = i + 1;
    }
    i = i + 1;
  }
  pieces.push(text.slice(start, text.length));
  return pieces;
}

/** `piece` without the one carriage return it ends with, or `piece` itself when it ends with none. */
export function withoutReturn(piece: string): string {
  // Note: the rule itself, so a proof that imports this file can apply it to a given piece.
  //@ ensures piece.length > 0 && piece.slice(piece.length - 1, piece.length) === "\r" ==> \result === piece.slice(0, piece.length - 1)
  //@ ensures !(piece.length > 0 && piece.slice(piece.length - 1, piece.length) === "\r") ==> \result === piece
  if (piece.length > 0 && piece.slice(piece.length - 1, piece.length) === "\r") return piece.slice(0, piece.length - 1);
  return piece;
}

/** A rule: the lines of `pieces` from `i` on, after `lines`: each piece but the last without its carriage return, and the last as it is. */
//@ pure
export function linesFrom(pieces: string[], i: number, lines: string[]): string[] {
  //@ type i nat
  //@ decreases pieces.length - i
  if (i >= pieces.length) return lines;
  if (i + 1 >= pieces.length) return [...lines, pieces[i]!];
  return linesFrom(pieces, i + 1, [...lines, withoutReturn(pieces[i]!)]);
}

/** The lines of F*'s `output`, as JavaScript's split at `\r?\n` gives them: split at each line feed, with one carriage return before it dropped. */
export function splitOutput(output: string): string[] {
  //@ type i nat
  // The F* output rule splits F*'s output at each line feed, and drops one carriage return before each line feed and no other character.
  //@ ensures \result === linesFrom(piecesFrom(output, 0, "", []), 0, [])
  const pieces = splitPieces(output);
  const lines: string[] = [];
  let i = 0;
  while (i < pieces.length) {
    //@ invariant i <= pieces.length
    //@ invariant linesFrom(pieces, i, lines) === linesFrom(pieces, 0, [])
    //@ decreases pieces.length - i
    if (i + 1 < pieces.length) lines.push(withoutReturn(pieces[i]!));
    else lines.push(pieces[i]!);
    i = i + 1;
  }
  return lines;
}

/** Whether `c` is one character JavaScript's `\s` reads as a space. */
export function isJsSpace(c: string): boolean {
  // Note: the rule itself, so a loop that calls this function reads its answer as the rule.
  //@ ensures \result === isJsSpace(c)
  return c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" ||
    c.length === 1 && c >= "\u2000" && c <= "\u200a" || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" ||
    c === "\u3000" || c === "\ufeff";
}

/** A rule: whether `word` from its character `i` on holds no character `\s` reads as a space. */
//@ pure
export function spaceFreeFrom(word: string, i: number): boolean {
  //@ type i nat
  //@ decreases word.length - i
  if (i >= word.length) return true;
  if (isJsSpace(word.slice(i, i + 1))) return false;
  return spaceFreeFrom(word, i + 1);
}

/** Whether `word` is one character or more and none of them a space as `\s` reads one: what `\S+` matches whole. */
export function isWord(word: string): boolean {
  //@ type i nat
  //@ ensures \result <==> (word.length > 0 && spaceFreeFrom(word, 0))
  let none = true;
  let i = 0;
  while (i < word.length) {
    //@ invariant i <= word.length
    //@ invariant (none && spaceFreeFrom(word, i)) <==> spaceFreeFrom(word, 0)
    //@ decreases word.length - i
    if (isJsSpace(word.slice(i, i + 1))) none = false;
    i = i + 1;
  }
  return word.length > 0 && none;
}

/** A rule: the name `line` gives after `head`, when it is `head` and then a word; "" when it isn't. */
//@ pure
export function nameRule(line: string, head: string): string {
  const rest = line.slice(head.length, line.length);
  if (line.slice(0, head.length) === head && rest.length > 0 && spaceFreeFrom(rest, 0)) return rest;
  return "";
}

/** The name `line` gives after `head`, when it is `head` and then a word; "" when it isn't. */
export function nameAfter(line: string, head: string): string {
  //@ ensures \result === nameRule(line, head)
  const rest = line.slice(head.length, line.length);
  if (line.slice(0, head.length) === head && isWord(rest)) return rest;
  return "";
}

/** Whether `c` is one decimal digit. */
export function isDigit(c: string): boolean {
  return c.length === 1 && c >= "0" && c <= "9";
}

/** Whether `digits` from its character `i` on are all decimal digits. */
//@ pure
export function digitsFrom(digits: string, i: number): boolean {
  //@ type i nat
  //@ decreases digits.length - i
  if (i >= digits.length) return true;
  if (!isDigit(digits.slice(i, i + 1))) return false;
  return digitsFrom(digits, i + 1);
}

/**
 * Whether `digits` is a count F* writes as "N errors were": 2 to 9, or 2 to 15 digits with no leading zero, as OCaml
 * prints an int. The length is tested first, so the digits are read only in a count of at most 15.
 */
export function isManyCount(digits: string): boolean {
  return digits.length === 1 && digits >= "2" && digits <= "9" ||
    digits.length >= 2 && digits.length <= 15 && digits.slice(0, 1) !== "0" && digitsFrom(digits, 0);
}

/** The number the decimal digits of `digits` from `i` on make, read after `value`. */
//@ pure
export function valueFrom(digits: string, i: number, value: number): number {
  //@ type i nat
  //@ decreases digits.length - i
  if (i >= digits.length) return value;
  return valueFrom(digits, i + 1, value * 10 + "0123456789".indexOf(digits.slice(i, i + 1)));
}

/** Whether `line` is F*'s line for 2 errors or more: the count, then " errors were reported (see above)". */
export function isManyErrorsLine(line: string): boolean {
  const space = line.indexOf(" ");
  if (space <= 0) return false;
  return line.slice(space, line.length) === " errors were reported (see above)" && isManyCount(line.slice(0, space));
}

/**
 * How many errors `line` says F* reported, in F*'s own forms: 1, the count of its line for more, 0 when it says every
 * condition was discharged, and -1 for any other line. A count is read only once its line is in F*'s form, so its
 * digits are at most 15.
 */
export function errorCount(line: string): number {
  // Note: the rule itself, so a function that calls this one reads its answer as the rule.
  //@ ensures \result === errorCount(line)
  if (line === "1 error was reported (see above)") return 1;
  if (line === "All verification conditions discharged successfully") return 0;
  const space = line.indexOf(" ");
  if (space > 0 && isManyErrorsLine(line)) return valueFrom(line.slice(0, space), 0, 0);
  return 0 - 1;
}

/**
 * One line of F*'s output, read before any JSON: `kind` is "blank", "issue" for a line to read as one of F*'s JSON issues,
 * "verified" with the module's `name` and whether it is an interface (`iface`), "errors" with the `count` F* reported, or
 * "unread" for any other line. The fields a kind doesn't use are "", false and 0.
 */
export interface OutputLine {
  kind: string;
  name: string;
  iface: boolean;
  count: number;
}

/** What `line` of F*'s output is, before any JSON is read. */
export function readLine(line: string): OutputLine {
  // The F* line rule reads a line as an issue to check only when it starts with {, and as a module verified, an error count or every condition discharged only when the whole line is in F*'s own form.
  //@ ensures \result.kind === "blank" <==> line === ""
  //@ ensures \result.kind === "issue" <==> line.slice(0, 1) === "{"
  //@ ensures \result.kind === "verified" <==> (nameRule(line, "Verified module: ") !== "" || nameRule(line, "Verified i'face (or impl+i'face): ") !== "")
  //@ ensures \result.kind === "verified" ==> \result.iface === (nameRule(line, "Verified module: ") === "") && \result.name === (\result.iface ? nameRule(line, "Verified i'face (or impl+i'face): ") : nameRule(line, "Verified module: "))
  //@ ensures \result.kind === "errors" <==> errorCount(line) >= 0
  //@ ensures \result.kind === "errors" ==> \result.count === errorCount(line)
  //@ ensures \result.kind === "unread" <==> (line !== "" && line.slice(0, 1) !== "{" && nameRule(line, "Verified module: ") === "" && nameRule(line, "Verified i'face (or impl+i'face): ") === "" && errorCount(line) < 0)
  if (line === "") return { kind: "blank", name: "", iface: false, count: 0 };
  if (line.slice(0, 1) === "{") return { kind: "issue", name: "", iface: false, count: 0 };
  const implementation = nameAfter(line, "Verified module: ");
  if (implementation !== "") return { kind: "verified", name: implementation, iface: false, count: 0 };
  const iface = nameAfter(line, "Verified i'face (or impl+i'face): ");
  if (iface !== "") return { kind: "verified", name: iface, iface: true, count: 0 };
  const count = errorCount(line);
  if (count >= 0) return { kind: "errors", name: "", iface: false, count };
  return { kind: "unread", name: "", iface: false, count: 0 };
}

/** One module or interface F* says it verified. */
export interface VerifiedFacts {
  name: string;
  iface: boolean;
}

/** One issue F* reported, as the report shows it: its level, its number when it has one, the file it names when it names one, its line and its text. */
export interface IssueFacts {
  level: string;
  numbered: boolean;
  number: number;
  fileKnown: boolean;
  file: string;
  line: number;
  text: string;
}

/** The report's line for a module or interface F* verified. */
export function verifiedLine(verified: VerifiedFacts): string {
  // Note: the rule itself, so a proof that imports this file can apply it to a given module.
  //@ ensures \result === "F* says: Verified " + (verified.iface ? "i'face (or impl+i'face)" : "module") + ": " + verified.name
  return `F* says: Verified ${verified.iface ? "i'face (or impl+i'face)" : "module"}: ${verified.name}`;
}

/** The report's line for `issue`: an error, a reported assumption (335) or an admitted goal (296), or "" for any other. */
export function issueLine(issue: IssueFacts): string {
  // The F* report writes a line for an issue exactly when it is an error, a reported assumption (335) or an admitted goal (296), with its number (-1 for none), file (? for none), line and text.
  //@ ensures issue.level === "Error" ==> \result === "ERROR " + (issue.numbered ? issue.number : -1) + " " + (issue.fileKnown ? issue.file : "?") + ":" + issue.line + ": " + issue.text
  //@ ensures issue.level !== "Error" && issue.numbered && issue.number === 335 ==> \result === "ASSUMPTION reported (335) " + (issue.fileKnown ? issue.file : "?") + ":" + issue.line + ": " + issue.text
  //@ ensures issue.level !== "Error" && issue.numbered && issue.number === 296 ==> \result === "ADMITTED GOAL reported (296) " + (issue.fileKnown ? issue.file : "?") + ":" + issue.line + ": " + issue.text
  //@ ensures issue.level !== "Error" && !(issue.numbered && (issue.number === 335 || issue.number === 296)) ==> \result === ""
  const place = `${issue.fileKnown ? issue.file : "?"}:${issue.line}`;
  const number = issue.numbered ? issue.number : -1;
  if (issue.level === "Error") return `ERROR ${number} ${place}: ${issue.text}`;
  if (issue.numbered && issue.number === 335) return `ASSUMPTION reported (335) ${place}: ${issue.text}`;
  if (issue.numbered && issue.number === 296) return `ADMITTED GOAL reported (296) ${place}: ${issue.text}`;
  return "";
}

/** A rule: the report's lines for `verified` from `i` on, after `found`, in order. */
//@ pure
export function verifiedFrom(verified: VerifiedFacts[], i: number, found: string[]): string[] {
  //@ type i nat
  //@ decreases verified.length - i
  if (i >= verified.length) return found;
  return verifiedFrom(verified, i + 1, [...found, verifiedLine(verified[i]!)]);
}

/** A rule: the report's lines for `issues` from `i` on, after `notes`: each issue's line, in order, leaving out the issues that have none. */
//@ pure
export function notesFrom(issues: IssueFacts[], i: number, notes: string[]): string[] {
  //@ type i nat
  //@ decreases issues.length - i
  if (i >= issues.length) return notes;
  if (issueLine(issues[i]!) === "") return notesFrom(issues, i + 1, notes);
  return notesFrom(issues, i + 1, [...notes, issueLine(issues[i]!)]);
}

/** The report's line saying how many lines F* printed that the reader couldn't read. */
export function unreadNote(count: number): string {
  // Note: the rule itself, so a proof that imports this file can apply it to a given count.
  //@ ensures \result === count + " line(s) F* printed that pdd-kit can't read; read the raw output"
  return `${count} line(s) F* printed that pdd-kit can't read; read the raw output`;
}

/** What F* said, as lines to read: each of `verified`, then each of `issues` that is an error, a reported assumption or an admitted goal, in order, then how many lines couldn't be read when `unread` is above 0. */
export function describeReport(verified: VerifiedFacts[], issues: IssueFacts[], unread: number): string[] {
  //@ type i nat
  //@ type k nat
  // The F* report lists each module or interface F* verified, then every error, reported assumption (335) and admitted goal (296) in F*'s order, then how many lines it couldn't read.
  //@ ensures unread > 0 ==> \result === verifiedFrom(verified, 0, []).concat(notesFrom(issues, 0, [])).concat([unreadNote(unread)])
  //@ ensures unread <= 0 ==> \result === verifiedFrom(verified, 0, []).concat(notesFrom(issues, 0, []))
  const lines: string[] = [];
  let i = 0;
  while (i < verified.length) {
    //@ invariant i <= verified.length
    //@ invariant verifiedFrom(verified, i, lines) === verifiedFrom(verified, 0, [])
    //@ decreases verified.length - i
    lines.push(verifiedLine(verified[i]!));
    i = i + 1;
  }
  const notes: string[] = [];
  let k = 0;
  while (k < issues.length) {
    //@ invariant k <= issues.length
    //@ invariant notesFrom(issues, k, notes) === notesFrom(issues, 0, [])
    //@ decreases issues.length - k
    const note = issueLine(issues[k]!);
    if (note !== "") notes.push(note);
    k = k + 1;
  }
  if (unread > 0) return lines.concat(notes).concat([unreadNote(unread)]);
  return lines.concat(notes);
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by fstar-rules.test.ts. They
// sit here, beside the rules their contracts name, so their proofs see those rules.

// pdd_spot: a Windows line end splits like a line feed, a blank line stays, and a carriage return with no line feed after it stays.
//@ ensures \result === ["a", "b", "", "c\r"]
export function spotSplitWindows(): string[] {
  return splitOutput("a\r\nb\n\nc\r");
}

// pdd_spot: only one carriage return before a line feed is dropped.
//@ ensures \result === ["x\r", "y"]
export function spotSplitTwoReturns(): string[] {
  return splitOutput("x\r\r\ny");
}

// pdd_spot: an empty output is one empty line.
//@ ensures \result === [""]
export function spotSplitEmpty(): string[] {
  return splitOutput("");
}

// pdd_spot: F*'s line for a module it verified reads as that module.
//@ ensures \result.kind === "verified" && \result.name === "Func_pay" && \result.iface === false
export function spotVerifiedModule(): OutputLine {
  return readLine("Verified module: Func_pay");
}

// pdd_spot: F*'s line for an interface it verified reads as that interface.
//@ ensures \result.kind === "verified" && \result.name === "Func_pay" && \result.iface === true
export function spotVerifiedInterface(): OutputLine {
  return readLine("Verified i'face (or impl+i'face): Func_pay");
}

// pdd_spot: a verified line with no name is unread.
//@ ensures \result === "unread"
export function spotVerifiedWithoutName(): string {
  const read = readLine("Verified module: ");
  return read.kind;
}

// pdd_spot: a verified line with more after the name is unread, never read as a shorter name.
//@ ensures \result === "unread"
export function spotVerifiedWithTiming(): string {
  const read = readLine("Verified module: M (12 milliseconds)");
  return read.kind;
}

// pdd_spot: F*'s line for one error reads as a count of 1.
//@ ensures \result.kind === "errors" && \result.count === 1
export function spotOneError(): OutputLine {
  return readLine("1 error was reported (see above)");
}

// pdd_spot: F*'s line for more errors reads as their count.
//@ ensures \result.kind === "errors" && \result.count === 3
export function spotThreeErrors(): OutputLine {
  return readLine("3 errors were reported (see above)");
}

// pdd_spot: a count of 15 digits reads whole.
//@ ensures \result.kind === "errors" && \result.count === 123456789012345
export function spotFifteenDigits(): OutputLine {
  return readLine("123456789012345 errors were reported (see above)");
}

// pdd_spot: a count of 16 digits is unread.
//@ ensures \result === "unread"
export function spotSixteenDigits(): string {
  const read = readLine("1234567890123456 errors were reported (see above)");
  return read.kind;
}

// pdd_spot: a count with a leading zero is unread.
//@ ensures \result === "unread"
export function spotLeadingZero(): string {
  const read = readLine("02 errors were reported (see above)");
  return read.kind;
}

// pdd_spot: one error in the form F* uses for more is unread.
//@ ensures \result === "unread"
export function spotOneInPluralForm(): string {
  const read = readLine("1 errors were reported (see above)");
  return read.kind;
}

// pdd_spot: no errors in the form F* uses for more is unread.
//@ ensures \result === "unread"
export function spotZeroInPluralForm(): string {
  const read = readLine("0 errors were reported (see above)");
  return read.kind;
}

// pdd_spot: a line with no space is no count of errors, whatever it holds.
//@ ensures \result === false
export function spotNoSpaceNoCount(): boolean {
  return isManyErrorsLine("3");
}

// pdd_spot: F*'s line that every condition was discharged reads as a count of 0.
//@ ensures \result.kind === "errors" && \result.count === 0
export function spotDischarged(): OutputLine {
  return readLine("All verification conditions discharged successfully");
}

// pdd_spot: a line that starts with a brace goes to the JSON check, whatever follows.
//@ ensures \result === "issue"
export function spotBraceIsIssue(): string {
  const read = readLine("{not json");
  return read.kind;
}

// pdd_spot: a brace after spaces is unread.
//@ ensures \result === "unread"
export function spotIndentedBrace(): string {
  const read = readLine("  {\"msg\":[]}");
  return read.kind;
}

// pdd_spot: an empty line is blank.
//@ ensures \result === "blank"
export function spotBlank(): string {
  const read = readLine("");
  return read.kind;
}

// pdd_spot: an error with no number and no file is written with -1 and ?.
//@ ensures \result === "ERROR -1 ?:0: Assertion failed"
export function spotErrorWithoutNumber(): string {
  return issueLine({ level: "Error", numbered: false, number: 0, fileKnown: false, file: "", line: 0, text: "Assertion failed" });
}

// pdd_spot: a warning with no number writes no line, whatever its number field holds.
//@ ensures \result === ""
export function spotUnnumberedWarning(): string {
  return issueLine({ level: "Warning", numbered: false, number: 335, fileKnown: true, file: "M.fst", line: 3, text: "x" });
}

// pdd_spot: the report lists the module, then the error, the assumption and the admitted goal in order, leaving out another warning, then the unread count.
//@ ensures \result === ["F* says: Verified module: M", "ERROR 19 M.fst:5: Assertion failed", "ASSUMPTION reported (335) M.fst:3: assume", "ADMITTED GOAL reported (296) M.fst:7: tadmit", "2 line(s) F* printed that pdd-kit can't read; read the raw output"]
export function spotReport(): string[] {
  return describeReport([{ name: "M", iface: false }], [
    { level: "Error", numbered: true, number: 19, fileKnown: true, file: "M.fst", line: 5, text: "Assertion failed" },
    { level: "Warning", numbered: true, number: 335, fileKnown: true, file: "M.fst", line: 3, text: "assume" },
    { level: "Warning", numbered: true, number: 247, fileKnown: true, file: "M.fst", line: 4, text: "other" },
    { level: "Warning", numbered: true, number: 296, fileKnown: true, file: "M.fst", line: 7, text: "tadmit" },
  ], 2);
}

// pdd_spot: with every line read, the report writes no unread count.
//@ ensures \result === ["F* says: Verified i'face (or impl+i'face): M"]
export function spotReportAllRead(): string[] {
  return describeReport([{ name: "M", iface: true }], [], 0);
}
