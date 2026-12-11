/**
 * The rules the Verus trust account compares a crate's two expansions by, and reads masked Rust by: which of the
 * verifier's items the build compiles too, which of the build's items the verifier lacks, which `use` glob-imports or
 * renames a module only the build compiles, the paths a `use` tree names, and where each item of masked code starts.
 * They are apart from the I/O around them so that they are proved with LemmaScript. The proofs read strings as Unicode
 * characters and Node reads them as UTF-16 code units. The rules compare a string only with ASCII text, at ASCII
 * characters, or with JavaScript's whitespace, all of which is one code unit, and they compare keys only whole. So on a
 * well-formed string the two readings give the same booleans, counts and returned text. An index counts characters in
 * the proofs and code units in Node, so after an astral character it differs: `itemHeads("\u{1F600};fn f")` is
 * `[2]` in Lean and `[3]` in Node, at the same `fn`. The tests check lone surrogates in Node.
 */

// The character classes are attribute-rules.ts's, written again here: lsc reads an imported function as an opaque
// one, whose answers no proof here could compute. The domain test checks that each copy answers as attribute-rules.ts's
// does on every UTF-16 code unit.

/** Whether `c` is an ASCII letter, digit or `_`, a character of an identifier's ASCII spelling. */
//@ pure
export function isNameChar(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isNameChar(c)
  return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_";
}

/** Whether `c` is an ASCII letter or `_`, a character an identifier's ASCII spelling may start with. */
//@ pure
export function isNameStart(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isNameStart(c)
  return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";
}

