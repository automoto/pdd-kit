/**
 * Make's reading of the rule a dependency file holds, as plain functions of text with no regular expression, so each is
 * proved as written: the names the rule lists, split at the blanks no backslash escapes, and each name with Make's
 * escapes undone. readers/depfile.ts reads every dependency file through them.
 */

/** Whether `c` is a blank Make splits a rule's names at: a space or a tab. */
export function isBlank(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c === " " || c === "\t")
  return c === " " || c === "\t";
}

/** Where one name of a rule starts and ends in it, as `slice(start, end)` takes it. */
export interface NameSpan {
  start: number; //@ type nat
  end: number; //@ type nat
}

/**
 * The names a rule lists as written, escapes kept, each with where it starts and ends in the rule; which characters a
 * backslash escapes; and whether the rule ends in a backslash with nothing after it to escape. The spans and the escape
 * positions count the host's characters, Unicode scalars as proved and UTF-16 units in Node; the names and `dangling`,
 * all the caller reads, are the same in both.
 */
export interface RuleNames {
  names: string[];
  spans: NameSpan[];
  escapes: boolean[];
  dangling: boolean;
}

/** The span from `start` to `end`. */
export function nameSpan(start: number, end: number): NameSpan {
  //@ type start nat
  //@ type end nat
  //@ ensures \result.start === start && \result.end === end
  return { start, end };
}

/**
 * The names a rule's prerequisites are written as: each longest run of characters that holds no blank a backslash doesn't
 * escape. A backslash escapes the character after it, a blank or a backslash too, unless a backslash escapes it. A
 * backslash that ends the rule escapes nothing, and is `dangling`.
 */
