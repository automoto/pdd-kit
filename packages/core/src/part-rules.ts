/**
 * The decision scripts/tools/lean/split.mjs makes when it splits a staged folder into the staged folders of an archive in
 * parts: the part each of the folder's files goes in. The script walks the folder and sorts its files' paths in bytewise
 * order, reads the size of each file that splits by size, places each file in its part and writes each part's manifest,
 * all trusted. Parts are numbered from 0 here; the script names part p `<prefix>.part<p + 1>`.
 *
 * pdd-kit-build.json and every file under licenses/ ride in the first part, outside the budget: the script writes a
 * manifest of its own in each part, and places the licenses in the first part after the files that split by size.
 *
 * Value domain: any strings, since the one string rule compares a name with ASCII text, which reads the same in UTF-16
 * and in Lean's characters; sizes and the budget are safe integers, the budget at most 2^52, so the sum of two sizes no
 * larger than the budget is exact.
 */

/** Whether a file of the staged folder, by its path there, rides in the first part outside the budget: the manifest, or a license. */
//@ pure
export function ridesFirst(name: string): boolean {
  // Note: a call is the rule itself, which firstTooLarge and partsOf rely on.
  //@ ensures \result === ridesFirst(name)
  return name === "pdd-kit-build.json" || name.slice(0, 9) === "licenses/";
}

/** The bytes of part `p`: the sizes of the files from the one at `k` on that split by size and that `parts` puts in `p`. */
//@ pure
export function partBytes(names: string[], sizes: number[], parts: number[], p: number, k: number): number {
  //@ type k nat
  // Note: a call is the sum itself, which the spot functions below rely on.
  //@ ensures \result === partBytes(names, sizes, parts, p, k)
  //@ decreases names.length - k
  if (k >= names.length || k >= sizes.length || k >= parts.length) return 0;
  return (!ridesFirst(names[k]!) && parts[k] === p ? sizes[k]! : 0) + partBytes(names, sizes, parts, p, k + 1);
}

/**
 * The part of each file from the one at `i` on, by the split's rule, while the part being filled is `part`, its files
 * that split by size hold `used` bytes, and `held` says whether it holds one: a file that rides first goes in part 0; a
 * file that would take a part holding a file past the budget starts the next part; any other file joins the part.
 */
//@ pure
export function partsFrom(names: string[], sizes: number[], budget: number, i: number, part: number, used: number, held: boolean): number[] {
  //@ type i nat
  //@ decreases names.length - i
  if (i >= names.length || i >= sizes.length) return [];
  if (ridesFirst(names[i]!)) return [0].concat(partsFrom(names, sizes, budget, i + 1, part, used, held));
  if (held && used + sizes[i]! > budget) return [part + 1].concat(partsFrom(names, sizes, budget, i + 1, part + 1, sizes[i]!, true));
  return [part].concat(partsFrom(names, sizes, budget, i + 1, part, used + sizes[i]!, true));
}

/**
 * The part `partsFrom` from the file at `i` gives the file `j` places after it, or 0 past the end: one element of it,
 * read here, where a guard shows the read is in range, so a contract can name it.
 */
//@ pure
export function partFrom(names: string[], sizes: number[], budget: number, i: number, part: number, used: number, held: boolean, j: number): number {
  //@ type i nat
  //@ type j nat
  const parts = partsFrom(names, sizes, budget, i, part, used, held);
  return j < parts.length ? parts[j]! : 0;
}

/**
 * The first of `names`, by its place, that splits by size and is larger than `budget`, by its size in `sizes`; or the
 * number of names, when none is. The split refuses such a file before it places any.
 */