/** Whether `c` is a character JavaScript's `\s` matches. */
//@ pure
export function isSpaceUnit(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isSpaceUnit(c)
  return c === " " || c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r" || c === "\u00a0" || c === "\u1680" ||
    (c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/** How many of the first `n` of `keys` are `key`. */
//@ pure
export function countIn(keys: string[], key: string, n: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === countIn(keys, key, n)
  //@ type n nat
  //@ requires n <= keys.length
  //@ decreases n
  if (n === 0) return 0;
  return countIn(keys, key, n - 1) + (keys[n - 1] === key ? 1 : 0);
}

/**
 * Which of the verifier's items (`verifier`, their keys in order) the build compiles too: each is matched by one of the
 * build's items with its key (`plain`) while one is left, in order.
 */
export function matchedInOrder(plain: string[], verifier: string[]): boolean[] {
  //@ type k nat
  //@ type i nat
  // A verifier item counts as the build's only while the build has more of its key than the verifier's items before it
  //@ ensures \result.length === verifier.length
  //@ ensures forall(i: nat, i < verifier.length ==> (\result[i] <==> countIn(verifier, verifier[i], i) < countIn(plain, verifier[i], plain.length)))
  const left = new Map<string, number>();
  let k = 0;
  while (k < plain.length) {
    //@ invariant k <= plain.length
    //@ invariant forall(key: string, (left.has(key) ? left.get(key) : 0) === countIn(plain, key, k))
    //@ decreases plain.length - k
    const plainKey = plain[k]!;
    left.set(plainKey, (left.get(plainKey) ?? 0) + 1);
    k = k + 1;
  }
  const matched: boolean[] = [];
  let i = 0;
  while (i < verifier.length) {
    //@ invariant i <= verifier.length
    //@ invariant matched.length === i
    //@ invariant forall(key: string, (left.has(key) ? left.get(key) : 0) === Math.max(0, countIn(plain, key, plain.length) - countIn(verifier, key, i)))
    //@ invariant forall(j: nat, j < i ==> (matched[j] <==> countIn(verifier, verifier[j], j) < countIn(plain, verifier[j], plain.length)))
    //@ decreases verifier.length - i
    const verifierKey = verifier[i]!;
    const count = left.get(verifierKey) ?? 0;
    if (count > 0) {
      left.set(verifierKey, count - 1);
      matched.push(true);
    } else matched.push(false);
    i = i + 1;
  }
  return matched;
}

/**
 * How many times each of the build's items (`plain`, their keys in order) is compiled out under the verifier: at the
 * first item of each key, how many more items of that key the build has than the verifier (`verifier`), and at every
 * other item none.
 */
export function compiledOutCounts(plain: string[], verifier: string[]): number[] {
  //@ type k nat
  //@ type i nat
  // Each key the build compiles is reported compiled out as many times as the build has more items of it than the verifier
  //@ ensures \result.length === plain.length
  //@ ensures forall(i: nat, i < plain.length ==> \result[i] === (countIn(plain, plain[i], i) === 0 ? Math.max(0, countIn(plain, plain[i], plain.length) - countIn(verifier, plain[i], verifier.length)) : 0))
  const left = new Map<string, number>();
  let k = 0;
  while (k < plain.length) {
    //@ invariant k <= plain.length
    //@ invariant forall(key: string, (left.has(key) ? left.get(key) : 0) === countIn(plain, key, k))
    //@ decreases plain.length - k
    const plainKey = plain[k]!;
    left.set(plainKey, (left.get(plainKey) ?? 0) + 1);
    k = k + 1;
  }
  let i = 0;
  while (i < verifier.length) {
    //@ invariant i <= verifier.length
    //@ invariant forall(key: string, (left.has(key) ? left.get(key) : 0) === Math.max(0, countIn(plain, key, plain.length) - countIn(verifier, key, i)))
    //@ decreases verifier.length - i
    const verifierKey = verifier[i]!;
    const count = left.get(verifierKey) ?? 0;
    if (count > 0) left.set(verifierKey, count - 1);
    i = i + 1;
  }
  const counts: number[] = [];
  const reported = new Set<string>();
  k = 0;
  while (k < plain.length) {
    //@ invariant k <= plain.length
    //@ invariant counts.length === k
    //@ invariant forall(key: string, reported.has(key) <==> countIn(plain, key, k) > 0)
    //@ invariant forall(key: string, (left.has(key) ? left.get(key) : 0) === Math.max(0, countIn(plain, key, plain.length) - countIn(verifier, key, verifier.length)))
    //@ invariant forall(j: nat, j < k ==> counts[j] === (countIn(plain, plain[j], j) === 0 ? Math.max(0, countIn(plain, plain[j], plain.length) - countIn(verifier, plain[j], verifier.length)) : 0))
    //@ decreases plain.length - k
    const key = plain[k]!;
    if (reported.has(key)) counts.push(0);
    else {
      reported.add(key);
      counts.push(left.get(key) ?? 0);
    }
    k = k + 1;
  }
  return counts;
}

/** Where the run of identifier characters (`A`–`Z`, `a`–`z`, `0`–`9`, `_`) that starts at `i` of `text` ends. */
//@ pure
export function wordRunEnd(text: string, i: number): number {
  //@ type \result nat
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === wordRunEnd(text, i)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length || !isNameChar(text.slice(i, i + 1))) return i;
  return wordRunEnd(text, i + 1);
}

/** Where the run of identifier characters that starts at `i` of `text` ends, as wordRunEnd reads it, in a loop. */
export function wordRunEndOf(text: string, i: number): number {
  //@ type \result nat
  //@ type i nat
  //@ type at nat
  //@ type answer nat
  // Note: the reading that runs.
  //@ ensures \result === wordRunEnd(text, i)
  let at = i;
  let done = false;
  let answer = i;
  while (at < text.length && !done) {
    //@ invariant !done ==> wordRunEnd(text, at) === wordRunEnd(text, i)
    //@ invariant done ==> answer === wordRunEnd(text, i)
    //@ decreases text.length - at
    if (isNameChar(text.slice(at, at + 1))) at = at + 1;
    else {
      answer = at;
      done = true;
      at = text.length;
    }
  }
  if (!done) answer = at;
  return answer;
}

/**
 * Whether the module `name` is glob-imported (`name::*`) or renamed (`name as x`, where `x` isn't a path) at `j` of
 * `use`, a `use` item's text, as `(?<![A-Za-z0-9_])name::\*|(?<![A-Za-z0-9_])name as (?![A-Za-z0-9_]*::)` finds it.
 */
//@ pure
export function globOrRenameAt(use: string, j: number, name: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === globOrRenameAt(use, j, name)
  //@ type j nat
  const nameEnd = j + name.length;
  const after = wordRunEnd(use, nameEnd + 4);
  const named = use.slice(j, nameEnd) === name && !(j > 0 && isNameChar(use.slice(j - 1, j)));
  return named && (use.slice(nameEnd, nameEnd + 3) === "::*" || (use.slice(nameEnd, nameEnd + 4) === " as " && use.slice(after, after + 2) !== "::"));
}

/** Whether `use`, a `use` item's text, glob-imports or renames `name` anywhere, as globOrRenameAt reads it. */
export function globsOrRenames(use: string, name: string): boolean {
  //@ type j nat
  // A use globs or renames a name exactly when, after no word character, the name is followed by ::* or by ' as ' and no path
  //@ ensures \result <==> exists(j: nat, j < use.length && globOrRenameAt(use, j, name))
  let found = false;
  let j = 0;
  while (j < use.length && !found) {
    //@ invariant j <= use.length
    //@ invariant found <==> exists(k: nat, k < j && globOrRenameAt(use, k, name))
    //@ decreases use.length - j
    const nameEnd = j + name.length;
    if (use.slice(j, nameEnd) === name && !(j > 0 && isNameChar(use.slice(j - 1, j)))) {
      if (use.slice(nameEnd, nameEnd + 3) === "::*") found = true;
      else if (use.slice(nameEnd, nameEnd + 4) === " as ") {
        // The identifier after `as` is read only where the name and ` as ` stand, so each is read once.
        const after = wordRunEndOf(use, nameEnd + 4);
        if (use.slice(after, after + 2) !== "::") found = true;
      }
    }
    j = j + 1;
  }
  return found;
}

/** `text` without one `::` at its end. */
//@ pure
export function withoutTrailingColons(text: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === withoutTrailingColons(text)
  if (text.length >= 2 && text.slice(text.length - 2, text.length) === "::") return text.slice(0, text.length - 2);
  return text;
}

/**
 * How many paths the use tree `tree` names from `i` on, `depth` braces deep, with `segment` the name read so far: one
 * for each name that ends at a `,`, at a `}` or at the tree's end, where a `}` with no brace open ends the tree.
 */
//@ pure
export function leavesFrom(tree: string, i: number, depth: number, segment: string): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === leavesFrom(tree, i, depth, segment)
  //@ type i nat
  //@ type depth nat
  //@ type \result nat
  //@ decreases tree.length - i
  const named = segment === "" ? 0 : 1;
  if (i >= tree.length) return named;
  const c = tree.slice(i, i + 1);
  if (c === "{") return leavesFrom(tree, i + 1, depth + 1, "");
  if (c === ",") return named + leavesFrom(tree, i + 1, depth, "");
  if (c === "}") return depth === 0 ? named : named + leavesFrom(tree, i + 1, depth - 1, "");
  return leavesFrom(tree, i + 1, depth, segment + c);
}

