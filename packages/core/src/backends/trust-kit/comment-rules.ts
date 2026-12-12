/**
 * Where trust-kit/file.ts breaks the text of the committed trust gate's opening comment into lines, kept apart from the
 * lines it writes so that it is proved: each line holds whole words, a word being text between two spaces outside any
 * `code` span, is at most 120 characters with its "// " unless it is one word longer than that, and ends only where
 * the next word wouldn't fit. file.ts split the text into words and glued a word to the one before while that one held
 * an open span; this reads the text a character at a time, counting backticks.
 *
 * Value domain: any strings. The rule tests single characters against a space and a backtick, each a single UTF-16
 * code unit, and counts positions in code units as file.ts did, so Lean's characters and Node's code units give the
 * same answers; test/comment-rules-domain.test.ts holds the lines file.ts writes from it to the code it replaced on
 * every code unit in each place one character decides, and on texts from a fixed seed with long words, code spans and
 * runs of spaces among them.
 */

/** Whether `text` holds an even number of backticks before `i`, so `i` is outside any `code` span. */
//@ pure
export function evenBefore(text: string, i: number): boolean {
  //@ type i nat
  //@ decreases i
  if (i === 0) return true;
  if (text.slice(i - 1, i) === "`") return !evenBefore(text, i - 1);
  return evenBefore(text, i - 1);
}

/** Whether `text` may break at `i`: a space outside any `code` span, where one word ends and the next starts. */
//@ pure
export function breakAt(text: string, i: number): boolean {
  //@ type i nat
  return i < text.length && text.slice(i, i + 1) === " " && evenBefore(text, i);
}

/** Where the word that starts at `i` in `text` ends: the first place from `i` on that the text may break at, or its end. */
//@ pure
export function wordEnd(text: string, i: number): number {
  //@ type i nat
  //@ type \result nat
  //@ decreases text.length - i
  if (i >= text.length) return text.length;
  if (breakAt(text, i)) return i;
  return wordEnd(text, i + 1);
}

/**
 * Where the line of the comment that starts at `start` in `text` ends: after its first word, and then after each next
 * word while the line, "// " and the text from `start`, stays within 120 characters.
 */
export function lineEnd(text: string, start: number): number {
  //@ type start nat
  //@ type i nat
  //@ type \result nat
  //@ type end nat
  //@ type next nat
  //@ requires start <= text.length
  // A line ends at the end of the text or at a space outside any code span, after the line's first word
  //@ ensures \result === text.length || breakAt(text, \result)
  //@ ensures wordEnd(text, start) <= \result
  // A line is at most 120 characters with its "// ", unless it is a single word longer than that
  //@ ensures \result <= start + 117 || \result === wordEnd(text, start)
  // A line ends before the end of the text only where its next word would take it past 120 characters
  //@ ensures \result === text.length || wordEnd(text, \result + 1) > start + 117
  let i = 0;
  let even = true;
  while (i < start) {
    //@ invariant i <= start
    //@ invariant even === evenBefore(text, i)
    //@ decreases start - i
    if (text.slice(i, i + 1) === "`") even = !even;
    i = i + 1;
  }
  let stop = i >= text.length || (text.slice(i, i + 1) === " " && even);
  while (!stop) {
    //@ invariant start <= i && i <= text.length
    //@ invariant even === evenBefore(text, i)
    //@ invariant wordEnd(text, i) === wordEnd(text, start)
    //@ invariant stop <==> (i >= text.length || breakAt(text, i))
    //@ decreases text.length - i
    if (text.slice(i, i + 1) === "`") even = !even;
    i = i + 1;
    stop = i >= text.length || (text.slice(i, i + 1) === " " && even);
  }
  let end = i;
  while (end < text.length) {
    //@ invariant wordEnd(text, start) <= end && end <= text.length
    //@ invariant end === text.length || breakAt(text, end)
    //@ invariant even === evenBefore(text, end)
    //@ invariant end <= start + 117 || end === wordEnd(text, start)
    //@ decreases text.length - end
    //@ done_with end === text.length || wordEnd(text, end + 1) > start + 117
    let next = end + 1;
    let seen = even;
    stop = next >= text.length || (text.slice(next, next + 1) === " " && seen);
    while (!stop) {
      //@ invariant end + 1 <= next && next <= text.length
      //@ invariant seen === evenBefore(text, next)
      //@ invariant wordEnd(text, next) === wordEnd(text, end + 1)
      //@ invariant stop <==> (next >= text.length || breakAt(text, next))
      //@ decreases text.length - next
      if (text.slice(next, next + 1) === "`") seen = !seen;
      next = next + 1;
      stop = next >= text.length || (text.slice(next, next + 1) === " " && seen);
    }
    if (next > start + 117) break;
    end = next;
    even = seen;
  }
  return end;
}

// The spot functions, each proved from lineEnd's contract and run by comment-rules.test.ts. They sit here: lsc writes
// an imported function's contract into another module with its helpers unqualified and without their module, so such
// a spot in comment-rules.test.ts can't build. The refuted spots there call these.

// pdd_spot: a line that fits holds the whole text.
//@ ensures \result === 5
export function spotFits(): number {
  return lineEnd("a b c", 0);
}

// pdd_spot: a line ends before a word that would take it past 120 characters.
//@ ensures \result === 100
export function spotNextWordWouldNotFit(): number {
  return lineEnd("xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx yyyyyyyyyyyyyyyyyyyy z", 0);
}

// pdd_spot: a word longer than a line is a line of its own, whole.
//@ ensures \result === 130
export function spotLongWord(): number {
  return lineEnd("wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww v", 0);
}

// pdd_spot: a line never ends inside a code span: the span goes to the next line whole.
//@ ensures \result === 112
export function spotCodeSpanWhole(): number {
  return lineEnd("xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx `a b`", 0);
}

// pdd_spot: a code span that fits stays on its line, its space no place to break.
//@ ensures \result === 116
export function spotCodeSpanFits(): number {
  return lineEnd("xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx `a b` c", 0);
}

// pdd_spot: a line starts where it is asked to.
//@ ensures \result === 3
export function spotFromStart(): number {
  return lineEnd("a b", 2);
}
