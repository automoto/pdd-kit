/**
 * The rules pdd-kit reads a TLC configuration by, as the pinned TLC's configuration reader reads one: the text split
 * into tokens with its comments dropped, the tokens read into what the configuration checks, the gaps that leave a pass
 * of that configuration no proof, and the names a model's formulas may take. The caller holds the text and the model;
 * these rules only scan and compare.
 */

/** A position in a text, from 0: never negative. */
//@ type nat
type Index = number;

/** Whether `c` is a form feed, which a contract can't write as a literal. */
export function isFormFeed(c: string): boolean {
  return c === "\f";
}

/** Whether `c` is one character the tokenizer skips between tokens: a space, a tab, a carriage return, a line feed or a form feed. */
export function isSpaceChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c === " " || c === "\t" || c === "\r" || c === "\n" || isFormFeed(c))
  return c === " " || c === "\t" || c === "\r" || c === "\n" || isFormFeed(c);
}

/** Whether `c` is one character of a word: an ASCII letter or digit, or `_`. */
export function isWordChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_"))
  return c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_");
}

/** Whether `c` may start a TLA+ name: an ASCII letter or `_`. */
export function isNameStart(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c === "_"))
  return c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c === "_");
}

/** Whether every character of `s` is a word's. */
export function allWordChars(s: string): boolean {
  //@ type i nat
  //@ ensures \result <==> forall(k: nat, k < s.length ==> isWordChar(s.slice(k, k + 1)))
  let all = true;
  let i = 0;
  while (i < s.length) {
    //@ invariant i <= s.length
    //@ invariant all <==> forall(k: nat, k < i ==> isWordChar(s.slice(k, k + 1)))
    //@ decreases s.length - i
    if (!isWordChar(s.slice(i, i + 1))) all = false;
    i = i + 1;
  }
  return all;
}

/** Whether every character of `s` is a word's or `!`, as a constant's name may hold. */
export function allConstantChars(s: string): boolean {
  //@ type i nat
  //@ ensures \result <==> forall(k: nat, k < s.length ==> (isWordChar(s.slice(k, k + 1)) || s.slice(k, k + 1) === "!"))
  let all = true;
  let i = 0;
  while (i < s.length) {
    //@ invariant i <= s.length
    //@ invariant all <==> forall(k: nat, k < i ==> (isWordChar(s.slice(k, k + 1)) || s.slice(k, k + 1) === "!"))
    //@ decreases s.length - i
    if (!isWordChar(s.slice(i, i + 1)) && s.slice(i, i + 1) !== "!") all = false;
    i = i + 1;
  }
  return all;
}

/** Whether `text` is the name of an operator, as a model's formulas are named: an ASCII letter or `_`, then ASCII letters, digits and `_`. */
export function isOperatorName(text: string): boolean {
  // The model check takes a formula only as an operator's name: an ASCII letter or underscore, then ASCII letters, digits and underscores
  //@ ensures \result <==> (text.length >= 1 && isNameStart(text.slice(0, 1)) && forall(k: nat, k < text.length ==> isWordChar(text.slice(k, k + 1))))
  return text.length >= 1 && isNameStart(text.slice(0, 1)) && allWordChars(text);
}

/** Whether `text` is a constant's name: an ASCII letter or `_`, then ASCII letters, digits, `_` and `!`. */
export function isConstantName(text: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given name.
  //@ ensures \result <==> (text.length >= 1 && isNameStart(text.slice(0, 1)) && forall(k: nat, k < text.length ==> (isWordChar(text.slice(k, k + 1)) || text.slice(k, k + 1) === "!")))
  return text.length >= 1 && isNameStart(text.slice(0, 1)) && allConstantChars(text);
}

/** Whether the two characters of `text` from `at` are `pair`. */
export function pairAt(text: string, at: Index, pair: string): boolean {
  //@ ensures \result <==> (at + 2 <= text.length && text.slice(at, at + 2) === pair)
  return at + 2 <= text.length && text.slice(at, at + 2) === pair;
}

/**
 * Where the `(* … *)` comment opening at `start` closes, nested comments included; the text's end when it never closes,
 * where TLC's reader stops too, and for a `start` past the text's end.
 */