/**
 * The paths the use tree `tree` names from `i` on, as useTreePaths reads it: `prefixes` holds the path each open brace
 * starts its names with, the last one innermost, and `segment` the name read so far.
 */
//@ pure
export function pathsFrom(tree: string, i: number, prefixes: string[], segment: string): string[] {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === pathsFrom(tree, i, prefixes, segment)
  //@ type i nat
  //@ requires prefixes.length >= 1
  //@ decreases tree.length - i
  const top = prefixes[prefixes.length - 1]!;
  if (i >= tree.length) return segment === "" ? [] : [top + segment];
  const c = tree.slice(i, i + 1);
  if (c === "{") {
    const base = withoutTrailingColons(top + segment);
    return pathsFrom(tree, i + 1, prefixes.concat([base === "" ? "" : base + "::"]), "");
  }
  if (c === "," || c === "}") {
    const named = segment === "" ? [] : [segment === "self" ? withoutTrailingColons(top) : top + segment];
    if (c === ",") return named.concat(pathsFrom(tree, i + 1, prefixes, ""));
    if (prefixes.length === 1) return named;
    return named.concat(pathsFrom(tree, i + 1, prefixes.slice(0, prefixes.length - 1), ""));
  }
  return pathsFrom(tree, i + 1, prefixes, segment + c);
}