export function ruleNames(rule: string): RuleNames {
  //@ type i nat
  //@ type start nat
  // Any rule text splits in order into names at exactly the blanks no backslash escapes, every other character kept in its name, and an unescaped backslash at its end left over as dangling.
  //@ ensures \result.escapes.length === rule.length && (rule.length > 0 ==> \result.escapes[0] === false)
  //@ ensures forall(p: nat, p + 1 < rule.length ==> (\result.escapes[p + 1] <==> (rule.slice(p, p + 1) === "\\" && !\result.escapes[p])))
  //@ ensures \result.dangling <==> (rule.length > 0 && rule.slice(rule.length - 1, rule.length) === "\\" && !\result.escapes[rule.length - 1])
  //@ ensures \result.names.length === \result.spans.length
  //@ ensures forall(k: nat, k < \result.names.length ==> \result.spans[k].start < \result.spans[k].end && \result.spans[k].end <= rule.length && \result.names[k] === rule.slice(\result.spans[k].start, \result.spans[k].end))
  //@ ensures forall(k: nat, k < \result.names.length ==> forall(p: nat, \result.spans[k].start <= p && p < \result.spans[k].end ==> !(isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]) && !(\result.dangling && p + 1 === rule.length)))
  //@ ensures forall(k: nat, k + 1 < \result.names.length ==> \result.spans[k].end < \result.spans[k + 1].start && forall(p: nat, \result.spans[k].end <= p && p < \result.spans[k + 1].start ==> isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]))
  //@ ensures \result.names.length > 0 ==> forall(p: nat, p < \result.spans[0].start ==> isBlank(rule.slice(p, p + 1)) && !\result.escapes[p])
  //@ ensures \result.names.length > 0 ==> forall(p: nat, \result.spans[\result.names.length - 1].end <= p && p < rule.length ==> (isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]) || (\result.dangling && p + 1 === rule.length))
  //@ ensures \result.names.length === 0 ==> forall(p: nat, p < rule.length ==> (isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]) || (\result.dangling && p + 1 === rule.length))
  const names: string[] = [];
  const spans: NameSpan[] = [];
  const escapes: boolean[] = [];
  let escaped = false;
  let inName = false;
  let start = 0;
  let i = 0;
  while (i < rule.length) {
    //@ invariant i <= rule.length && start <= i
    //@ invariant escapes.length === i && (i > 0 ==> escapes[0] === false)
    //@ invariant forall(p: nat, p + 1 < i ==> (escapes[p + 1] <==> (rule.slice(p, p + 1) === "\\" && !escapes[p])))
    //@ invariant (i === 0 ==> escaped === false) && (i > 0 ==> (escaped <==> (rule.slice(i - 1, i) === "\\" && !escapes[i - 1])))
    //@ invariant names.length === spans.length
    //@ invariant forall(k: nat, k < names.length ==> spans[k].start < spans[k].end && spans[k].end <= i && names[k] === rule.slice(spans[k].start, spans[k].end))
    //@ invariant forall(k: nat, k < names.length ==> forall(p: nat, spans[k].start <= p && p < spans[k].end ==> !(isBlank(rule.slice(p, p + 1)) && !escapes[p]) && !(p + 1 === rule.length && rule.slice(p, p + 1) === "\\" && !escapes[p])))
    //@ invariant forall(k: nat, k + 1 < names.length ==> spans[k].end < spans[k + 1].start && forall(p: nat, spans[k].end <= p && p < spans[k + 1].start ==> isBlank(rule.slice(p, p + 1)) && !escapes[p]))
    //@ invariant inName ==> (names.length === 0 || spans[names.length - 1].end < start) && forall(p: nat, start <= p && p < i ==> !(isBlank(rule.slice(p, p + 1)) && !escapes[p]) && !(p + 1 === rule.length && rule.slice(p, p + 1) === "\\" && !escapes[p]))
    //@ invariant inName && names.length > 0 ==> forall(p: nat, spans[names.length - 1].end <= p && p < start ==> isBlank(rule.slice(p, p + 1)) && !escapes[p])
    //@ invariant inName && names.length === 0 ==> forall(p: nat, p < start ==> isBlank(rule.slice(p, p + 1)) && !escapes[p])
    //@ invariant !inName && names.length > 0 ==> forall(p: nat, spans[names.length - 1].end <= p && p < i ==> (isBlank(rule.slice(p, p + 1)) && !escapes[p]) || (p + 1 === rule.length && rule.slice(p, p + 1) === "\\" && !escapes[p]))
    //@ invariant !inName && names.length === 0 ==> forall(p: nat, p < i ==> (isBlank(rule.slice(p, p + 1)) && !escapes[p]) || (p + 1 === rule.length && rule.slice(p, p + 1) === "\\" && !escapes[p]))
    //@ invariant names.length > 0 ==> forall(p: nat, p < spans[0].start ==> isBlank(rule.slice(p, p + 1)) && !escapes[p])
    //@ invariant (inName ==> start < i) && (!inName && names.length > 0 ==> spans[names.length - 1].end < i)
    //@ decreases rule.length - i
    const c = rule.slice(i, i + 1);
    escapes.push(escaped);
    const apart = (isBlank(c) && !escaped) || (i + 1 === rule.length && c === "\\" && !escaped);
    if (apart && inName) {
      names.push(rule.slice(start, i));
      spans.push(nameSpan(start, i));
      inName = false;
    } else if (!apart && !inName) {
      inName = true;
      start = i;
    }
    escaped = c === "\\" && !escaped;
    i = i + 1;
  }
  if (inName) {
    names.push(rule.slice(start, rule.length));
    spans.push(nameSpan(start, rule.length));
  }
  const dangling = rule.length > 0 && rule.slice(rule.length - 1, rule.length) === "\\" && !escapes[rule.length - 1];
  return { names, spans, escapes, dangling };
}

/**
 * A name as Make reads it, its escapes undone: `$$` is one `$`, and a run of backslashes before a blank, a `#` or the
 * name's end is halved, as GCC and clang double them there. Every other backslash, such as each of a Windows path's,
 * is the name's own and stays.
 */
