/**
 * The decisions the trust gates' site matching makes within one group of sites, as functions of plain values: which
 * lines form the block of comments above a site, which of a site's anchors it sits at, how the sites sharing one block
 * are ordered and stand, which comment counts as a TRUSTED one, and where a quoted literal ends. `sites.ts` reads the
 * source text, groups the sites, attaches the comments and writes the gate's last line, and passes in what it found.
 */

/** The characters JavaScript's `\s` and `trim` count as white space, each one UTF-16 code unit. */
export function spaceChars(): string {
  return " \t\n\r\u000b\u000c\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";
}

/** Whether `c` is one character JavaScript's `\s` and `trim` count as white space. */
export function isSpace(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && spaceChars().indexOf(c) >= 0)
  return c.length === 1 && spaceChars().indexOf(c) >= 0;
}

/** The first index of `text` at or after `from` that holds no white space, or its length when there is none. */
export function skipSpaces(text: string, from: number): number {
  //@ requires from >= 0 && from <= text.length
  //@ type i nat
  // Note: the rule itself, so a proof that imports this file can apply it to a given text.
  //@ ensures \result >= from && \result <= text.length
  //@ ensures forall(k: nat, k >= from && k < \result ==> isSpace(text.slice(k, k + 1)))
  //@ ensures \result === text.length || !isSpace(text.slice(\result, \result + 1))
  let found = text.length;
  let i = 0;
  while (i < text.length) {
    //@ invariant i <= text.length
    //@ invariant found === text.length || (found >= from && found < i && !isSpace(text.slice(found, found + 1)))
    //@ invariant forall(k: nat, k >= from && k < i && k < found ==> isSpace(text.slice(k, k + 1)))
    //@ decreases text.length - i
    if (found === text.length && i >= from && !isSpace(text.slice(i, i + 1))) found = i;
    i = i + 1;
  }
  return found;
}

/** Whether a line holds a comment and no code: its code, with comments and literal contents blanked, is all white space, and the line itself isn't. */
export function commentOnlyLine(code: string, line: string): boolean {
  // A line is comment-only exactly when its code is all white space and the line itself is not
  //@ ensures \result <==> (forall(k: nat, k < code.length ==> isSpace(code.slice(k, k + 1))) && exists(k: nat, k < line.length && !isSpace(line.slice(k, k + 1))))
  return skipSpaces(code, 0) === code.length && skipSpaces(line, 0) < line.length;
}

/**
 * Whether the text of a line comment is a TRUSTED one, as the gates read it once its ends are trimmed: `//`, optional
 * white space, `TRUSTED:`, optional white space, then a reason, at least one character that isn't white space.
 */
export function isTrustedText(text: string): boolean {
  // A comment counts as TRUSTED exactly when, past any white space, it reads two slashes, optional white space, TRUSTED and a colon, optional white space and then a reason
  //@ ensures \result <==> exists(s: nat, exists(w: nat, w >= s + 2 && forall(k: nat, k < s ==> isSpace(text.slice(k, k + 1))) && text.slice(s, s + 2) === "//" && forall(k: nat, k >= s + 2 && k < w ==> isSpace(text.slice(k, k + 1))) && text.slice(w, w + 8) === "TRUSTED:" && exists(r: nat, r >= w + 8 && r < text.length && !isSpace(text.slice(r, r + 1)))))
  const start = skipSpaces(text, 0);
  if (text.slice(start, start + 2) !== "//") return false;
  const word = skipSpaces(text, start + 2);
  if (text.slice(word, word + 8) !== "TRUSTED:") return false;
  return skipSpaces(text, word + 8) < text.length;
}

/**
 * The first line of the block of comments directly above `line`: the run of lines just above it that are
 * comment-only or attribute lines (`inBlock[k]` says so of line k + 1), or `line` itself when the line above isn't one.
 */