/** Whether `text` holds a brace or a comma, so that it is more than one path. */
//@ pure
export function holdsBraceOrComma(text: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === holdsBraceOrComma(text)
  return text.indexOf("{") >= 0 || text.indexOf("}") >= 0 || text.indexOf(",") >= 0;
}

/**
 * The paths a use tree, its spaces removed, names: `a::{b,c::d}` is `a::b` and `a::c::d`, and `a::{self,b}` is `a` and
 * `a::b`. A `}` with no brace open ends the tree.
 */
export function useTreePaths(tree: string): string[] {
  //@ type i nat
  // A use tree yields one path for each name it ends at a comma, a closing brace or its end
  //@ ensures \result.length === leavesFrom(tree, 0, 0, "")
  // Note: each path is one path, never a tree.
  //@ ensures forall(p: nat, p < \result.length ==> !holdsBraceOrComma(\result[p]))
  // Note: the reading that runs.
  //@ ensures \result === pathsFrom(tree, 0, [""], "")
  const paths: string[] = [];
  const prefixes: string[] = [""];
  let segment = "";
  let stopped = false;
  let i = 0;
  while (i < tree.length && !stopped) {
    //@ invariant prefixes.length >= 1
    //@ invariant !stopped ==> paths.concat(pathsFrom(tree, i, prefixes, segment)) === pathsFrom(tree, 0, [""], "")
    //@ invariant stopped ==> paths === pathsFrom(tree, 0, [""], "")
    //@ decreases tree.length - i
    const c = tree.slice(i, i + 1);
    const top = prefixes[prefixes.length - 1]!;
    if (c === "{") {
      const base = withoutTrailingColons(top + segment);
      prefixes.push(base === "" ? "" : base + "::");
      segment = "";
    } else if (c === "," || c === "}") {
      if (segment !== "") paths.push(segment === "self" ? withoutTrailingColons(top) : top + segment);
      segment = "";
      if (c === "}") {
        if (prefixes.length === 1) stopped = true;
        else prefixes.pop();
      }
    } else segment = segment + c;
    i = i + 1;
  }
  if (!stopped && segment !== "" && prefixes.length > 0) paths.push(prefixes[prefixes.length - 1]! + segment);
  return paths;
}

/** The last character of `code` before `at` that isn't a space, or "" when there is none. */
//@ pure
export function lastNonSpaceBefore(code: string, at: number): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === lastNonSpaceBefore(code, at)
  //@ type at nat
  //@ decreases at
  if (at === 0) return "";
  const c = code.slice(at - 1, at);
  if (isSpaceUnit(c)) return lastNonSpaceBefore(code, at - 1);
  return c;
}

/** Whether `at` of masked Rust `code` is an item's place: the code's start, or after a `;`, a brace or an attribute's `]`. */
//@ pure
export function itemPlace(code: string, at: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === itemPlace(code, at)
  //@ type at nat
  const last = lastNonSpaceBefore(code, at);
  return last === "" || last === ";" || last === "{" || last === "}" || last === "]";
}

/** Whether `at` of `code` is an item's place, as itemPlace reads it, looking back over the spaces before it in a loop. */
export function itemPlaceOf(code: string, at: number): boolean {
  //@ type at nat
  //@ type back nat
  // Note: the reading that runs.
  //@ ensures \result === itemPlace(code, at)
  let back = at;
  let last = "";
  while (back > 0) {
    //@ invariant last === "" ==> lastNonSpaceBefore(code, back) === lastNonSpaceBefore(code, at)
    //@ invariant last !== "" ==> last === lastNonSpaceBefore(code, at)
    //@ invariant last !== "" ==> back === 0
    //@ decreases back
    const c = code.slice(back - 1, back);
    if (isSpaceUnit(c)) back = back - 1;
    else {
      last = c;
      back = 0;
    }
  }
  return last === "" || last === ";" || last === "{" || last === "}" || last === "]";
}

