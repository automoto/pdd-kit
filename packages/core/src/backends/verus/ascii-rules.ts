/**
 * The rules for ASCII stand-ins, as functions of plain values: which identifiers of a Rust source's code the identifier
 * regex `[\p{ID_Start}_][\p{ID_Continue}]*` reads, the source with an identifier replaced by its stand-in, and a text
 * with each whole stand-in read back as its identifier. The caller passes each text as its code points (what
 * `Array.from` gives), whether each is in a comment or literal (`masked`), and the code points of the texts that
 * start or continue an identifier (`startChars` and `partChars`), which it reads from the Unicode tables.
 *
 * The functions marked "a rule" restate a loop as a recursive definition. The contracts use them; the caller never calls them.
 */

/** An index into a text's code points, or a count of them. */
//@ type nat
export type Offset = number;

/** Whether the code point at `i` of `text`, outside comments and literals, can start an identifier. */
export function startsAt(text: string[], masked: boolean[], startChars: string[], i: number): boolean {
  //@ type i nat
  return i < text.length && i < masked.length && !masked[i]! && startChars.includes(text[i]!);
}

/** Whether the code point at `i` of `text`, outside comments and literals, can continue an identifier. */
export function continuesAt(text: string[], masked: boolean[], partChars: string[], i: number): boolean {
  //@ type i nat
  return i < text.length && i < masked.length && !masked[i]! && partChars.includes(text[i]!);
}

/** Whether the code point at `i` of `text`, wherever it is, is one that can continue an identifier. */
export function identifierPointAt(text: string[], partChars: string[], i: number): boolean {
  //@ type i nat
  return i < text.length && partChars.includes(text[i]!);
}

/** The code points of `chars`, as a set. */
export function pointSet(chars: string[]): Set<string> {
  //@ type k nat
  //@ ensures forall(x: string, \result.has(x) === chars.includes(x))
  const out = new Set<string>();
  let k = 0;
  while (k < chars.length) {
    //@ invariant k <= chars.length
    //@ invariant forall(x: string, out.has(x) === chars.slice(0, k).includes(x))
    //@ decreases chars.length - k
    out.add(chars[k]!);
    k = k + 1;
  }
  return out;
}

/** A rule: the first code point from `j` on that continues no identifier, or the text's end. */
export function partEnd(text: string[], masked: boolean[], partChars: string[], j: number): Offset {
  //@ type j nat
  //@ decreases text.length - j
  if (j >= text.length) return text.length;
  if (!continuesAt(text, masked, partChars, j)) return j;
  return partEnd(text, masked, partChars, j + 1);
}

/**
 * A rule: whether the identifier regex, reading on from `i`, finds an identifier that starts at `s`; `inside` says the
 * code point before `i` belongs to an identifier the regex is reading, which a code point that continues one extends.
 */
export function identifierAt(text: string[], masked: boolean[], startChars: string[], partChars: string[], i: number, inside: boolean, s: number): boolean {
  //@ type i nat
  //@ type s nat
  //@ decreases text.length - i
  if (i >= text.length) return false;
  if (inside && continuesAt(text, masked, partChars, i)) return identifierAt(text, masked, startChars, partChars, i + 1, true, s);
  if (startsAt(text, masked, startChars, i)) return i === s || identifierAt(text, masked, startChars, partChars, i + 1, true, s);
  return identifierAt(text, masked, startChars, partChars, i + 1, false, s);
}

/**
 * Just past the identifier code points of `text` from `j` on, `parts` being the set of `partChars`. A `j` past the text's
 * end gives the text's end, as partEnd does.
 */