export function blockStart(inBlock: boolean[], line: number): number {
  //@ type line nat
  //@ type top nat
  //@ requires line >= 1
  //@ requires line <= inBlock.length + 1
  // The block above a line is the run of comment-only and attribute lines directly above it, ending at the first line that is neither or at the file's start
  //@ ensures \result >= 1 && \result <= line
  //@ ensures forall(k: number, k >= \result && k < line ==> inBlock[k - 1])
  //@ ensures \result === 1 || !inBlock[\result - 2]
  let top = line;
  while (top > 1 && inBlock[top - 2] === true) {
    //@ invariant top >= 1 && top <= line
    //@ invariant forall(k: number, k >= top && k < line ==> inBlock[k - 1])
    //@ decreases top
    top = top - 1;
  }
  return top;
}

/**
 * Which of a site's anchors, in order of preference, it sits at: the first whose block holds a TRUSTED comment
 * (`trusted[k]` is how many the block of anchor k holds), else the first.
 */
export function anchorIndex(trusted: number[]): number {
  //@ requires trusted.length >= 1
  //@ type k nat
  // A site sits at the first of its anchors whose block holds a TRUSTED comment, and at its first anchor when none does
  //@ ensures \result >= 0 && \result < trusted.length
  //@ ensures forall(j: nat, j < \result ==> trusted[j] <= 0)
  //@ ensures trusted[\result] > 0 || (\result === 0 && forall(j: nat, j < trusted.length ==> trusted[j] <= 0))
  let k = 0;
  while (k < trusted.length && trusted[k]! <= 0) {
    //@ invariant k <= trusted.length
    //@ invariant forall(j: nat, j < k ==> trusted[j] <= 0)
    //@ decreases trusted.length - k
    k = k + 1;
  }
  return k < trusted.length ? k : 0;
}

/** How two sites that share one block order: required before optional, then by line. Negative puts `a` first. */
export function siteOrder(aOptional: boolean, aLine: number, bOptional: boolean, bLine: number): number {
  // The gate takes a group's required sites before its optional ones, and sites of one kind by their line
  //@ ensures (!aOptional && bOptional) ==> \result === 0 - 1
  //@ ensures (aOptional && !bOptional) ==> \result === 1
  //@ ensures aOptional === bOptional ==> \result === aLine - bLine
  if (aOptional !== bOptional) return aOptional ? 1 : 0 - 1;
  return aLine - bLine;
}

/**
 * The standing of the site in place `index` (from 0, in the group's order) of a group whose block holds `comments`
 * TRUSTED comments: "justified" by the comment in the same place, else "MISSING" for a required site, else "unclaimed".
 */
export function siteStanding(index: number, optional: boolean, comments: number): string {
  //@ requires index >= 0
  // The site in place k of a group is justified exactly when the group's block holds more than k TRUSTED comments, and a required site that isn't is MISSING
  //@ ensures \result === "justified" <==> index < comments
  //@ ensures \result === "MISSING" <==> (index >= comments && !optional)
  //@ ensures \result === "justified" || \result === "MISSING" || \result === "unclaimed"
  if (index < comments) return "justified";
  return optional ? "unclaimed" : "MISSING";
}

/** How many of the `comments` TRUSTED comments in the block of a group of `sites` sites sit past one for each site. */
export function strayComments(sites: number, comments: number): number {
  // Every TRUSTED comment in a group's block past one for each of its sites is a STRAY problem, so within a group one comment never covers two of its sites
  //@ ensures comments <= sites ==> \result === 0
  //@ ensures comments > sites ==> \result === comments - sites
  return comments > sites ? comments - sites : 0;
}

/** Whether a comment in a source is a STRAY: a TRUSTED comment in a source the run owns that no site claimed. */
export function strayInSource(owned: boolean, trusted: boolean, claimed: boolean): boolean {
  // A TRUSTED comment in a source the run owns is a STRAY problem exactly when no site claimed it
  //@ ensures \result <==> (owned && trusted && !claimed)
  return owned && trusted && !claimed;
}

