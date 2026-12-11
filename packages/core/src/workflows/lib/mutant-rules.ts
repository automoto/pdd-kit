// The decisions behind a mutation run that read no file and draw no random number: applying one mutant to a file's
// text, the order a seed's keys put a run's mutants in, and the sample a --max takes from that order. mutants.ts finds
// the mutants and draws the keys; this file only decides, so LemmaScript proves it (mutant-rules.proof.lean).

/**
 * `text` with the span from `start` to `end` replaced by `replacement`. In Node, `start`, `end` and lengths count UTF-16
 * code units, and the proof counts Lean characters; a span that splits a surrogate pair keeps the units, not the character.
 */
export function applied(text: string, start: number, end: number, replacement: string): string {
  //@ requires 0 <= start && start <= end && end <= text.length
  // Applying a mutant replaces exactly its span with its text and leaves every other character of the file as it was
  //@ ensures \result.length === text.length - (end - start) + replacement.length
  //@ ensures \result.slice(0, start) === text.slice(0, start)
  //@ ensures \result.slice(start, start + replacement.length) === replacement
  //@ ensures \result.slice(start + replacement.length, \result.length) === text.slice(end, text.length)
  return text.slice(0, start) + replacement + text.slice(end, text.length);
}

/**
 * For each operator, in the order the operators first appear, the index of its mutant with the smallest key, the first
 * such mutant when several share that key.
 */
export function operatorFirsts(operators: string[], keys: number[]): number[] {
  //@ requires operators.length === keys.length
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < operators.length)
  //@ ensures forall(i: nat, i < operators.length ==> exists(k: nat, k < \result.length && operators[\result[k]] === operators[i]))
  //@ ensures forall(k: nat, forall(m: nat, k < \result.length && m < \result.length && operators[\result[k]] === operators[\result[m]] ==> k === m))
  //@ ensures forall(k: nat, forall(j: nat, k < \result.length && j < operators.length && operators[j] === operators[\result[k]] ==> keys[\result[k]] < keys[j] || (keys[\result[k]] === keys[j] && \result[k] <= j)))
  //@ ensures forall(k: nat, forall(m: nat, k < m && m < \result.length ==> exists(i: nat, i < operators.length && operators[i] === operators[\result[k]] && forall(j: nat, j <= i ==> operators[j] !== operators[\result[m]]))))
  //@ type i nat
  //@ type k nat
  //@ type best nat
  //@ type j nat
  const firsts: number[] = [];
  for (let i = 0; i < operators.length; i++) {
    //@ invariant i <= operators.length
    //@ invariant forall(k: nat, k < firsts.length ==> 0 <= firsts[k] && firsts[k] < operators.length)
    //@ invariant forall(k: nat, k < firsts.length ==> exists(p: nat, p < i && operators[p] === operators[firsts[k]]))
    //@ invariant forall(p: nat, p < i ==> exists(k: nat, k < firsts.length && operators[firsts[k]] === operators[p]))
    //@ invariant forall(k: nat, forall(m: nat, k < firsts.length && m < firsts.length && operators[firsts[k]] === operators[firsts[m]] ==> k === m))
    //@ invariant forall(k: nat, forall(j: nat, k < firsts.length && j < operators.length && operators[j] === operators[firsts[k]] ==> keys[firsts[k]] < keys[j] || (keys[firsts[k]] === keys[j] && firsts[k] <= j)))
    //@ invariant forall(k: nat, forall(m: nat, k < m && m < firsts.length ==> exists(p: nat, p < operators.length && operators[p] === operators[firsts[k]] && forall(j: nat, j <= p ==> operators[j] !== operators[firsts[m]]))))
    //@ decreases operators.length - i
    // Note: an operator has appeared before i exactly when one of firsts has it, so the search reads firsts, not every index.
    let seen = false;
    for (let k = 0; k < firsts.length; k++) {
      //@ invariant k <= firsts.length
      //@ invariant seen ==> exists(m: nat, m < k && operators[firsts[m]] === operators[i])
      //@ invariant !seen ==> forall(m: nat, m < k ==> operators[firsts[m]] !== operators[i])
      //@ invariant i < operators.length
      //@ invariant forall(m: nat, m < firsts.length ==> 0 <= firsts[m] && firsts[m] < operators.length)
      //@ decreases firsts.length - k
      const first = Math.trunc(firsts[k]!);
      if (first >= 0 && first < operators.length && operators[first] === operators[i]) seen = true;
    }
    if (!seen) {
      let best = i;
      for (let j = i + 1; j < operators.length; j++) {
        //@ invariant i < j && j <= operators.length
        //@ invariant i <= best && best < j
        //@ invariant operators[best] === operators[i]
        //@ invariant forall(q: nat, i <= q && q < j && operators[q] === operators[i] ==> keys[best] < keys[q] || (keys[best] === keys[q] && best <= q))
        //@ decreases operators.length - j
        if (operators[j] === operators[i] && best < j && keys[j]! < keys[best]!) best = j;
      }
      firsts.push(best);
    }
  }
  return firsts;
}