export function firstTooLarge(names: string[], sizes: number[], budget: number): number {
  //@ type i nat
  //@ requires sizes.length === names.length
  // A file that splits by size and is larger than the budget is found, the first of them; a file that rides first never is
  //@ ensures 0 <= \result && \result <= names.length
  //@ ensures forall(j: nat, j < \result ==> ridesFirst(names[j]) || sizes[j] <= budget)
  //@ ensures \result < names.length ==> !ridesFirst(names[\result]) && sizes[\result] > budget
  let found = false;
  let i = 0;
  while (!found && i < names.length && i < sizes.length) {
    //@ invariant i <= names.length
    //@ invariant forall(j: nat, j < i ==> ridesFirst(names[j]) || sizes[j] <= budget)
    //@ invariant found ==> i < names.length && !ridesFirst(names[i]) && sizes[i] > budget
    //@ decreases names.length - i + (found ? 0 : 1)
    if (!ridesFirst(names[i]!) && sizes[i]! > budget) found = true;
    else i = i + 1;
  }
  return i;
}

/**
 * The part each of `names` goes in, by its place: the files that split by size fill part 0, then part 1, and so on, in
 * their order, a part ending where its next file would pass `budget`; each file that rides first goes in part 0, outside
 * the budget. `sizes` gives each file's size.
 */
export function partsOf(names: string[], sizes: number[], budget: number): number[] {
  //@ type i nat
  //@ requires sizes.length === names.length
  //@ requires 0 <= budget
  //@ requires forall(j: nat, j < names.length && !ridesFirst(names[j]) ==> sizes[j] <= budget)
  // Each file goes in one part, by the split's rule; licenses and the manifest go in the first, and no part's other files pass the budget
  //@ ensures \result.length === names.length
  //@ ensures partsFrom(names, sizes, budget, 0, 0, 0, false).length === names.length
  //@ ensures forall(j: nat, j < names.length ==> \result[j] === partFrom(names, sizes, budget, 0, 0, 0, false, j))
  //@ ensures forall(j: nat, j < names.length && ridesFirst(names[j]) ==> \result[j] === 0)
  //@ ensures forall(p: nat, partBytes(names, sizes, \result, p, 0) <= budget)
  //@ ensures forall(j: nat, forall(k: nat, j < k && k < names.length && !ridesFirst(names[j]) && !ridesFirst(names[k]) ==> 0 <= \result[j] && \result[j] <= \result[k]))
  let parts: number[] = [];
  let part = 0;
  let used = 0;
  let held = false;
  let i = 0;
  while (i < names.length && i < sizes.length) {
    //@ invariant i <= names.length
    //@ invariant parts.length === i
    //@ invariant partsFrom(names, sizes, budget, 0, 0, 0, false).length === names.length
    //@ invariant forall(j: nat, j < i ==> parts[j] === partFrom(names, sizes, budget, 0, 0, 0, false, j))
    //@ invariant forall(j: nat, j < partsFrom(names, sizes, budget, i, part, used, held).length ==> partFrom(names, sizes, budget, i, part, used, held, j) === partFrom(names, sizes, budget, 0, 0, 0, false, i + j))
    //@ invariant 0 <= part
    //@ invariant used <= budget
    //@ invariant !held ==> used === 0
    //@ invariant partBytes(names, sizes, parts, part, 0) === used
    //@ invariant forall(p: nat, p < part ==> partBytes(names, sizes, parts, p, 0) <= budget)
    //@ invariant forall(p: nat, p > part ==> partBytes(names, sizes, parts, p, 0) === 0)
    //@ invariant forall(j: nat, j < i && ridesFirst(names[j]) ==> parts[j] === 0)
    //@ invariant forall(j: nat, j < i && !ridesFirst(names[j]) ==> 0 <= parts[j] && parts[j] <= part)
    //@ invariant forall(j: nat, forall(k: nat, j < k && k < i && !ridesFirst(names[j]) && !ridesFirst(names[k]) ==> parts[j] <= parts[k]))
    //@ decreases names.length - i
    if (ridesFirst(names[i]!)) {
      parts = parts.concat([0]);
    } else if (held && used + sizes[i]! > budget) {
      part = part + 1;
      used = sizes[i]!;
      parts = parts.concat([part]);
    } else {
      used = used + sizes[i]!;
      held = true;
      parts = parts.concat([part]);
    }
    i = i + 1;
  }
  return parts;
}

// The spot functions sit here, beside the helpers partsOf's contract names: lsc writes an imported function's contract
// into a test module with those helpers as opaque names, or none, so it can't be decided there. part-rules.test.ts runs
// each one, and claims a wrong answer from each in a refuted spot.