export function blockCommentEnd(text: string, start: Index): Index {
  //@ type at nat
  //@ type end nat
  //@ ensures (start <= text.length ==> start <= \result) && \result <= text.length
  //@ ensures \result === text.length || (start + 2 <= \result && text.slice(\result - 2, \result) === "*)")
  //@ ensures text.length < start ==> \result === text.length
  if (start > text.length) return text.length;
  let depth = 0;
  let at = start;
  let end = text.length;
  while (at < text.length) {
    //@ invariant start <= at && at <= text.length
    //@ invariant end === text.length || (start + 2 <= end && end <= text.length && text.slice(end - 2, end) === "*)")
    //@ done_with true
    //@ decreases text.length - at
    if (pairAt(text, at, "(*")) {
      depth = depth + 1;
      at = at + 2;
    } else if (pairAt(text, at, "*)")) {
      depth = depth - 1;
      at = at + 2;
      if (depth === 0) {
        end = at;
        break;
      }
    } else {
      at = at + 1;
    }
  }
  return end;
}

/**
 * Where the string literal opening at `start` closes, just past its closing quote, a backslash escaping the character
 * after it; 0 when it never closes, which no closing quote gives, as it comes after the opening one.
 */
export function stringEnd(text: string, start: Index): Index {
  //@ type at nat
  //@ type end nat
  //@ ensures \result === 0 || (start + 2 <= \result && \result <= text.length && text.slice(\result - 1, \result) === "\"")
  let at = start + 1;
  let end = 0;
  while (at < text.length) {
    //@ invariant start + 1 <= at
    //@ invariant end === 0 || (start + 2 <= end && end <= text.length && text.slice(end - 1, end) === "\"")
    //@ done_with true
    //@ decreases text.length - at
    const c = text.slice(at, at + 1);
    if (c === "\\") {
      at = at + 2;
    } else if (c === "\"") {
      end = at + 1;
      break;
    } else {
      at = at + 1;
    }
  }
  return end;
}

/**
 * Where the line holding `from` ends: the index of the first line feed at or after `from`, or the text's end, which is
 * also where a `from` past the text's end gives.
 */
export function lineEnd(text: string, from: Index): Index {
  //@ type at nat
  //@ ensures (from <= text.length ==> from <= \result) && \result <= text.length
  //@ ensures \result === text.length || text.slice(\result, \result + 1) === "\n"
  //@ ensures forall(k: nat, from <= k && k < \result ==> text.slice(k, k + 1) !== "\n")
  //@ ensures text.length < from ==> \result === text.length
  if (from > text.length) return text.length;
  let at = from;
  while (at < text.length && text.slice(at, at + 1) !== "\n") {
    //@ invariant from <= at && at <= text.length
    //@ invariant forall(k: nat, from <= k && k < at ==> text.slice(k, k + 1) !== "\n")
    //@ decreases text.length - at
    at = at + 1;
  }
  return at;
}

/**
 * Where the run of word characters from `from` ends: the first index at or after `from` that holds no word character,
 * or the text's end, which is also where a `from` past the text's end gives.
 */
export function wordEnd(text: string, from: Index): Index {
  //@ type at nat
  //@ ensures (from <= text.length ==> from <= \result) && \result <= text.length
  //@ ensures forall(k: nat, from <= k && k < \result ==> isWordChar(text.slice(k, k + 1)))
  //@ ensures \result === text.length || !isWordChar(text.slice(\result, \result + 1))
  //@ ensures text.length < from ==> \result === text.length
  if (from > text.length) return text.length;
  let at = from;
  while (at < text.length) {
    //@ invariant from <= at && at <= text.length
    //@ invariant forall(k: nat, from <= k && k < at ==> isWordChar(text.slice(k, k + 1)))
    //@ done_with at >= text.length || !isWordChar(text.slice(at, at + 1))
    //@ decreases text.length - at
    if (!isWordChar(text.slice(at, at + 1))) break;
    at = at + 1;
  }
  return at;
}

/**
 * The tokens TLC's configuration reader sees, as the TLA+ tokenizer splits them: `\*` line comments and nested
 * `(* … *)` block comments dropped, a string literal one token, a run of letters, digits and underscores one token,
 * any other character that isn't a space a token of its own, and line breaks meaning nothing, so a keyword and its
 * value may sit on different lines. A string literal that never closes ends the tokens, as it ends TLC's reading. The
 * contract promises each token's shape; that the split is TLC's is tested against the earlier tokenizer.
 */
