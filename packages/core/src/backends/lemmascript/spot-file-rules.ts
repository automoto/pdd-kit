/**
 * Which test files LemmaScript's check step reads the refuted SPOTs of, kept apart from the reads that find them so that
 * it is proved: each unit file that is there, and the `.test.ts` beside each when that one holds a SPOT marker
 * (`pdd_spot` or `pdd_refute`) and isn't a unit file itself, each file once, the unit's files first, in their order.
 * index.ts finds whether each file is there, reads each beside file for a marker, and hands the files to refuteSpots.
 *
 * Value domain: any strings. The rule compares paths whole, so Lean's characters and Node's code units give the same
 * answers; test/spot-file-rules-domain.test.ts holds it to the code it replaced on lists from a fixed seed.
 */

/** What the check step found of a unit file: its path, whether it is there, the .test.ts beside it, and whether that one is there and holds a SPOT marker. */
export type Found = { file: string; present: boolean; beside: string; marked: boolean };

/** The test files whose refuted SPOTs the check step reads, from what it `found` of each unit file. */
export function selectSpotFiles(found: Found[]): string[] {
  //@ type i nat
  //@ type j nat
  // Every unit file that is there is read, and so is each beside file that holds a SPOT marker and isn't a unit file
  //@ ensures forall(x: nat, x < found.length && found[x].present ==> exists(k: nat, k < \result.length && \result[k] === found[x].file))
  //@ ensures forall(x: nat, x < found.length && found[x].marked && forall(m: nat, m < found.length ==> found[m].file !== found[x].beside) ==> exists(k: nat, k < \result.length && \result[k] === found[x].beside))
  // Nothing else is read: each file read is a unit file that is there, or a beside file that holds a marker and isn't a unit file
  //@ ensures forall(k: nat, k < \result.length ==> exists(x: nat, x < found.length && ((found[x].present && \result[k] === found[x].file) || (found[x].marked && forall(m: nat, m < found.length ==> found[m].file !== found[x].beside) && \result[k] === found[x].beside))))
  // Each file is read once
  //@ ensures forall(a: nat, a < \result.length ==> forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
  const names: string[] = [];
  const files: string[] = [];
  let i = 0;
  while (i < found.length) {
    //@ invariant i <= found.length
    //@ invariant names.length === i
    //@ invariant forall(m: nat, m < i ==> names[m] === found[m].file)
    //@ invariant forall(x: nat, x < i && found[x].present ==> exists(k: nat, k < files.length && files[k] === found[x].file))
    //@ invariant forall(k: nat, k < files.length ==> exists(x: nat, x < i && found[x].present && files[k] === found[x].file))
    //@ invariant forall(a: nat, a < files.length ==> forall(b: nat, a < b && b < files.length ==> files[a] !== files[b]))
    //@ decreases found.length - i
    const unit = found[i]!;
    names.push(unit.file);
    if (unit.present && !files.includes(unit.file)) files.push(unit.file);
    i = i + 1;
  }
  let j = 0;
  while (j < found.length) {
    //@ invariant j <= found.length
    //@ invariant names.length === found.length
    //@ invariant forall(m: nat, m < found.length ==> names[m] === found[m].file)
    //@ invariant forall(x: nat, x < found.length && found[x].present ==> exists(k: nat, k < files.length && files[k] === found[x].file))
    //@ invariant forall(x: nat, x < j && found[x].marked && forall(m: nat, m < found.length ==> found[m].file !== found[x].beside) ==> exists(k: nat, k < files.length && files[k] === found[x].beside))
    //@ invariant forall(k: nat, k < files.length ==> exists(x: nat, x < found.length && ((found[x].present && files[k] === found[x].file) || (x < j && found[x].marked && forall(m: nat, m < found.length ==> found[m].file !== found[x].beside) && files[k] === found[x].beside))))
    //@ invariant forall(a: nat, a < files.length ==> forall(b: nat, a < b && b < files.length ==> files[a] !== files[b]))
    //@ decreases found.length - j
    const entry = found[j]!;
    if (entry.marked && !names.includes(entry.beside) && !files.includes(entry.beside)) files.push(entry.beside);
    j = j + 1;
  }
  return files;
}

// The spot functions, each proved from selectSpotFiles's contract and run by spot-file-rules.test.ts. They sit here: lsc
// writes an imported function's contract into another module with its helpers unqualified and without their module, so
// such a spot in spot-file-rules.test.ts can't build. The refuted spots there call these.

// pdd_spot: a beside file with only refuted SPOTs is read, so its refutes are checked.
//@ ensures exists(k: nat, k < \result.length && \result[k] === "a.test.ts")
export function spotRefutesOnly(): string[] {
  return selectSpotFiles([{ file: "a.ts", present: true, beside: "a.test.ts", marked: true }]);
}

// pdd_spot: a beside file with no SPOT marker isn't read.
//@ ensures forall(k: nat, k < \result.length ==> \result[k] !== "a.test.ts")
export function spotUnmarked(): string[] {
  return selectSpotFiles([{ file: "a.ts", present: true, beside: "a.test.ts", marked: false }]);
}

// pdd_spot: a unit file that is there is read.
//@ ensures exists(k: nat, k < \result.length && \result[k] === "a.ts")
export function spotUnitThere(): string[] {
  return selectSpotFiles([{ file: "a.ts", present: true, beside: "a.test.ts", marked: false }]);
}

// pdd_spot: a unit file that isn't there isn't read.
//@ ensures forall(k: nat, k < \result.length ==> \result[k] !== "a.ts")
export function spotUnitMissing(): string[] {
  return selectSpotFiles([{ file: "a.ts", present: false, beside: "a.test.ts", marked: false }]);
}

// pdd_spot: a beside file that is a unit file is read only as one, so not when it isn't there.
//@ ensures forall(k: nat, k < \result.length ==> \result[k] !== "a.test.ts")
export function spotBesideListed(): string[] {
  return selectSpotFiles([{ file: "a.ts", present: true, beside: "a.test.ts", marked: true }, { file: "a.test.ts", present: false, beside: "a.test.test.ts", marked: false }]);
}

// pdd_spot: the beside file two unit files share is read once.
//@ ensures forall(a: nat, a < \result.length ==> forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
export function spotSharedBeside(): string[] {
  return selectSpotFiles([{ file: "a.ts", present: true, beside: "a.test.ts", marked: true }, { file: "a.mts", present: true, beside: "a.test.ts", marked: true }]);
}