export function partEndAt(text: string[], masked: boolean[], parts: Set<string>, partChars: string[], j: number): Offset {
  //@ type j nat
  //@ type end nat
  //@ ensures forall(x: string, parts.has(x) === partChars.includes(x)) ==> \result === partEnd(text, masked, partChars, j)
  //@ ensures j >= text.length ==> \result === text.length
  if (j >= text.length) return text.length;
  let end = j;
  let more = true;
  while (more && end < text.length) {
    //@ invariant j <= end && end <= text.length
    //@ invariant forall(x: string, parts.has(x) === partChars.includes(x)) ==> partEnd(text, masked, partChars, end) === partEnd(text, masked, partChars, j)
    //@ invariant forall(x: string, parts.has(x) === partChars.includes(x)) ==> (!more ==> end === partEnd(text, masked, partChars, j))
    //@ decreases text.length - end + (more ? 1 : 0)
    if (end < masked.length && !masked.slice(end, end + 1)[0]! && parts.has(text.slice(end, end + 1)[0]!)) end = end + 1;
    else more = false;
  }
  return end;
}

/** A rule: whether `a` and `b` hold the same code points from `j` on, both being as long. */
export function samePointsFrom(a: string[], b: string[], j: number): boolean {
  //@ type j nat
  //@ decreases a.length - j
  if (a.length !== b.length) return false;
  if (j >= a.length) return true;
  return a[j]! === b[j]! && samePointsFrom(a, b, j + 1);
}

/** A rule: the first of `names` from `k` on that is the code points `name`, or how many names there are. */
export function entryFrom(names: string[][], name: string[], k: number): Offset {
  //@ type k nat
  //@ decreases names.length - k
  if (k >= names.length) return names.length;
  if (samePointsFrom(names[k]!, name, 0)) return k;
  return entryFrom(names, name, k + 1);
}

/** A rule: whether `word` occurs in `text` at `p`, from its code point `j` on. */
export function occursFrom(text: string[], word: string[], p: number, j: number): boolean {
  //@ type p nat
  //@ type j nat
  //@ decreases word.length - j
  if (j >= word.length) return true;
  return p + j < text.length && text[p + j]! === word[j]! && occursFrom(text, word, p, j + 1);
}

/** A rule: whether `word` occurs whole in `text` at `p`: there, and with no identifier code point just before or just after it. */
export function wholeAt(text: string[], partChars: string[], word: string[], p: number): boolean {
  //@ type p nat
  return word.length > 0 && p + word.length <= text.length && occursFrom(text, word, p, 0) && (p === 0 || !partChars.includes(text[p - 1]!)) &&
    (p + word.length >= text.length || !partChars.includes(text.slice(p + word.length, p + word.length + 1)[0]!));
}

/** A rule: `text` from `p` on with each whole `word` read as `name`, left to right, the first `skip` code points being the rest of one already read. */
export function replacedFrom(text: string[], partChars: string[], word: string[], name: string[], p: number, skip: number): string[] {
  //@ type p nat
  //@ type skip nat
  //@ decreases text.length - p
  if (p >= text.length) return [];
  if (skip > 0) return replacedFrom(text, partChars, word, name, p + 1, skip - 1);
  if (wholeAt(text, partChars, word, p)) return [...name, ...replacedFrom(text, partChars, word, name, p + 1, word.length > 0 ? word.length - 1 : 0)];
  return [text[p]!, ...replacedFrom(text, partChars, word, name, p + 1, 0)];
}

/** A rule: `text` with each whole stand-in, from entry `k` on in turn, read as its name. */
export function readBackFrom(text: string[], partChars: string[], names: string[][], standIns: string[][], k: number): string[] {
  //@ type k nat
  //@ decreases standIns.length - k
  if (k >= standIns.length || k >= names.length) return text;
  return readBackFrom(replacedFrom(text, partChars, standIns[k]!, names[k]!, 0, 0), partChars, names, standIns, k + 1);
}

/**
 * A rule: `text` from `i` on with each identifier of its code that is one of `names` replaced by that name's stand-in, the
 * first `skip` code points being the rest of an identifier already written.
 */