/** Whether `word` is the keyword of an item: `fn`, `struct`, `enum`, `union`, `trait`, `impl`, `mod`, `static`, `type` or `const`. */
//@ pure
export function isItemKeyword(word: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isItemKeyword(word)
  return word === "fn" || word === "struct" || word === "enum" || word === "union" || word === "trait" || word === "impl" ||
    word === "mod" || word === "static" || word === "type" || word === "const";
}

/** Whether `word` may qualify an item before its keyword: `const`, `async`, `unsafe`, `default`, `extern` or `auto`. */
//@ pure
export function isItemQualifier(word: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isItemQualifier(word)
  return word === "const" || word === "async" || word === "unsafe" || word === "default" || word === "extern" || word === "auto";
}

/** Where the spaces at `at` of `code` end: the first index from `at` that isn't a space, or the code's end. */
//@ pure
export function spacesFrom(code: string, at: number): number {
  //@ type \result nat
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === spacesFrom(code, at)
  //@ type at nat
  //@ decreases code.length - at
  if (at < code.length && isSpaceUnit(code.slice(at, at + 1))) return spacesFrom(code, at + 1);
  return at;
}

/** Where the spaces at `at` of `code` end, as spacesFrom reads it, in a loop. */
export function spacesEnd(code: string, at: number): number {
  //@ type \result nat
  //@ type at nat
  //@ type stop nat
  //@ type answer nat
  // Note: the reading that runs.
  //@ ensures \result === spacesFrom(code, at)
  let stop = at;
  let done = false;
  let answer = at;
  while (stop < code.length && !done) {
    //@ invariant !done ==> spacesFrom(code, stop) === spacesFrom(code, at)
    //@ invariant done ==> answer === spacesFrom(code, at)
    //@ decreases code.length - stop
    if (isSpaceUnit(code.slice(stop, stop + 1))) stop = stop + 1;
    else {
      answer = stop;
      done = true;
      stop = code.length;
    }
  }
  if (!done) answer = stop;
  return answer;
}

/** Where the first `)` of `code` from `at` is, or the code's end when there is none. */
//@ pure
export function closeParenAt(code: string, at: number): number {
  //@ type \result nat
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === closeParenAt(code, at)
  //@ type at nat
  //@ decreases code.length - at
  if (at >= code.length) return code.length;
  if (code.slice(at, at + 1) === ")") return at;
  return closeParenAt(code, at + 1);
}

/** Where the first `)` of `code` from `at` is, or the code's end when there is none, as closeParenAt reads it, in a loop. */
export function closeParenFrom(code: string, at: number): number {
  //@ type \result nat
  //@ type at nat
  //@ type stop nat
  // Note: the reading that runs.
  //@ ensures \result === closeParenAt(code, at)
  let stop = at;
  while (stop < code.length && code.slice(stop, stop + 1) !== ")") {
    //@ invariant at <= stop
    //@ invariant closeParenAt(code, stop) === closeParenAt(code, at)
    //@ decreases code.length - stop
    stop = stop + 1;
  }
  return stop < code.length ? stop : code.length;
}

/**
 * Where the qualifiers of an item's head that continue at `read` of `code` end: past each qualifier and the spaces after
 * it, but a `const` that no qualifier or item keyword follows is the item's keyword.
 */
//@ pure
export function qualifiedFrom(code: string, read: number): number {
  //@ type \result nat
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === qualifiedFrom(code, read)
  //@ type read nat
  //@ decreases code.length - read
  const current = code.slice(read, wordRunEnd(code, read));
  if (read >= code.length) return read;
  if (!isItemQualifier(current)) return read;
  const after = spacesFrom(code, wordRunEnd(code, read));
  if (after <= read) return read;
  const following = code.slice(after, wordRunEnd(code, after));
  if (current === "const" && !isItemQualifier(following) && !isItemKeyword(following)) return read;
  return qualifiedFrom(code, after);
}