export function tlcConfigTokens(text: string): string[] {
  //@ type at nat
  // Each token the configuration reader reads is nonempty: a run of ASCII letters, digits and underscores, a token that starts with a double quote, or one other character that isn't a space
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k].length >= 1 && (forall(i: nat, i < \result[k].length ==> isWordChar(\result[k].slice(i, i + 1))) || \result[k].slice(0, 1) === "\"" || (\result[k].length === 1 && !isSpaceChar(\result[k])))))
  const tokens: string[] = [];
  let at = 0;
  while (at < text.length) {
    //@ invariant at <= text.length
    //@ invariant forall(k: nat, k < tokens.length ==> (tokens[k].length >= 1 && (forall(i: nat, i < tokens[k].length ==> isWordChar(tokens[k].slice(i, i + 1))) || tokens[k].slice(0, 1) === "\"" || (tokens[k].length === 1 && !isSpaceChar(tokens[k])))))
    //@ done_with true
    //@ decreases text.length - at
    if (pairAt(text, at, "(*")) {
      at = blockCommentEnd(text, at);
    } else if (pairAt(text, at, "\\*")) {
      at = lineEnd(text, at + 2);
    } else if (isSpaceChar(text.slice(at, at + 1))) {
      at = at + 1;
    } else if (text.slice(at, at + 1) === "\"") {
      const quoteEnd = stringEnd(text, at);
      if (quoteEnd === 0) break;
      tokens.push(text.slice(at, quoteEnd));
      at = quoteEnd;
    } else {
      const runEnd = wordEnd(text, at);
      if (runEnd === at) {
        tokens.push(text.slice(at, at + 1));
        at = at + 1;
      } else {
        tokens.push(text.slice(at, runEnd));
        at = runEnd;
      }
    }
  }
  return tokens;
}

/** Whether `token` is a keyword of the pinned TLC's configuration reader (`tlc2.tool.impl.ModelConfig`): any other token is a value. */
export function isConfigKeyword(token: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given token.
  //@ ensures \result <==> (token === "CONSTANT" || token === "CONSTANTS" || token === "CONSTRAINT" || token === "CONSTRAINTS" || token === "ACTION_CONSTRAINT" || token === "ACTION_CONSTRAINTS" || token === "INVARIANT" || token === "INVARIANTS" || token === "INIT" || token === "NEXT" || token === "VIEW" || token === "SYMMETRY" || token === "SPECIFICATION" || token === "PROPERTY" || token === "PROPERTIES" || token === "TYPE" || token === "TYPE_CONSTRAINT" || token === "CHECK_DEADLOCK")
  return token === "CONSTANT" || token === "CONSTANTS" || token === "CONSTRAINT" || token === "CONSTRAINTS" || token === "ACTION_CONSTRAINT"
    || token === "ACTION_CONSTRAINTS" || token === "INVARIANT" || token === "INVARIANTS" || token === "INIT" || token === "NEXT"
    || token === "VIEW" || token === "SYMMETRY" || token === "SPECIFICATION" || token === "PROPERTY" || token === "PROPERTIES"
    || token === "TYPE" || token === "TYPE_CONSTRAINT" || token === "CHECK_DEADLOCK";
}

/** The list a keyword starts, whose values follow it up to the next keyword: "constraints", "invariants", "properties", or "" for a keyword that starts none. */
export function listOf(keyword: string): string {
  //@ ensures \result === "invariants" <==> (keyword === "INVARIANT" || keyword === "INVARIANTS")
  //@ ensures \result === "properties" <==> (keyword === "PROPERTY" || keyword === "PROPERTIES")
  //@ ensures \result === "constraints" <==> (keyword === "CONSTRAINT" || keyword === "CONSTRAINTS" || keyword === "ACTION_CONSTRAINT" || keyword === "ACTION_CONSTRAINTS")
  //@ ensures \result === "invariants" || \result === "properties" || \result === "constraints" || \result === ""
  if (keyword === "CONSTRAINT" || keyword === "CONSTRAINTS" || keyword === "ACTION_CONSTRAINT" || keyword === "ACTION_CONSTRAINTS") return "constraints";
  if (keyword === "INVARIANT" || keyword === "INVARIANTS") return "invariants";
  if (keyword === "PROPERTY" || keyword === "PROPERTIES") return "properties";
  return "";
}

/** What a configuration's tokens say, as far as reading a run needs; `hasSymmetry` says whether `symmetry` names one. */
export interface ConfigReading {
  constraints: string[];
  invariants: string[];
  properties: string[];
  hasSymmetry: boolean;
  symmetry: string;
  checkDeadlock: boolean;
}

/**
 * Reads a configuration's tokens as TLC reads them: each value after a list's keyword (the constraints, invariants and
 * properties) joins that list up to the next keyword; SYMMETRY and CHECK_DEADLOCK take the one value after them; and
 * deadlock is checked unless the last CHECK_DEADLOCK with a value says FALSE, as TLC's default is that it is.
 */
