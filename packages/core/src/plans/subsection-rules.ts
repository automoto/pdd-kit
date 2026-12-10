/**
 * How plan check lays out an entrypoint under `# Entrypoints`: the number its `##` heading opens with, the order of its
 * `###` subsections, which of its folds are its own formal spec or model, and the subsection each fold stands under.
 * plan-shape.ts reads the plan's Markdown and reports; this file only decides, so LemmaScript proves it
 * (subsection-rules.proof.lean).
 *
 * The pure readers below are the specification: the regular expressions this file replaced, written as the grammar
 * they match. They run only in this file's proofs and tests; plan check runs loops. The proofs read text as Lean's
 * strings of Unicode characters, where Node counts UTF-16 code units, so a position means something else in each and
 * only the answers carry over; test/subsection-rules-domain.test.ts checks them in Node against the regular expressions,
 * astral characters and lone surrogates included.
 */

/** An entrypoint heading read for its number: the decimal digits it opens with and its name after them. */
export interface NumberedTitle {
  digits: string;
  name: string;
}

/**
 * Whether `c` is one character of the class `kind`: 0 a decimal digit, 1 white space as `\s` reads it, 2 any character
 * but one that ends a line (`\n`, `\r`, `\u2028` or `\u2029`), which a regular expression's `.` never matches.
 */
//@ pure
export function inClass(c: string, kind: number): boolean {
  // Note: a call is the class test itself, which the loops below rely on.
  //@ ensures \result === inClass(c, kind)
  if (c.length !== 1) return false;
  if (kind === 0) return "0123456789".indexOf(c) >= 0;
  if (kind === 1) return " \t\n\v\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
  return "\n\r\u2028\u2029".indexOf(c) < 0;
}

/** The first position from `at` whose character isn't of the class `kind`, or the text's end. */
//@ pure
export function runEndFrom(text: string, at: number, kind: number): number {
  //@ type at nat
  //@ type \result nat
  //@ decreases text.length - at
  if (at >= text.length) return at;
  if (!inClass(text.slice(at, at + 1), kind)) return at;
  return runEndFrom(text, at + 1, kind);
}

/** The same position, as a loop. */
export function runEnd(text: string, at: number, kind: number): number {
  //@ type at nat
  //@ type i nat
  //@ type \result nat
  // Note: the position is the reader's, which every reading below relies on.
  //@ ensures \result === runEndFrom(text, at, kind)
  let i = at;
  let going = i < text.length && inClass(text.slice(i, i + 1), kind);
  while (going) {
    //@ invariant at <= i
    //@ invariant going === (i < text.length && inClass(text.slice(i, i + 1), kind))
    //@ invariant runEndFrom(text, at, kind) === runEndFrom(text, i, kind)
    //@ decreases text.length - i
    i = i + 1;
    going = i < text.length && inClass(text.slice(i, i + 1), kind);
  }
  return i;
}

/**
 * Whether a heading reads as `^(\d+)\.\s+(.*)$`: decimal digits, a period, white space, then a name with no character
 * that ends a line.
 */
//@ pure
export function numbered(title: string): boolean {
  const d = runEndFrom(title, 0, 0);
  const w = runEndFrom(title, d + 1, 1);
  return d > 0 && title.slice(d, d + 1) === "." && w > d + 1 && runEndFrom(title, w, 2) === title.length;
}

/**
 * An entrypoint's heading read for its number: the digits it opens with and its name after the period and the white
 * space, or, for a heading that doesn't read as numbered, no digits and the whole title as its name.
 */
export function numberedTitle(title: string): NumberedTitle {
  // An entrypoint heading's number is the digits it opens with, read only when a period and white space follow them and its name after them is one line
  //@ ensures numbered(title) ==> \result.digits === title.slice(0, runEndFrom(title, 0, 0)) && \result.name === title.slice(runEndFrom(title, runEndFrom(title, 0, 0) + 1, 1), title.length)
  // A heading that doesn't read as numbered has no number, and its name is the whole heading
  //@ ensures !numbered(title) ==> \result.digits === "" && \result.name === title
  const d = runEnd(title, 0, 0);
  const w = runEnd(title, d + 1, 1);
  if (d > 0 && title.slice(d, d + 1) === "." && w > d + 1 && runEnd(title, w, 2) === title.length) {
    return { digits: title.slice(0, d), name: title.slice(w, title.length) };
  }
  return { digits: "", name: title };
}