/** Where the qualifiers of an item's head that continue at `read` end, as qualifiedFrom reads it, in a loop. */
export function qualifiedEnd(code: string, read: number): number {
  //@ type \result nat
  //@ type read nat
  //@ type at nat
  //@ type answer nat
  // Note: the reading that runs.
  //@ ensures \result === qualifiedFrom(code, read)
  let at = read;
  let done = false;
  let answer = read;
  while (at < code.length && !done) {
    //@ invariant !done ==> qualifiedFrom(code, at) === qualifiedFrom(code, read)
    //@ invariant done ==> answer === qualifiedFrom(code, read)
    //@ decreases code.length - at
    const current = code.slice(at, wordRunEndOf(code, at));
    const after = spacesEnd(code, wordRunEndOf(code, at));
    const following = code.slice(after, wordRunEndOf(code, after));
    if (!isItemQualifier(current) || after <= at || (current === "const" && !isItemQualifier(following) && !isItemKeyword(following))) {
      answer = at;
      done = true;
      at = code.length;
    } else at = after;
  }
  if (!done) answer = at;
  return answer;
}

/** Where the read of an item's head that starts at `start` of `code` stops: past `pub` or `pub(…)`, and the qualifiers. */
//@ pure
export function headRead(code: string, start: number): number {
  //@ type \result nat
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === headRead(code, start)
  //@ type start nat
  if (code.slice(start, wordRunEnd(code, start)) !== "pub") return qualifiedFrom(code, start);
  const read = spacesFrom(code, start + 3);
  if (code.slice(read, read + 1) !== "(") return qualifiedFrom(code, read);
  const close = closeParenAt(code, read);
  return qualifiedFrom(code, close >= code.length ? code.length : spacesFrom(code, close + 1));
}

/** Where the read of an item's head that starts at `start` stops, as headRead reads it, with loops. */
export function headReadOf(code: string, start: number): number {
  //@ type \result nat
  //@ type start nat
  // Note: the reading that runs.
  //@ ensures \result === headRead(code, start)
  if (code.slice(start, wordRunEndOf(code, start)) !== "pub") return qualifiedEnd(code, start);
  const read = spacesEnd(code, start + 3);
  if (code.slice(read, read + 1) !== "(") return qualifiedEnd(code, read);
  const close = closeParenFrom(code, read);
  return qualifiedEnd(code, close >= code.length ? code.length : spacesEnd(code, close + 1));
}

/** Where a macro's path that continues at `after` of `code` ends: past each `::` and the identifier after it. */
//@ pure
export function macroPathEnd(code: string, after: number): number {
  //@ type \result nat
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === macroPathEnd(code, after)
  //@ type after nat
  //@ decreases code.length - after
  if (after >= code.length) return after;
  if (code.slice(after, after + 2) !== "::" || !isNameStart(code.slice(after + 2, after + 3))) return after;
  const next = wordRunEnd(code, after + 2);
  if (next <= after) return after;
  return macroPathEnd(code, next);
}

/** Where a macro's path that continues at `after` ends, as macroPathEnd reads it, in a loop. */
export function macroPathEndOf(code: string, after: number): number {
  //@ type \result nat
  //@ type after nat
  //@ type at nat
  //@ type answer nat
  // Note: the reading that runs.
  //@ ensures \result === macroPathEnd(code, after)
  let at = after;
  let done = false;
  let answer = after;
  while (at < code.length && !done) {
    //@ invariant !done ==> macroPathEnd(code, at) === macroPathEnd(code, after)
    //@ invariant done ==> answer === macroPathEnd(code, after)
    //@ decreases code.length - at
    const pathed = code.slice(at, at + 2) === "::" && isNameStart(code.slice(at + 2, at + 3));
    const next = wordRunEndOf(code, at + 2);
    if (!pathed || next <= at) {
      answer = at;
      done = true;
      at = code.length;
    } else at = next;
  }
  if (!done) answer = at;
  return answer;
}

