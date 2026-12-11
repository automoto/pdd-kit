/**
 * Whether a LemmaScript proof file states `prove_correct` of a function, as `pdd-kit tool lemmascript report` reads it,
 * kept apart from the report so that it is proved: the text holds "prove_correct", one or more whitespace characters,
 * the function's name exactly, and then no identifier character or $. tools.ts matched it with the regular expression
 * /prove_correct\s+<name>(?![\w$])/, the name escaped; this reads the text a character at a time, so no name needs
 * escaping. A "prove_correct" inside a longer word counts, as it did.
 *
 * Value domain: any strings. The rules test single characters against fixed ASCII text and JavaScript's whitespace,
 * every one of them a single UTF-16 code unit, and compare the name whole, so Lean's characters and Node's code units
 * give the same answers; test/prove-correct-rules-domain.test.ts holds them to the regular expression on every code
 * unit where a character decides and on texts and names drawn from a fixed seed.
 */

/** Whether `c` is whitespace as a regular expression's \s reads one: JavaScript's white space and line ends. */
export function isSpace(c: string): boolean {
  // Note: a call is the rule itself, this one expression, which a test compares with \s on every code unit.
  //@ ensures \result === isSpace(c)
  return c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/** Whether `c` is one character that can go on a name, as [\w$] reads it: an ASCII letter or digit, _ or $. */
export function isNameChar(c: string): boolean {
  // Note: the rule itself, so a proof can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c === "_" || c === "$"))
  return c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c === "_" || c === "$");
}

/** Whether `name` is at `at` in `text`, with no character that could go on a name right after it. */
//@ pure
export function nameAt(text: string, at: number, name: string): boolean {
  //@ type at nat
  return text.slice(at, at + name.length) === name && !isNameChar(text.slice(at + name.length, at + name.length + 1));
}

/** Whether `text` holds, from `at` on, one or more whitespace characters and then `name`, as nameAt reads it. */
//@ pure
export function spacedNameFrom(text: string, at: number, name: string): boolean {
  //@ type at nat
  //@ decreases text.length - at
  if (at >= text.length) return false;
  if (!isSpace(text.slice(at, at + 1))) return false;
  return nameAt(text, at + 1, name) || spacedNameFrom(text, at + 1, name);
}

/** Whether `text` holds, from `at` on, "prove_correct" followed as spacedNameFrom reads it. */
//@ pure
export function proveCorrectFrom(text: string, at: number, name: string): boolean {
  //@ type at nat
  //@ decreases text.length - at
  if (at >= text.length) return false;
  return (text.slice(at, at + 13) === "prove_correct" && spacedNameFrom(text, at + 13, name)) || proveCorrectFrom(text, at + 1, name);
}

/** Whether `proof`, a proof file's text, states `prove_correct` of exactly the function `name`. */
export function hasProveCorrect(proof: string, name: string): boolean {
  //@ type at nat
  //@ type space nat
  // A proof file states prove_correct of a function exactly when it holds prove_correct, whitespace, the name, and no name character or $ after it
  //@ ensures \result === proveCorrectFrom(proof, 0, name)
  let at = 0;
  let found = false;
  while (at < proof.length && !found) {
    //@ invariant at <= proof.length
    //@ invariant found ==> proveCorrectFrom(proof, 0, name)
    //@ invariant !found ==> proveCorrectFrom(proof, at, name) === proveCorrectFrom(proof, 0, name)
    //@ decreases proof.length - at
    if (proof.slice(at, at + 13) === "prove_correct") {
      let space = at + 13;
      let spaced = space < proof.length && isSpace(proof.slice(space, space + 1));
      while (spaced && !found) {
        //@ invariant at + 13 <= space
        //@ invariant spaced <==> (space < proof.length && isSpace(proof.slice(space, space + 1)))
        //@ invariant found ==> spacedNameFrom(proof, at + 13, name)
        //@ invariant !found ==> spacedNameFrom(proof, space, name) === spacedNameFrom(proof, at + 13, name)
        //@ decreases proof.length - space
        found = nameAt(proof, space + 1, name);
        space = space + 1;
        spaced = space < proof.length && isSpace(proof.slice(space, space + 1));
      }
    }
    at = at + 1;
  }
  return found;
}

// The spot functions, each proved from hasProveCorrect's contract and run by prove-correct-rules.test.ts. They sit here:
// lsc writes an imported function's contract into another module with its helpers unqualified and without their
// module, so such a spot in prove-correct-rules.test.ts can't build. The refuted spots there call these.

// pdd_spot: a proof file states prove_correct of a function by its name.
//@ ensures \result === true
export function spotStated(): boolean {
  return hasProveCorrect("prove_correct clamp by\n  sorry\n", "clamp");
}

// pdd_spot: a function whose name only starts the one stated has no prove_correct.
//@ ensures \result === false
export function spotLongerName(): boolean {
  return hasProveCorrect("prove_correct clampy by", "clamp");
}

// pdd_spot: a . in a name matches only a .
//@ ensures \result === false
export function spotDotLiteral(): boolean {
  return hasProveCorrect("prove_correct RingXpush by", "Ring.push");
}

// pdd_spot: a $ after a name goes on the name, so get$ isn't get.
//@ ensures \result === false
export function spotDollarAfter(): boolean {
  return hasProveCorrect("prove_correct get$ by", "get");
}

// pdd_spot: a name may hold a $ and a +, read as themselves.
//@ ensures \result === true
export function spotMarksInName(): boolean {
  return hasProveCorrect("prove_correct a+b$ by", "a+b$");
}

// pdd_spot: prove_correct needs whitespace before the name: one or more, a line end included.
//@ ensures \result === true
export function spotLineEndSpace(): boolean {
  return hasProveCorrect("prove_correct\n  clamp", "clamp");
}

// pdd_spot: prove_correct right against the name states nothing.
//@ ensures \result === false
export function spotNoSpace(): boolean {
  return hasProveCorrect("prove_correctclamp by", "clamp");
}

// pdd_spot: a prove_correct inside a longer word still counts, as the regular expression read it.
//@ ensures \result === true
export function spotInsideWord(): boolean {
  return hasProveCorrect("xprove_correct clamp", "clamp");
}