/** The decimal value of the first `n` characters of `digits`, each read as the digit it is. */
//@ pure
export function decimalOf(digits: string, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  return decimalOf(digits, n - 1) * 10 + "0123456789".indexOf(digits.slice(n - 1, n));
}

/**
 * Whether an entrypoint heading's digits number the entrypoint at `place`, counting from 1: they are decimal digits, at
 * least one, whose value is `place`. The value is read only while it stays at most `place`, so Node's numbers hold it
 * exactly.
 */
export function numberIs(digits: string, place: number): boolean {
  // An entrypoint's number is right exactly when its digits' decimal value is its place counting from 1, so 2 and 02 both number the second
  //@ ensures \result <==> (digits.length > 0 && forall(k: nat, k < digits.length ==> inClass(digits.slice(k, k + 1), 0)) && decimalOf(digits, digits.length) === place)
  //@ type i nat
  let value = 0;
  let ok = digits.length > 0;
  let i = 0;
  while (ok && i < digits.length) {
    //@ invariant i <= digits.length
    //@ invariant ok ==> digits.length > 0 && forall(k: nat, k < i ==> inClass(digits.slice(k, k + 1), 0)) && value === decimalOf(digits, i)
    //@ invariant !ok ==> !(digits.length > 0 && forall(k: nat, k < digits.length ==> inClass(digits.slice(k, k + 1), 0)) && decimalOf(digits, digits.length) === place)
    //@ decreases digits.length - i
    const c = digits.slice(i, i + 1);
    if (inClass(c, 0)) {
      value = value * 10 + "0123456789".indexOf(c);
      if (value > place) ok = false;
    } else ok = false;
    i = i + 1;
  }
  return ok && value === place;
}

/** Where an entrypoint's `###` subsection comes in their order: 0 Formal Spec, 1 Formal Model, 2 Invariants, -1 none of them. */
export function subsectionOrder(title: string): number {
  // An entrypoint's subsections are Formal Spec, Formal Model and Invariants, in that order, and no other heading is one
  //@ ensures title === "Formal Spec" ==> \result === 0
  //@ ensures title === "Formal Model" ==> \result === 1
  //@ ensures title === "Invariants" ==> \result === 2
  //@ ensures title !== "Formal Spec" && title !== "Formal Model" && title !== "Invariants" ==> \result === -1
  if (title === "Formal Spec") return 0;
  if (title === "Formal Model") return 1;
  if (title === "Invariants") return 2;
  return -1;
}

/** Whether a subsection at `order` is out of place after the subsections `seen` under the same heading. */
export function outOfOrder(seen: number[], order: number): boolean {
  // An entrypoint's subsection is out of order exactly when one before it under the same heading comes at or after it, so each comes once and in order
  //@ ensures \result <==> exists(k: nat, k < seen.length && seen[k] >= order)
  //@ type k nat
  let found = false;
  for (let k = 0; k < seen.length; k++) {
    //@ invariant k <= seen.length
    //@ invariant found <==> exists(m: nat, m < k && seen[m] >= order)
    //@ decreases seen.length - k
    if (seen[k]! >= order) found = true;
  }
  return found;
}

/**
 * Whether the rest of an entrypoint fold's title from `e` is what `(?:\s+of\s+\S.*)?$` takes: nothing, or white space,
 * `of`, white space, then a name with no character that ends a line.
 */
//@ pure
export function titleEnds(title: string, e: number): boolean {
  //@ type e nat
  const w = runEndFrom(title, e, 1);
  const v = runEndFrom(title, w + 2, 1);
  return e === title.length || (w > e && title.slice(w, w + 2) === "of" && v > w + 2 && v < title.length && runEndFrom(title, v, 2) === title.length);
}