/**
 * Whether an item's head starts at `start` of masked Rust `code`: once past its visibility and qualifiers, an item's
 * keyword, or, when there are none, a macro call's path and `!` (but `verus!`'s).
 */
//@ pure
export function headAt(code: string, start: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === headAt(code, start)
  //@ type start nat
  const token = code.slice(start, wordRunEnd(code, start));
  const read = headRead(code, start);
  const current = code.slice(read, wordRunEnd(code, read));
  if (isItemKeyword(current)) return true;
  if (current !== token || current === "" || current === "verus") return false;
  const bang = spacesFrom(code, macroPathEnd(code, read + current.length));
  return code.slice(bang, bang + 1) === "!";
}

/** Whether an item's head starts at `start`, as headAt reads it, with loops, given where its read stops (`read`). */
export function headAtOf(code: string, start: number, read: number): boolean {
  //@ type start nat
  //@ type read nat
  //@ requires read === headRead(code, start)
  // Note: the reading that runs.
  //@ ensures \result === headAt(code, start)
  const token = code.slice(start, wordRunEndOf(code, start));
  const current = code.slice(read, wordRunEndOf(code, read));
  if (isItemKeyword(current)) return true;
  if (current !== token || current === "" || current === "verus") return false;
  const bang = spacesEnd(code, macroPathEndOf(code, read + current.length));
  return code.slice(bang, bang + 1) === "!";
}

/** The later of two offsets. */
//@ pure
export function later(a: number, b: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === later(a, b)
  //@ type a nat
  //@ type b nat
  //@ type \result nat
  return a > b ? a : b;
}

/** An offset into a string. */
//@ type nat
export type Offset = number;

/** The heads of masked Rust `code` from `at` on, as itemHeads reads them: see itemHeads. */
//@ pure
export function headsFrom(code: string, at: number): Offset[] {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === headsFrom(code, at)
  //@ type at nat
  //@ decreases code.length - at
  if (at >= code.length) return [];
  const c = code.slice(at, at + 1);
  if (isSpaceUnit(c) || !isNameStart(c)) return headsFrom(code, at + 1);
  const tokenEnd = wordRunEnd(code, at);
  if (tokenEnd <= at) return headsFrom(code, at + 1);
  if (!itemPlace(code, at)) return headsFrom(code, tokenEnd);
  const next = later(wordRunEnd(code, headRead(code, at)), wordRunEnd(code, at));
  if (next <= at) return headsFrom(code, at + 1);
  if (headAt(code, at)) return [at].concat(headsFrom(code, next));
  return headsFrom(code, next);
}

/**
 * Where each item of masked Rust `code` starts that sits at an item's place (the start, or after a `;`, a brace or an
 * attribute's `]`): a `fn`, `struct`, `enum`, `union`, `trait`, `impl`, `mod`, `static`, `type` or `const`, after its
 * visibility and qualifiers, and a macro call (but `verus!`'s), read in one pass token by token, so the time it takes
 * grows with the code's length alone. Literals and comments are spaces in masked code, so `extern "C"` reads as
 * `extern`.
 */
export function itemHeads(code: string): Offset[] {
  //@ type at nat
  // Every head it reports starts an identifier at an item's place, each after the one before it
  //@ ensures forall(p: nat, p < \result.length ==> \result[p] < code.length && isNameStart(code.slice(\result[p], \result[p] + 1)) && itemPlace(code, \result[p]))
  //@ ensures forall(p: nat, p + 1 < \result.length ==> \result[p] < \result[p + 1])
  // Note: the reading that runs.
  //@ ensures \result === headsFrom(code, 0)
  const heads: Offset[] = [];
  let at = 0;
  while (at < code.length) {
    //@ invariant heads.concat(headsFrom(code, at)) === headsFrom(code, 0)
    //@ decreases code.length - at
    const c = code.slice(at, at + 1);
    if (isSpaceUnit(c) || !isNameStart(c)) at = at + 1;
    else {
      const tokenEnd = wordRunEndOf(code, at);
      if (tokenEnd <= at) at = at + 1;
      else if (!itemPlaceOf(code, at)) at = tokenEnd;
      else {
        const read = headReadOf(code, at);
        const next = later(wordRunEndOf(code, read), tokenEnd);
        if (next <= at) at = at + 1;
        else {
          if (headAtOf(code, at, read)) heads.push(at);
          at = next;
        }
      }
    }
  }
  return heads;
}