/**
 * Whether `byKey` lists every index below `keys.length` exactly once, by key and, among equal keys, by index: the order a
 * sort of the indices by key gives.
 */
export function sortedByKey(byKey: number[], keys: number[]): boolean {
  //@ ensures \result ==> byKey.length === keys.length
  //@ ensures \result ==> forall(k: nat, k < byKey.length ==> 0 <= byKey[k] && byKey[k] < keys.length)
  //@ ensures \result ==> forall(i: nat, i < keys.length ==> i in byKey)
  //@ ensures \result ==> forall(a: nat, forall(b: nat, a < b && b < byKey.length ==> keys[byKey[a]] < keys[byKey[b]] || (keys[byKey[a]] === keys[byKey[b]] && byKey[a] < byKey[b])))
  //@ type k nat
  // As many entries as indices, each an index, each after the one before it: then no index repeats, so each appears.
  let ok = byKey.length === keys.length;
  for (let k = 0; k < byKey.length; k++) {
    //@ invariant k <= byKey.length
    //@ invariant ok ==> byKey.length === keys.length
    //@ invariant ok ==> forall(m: nat, m < k ==> 0 <= byKey[m] && byKey[m] < keys.length)
    //@ invariant ok ==> forall(a: nat, forall(b: nat, a < b && b < k ==> keys[byKey[a]] < keys[byKey[b]] || (keys[byKey[a]] === keys[byKey[b]] && byKey[a] < byKey[b])))
    //@ decreases byKey.length - k
    // Math.trunc keeps each index a number, which can't name an object's own member; an entry it changes isn't an index.
    const at = Math.trunc(byKey[k]!);
    if (at !== byKey[k] || at < 0 || at >= keys.length) {
      ok = false;
    } else if (ok && k > 0) {
      const before = Math.trunc(byKey[k - 1]!);
      if (before < 0 || before >= keys.length) ok = false;
      else if (!(keys[before]! < keys[at]! || (keys[before]! === keys[at]! && before < at))) ok = false;
    }
  }
  return ok;
}

/**
 * The indices below `keys.length` that aren't in `firsts`, sorted by key and, among equal keys, by index, one insertion
 * at a time: what {@link restByKey} gives when the order it is handed isn't sorted.
 */
export function restByInsertion(firsts: number[], keys: number[]): number[] {
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < keys.length && !(\result[k] in firsts))
  //@ ensures forall(i: nat, i < keys.length && !(i in firsts) ==> i in \result)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> keys[\result[a]] < keys[\result[b]] || (keys[\result[a]] === keys[\result[b]] && \result[a] < \result[b])))
  // Note: an importing module's axiom for this contract needs a clause that names the result outside every forall.
  //@ ensures \result.length <= keys.length
  //@ type i nat
  //@ type at nat
  let rest: number[] = [];
  // Note: lsc makes i a Lean Nat, which an array of numbers can't hold, so index carries the same value as an integer.
  let index = 0;
  for (let i = 0; i < keys.length; i++) {
    //@ invariant i <= keys.length
    //@ invariant index === i
    //@ invariant rest.length <= i
    //@ invariant forall(k: nat, k < rest.length ==> 0 <= rest[k] && rest[k] < i && !(rest[k] in firsts))
    //@ invariant forall(p: nat, p < i && !(p in firsts) ==> p in rest)
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < rest.length ==> keys[rest[a]] < keys[rest[b]] || (keys[rest[a]] === keys[rest[b]] && rest[a] < rest[b])))
    //@ decreases keys.length - i
    if (!firsts.includes(i)) {
      let at = 0;
      let more = true;
      while (more && at < rest.length) {
        //@ invariant at <= rest.length
        //@ invariant forall(p: nat, p < at ==> keys[rest[p]] <= keys[i])
        //@ invariant i < keys.length
        //@ invariant forall(p: nat, p < rest.length ==> 0 <= rest[p] && rest[p] < keys.length)
        //@ invariant !more ==> at < rest.length && keys[i] < keys[rest[at]]
        //@ decreases rest.length - at + (more ? 1 : 0)
        const r = Math.trunc(rest[at]!);
        if (0 <= r && r < keys.length && keys[r]! <= keys[i]!) at = at + 1;
        else more = false;
      }
      rest = [...rest.slice(0, at), index, ...rest.slice(at)];
    }
    index = index + 1;
  }
  return rest;
}

/**
 * The indices below `keys.length` that aren't in `firsts`, by key and, among equal keys, by index: the rest of the
 * mutant order after each operator's first. `byKey` is the indices sorted that way; this takes the ones `firsts` doesn't
 * hold from it when {@link sortedByKey} confirms it, and otherwise sorts them itself with {@link restByInsertion}.
 */