export function readConfigTokens(tokens: string[]): ConfigReading {
  //@ type at nat
  // The configuration reader reads at least one invariant exactly when a token other than a keyword follows INVARIANT or INVARIANTS with no keyword between them
  //@ ensures \result.invariants.length > 0 <==> exists(j: nat, j < tokens.length && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "INVARIANT" || tokens[k] === "INVARIANTS") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
  // The configuration reader reads at least one property exactly when a token other than a keyword follows PROPERTY or PROPERTIES with no keyword between them
  //@ ensures \result.properties.length > 0 <==> exists(j: nat, j < tokens.length && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "PROPERTY" || tokens[k] === "PROPERTIES") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
  // The configuration reader reads symmetry as declared exactly when SYMMETRY is followed by a token other than a keyword
  //@ ensures \result.hasSymmetry <==> exists(k: nat, k + 1 < tokens.length && tokens[k] === "SYMMETRY" && !isConfigKeyword(tokens[k + 1]))
  // The configuration reader reads deadlock checking as off exactly when the last CHECK_DEADLOCK followed by a token other than a keyword is followed by FALSE
  //@ ensures !\result.checkDeadlock <==> exists(k: nat, k + 1 < tokens.length && tokens[k] === "CHECK_DEADLOCK" && tokens[k + 1] === "FALSE" && forall(m: nat, k < m && m + 1 < tokens.length && tokens[m] === "CHECK_DEADLOCK" ==> isConfigKeyword(tokens[m + 1])))
  const constraints: string[] = [];
  const invariants: string[] = [];
  const properties: string[] = [];
  let hasSymmetry = false;
  let symmetry = "";
  let checkDeadlock = true;
  let list = "";
  let at = 0;
  while (at < tokens.length) {
    //@ invariant at <= tokens.length
    //@ invariant list === "invariants" <==> exists(k: nat, k < at && (tokens[k] === "INVARIANT" || tokens[k] === "INVARIANTS") && forall(m: nat, k < m && m < at ==> !isConfigKeyword(tokens[m])))
    //@ invariant list === "properties" <==> exists(k: nat, k < at && (tokens[k] === "PROPERTY" || tokens[k] === "PROPERTIES") && forall(m: nat, k < m && m < at ==> !isConfigKeyword(tokens[m])))
    //@ invariant invariants.length > 0 <==> exists(j: nat, j < at && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "INVARIANT" || tokens[k] === "INVARIANTS") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
    //@ invariant properties.length > 0 <==> exists(j: nat, j < at && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "PROPERTY" || tokens[k] === "PROPERTIES") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
    //@ invariant hasSymmetry <==> exists(k: nat, k < at && k + 1 < tokens.length && tokens[k] === "SYMMETRY" && !isConfigKeyword(tokens[k + 1]))
    //@ invariant !checkDeadlock <==> exists(k: nat, k < at && k + 1 < tokens.length && tokens[k] === "CHECK_DEADLOCK" && tokens[k + 1] === "FALSE" && forall(m: nat, k < m && m < at && m + 1 < tokens.length && tokens[m] === "CHECK_DEADLOCK" ==> isConfigKeyword(tokens[m + 1])))
    //@ decreases tokens.length - at
    const token = tokens[at]!;
    if (!isConfigKeyword(token)) {
      if (list === "constraints") constraints.push(token);
      else if (list === "invariants") invariants.push(token);
      else if (list === "properties") properties.push(token);
      at = at + 1;
    } else {
      list = listOf(token);
      if (at + 1 < tokens.length && !isConfigKeyword(tokens[at + 1]!)) {
        if (token === "CHECK_DEADLOCK") {
          checkDeadlock = tokens[at + 1]! !== "FALSE";
          at = at + 1;
        } else if (token === "SYMMETRY") {
          hasSymmetry = true;
          symmetry = tokens[at + 1]!;
          at = at + 1;
        }
      }
      at = at + 1;
    }
  }
  return { constraints, invariants, properties, hasSymmetry, symmetry, checkDeadlock };
}

/**
 * The gaps that make a pass of a configuration no proof whatever TLC printed: "checks-nothing" when it checks no
 * invariant, no property and no deadlock, and "liveness-under-symmetry" when it declares symmetry while it checks a
 * property, where TLC may miss a liveness violation. In that order.
 */