// pdd_spot: the verifier's second item of a key the build has once isn't the build's, nor is a key the build lacks.
//@ ensures \result.length === 5
//@ ensures \result[0]
//@ ensures !\result[1]
//@ ensures \result[2]
//@ ensures !\result[3]
//@ ensures \result[4]
export function spotMatchedInOrder(): boolean[] {
  return matchedInOrder(["a", "b", "d"], ["a", "a", "b", "c", "d"]);
}

// pdd_spot: a key the build has twice and the verifier once is compiled out once, at its first item, and keys only the build has as often as it has them.
//@ ensures \result.length === 5
//@ ensures \result[0] === 1
//@ ensures \result[1] === 0
//@ ensures \result[2] === 2
//@ ensures \result[3] === 0
//@ ensures \result[4] === 1
export function spotCompiledOutCounts(): number[] {
  return compiledOutCounts(["a", "a", "b", "b", "c"], ["a"]);
}

// pdd_spot: a key the verifier has more of than the build is compiled out no times.
//@ ensures \result.length === 2
//@ ensures \result[0] === 0
//@ ensures \result[1] === 1
export function spotVerifierSurplusZero(): number[] {
  return compiledOutCounts(["a", "b"], ["a", "a"]);
}

// pdd_spot: a use that glob-imports a build-only module is refused.
//@ ensures \result === true
export function spotGlobImported(): boolean {
  return globsOrRenames("use crate::routes::*;", "routes");
}

// pdd_spot: a use that renames a build-only module is refused.
//@ ensures \result === true
export function spotRenamed(): boolean {
  return globsOrRenames("use crate::routes as r;", "routes");
}

// pdd_spot: a module whose name only ends with the build-only module's is no glob of it.
//@ ensures \result === false
export function spotLongerNameKept(): boolean {
  return globsOrRenames("use crate::myroutes::*;", "routes");
}

// pdd_spot: `as` followed by a path isn't a rename the account reads.
//@ ensures \result === false
export function spotRenamedPathKept(): boolean {
  return globsOrRenames("use crate::routes as r::x;", "routes");
}

// pdd_spot: a nested use tree names each path in full, `self` as the path it is in.
//@ ensures \result.length === 3
//@ ensures \result[0] === "a::b"
//@ ensures \result[1] === "a::c::d"
//@ ensures \result[2] === "a::c"
export function spotUseTreePaths(): string[] {
  return useTreePaths("a::{b,c::{d,self}}");
}

// pdd_spot: a `}` with no brace open ends the use tree.
//@ ensures \result.length === 1
//@ ensures \result[0] === "a"
export function spotUseTreeEnds(): string[] {
  return useTreePaths("a}b");
}

// pdd_spot: an item's head is found past its visibility and qualifiers, and verus!'s call is no item.
//@ ensures \result.length === 2
//@ ensures \result[0] === 0
//@ ensures \result[1] === 27
export function spotItemHeads(): Offset[] {
  return itemHeads("pub(crate) unsafe fn f(){} x!(); verus!{}");
}

// pdd_spot: a macro called by a qualified path is an item's head.
//@ ensures \result.length === 1
//@ ensures \result[0] === 2
export function spotQualifiedMacroHead(): Offset[] {
  return itemHeads("; a::b!{}");
}

// pdd_spot: a const no qualifier or keyword follows is the item's own keyword.
//@ ensures \result.length === 1
//@ ensures \result[0] === 2
export function spotConstItem(): Offset[] {
  return itemHeads("; const X: u8 = 1;");
}

// pdd_spot: a keyword after a word is at no item's place.
//@ ensures \result.length === 0
export function spotNotAtPlace(): Offset[] {
  return itemHeads("x fn f");
}