export function standInFrom(text: string[], masked: boolean[], startChars: string[], partChars: string[], names: string[][], standIns: string[][], i: number, skip: number): string[] {
  //@ type i nat
  //@ type skip nat
  //@ type e nat
  //@ type k nat
  //@ decreases text.length - i
  if (i >= text.length) return [];
  if (skip > 0) return standInFrom(text, masked, startChars, partChars, names, standIns, i + 1, skip - 1);
  if (!startsAt(text, masked, startChars, i)) return [text[i]!, ...standInFrom(text, masked, startChars, partChars, names, standIns, i + 1, 0)];
  const e = partEnd(text, masked, partChars, i + 1);
  const k = entryFrom(names, text.slice(i, e), 0);
  const piece = k < names.length && k < standIns.length ? standIns.slice(k, k + 1)[0]! : text.slice(i, e);
  return [...piece, ...standInFrom(text, masked, startChars, partChars, names, standIns, i + 1, e > i ? e - i - 1 : 0)];
}

/** Whether `a` and `b` are the same code points. */
export function samePoints(a: string[], b: string[]): boolean {
  //@ type j nat
  //@ ensures \result === samePointsFrom(a, b, 0)
  if (a.length !== b.length) return false;
  let same = true;
  let j = 0;
  while (j < a.length) {
    //@ invariant j <= a.length
    //@ invariant samePointsFrom(a, b, 0) === (same && samePointsFrom(a, b, j))
    //@ decreases a.length - j
    if (a[j]! !== b[j]!) same = false;
    j = j + 1;
  }
  return same;
}

/**
 * The first of `names` that is the code points `name`, or how many names there are, found through `index`, which maps
 * each name's text to where it is in `names`.
 */
export function entryAt(index: Map<string, number>, names: string[][], name: string[]): number {
  //@ requires forall(m: nat, m < names.length ==> index.has(names[m].join("")) && index.get(names[m].join("")) === m)
  //@ ensures \result === entryFrom(names, name, 0)
  const k = index.get(name.join(""));
  // A place that isn't a whole number is no place in names, whatever else the caller's map holds. Lean reads every number
  // as whole, so there Math.trunc(k) is k and the test is JavaScript's alone.
  if (k === undefined || k < 0 || k >= names.length || Math.trunc(k) !== k) return names.length;
  // The key is k - 0, a number by how it is built, for the backend's check of element reads: k comes from a lookup.
  return samePoints(names[k - 0]!, name) ? k : names.length;
}

/** Whether `word` occurs whole in `text` at `p`. */
export function wholeWordAt(text: string[], partChars: string[], word: string[], p: number): boolean {
  //@ type p nat
  //@ type j nat
  //@ ensures \result === wholeAt(text, partChars, word, p)
  if (word.length === 0 || p + word.length > text.length) return false;
  let same = true;
  let j = 0;
  while (j < word.length) {
    //@ invariant j <= word.length
    //@ invariant occursFrom(text, word, p, 0) === (same && occursFrom(text, word, p, j))
    //@ decreases word.length - j
    if (text.slice(p + j, p + j + 1)[0]! !== word[j]!) same = false;
    j = j + 1;
  }
  return same && (p === 0 || !partChars.includes(text[p - 1]!)) && (p + word.length >= text.length || !partChars.includes(text.slice(p + word.length, p + word.length + 1)[0]!));
}

/** `text` with each whole `word` read as `name`, left to right. */
export function replaceWhole(text: string[], partChars: string[], word: string[], name: string[]): string[] {
  //@ type p nat
  //@ type j nat
  //@ ensures \result === replacedFrom(text, partChars, word, name, 0, 0)
  const out: string[] = [];
  let p = 0;
  while (p < text.length) {
    //@ invariant p <= text.length
    //@ invariant out.concat(replacedFrom(text, partChars, word, name, p, 0)) === replacedFrom(text, partChars, word, name, 0, 0)
    //@ decreases text.length - p
    if (wholeWordAt(text, partChars, word, p)) {
      let j = 0;
      while (j < name.length) {
        //@ invariant j <= name.length
        //@ invariant p + word.length <= text.length
        //@ invariant out.concat(name.slice(j, name.length)).concat(replacedFrom(text, partChars, word, name, p + word.length, 0)) === replacedFrom(text, partChars, word, name, 0, 0)
        //@ decreases name.length - j
        out.push(name[j]!);
        j = j + 1;
      }
      p = p + word.length;
    } else {
      out.push(text.slice(p, p + 1)[0]!);
      p = p + 1;
    }
  }
  return out;
}