// Each example is a staged folder's files, in the bytewise order the split sorts them, with each file's size, split with
// a budget of 6 bytes. Parts are numbered from 0, as the rules number them.

// pdd_spot: the third of three 3-byte files would pass a 6-byte budget, so it starts the second part.
//@ ensures \result === true
export function spotThirdFileStartsAPart(): boolean {
  const parts = partsOf(["a", "b", "c"], [3, 3, 3], 6);
  return parts.length === 3 && parts[0] === 0 && parts[1] === 0 && parts[2] === 1;
}

// pdd_spot: two 3-byte files fit a 6-byte budget exactly, so they share a part.
//@ ensures \result === true
export function spotExactFitSharesAPart(): boolean {
  const parts = partsOf(["a", "b"], [3, 3], 6);
  return parts.length === 2 && parts[0] === 0 && parts[1] === 0;
}

// pdd_spot: the next part starts with the file that didn't fit, and fills from its size.
//@ ensures \result === true
export function spotNextPartFillsFromTheFile(): boolean {
  const parts = partsOf(["a", "b", "c"], [5, 2, 4], 6);
  return parts.length === 3 && parts[0] === 0 && parts[1] === 1 && parts[2] === 1;
}

// pdd_spot: a license of 100 bytes rides in part 0 beside a full part, and its bytes aren't counted against the budget.
//@ ensures \result === true
export function spotLicenseOutsideTheBudget(): boolean {
  const parts = partsOf(["a", "b", "licenses/LICENSE"], [3, 3, 100], 6);
  return parts.length === 3 && parts[0] === 0 && parts[1] === 0 && parts[2] === 0 && partBytes(["a", "b", "licenses/LICENSE"], [3, 3, 100], parts, 0, 0) === 6;
}

// pdd_spot: the manifest and a license, with no file that splits by size, are one part, part 0.
//@ ensures \result === true
export function spotRidersOnly(): boolean {
  const parts = partsOf(["licenses/LICENSE", "pdd-kit-build.json"], [0, 0], 6);
  return parts.length === 2 && parts[0] === 0 && parts[1] === 0;
}

// pdd_spot: a folder with no files has no part to give.
//@ ensures \result === true
export function spotNoFiles(): boolean {
  const parts = partsOf([], [], 6);
  return parts.length === 0;
}

// pdd_spot: an empty file fits a part its files fill exactly.
//@ ensures \result === true
export function spotEmptyFileFitsAFullPart(): boolean {
  const parts = partsOf(["a", "b", "c"], [6, 0, 1], 6);
  return parts.length === 3 && parts[0] === 0 && parts[1] === 0 && parts[2] === 1;
}

// pdd_spot: only a path under licenses/, or the manifest itself, rides first: a file named licenses, or a folder whose
// name starts with it, splits by size.
//@ ensures \result === true
export function spotOnlyTheLicensesFolderRides(): boolean {
  return ridesFirst("licenses/LICENSE") && ridesFirst("pdd-kit-build.json") && !ridesFirst("licenses") && !ridesFirst("licenses-a/LICENSE") && !ridesFirst("a/licenses/LICENSE") && !ridesFirst("pdd-kit-build.part2.json");
}

// pdd_spot: the first file that splits by size and passes the budget is the one refused.
//@ ensures \result === true
export function spotTooLargeFileFound(): boolean {
  return firstTooLarge(["a", "b", "c"], [3, 7, 8], 6) === 1;
}

// pdd_spot: a file of exactly the budget fits; only the larger one after it is refused.
//@ ensures \result === true
export function spotFileAtTheBudgetFits(): boolean {
  return firstTooLarge(["a", "b"], [6, 7], 6) === 1;
}

// pdd_spot: a license larger than the budget isn't refused, since it rides outside it.
//@ ensures \result === true
export function spotLargeLicenseNotTooLarge(): boolean {
  return firstTooLarge(["a", "licenses/LICENSE"], [3, 7], 6) === 2;
}