export function unescapeName(word: string): string {
  //@ type i nat
  //@ type j nat
  // Any name with no blank, no #, no $ and no backslash at its end, such as a Windows path with none of these, reads back exactly as written, every backslash kept.
  //@ ensures (forall(k: nat, k < word.length ==> !isBlank(word.slice(k, k + 1)) && word.slice(k, k + 1) !== "#" && word.slice(k, k + 1) !== "$") && (word === "" || word.slice(word.length - 1, word.length) !== "\\")) ==> \result === word
  let out = "";
  let i = 0;
  while (i < word.length) {
    //@ invariant i <= word.length
    //@ invariant (forall(k: nat, k < word.length ==> !isBlank(word.slice(k, k + 1)) && word.slice(k, k + 1) !== "#" && word.slice(k, k + 1) !== "$") && (word === "" || word.slice(word.length - 1, word.length) !== "\\")) ==> out === word.slice(0, i)
    //@ decreases word.length - i
    const c = word.slice(i, i + 1);
    if (c === "$" && word.slice(i + 1, i + 2) === "$") {
      out = out + "$";
      i = i + 2;
    } else if (c === "\\") {
      // The run of backslashes from here: all of them, and one for each two.
      let all = "";
      let halved = "";
      let odd = false;
      let j = i;
      while (j < word.length && word.slice(j, j + 1) === "\\") {
        //@ invariant i <= j && j <= word.length
        //@ invariant all === word.slice(i, j)
        //@ invariant forall(k: nat, i <= k && k < j ==> word.slice(k, k + 1) === "\\")
        //@ decreases word.length - j
        all = all + "\\";
        if (odd) halved = halved + "\\";
        odd = !odd;
        j = j + 1;
      }
      const next = word.slice(j, j + 1);
      out = out + (j === word.length || isBlank(next) || next === "#" ? halved : all);
      i = j;
    } else {
      out = out + c;
      i = i + 1;
    }
  }
  return out;
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by depfile-names.test.ts. They sit
// here, beside the helpers their contracts name: lsc 0.6.6 writes an imported function's contract into another module
// with those helpers unqualified and without their module, so a spot in depfile-names.test.ts can't build.

// pdd_spot: a Windows path's backslashes are the path's own, so the name reads back exactly as written.
//@ ensures \result === "C:\\Users\\RUNNER~1\\a.c"
export function spotWindowsPathKept(): string {
  return unescapeName("C:\\Users\\RUNNER~1\\a.c");
}

// pdd_spot: a name with nothing Make escapes reads back as written.
//@ ensures \result === "inc/b.h"
export function spotPlainName(): string {
  return unescapeName("inc/b.h");
}

// pdd_spot: a rule of two names split by a space lists exactly those two, in order.
//@ ensures \result.length === 2 && \result[0] === "a.c" && \result[1] === "b.h"
export function spotTwoNames(): string[] {
  const read = ruleNames("a.c b.h");
  return read.names;
}

// pdd_spot: a blank a backslash escapes stays inside its name.
//@ ensures \result.length === 2 && \result[0] === "my\\ file.h" && \result[1] === "x.h"
export function spotEscapedBlank(): string[] {
  const read = ruleNames("my\\ file.h x.h");
  return read.names;
}

// pdd_spot: a backslash that ends a rule escapes nothing: it dangles, and the names before it are read.
//@ ensures \result.dangling === true && \result.names.length === 1 && \result.names[0] === "a.c"
export function spotDangling(): RuleNames {
  return ruleNames("a.c \\");
}

// pdd_spot: a rule that ends in a backslash with nothing after it to escape has it dangling.
//@ ensures \result === true
export function spotDanglingBackslash(): boolean {
  const read = ruleNames("a.c \\");
  return read.dangling;
}

// pdd_spot: a rule that doesn't end in a backslash has none dangling.
//@ ensures \result === false
export function spotNoDangling(): boolean {
  const read = ruleNames(" a.c b\\ c.h");
  return read.dangling;
}