/** `text` with each whole stand-in, entry by entry, read as its name. */
export function readBack(text: string[], partChars: string[], names: string[][], standIns: string[][]): string[] {
  //@ type k nat
  //@ ensures \result === readBackFrom(text, partChars, names, standIns, 0)
  let out = text;
  let k = 0;
  while (k < standIns.length && k < names.length) {
    //@ invariant readBackFrom(out, partChars, names, standIns, k) === readBackFrom(text, partChars, names, standIns, 0)
    //@ decreases standIns.length - k
    out = replaceWhole(out, partChars, standIns[k]!, names[k]!);
    k = k + 1;
  }
  return out;
}

/**
 * `text` with each identifier of its code that is one of `names` replaced by that name's stand-in. `index` maps each
 * name's text to where it is in `names`.
 */
export function toStandInPoints(text: string[], masked: boolean[], startChars: string[], partChars: string[], names: string[][], index: Map<string, number>, standIns: string[][]): string[] {
  //@ type i nat
  //@ type e nat
  //@ type j nat
  //@ requires forall(m: nat, m < names.length ==> index.has(names[m].join("")) && index.get(names[m].join("")) === m)
  // The stand-in rule replaces each identifier of the code that is one of the names by that name's stand-in, and keeps every other code point as it is
  //@ ensures \result === standInFrom(text, masked, startChars, partChars, names, standIns, 0, 0)
  // Reading stand-ins back gives the original text when the stand-ins are distinct, nowhere in it and made of identifier code points, and no identifier code point touches a replaced identifier
  //@ ensures names.length === standIns.length && forall(c: nat, c < startChars.length ==> partChars.includes(startChars[c])) && forall(m: nat, m < standIns.length ==> standIns[m].length > 0 && forall(j: nat, j < standIns[m].length ==> partChars.includes(standIns[m][j]))) && forall(m: nat, forall(l: nat, m < l && l < standIns.length ==> !samePointsFrom(standIns[m], standIns[l], 0))) && forall(m: nat, forall(p: nat, m < standIns.length && p <= text.length ==> !occursFrom(text, standIns[m], p, 0))) && forall(s: nat, s < text.length && identifierAt(text, masked, startChars, partChars, 0, false, s) && entryFrom(names, text.slice(s, partEnd(text, masked, partChars, s + 1)), 0) < names.length ==> (s === 0 || !identifierPointAt(text, partChars, s - 1)) && !identifierPointAt(text, partChars, partEnd(text, masked, partChars, s + 1))) ==> readBackFrom(\result, partChars, names, standIns, 0) === text
  const starts = pointSet(startChars);
  const parts = pointSet(partChars);
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    //@ invariant i <= text.length
    //@ invariant out.concat(standInFrom(text, masked, startChars, partChars, names, standIns, i, 0)) === standInFrom(text, masked, startChars, partChars, names, standIns, 0, 0)
    //@ invariant forall(x: string, starts.has(x) === startChars.includes(x))
    //@ invariant forall(x: string, parts.has(x) === partChars.includes(x))
    //@ decreases text.length - i
    if (i < masked.length && !masked.slice(i, i + 1)[0]! && starts.has(text.slice(i, i + 1)[0]!)) {
      const e = partEndAt(text, masked, parts, partChars, i + 1);
      const k = entryAt(index, names, text.slice(i, e));
      // The key is k - 0, a number by how it is built, for the backend's check of element reads: k comes from a lookup.
      const piece = k >= 0 && k < names.length && k < standIns.length ? standIns[k - 0]! : text.slice(i, e);
      let j = 0;
      while (j < piece.length) {
        //@ invariant j <= piece.length
        //@ invariant out.concat(piece.slice(j, piece.length)).concat(standInFrom(text, masked, startChars, partChars, names, standIns, e, 0)) === standInFrom(text, masked, startChars, partChars, names, standIns, 0, 0)
        //@ decreases piece.length - j
        out.push(piece[j]!);
        j = j + 1;
      }
      i = e;
    } else {
      out.push(text.slice(i, i + 1)[0]!);
      i = i + 1;
    }
  }
  return out;
}