/**
 * Whether an entrypoint fold's title goes on from `e` as `s?(?:\s+of\s+\S.*)?$` takes it: an `s` and the rest, or the
 * rest alone.
 */
//@ pure
export function kindEnds(title: string, e: number): boolean {
  //@ type e nat
  return title.slice(e, e + 1) === "s" ? titleEnds(title, e + 1) : titleEnds(title, e);
}

/**
 * The kind of formal fold a title names, as `^Formal (spec|model)s?(?:\s+of\s+\S.*)?$` reads it: "spec" or "model" for
 * an entrypoint's own fold, or "" for any other title, an invariant's.
 */
export function foldKind(title: string): string {
  // A fold is an entrypoint's own only when its title is Formal spec or Formal model, maybe with an s, or with of and a one-line name after them
  //@ ensures \result === (title.slice(0, 11) === "Formal spec" ? (kindEnds(title, 11) ? "spec" : "") : title.slice(0, 12) === "Formal model" && kindEnds(title, 12) ? "model" : "")
  //@ type e nat
  let e = 11;
  let kind = "spec";
  if (title.slice(0, 11) !== "Formal spec") {
    if (title.slice(0, 12) !== "Formal model") return "";
    e = 12;
    kind = "model";
  }
  if (title.slice(e, e + 1) === "s") e = e + 1;
  if (e === title.length) return kind;
  const w = runEnd(title, e, 1);
  const v = runEnd(title, w + 2, 1);
  if (w > e && title.slice(w, w + 2) === "of" && v > w + 2 && v < title.length && runEnd(title, v, 2) === title.length) return kind;
  return "";
}