/**
 * Where a quoted literal that opens at `at` on `quote` ends: past its closing quote, a backslash escaping the next
 * character; a literal on a quote other than a backtick also ends at the end of its line, and any literal at the end
 * of the text. A quote or newline is escaped exactly when an odd number of backslashes run directly before it, after
 * the opening quote. `quote` is one of the three quotes the masking opens a literal on: `"`, `'` or a backtick, each one
 * UTF-16 code unit, so JavaScript and the proof read it alike. Positions count the host string's units: UTF-16 code
 * units in JavaScript and characters in the proof, which number alike only on text with no astral character.
 */
export function quotedEnd(text: string, at: number, quote: string): number {
  //@ type at nat
  //@ requires quote === "\"" || quote === "'" || quote === "`"
  //@ type end nat
  //@ ensures \result <= text.length
  // A quoted literal ends just past the first quote, or newline unless it opened on a backtick, that no odd run of backslashes escapes, or else at the end of the text
  //@ ensures \result === text.length || ((text.slice(\result - 1, \result) === quote || (quote !== "`" && text.slice(\result - 1, \result) === "\n")) && exists(j: nat, j > at && j <= \result - 1 && forall(m: nat, m >= j && m + 1 < \result ==> text.slice(m, m + 1) === "\\") && (j === at + 1 || text.slice(j - 1, j) !== "\\") && (\result - 1 - j) % 2 === 0))
  //@ ensures forall(k: nat, k > at && k + 1 < \result && (text.slice(k, k + 1) === quote || (quote !== "`" && text.slice(k, k + 1) === "\n")) ==> forall(j: nat, j > at && j <= k && forall(m: nat, m >= j && m < k ==> text.slice(m, m + 1) === "\\") && (j === at + 1 || text.slice(j - 1, j) !== "\\") ==> (k - j) % 2 === 1))
  let end = at + 1;
  while (end < text.length && text.slice(end, end + 1) !== quote && !(quote !== "`" && text.slice(end, end + 1) === "\n")) {
    //@ invariant exists(j: nat, j > at && j <= end && forall(m: nat, m >= j && m < end ==> text.slice(m, m + 1) === "\\") && (j === at + 1 || text.slice(j - 1, j) !== "\\") && (end - j) % 2 === 0)
    //@ invariant forall(k: nat, k > at && k < end && (text.slice(k, k + 1) === quote || (quote !== "`" && text.slice(k, k + 1) === "\n")) ==> forall(j: nat, j > at && j <= k && forall(m: nat, m >= j && m < k ==> text.slice(m, m + 1) === "\\") && (j === at + 1 || text.slice(j - 1, j) !== "\\") ==> (k - j) % 2 === 1))
    //@ decreases text.length - end
    end = end + (text.slice(end, end + 1) === "\\" ? 2 : 1);
  }
  return end + 1 < text.length ? end + 1 : text.length;
}

// pdd_spot: a TRUSTED comment with a reason counts.
//@ ensures \result === true
export function spotTrustedReason(): boolean {
  return isTrustedText("// TRUSTED: the binding is F*'s own");
}

// pdd_spot: the white space around the slashes and the word is optional, and the comment's ends are trimmed.
//@ ensures \result === true
export function spotTrustedSpacing(): boolean {
  return isTrustedText("  //TRUSTED:x  ");
}

// pdd_spot: tabs count as white space around the slashes and the word.
//@ ensures \result === true
export function spotTrustedTabs(): boolean {
  return isTrustedText("//\t TRUSTED:\t the reason");
}

// pdd_spot: TRUSTED with no reason after the colon, only white space, doesn't count.
//@ ensures \result === false
export function spotTrustedNoReason(): boolean {
  return isTrustedText("// TRUSTED:   ");
}

// pdd_spot: a lowercase trusted doesn't count.
//@ ensures \result === false
export function spotTrustedLowercase(): boolean {
  return isTrustedText("// trusted: a reason");
}

// pdd_spot: a block comment doesn't count.
//@ ensures \result === false
export function spotTrustedBlockComment(): boolean {
  return isTrustedText("/* TRUSTED: a reason */");
}

// pdd_spot: TRUSTED without its colon doesn't count.
//@ ensures \result === false
export function spotTrustedNoColon(): boolean {
  return isTrustedText("// TRUSTED reason");
}