// The spots sit here, beside the rules their contracts name: lsc writes an imported function's contract into the test
// module with those rules unqualified and without their module, so it can't build there.

// pdd_spot: an identifier with a stand-in is replaced by it, and the code around it stays.
//@ ensures \result === ["l", "e", "t", " ", "p", "0", ";"]
export function spotStandInReplaces(): string[] {
  const index = new Map<string, number>();
  index.set("é", 0);
  return toStandInPoints(["l", "e", "t", " ", "é", ";"], [false, false, false, false, false, false], ["l", "e", "t", "é", "p"], ["l", "e", "t", "é", "p", "0"], [["é"]], index, [["p", "0"]]);
}

// pdd_spot: the same word in a literal stays as written.
//@ ensures \result === ["\"", "é", "\""]
export function spotLiteralKept(): string[] {
  const index = new Map<string, number>();
  index.set("é", 0);
  return toStandInPoints(["\"", "é", "\""], [true, true, true], ["é", "p"], ["é", "p", "0"], [["é"]], index, [["p", "0"]]);
}

// pdd_spot: an identifier that only begins with a name is not that name.
//@ ensures \result === ["é", "x"]
export function spotLongerIdentifierKept(): string[] {
  const index = new Map<string, number>();
  index.set("é", 0);
  return toStandInPoints(["é", "x"], [false, false], ["é", "x", "p"], ["é", "x", "p", "0"], [["é"]], index, [["p", "0"]]);
}

// pdd_spot: a whole stand-in is read back as its name.
//@ ensures \result === ["é", " ", "x"]
export function spotReadBack(): string[] {
  return readBack(["p", "0", " ", "x"], ["é", "p", "0", "x"], [["é"]], [["p", "0"]]);
}

// pdd_spot: a stand-in that runs on into more identifier code points is not read back.
//@ ensures \result === ["p", "0", "x"]
export function spotPartOfLongerKept(): string[] {
  return readBack(["p", "0", "x"], ["é", "p", "0", "x"], [["é"]], [["p", "0"]]);
}

// pdd_spot: reading back what the stand-in rule wrote gives the source again.
//@ ensures \result === ["f", "n", " ", "é", "(", ")"]
export function spotRoundTrip(): string[] {
  const index = new Map<string, number>();
  index.set("é", 0);
  const text = ["f", "n", " ", "é", "(", ")"];
  const written = toStandInPoints(text, [false, false, false, false, false, false], ["f", "n", "é", "p"], ["f", "n", "é", "p", "0"], [["é"]], index, [["p", "0"]]);
  return readBack(written, ["f", "n", "é", "p", "0"], [["é"]], [["p", "0"]]);
}

// pdd_spot: with two names, each identifier gets its own name's stand-in.
//@ ensures \result === ["p", "0", " ", "p", "1"]
export function spotTwoEntries(): string[] {
  const index = new Map<string, number>();
  index.set("é", 0);
  index.set("未", 1);
  return toStandInPoints(["é", " ", "未"], [false, false, false], ["é", "未", "p"], ["é", "未", "p", "0", "1"], [["é"], ["未"]], index, [["p", "0"], ["p", "1"]]);
}

// pdd_spot: with two names, reading back gives each identifier again.
//@ ensures \result === ["é", " ", "未"]
export function spotTwoEntriesRoundTrip(): string[] {
  const index = new Map<string, number>();
  index.set("é", 0);
  index.set("未", 1);
  const written = toStandInPoints(["é", " ", "未"], [false, false, false], ["é", "未", "p"], ["é", "未", "p", "0", "1"], [["é"], ["未"]], index, [["p", "0"], ["p", "1"]]);
  return readBack(written, ["é", "未", "p", "0", "1"], [["é"], ["未"]], [["p", "0"], ["p", "1"]]);
}

// pdd_spot: a start past the text's end gives the text's end.
//@ ensures \result === 1
export function spotPartEndAtPastEnd(): Offset {
  const parts = new Set<string>();
  parts.add("a");
  return partEndAt(["a"], [false], parts, ["a"], 2);
}