/** The subsection a fold of `kind` stands under: 0, Formal Spec, for "spec"; 1, Formal Model, for "model"; 2, Invariants, for an invariant's. */
export function homeOf(kind: string): number {
  // An entrypoint's formal spec stands under Formal Spec, its formal model under Formal Model, and each invariant's fold under Invariants
  //@ ensures kind === "spec" ==> \result === 0
  //@ ensures kind === "model" ==> \result === 1
  //@ ensures kind !== "spec" && kind !== "model" ==> \result === 2
  if (kind === "spec") return 0;
  if (kind === "model") return 1;
  return 2;
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by
// subsection-rules.test.ts.

// pdd_spot: a numbered heading's number is its digits, and its name is what follows the period and the space.
//@ ensures \result === "2|Pay"
export function spotNumberedHeading(): string {
  const heading = numberedTitle("2. Pay");
  return heading.digits + "|" + heading.name;
}

// pdd_spot: a heading without a number has none, and its name is the whole heading.
//@ ensures \result === "|Pay"
export function spotUnnumberedHeading(): string {
  const heading = numberedTitle("Pay");
  return heading.digits + "|" + heading.name;
}

// pdd_spot: a number with no white space after its period isn't read as one.
//@ ensures \result === "|2.Pay"
export function spotNoSpaceAfterPeriod(): string {
  const heading = numberedTitle("2.Pay");
  return heading.digits + "|" + heading.name;
}

// pdd_spot: a leading zero still numbers the second entrypoint.
//@ ensures \result === true
export function spotLeadingZero(): boolean {
  return numberIs("02", 2);
}

// pdd_spot: the third number on the second entrypoint is out of order.
//@ ensures \result === false
export function spotWrongNumber(): boolean {
  return numberIs("3", 2);
}

// pdd_spot: a heading with no digits numbers no entrypoint.
//@ ensures \result === false
export function spotNoDigits(): boolean {
  return numberIs("", 1);
}

// pdd_spot: Formal Spec, then Formal Model, then Invariants is in order.
//@ ensures \result === false
export function spotSubsectionsInOrder(): boolean {
  return outOfOrder([subsectionOrder("Formal Spec"), subsectionOrder("Formal Model")], subsectionOrder("Invariants"));
}

// pdd_spot: Formal Model after Invariants is out of order.
//@ ensures \result === true
export function spotSubsectionBackwards(): boolean {
  return outOfOrder([subsectionOrder("Formal Spec"), subsectionOrder("Invariants")], subsectionOrder("Formal Model"));
}

// pdd_spot: a second Formal Spec under one entrypoint is out of order.
//@ ensures \result === true
export function spotSubsectionRepeated(): boolean {
  return outOfOrder([subsectionOrder("Formal Spec")], subsectionOrder("Formal Spec"));
}

// pdd_spot: a heading other than the three is no subsection.
//@ ensures \result === -1
export function spotOtherHeading(): number {
  return subsectionOrder("Formal spec");
}

// pdd_spot: a fold titled Formal spec is the entrypoint's formal spec, and stands under Formal Spec.
//@ ensures \result === "spec|0"
export function spotSpecFold(): string {
  const kind = foldKind("Formal spec");
  return kind + "|" + homeOf(kind);
}

// pdd_spot: a fold titled Formal models of a name, as plans titled it before, is the entrypoint's formal model.
//@ ensures \result === "model|1"
export function spotModelsOfFold(): string {
  const kind = foldKind("Formal models of Cart");
  return kind + "|" + homeOf(kind);
}

// pdd_spot: a fold whose title is Formal spec of and no name is an invariant's, and stands under Invariants.
//@ ensures \result === "|2"
export function spotOfWithoutName(): string {
  const kind = foldKind("Formal spec of ");
  return kind + "|" + homeOf(kind);
}

// pdd_spot: the words are read as written, so a fold titled Formal Spec, capital S, is an invariant's.
//@ ensures \result === ""
export function spotCapitalSpecFold(): string {
  return foldKind("Formal Spec");
}

// pdd_spot: a heading whose name runs onto a second line doesn't read as numbered.
//@ ensures \result === "|2. Pay\nnext"
export function spotNameOnTwoLines(): string {
  const heading = numberedTitle("2. Pay\nnext");
  return heading.digits + "|" + heading.name;
}

// pdd_spot: digits with a letter among them number no entrypoint.
//@ ensures \result === false
export function spotLetterInDigits(): boolean {
  return numberIs("1a", 9);
}

// pdd_spot: Formal Spec, Formal Model and Invariants come first, second and third.
//@ ensures \result === "0,1,2"
export function spotSubsectionPlaces(): string {
  return subsectionOrder("Formal Spec") + "," + subsectionOrder("Formal Model") + "," + subsectionOrder("Invariants");
}

// pdd_spot: Formal Spec after Formal Model is out of order.
//@ ensures \result === true
export function spotSpecAfterModel(): boolean {
  return outOfOrder([subsectionOrder("Formal Model")], subsectionOrder("Formal Spec"));
}

// pdd_spot: a fold titled Formal spec of a name is the entrypoint's formal spec.
//@ ensures \result === "spec|0"
export function spotSpecOfFold(): string {
  const kind = foldKind("Formal spec of Cart");
  return kind + "|" + homeOf(kind);
}

// pdd_spot: a fold titled Formal spec and a word other than of is an invariant's.
//@ ensures \result === ""
export function spotSpecOtherWord(): string {
  return foldKind("Formal spec x");
}

// pdd_spot: a number with white space but no period after it isn't read as one.
//@ ensures \result === "|1  Cart"
export function spotNoPeriodAfterNumber(): string {
  const heading = numberedTitle("1  Cart");
  return heading.digits + "|" + heading.name;
}

// pdd_spot: a fold titled Formal spec and a word other than of before a name is an invariant's.
//@ ensures \result === ""
export function spotSpecAtName(): string {
  return foldKind("Formal spec at Cart");
}

// pdd_spot: a fold titled Formal spec of a name that runs onto a second line is an invariant's.
//@ ensures \result === ""
export function spotSpecOfTwoLines(): string {
  return foldKind("Formal spec of Cart\nnext");
}