export function configGaps(hasInvariant: boolean, hasProperty: boolean, hasSymmetry: boolean, checkDeadlock: boolean): string[] {
  // The configuration rule names a gap exactly when a configuration checks no invariant, no property and no deadlock, or declares symmetry while it checks a property
  //@ ensures \result.includes("checks-nothing") <==> (!hasInvariant && !hasProperty && !checkDeadlock)
  //@ ensures \result.includes("liveness-under-symmetry") <==> (hasProperty && hasSymmetry)
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k] === "checks-nothing" || \result[k] === "liveness-under-symmetry"))
  const nothing: string[] = !hasInvariant && !hasProperty && !checkDeadlock ? ["checks-nothing"] : [];
  const symmetry: string[] = hasProperty && hasSymmetry ? ["liveness-under-symmetry"] : [];
  return [...nothing, ...symmetry];
}

// The examples below sit here, beside the helpers the reader's contracts name: lsc 0.6.6 writes an imported function's
// contract into an importing module with those helpers unqualified, so it can't build there. The tests file runs each
// in node and refutes a wrong answer from each.

// pdd_spot: INIT Init NEXT Next INVARIANT Safe reads an invariant, no property and no symmetry.
//@ ensures \result.invariants.length > 0 && \result.properties.length === 0 && !\result.hasSymmetry
export function spotInvariantRead(): ConfigReading {
  return readConfigTokens(["INIT", "Init", "NEXT", "Next", "INVARIANT", "Safe"]);
}

// pdd_spot: SPECIFICATION Spec PROPERTY Live SYMMETRY Perms reads a property and symmetry.
//@ ensures \result.properties.length > 0 && \result.hasSymmetry
export function spotPropertyAndSymmetry(): ConfigReading {
  return readConfigTokens(["SPECIFICATION", "Spec", "PROPERTY", "Live", "SYMMETRY", "Perms"]);
}

// pdd_spot: INIT Init NEXT Next CHECK_DEADLOCK FALSE reads no invariant, no property, no symmetry, and deadlock checking off.
//@ ensures !\result.checkDeadlock && \result.invariants.length === 0 && \result.properties.length === 0 && !\result.hasSymmetry
export function spotDeadlockOff(): ConfigReading {
  return readConfigTokens(["INIT", "Init", "NEXT", "Next", "CHECK_DEADLOCK", "FALSE"]);
}

// pdd_spot: the last CHECK_DEADLOCK with a value decides: FALSE then TRUE checks deadlock.
//@ ensures \result.checkDeadlock
export function spotLastDeadlockWins(): ConfigReading {
  return readConfigTokens(["CHECK_DEADLOCK", "FALSE", "CHECK_DEADLOCK", "TRUE"]);
}

// pdd_spot: a CHECK_DEADLOCK followed by a keyword has no value, so an earlier FALSE still holds.
//@ ensures !\result.checkDeadlock
export function spotDeadlockWithoutValue(): ConfigReading {
  return readConfigTokens(["CHECK_DEADLOCK", "FALSE", "CHECK_DEADLOCK", "INIT", "Init"]);
}

// pdd_spot: a keyword ends a list: INVARIANT PROPERTY Live reads a property and no invariant.
//@ ensures \result.invariants.length === 0 && \result.properties.length > 0
export function spotKeywordEndsList(): ConfigReading {
  return readConfigTokens(["INVARIANT", "PROPERTY", "Live"]);
}

// pdd_spot: a keyword is never symmetry's value: SYMMETRY PROPERTY Live declares no symmetry.
//@ ensures !\result.hasSymmetry && \result.properties.length > 0
export function spotKeywordIsNoValue(): ConfigReading {
  return readConfigTokens(["SYMMETRY", "PROPERTY", "Live"]);
}

// pdd_spot: a line feed right where the scan starts ends the line there, not at a later one.
//@ ensures \result === true
export function spotLineEndsAtOnce(): boolean {
  return lineEnd("\n\n", 0) === 0;
}

// pdd_spot: TypeOK and _x1 are operators' names; 1st, Perms! and the empty text are not; N! is a constant's name and !N is not.
//@ ensures \result === true
export function spotNames(): boolean {
  return isOperatorName("TypeOK") && isOperatorName("_x1") && !isOperatorName("1st") && !isOperatorName("Perms!") && !isOperatorName("")
    && isConstantName("N!") && !isConstantName("!N");
}

// pdd_spot: an expression, x > 0, is not an operator's name.
//@ ensures \result === false
export function spotExpressionIsNoName(): boolean {
  return isOperatorName("x > 0");
}