export function restByKey(firsts: number[], keys: number[], byKey: number[]): number[] {
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < keys.length && !(\result[k] in firsts))
  //@ ensures forall(i: nat, i < keys.length && !(i in firsts) ==> i in \result)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> keys[\result[a]] < keys[\result[b]] || (keys[\result[a]] === keys[\result[b]] && \result[a] < \result[b])))
  // Note: an importing module's axiom for this contract needs a clause that names the result outside every forall.
  //@ ensures \result.length <= keys.length
  //@ type k nat
  if (!sortedByKey(byKey, keys)) return restByInsertion(firsts, keys);
  const rest: number[] = [];
  for (let k = 0; k < byKey.length; k++) {
    //@ invariant k <= byKey.length
    //@ invariant rest.length <= k
    //@ invariant forall(m: nat, m < rest.length ==> exists(p: nat, p < k && byKey[p] === rest[m]) && !(rest[m] in firsts))
    //@ invariant forall(p: nat, p < k && !(byKey[p] in firsts) ==> byKey[p] in rest)
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < rest.length ==> keys[rest[a]] < keys[rest[b]] || (keys[rest[a]] === keys[rest[b]] && rest[a] < rest[b])))
    //@ invariant forall(m: nat, m < rest.length ==> 0 <= rest[m] && rest[m] < keys.length)
    //@ decreases byKey.length - k
    if (!firsts.includes(byKey[k]!)) rest.push(byKey[k]!);
  }
  return rest;
}

/**
 * The mutant order of a run's mutants, given each one's operator and key, and `byKey`, the indices sorted by key and
 * index: one mutant of each operator, by {@link operatorFirsts}, then the rest by key, by {@link restByKey}.
 */
export function keyOrder(operators: string[], keys: number[], byKey: number[]): number[] {
  //@ requires operators.length === keys.length
  // The mutant order lists every mutant exactly once, and lists a mutant of every operator before any operator's second
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < operators.length)
  //@ ensures forall(i: nat, i < operators.length ==> i in \result)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length && operators[\result[a]] === operators[\result[b]] ==> forall(i: nat, i < operators.length ==> exists(k: nat, k < b && operators[\result[k]] === operators[i]))))
  //@ ensures \result.length === operators.length
  const firsts = operatorFirsts(operators, keys);
  return [...firsts, ...restByKey(firsts, keys, byKey)];
}

/**
 * The indices, in file order, of the mutants a run of at most `max` tries, given `order`, a mutant order of all of them:
 * every index when `max` allows, and otherwise those the first `max` of `order` list. The proof is for a whole-number
 * `max`. In Node, tested and not proved, a fraction takes the whole number below it, a negative `max` or NaN takes none
 * and Infinity takes all, as `order.slice(0, Math.max(0, max))` would.
 */
export function sampledIndices(order: number[], max: number): number[] {
  // A sample of at most max mutants is every mutant when there are no more than max, and otherwise the first max the order lists, in file order
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] < \result[b]))
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < order.length)
  //@ ensures order.length <= max ==> forall(i: nat, i < order.length ==> i in \result)
  //@ ensures order.length > max ==> forall(k: nat, k < \result.length ==> exists(j: nat, j < order.length && j < max && order[j] === \result[k]))
  //@ ensures order.length > max ==> forall(j: nat, j < order.length && j < max && 0 <= order[j] && order[j] < order.length ==> order[j] in \result)
  //@ type j nat
  //@ type i nat
  // The order's first max entries, in a set, so each index's membership is one lookup.
  const inHead = new Set<number>();
  for (let j = 0; j < order.length && j + 1 <= max; j++) {
    //@ invariant j <= order.length
    //@ invariant j === 0 || j <= max
    //@ invariant forall(q: nat, q < j ==> inHead.has(order[q]))
    //@ invariant forall(x: number, inHead.has(x) ==> exists(q: nat, q < j && order[q] === x))
    //@ decreases order.length - j
    inHead.add(order[j]!);
  }
  const picked: number[] = [];
  for (let i = 0; i < order.length; i++) {
    //@ invariant i <= order.length
    //@ invariant forall(k: nat, k < picked.length ==> 0 <= picked[k] && picked[k] < i)
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < picked.length ==> picked[a] < picked[b]))
    //@ invariant order.length <= max ==> forall(p: nat, p < i ==> p in picked)
    //@ invariant order.length > max ==> forall(k: nat, k < picked.length ==> exists(q: nat, q < order.length && q < max && order[q] === picked[k]))
    //@ invariant order.length > max ==> forall(q: nat, q < order.length && q < max && 0 <= order[q] && order[q] < i ==> order[q] in picked)
    //@ decreases order.length - i
    if (order.length <= max || inHead.has(i)) picked.push(i);
  }
  return picked;
}