// pdd_spot: a TRUSTED word that isn't the comment's first doesn't count.
//@ ensures \result === false
export function spotTrustedNotFirst(): boolean {
  return isTrustedText("// see TRUSTED: a reason");
}

// pdd_spot: a line whose code is blank and which holds a comment is comment-only.
//@ ensures \result === true
export function spotCommentOnlyLine(): boolean {
  return commentOnlyLine("   ", "   // TRUSTED: a reason");
}

// pdd_spot: a blank line is not comment-only.
//@ ensures \result === false
export function spotBlankLine(): boolean {
  return commentOnlyLine("  ", "  ");
}

// pdd_spot: a line with code is not comment-only, even with a comment after the code.
//@ ensures \result === false
export function spotCodeLine(): boolean {
  return commentOnlyLine("int x;", "int x; // a comment");
}

// pdd_spot: comments on lines 2 and 3 above line 4, under code on line 1, make a block from line 2.
//@ ensures \result === 2
export function spotBlockOverComments(): number {
  return blockStart([false, true, true], 4);
}

// pdd_spot: comments from the file's first line make a block from line 1.
//@ ensures \result === 1
export function spotBlockFromFileStart(): number {
  return blockStart([true, true], 3);
}

// pdd_spot: a blank line or code right above a line leaves it no block: the line is its own top.
//@ ensures \result === 3
export function spotNoBlock(): number {
  return blockStart([true, false], 3);
}

// pdd_spot: a site on the file's first line has no block above it: the line is its own top.
//@ ensures \result === 1
export function spotFirstLine(): number {
  return blockStart([], 1);
}

// pdd_spot: a string literal ends just past its closing quote, before the code that follows it.
//@ ensures \result === 4
export function spotLiteralEnds(): number {
  return quotedEnd("\"ab\" + x", 0, "\"");
}

// pdd_spot: a string literal with no closing quote runs to the end of the text.
//@ ensures \result === 4
export function spotUnclosedLiteral(): number {
  return quotedEnd("\"abc", 0, "\"");
}

// pdd_spot: a quote after a backslash is escaped: the literal ends at the next quote.
//@ ensures \result === 4
export function spotEscapedQuote(): number {
  return quotedEnd("\"\\\"\"", 0, "\"");
}

// pdd_spot: two backslashes escape each other, so the quote after them closes the literal.
//@ ensures \result === 4
export function spotEvenBackslashes(): number {
  return quotedEnd("\"\\\\\"x", 0, "\"");
}

// pdd_spot: an empty literal ends at its second quote, before a quote that follows it.
//@ ensures \result === 2
export function spotAdjacentQuotes(): number {
  return quotedEnd("\"\"\"", 0, "\"");
}

// pdd_spot: a literal on a double quote ends at the end of its line.
//@ ensures \result === 3
export function spotLineEnds(): number {
  return quotedEnd("\"a\nb\"", 0, "\"");
}

// pdd_spot: a literal on a backtick runs on past the end of its line.
//@ ensures \result === 3
export function spotBacktickSpansLines(): number {
  return quotedEnd("`\n`x", 0, "`");
}

// pdd_spot: a literal opening on the text's last character ends at the end of the text.
//@ ensures \result === 1
export function spotLiteralAtEnd(): number {
  return quotedEnd("\"", 0, "\"");
}

// pdd_spot: a literal opening at the text's end ends there.
//@ ensures \result === 0
export function spotLiteralPastEnd(): number {
  return quotedEnd("", 0, "\"");
}

// pdd_spot: a literal on a single quote ends just past its closing single quote.
//@ ensures \result === 3
export function spotSingleQuoteLiteral(): number {
  return quotedEnd("'a' x", 0, "'");
}

// pdd_spot: a literal opening past the text's start ends just past its own closing quote, whatever comes before it.
//@ ensures \result === 5
export function spotLiteralAfterStart(): number {
  return quotedEnd("x\\\"a\"y", 2, "\"");
}
