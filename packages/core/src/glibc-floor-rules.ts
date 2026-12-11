// The decisions scripts/tools/glibc-floor.mjs takes for a Linux build: which glibc versions an ELF file needs, as
// `readelf -V` names them; the newest of them, by the very order pdd-kit's install compares a machine's glibc against;
// and which Linux platform an ELF file's header names. glibc-floor.mjs walks the folder, reads the files and jars and
// runs readelf; this file only decides, so LemmaScript proves it (glibc-floor-rules.proof.lean).
//
// The order is backends/install-rules.ts's: digitValue, fieldFrom, fieldEnd, fieldStart, fieldAt, atLeastFrom,
// readField, nextStart and glibcAtLeast are its definitions, written again here because lsc reads an imported function
// as one whose contract is all it knows, so no proof here could compute it. A glibc version is a string of
// dot-separated fields, each read as a number, a missing field as 0. So the floor this file reports for a platform is
// the version the install's glibcAllows compares a machine against, and floorIndex proves that a machine passes that
// one comparison exactly when it passes against every version the platform's files need.
//
// The domain is readelf's text and the versions read from it: a field is a run of ASCII digits, under 2^53 so that
// Node's number holds it exactly. test/glibc-floor-rules-domain.test.ts checks every rule against the expressions
// glibc-floor.mjs used before (the regular expression `/Name: GLIBC_([0-9]+(?:\.[0-9]+)+)\b/g` and its `newer`), on
// texts with astral characters and lone surrogates too.

/** Whether `c` is one ASCII digit. */
//@ pure
export function isDigit(c: string): boolean {
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === isDigit(c)
  return c === "0" || c === "1" || c === "2" || c === "3" || c === "4" || c === "5" || c === "6" || c === "7" || c === "8" || c === "9";
}

/** Whether `c` is one character a regular expression's `\b` counts as part of a word: an ASCII letter, digit or `_`. */
//@ pure
export function isWordChar(c: string): boolean {
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === isWordChar(c)
  return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}

/**
 * Where the version that `readelf -V` names after `GLIBC_` ends, read from `i` of `s`: `first` is where its first number
 * ended, `prev` where the group (a `.` and digits) before the current one ended, and `inGroup` whether a group is being
 * read. It reads `[0-9]+(?:\.[0-9]+)+` as far as it goes, and ends there when no letter, digit or `_` follows, as the
 * regular expression's `\b` asks; when one does, it ends a group earlier, where a `.` follows, if a group is left.
 * -1 when no version is there.
 */
//@ pure
export function versionEndFrom(s: string, i: number, first: number, prev: number, inGroup: boolean): number {
  //@ type i nat
  //@ type first nat
  //@ type prev nat
  //@ decreases s.length - i
  if (i < s.length && isDigit(s.slice(i, i + 1))) return versionEndFrom(s, i + 1, first, prev, inGroup);
  const more = i + 1 < s.length && s.slice(i, i + 1) === "." && isDigit(s.slice(i + 1, i + 2));
  if (!inGroup) return more ? versionEndFrom(s, i + 1, i, i, true) : -1;
  if (more) return versionEndFrom(s, i + 1, first, i, true);
  if (!isWordChar(s.slice(i, i + 1))) return i;
  if (prev > first) return prev;
  return -1;
}

/** Where the version read from `p` of `s` ends, as versionEndFrom reads it from a first digit at `p`; -1 when none. */
//@ pure
export function versionEnd(s: string, p: number): number {
  //@ type p nat
  if (p < s.length && isDigit(s.slice(p, p + 1))) return versionEndFrom(s, p, 0, 0, false);
  return -1;
}

/** The versions `readelf -V`'s text `text` names from `i` on, in order: each `Name: GLIBC_` followed by one that reads. */
//@ pure
export function versionsFrom(text: string, i: number): string[] {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return [];
  const stop = versionEnd(text, i + 12);
  if (text.slice(i, i + 12) === "Name: GLIBC_" && stop >= 0) return [text.slice(i + 12, stop)].concat(versionsFrom(text, i + 1));
  return versionsFrom(text, i + 1);
}

/** Whether every character of `s` from `k` on is an ASCII digit or a `.`: each of its fields then reads as a number. */
//@ pure
export function readableFrom(s: string, k: number): boolean {
  //@ type k nat
  //@ decreases s.length - k
  if (k >= s.length) return true;
  if (!isDigit(s.slice(k, k + 1)) && s.slice(k, k + 1) !== ".") return false;
  return readableFrom(s, k + 1);
}

/** Where the version read from `p` of `s` ends, as versionEnd reads it, in one pass. */
export function versionEndOf(s: string, p: number): number {
  //@ type p nat
  //@ type i nat
  //@ type first nat
  //@ type prev nat
  // Note: the reading that runs.
  //@ ensures \result === versionEnd(s, p)
  if (!(p < s.length && isDigit(s.slice(p, p + 1)))) return -1;
  let i = p;
  let first = 0;
  let prev = 0;
  let inGroup = false;
  let done = false;
  let answer = -1;
  while (i < s.length && !done) {
    //@ invariant p <= i && i <= s.length
    //@ invariant !done ==> versionEndFrom(s, i, first, prev, inGroup) === versionEnd(s, p) && answer === -1
    //@ invariant done ==> answer === versionEnd(s, p)
    //@ decreases s.length - i
    if (isDigit(s.slice(i, i + 1))) {
      i = i + 1;
    } else {
      const more = i + 1 < s.length && s.slice(i, i + 1) === "." && isDigit(s.slice(i + 1, i + 2));
      if (more) {
        if (!inGroup) first = i;
        prev = i;
        inGroup = true;
        i = i + 1;
      } else {
        if (inGroup && !isWordChar(s.slice(i, i + 1))) answer = i;
        else if (inGroup && prev > first) answer = prev;
        done = true;
        i = s.length;
      }
    }
  }
  // At the text's end, a version that has a group ends there.
  if (!done && inGroup) answer = i;
  return answer;
}

/** The glibc versions `readelf -V`'s text names, in order: each `Name: GLIBC_` followed by a version that reads. */
export function glibcVersions(text: string): string[] {
  //@ type i nat
  // The glibc reader takes from readelf's text each GLIBC_ version, a number and dot-separated numbers, in order, and no name of any other form, such as GLIBC_PRIVATE
  //@ ensures \result === versionsFrom(text, 0)
  //@ ensures forall(k: nat, k < \result.length ==> readableFrom(\result[k], 0) && \result[k] !== "")
  const found: string[] = [];
  let i = 0;
  while (i < text.length) {
    //@ invariant i <= text.length
    //@ invariant found.concat(versionsFrom(text, i)) === versionsFrom(text, 0)
    //@ invariant forall(k: nat, k < found.length ==> readableFrom(found[k], 0) && found[k] !== "")
    //@ decreases text.length - i
    if (text.slice(i, i + 12) === "Name: GLIBC_") {
      const stop = versionEndOf(text, i + 12);
      if (stop >= 0) found.push(text.slice(i + 12, stop));
    }
    i = i + 1;
  }
  return found;
}

// ── The order, backends/install-rules.ts's ──────────────────────────────────────────────────────────────────────────

/** The value of `c`, one character, when it is an ASCII digit; -1 when it is anything else. */
//@ pure
export function digitValue(c: string): number {
  // Note: a call is the function itself, which readField's loop relies on.
  //@ ensures \result === digitValue(c)
  if (c === "0") return 0;
  if (c === "1") return 1;
  if (c === "2") return 2;
  if (c === "3") return 3;
  if (c === "4") return 4;
  if (c === "5") return 5;
  if (c === "6") return 6;
  if (c === "7") return 7;
  if (c === "8") return 8;
  if (c === "9") return 9;
  return -1;
}

/** The number the digits of `s` from index `i` to its next `.` or end make, after `acc`; -1 when one isn't a digit. */
//@ pure
export function fieldFrom(s: string, i: number, acc: number): number {
  //@ type i nat
  //@ decreases s.length - i
  if (i >= s.length) return acc;
  if (s.slice(i, i + 1) === ".") return acc;
  const d = digitValue(s.slice(i, i + 1));
  if (d < 0) return -1;
  return fieldFrom(s, i + 1, acc * 10 + d);
}

/** The index of the `.` that ends the field of `s` starting at `i`, or `s`'s length when no `.` follows. */
//@ pure
export function fieldEnd(s: string, i: number): number {
  //@ type i nat
  //@ type \result nat
  //@ decreases s.length - i
  if (i >= s.length) return s.length;
  if (s.slice(i, i + 1) === ".") return i;
  return fieldEnd(s, i + 1);
}

/** Where field `k` of `s` starts, counting from 0; past `s`'s end when `s` has no field `k`. */
//@ pure
export function fieldStart(s: string, k: number): number {
  //@ type k nat
  //@ type \result nat
  //@ decreases k
  if (k === 0) return 0;
  const previous = fieldStart(s, k - 1);
  if (previous > s.length) return previous;
  return fieldEnd(s, previous) + 1;
}

/** Field `k` of `s` as a number: 0 when `s` has no field `k`, and -1 when the field holds anything but digits. */
//@ pure
export function fieldAt(s: string, k: number): number {
  //@ type k nat
  const start = fieldStart(s, k);
  if (start > s.length) return 0;
  return fieldFrom(s, start, 0);
}

/**
 * Whether `have` is at least `need`, compared a field at a time from field `k`: false at a field either can't read,
 * otherwise decided by the first field that differs, and true when none does. Neither has more fields than characters
 * and one, so past both lengths every field is 0 in both.
 */
//@ pure
export function atLeastFrom(have: string, need: string, k: number): boolean {
  //@ type k nat
  //@ decreases have.length + need.length + 1 - k
  if (k > have.length + need.length) return true;
  const a = fieldAt(have, k);
  const b = fieldAt(need, k);
  if (a < 0 || b < 0) return false;
  if (a !== b) return a > b;
  return atLeastFrom(have, need, k + 1);
}

/** The field of `s` that starts at `start` as a number, as fieldAt reads it, read in one pass: 0 past `s`'s end. */
export function readField(s: string, start: number): number {
  // Note: the reader glibcAtLeast's loop reads each field with, field k when start is fieldStart(s, k).
  //@ type start nat
  //@ type i nat
  //@ ensures \result === (start > s.length ? 0 : fieldFrom(s, start, 0))
  if (start > s.length) return 0;
  let i = start;
  let acc = 0;
  let readable = true;
  while (readable && i < s.length && s.slice(i, i + 1) !== ".") {
    //@ invariant start <= i && i <= s.length
    //@ invariant readable ==> fieldFrom(s, i, acc) === fieldFrom(s, start, 0)
    //@ invariant !readable ==> fieldFrom(s, start, 0) === -1
    //@ decreases s.length - i
    const d = digitValue(s.slice(i, i + 1));
    if (d < 0) readable = false;
    else acc = acc * 10 + d;
    i = i + 1;
  }
  return readable ? acc : -1;
}

/** Where the field after the one of `s` starting at `start` starts, as fieldStart counts them, found in one pass. */
export function nextStart(s: string, start: number): number {
  // Note: the step glibcAtLeast's loop takes from field k to field k + 1.
  //@ type start nat
  //@ type i nat
  //@ type \result nat
  //@ ensures \result === (start > s.length ? start : fieldEnd(s, start) + 1)
  // Note: implied by the clause above, and the bound the faithful-subset check reads to see that a field's start is a natural number.
  //@ ensures \result >= 1
  if (start > s.length) return start;
  let i = start;
  while (i < s.length && s.slice(i, i + 1) !== ".") {
    //@ invariant start <= i && i <= s.length
    //@ invariant fieldEnd(s, i) === fieldEnd(s, start)
    //@ decreases s.length - i
    i = i + 1;
  }
  return i + 1;
}

/** Whether glibc `version` is at least `floor`, each compared a number at a time. */
export function glibcAtLeast(version: string, floor: string): boolean {
  // The glibc rule takes a version as at least a floor when the first dot-separated number that differs, a missing one 0, is larger, or none differs, and fails at a field it can't read that it reaches first
  //@ type k nat
  //@ type h nat
  //@ type n nat
  //@ ensures \result === atLeastFrom(version, floor, 0)
  let k = 0;
  let h = 0;
  let n = 0;
  let open = true;
  let atLeast = true;
  while (open && k <= version.length + floor.length) {
    //@ invariant h === fieldStart(version, k) && n === fieldStart(floor, k)
    //@ invariant open ==> (atLeast && atLeastFrom(version, floor, k) === atLeastFrom(version, floor, 0))
    //@ invariant !open ==> atLeast === atLeastFrom(version, floor, 0)
    //@ decreases version.length + floor.length + 1 - k
    const have = readField(version, h);
    const need = readField(floor, n);
    if (have < 0 || need < 0) {
      atLeast = false;
      open = false;
    } else if (have !== need) {
      atLeast = have > need;
      open = false;
    }
    const nextH = nextStart(version, h);
    const nextN = nextStart(floor, n);
    h = nextH;
    n = nextN;
    k = k + 1;
  }
  return atLeast;
}

// ── The floor and the platform ─────────────────────────────────────────────────────────────────────────────────────

/**
 * The index of the newest of `versions`, by glibcAtLeast's order: the first that is at least every one of them, each
 * earlier one older than it; -1 when there are none. Every version reads, as each one glibcVersions gives does.
 */
export function floorIndex(versions: string[]): number {
  //@ type k nat
  //@ requires forall(j: nat, j < versions.length ==> readableFrom(versions[j], 0))
  // A platform's floor is the first of the versions its files need that is at least every one of them, so a glibc is at least it exactly when it is at least each; none when they need none
  //@ ensures \result >= 0 - 1 && \result < versions.length
  //@ ensures \result < 0 <==> versions.length === 0
  //@ ensures \result >= 0 ==> forall(j: nat, j < versions.length ==> atLeastFrom(versions[\result], versions[j], 0))
  //@ ensures \result >= 0 ==> forall(j: nat, j < \result ==> !atLeastFrom(versions[j], versions[\result], 0))
  //@ ensures \result >= 0 ==> forall(h: string, atLeastFrom(h, versions[\result], 0) <==> forall(j: nat, j < versions.length ==> atLeastFrom(h, versions[j], 0)))
  let best = -1;
  let floor = "";
  let k = 0;
  while (k < versions.length) {
    //@ invariant k <= versions.length
    //@ invariant best >= 0 - 1 && best < k
    //@ invariant best < 0 <==> k === 0
    //@ invariant best >= 0 ==> floor === versions[best]
    //@ invariant best >= 0 ==> forall(j: nat, j < k ==> atLeastFrom(versions[best], versions[j], 0))
    //@ invariant best >= 0 ==> forall(j: nat, j < best ==> !atLeastFrom(versions[j], versions[best], 0))
    //@ decreases versions.length - k
    if (best < 0 || !glibcAtLeast(floor, versions[k]!)) {
      best = k;
      floor = versions[k]!;
    }
    k = k + 1;
  }
  return best;
}

/** An ELF file's machine field, from the bytes at offsets 18 and 19, in the byte order its EI_DATA byte names (2 for big-endian). */
//@ pure
export function machineOf(data: number, low: number, high: number): number {
  // Note: a call is the rule itself, which platformOf's contract names.
  //@ ensures \result === machineOf(data, low, high)
  return data === 2 ? low * 256 + high : high * 256 + low;
}

/**
 * The Linux platform an ELF file runs on, from its header: `data` is its EI_DATA byte and `low` and `high` the bytes at
 * offsets 18 and 19. "" for any other machine, such as a jar's loongarch64 library: it never runs on a platform pdd-kit has.
 */
export function platformOf(data: number, low: number, high: number): string {
  // The platform of an ELF file is linux-x64 for machine 62 and linux-arm64 for machine 183, read in the file's own byte order, and none for any other machine
  //@ ensures \result === (machineOf(data, low, high) === 62 ? "linux-x64" : machineOf(data, low, high) === 183 ? "linux-arm64" : "")
  const machine = machineOf(data, low, high);
  if (machine === 62) return "linux-x64";
  if (machine === 183) return "linux-arm64";
  return "";
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by glibc-floor-rules.test.ts.
// They sit here, beside the helpers their contracts name: lsc writes an imported function's contract into another module
// with those helpers unqualified and without their module, so a spot in glibc-floor-rules.test.ts can't build.

// pdd_spot: each GLIBC_ version readelf names is read, in order.
//@ ensures \result.length === 2
//@ ensures \result[0] === "2.17"
//@ ensures \result[1] === "2.34"
export function spotVersionsInOrder(): string[] {
  return glibcVersions("Name: GLIBC_2.17 Name: GLIBC_2.34");
}

// pdd_spot: a name with no number and a dot after GLIBC_, or with a letter right after its number, names no version.
//@ ensures \result.length === 0
export function spotNamesRefused(): string[] {
  return glibcVersions("Name: GLIBC_PRIVATE Name: GLIBC_2 Name: GLIBC_2.17x");
}

// pdd_spot: a letter right after the last number drops that number's group, as the regular expression does.
//@ ensures \result.length === 1
//@ ensures \result[0] === "2.17"
export function spotLastGroupDropped(): string[] {
  return glibcVersions("Name: GLIBC_2.17.3x");
}

// pdd_spot: a letter, digit or _ right after a version's last number ends no version there, and another character does.
//@ ensures \result.length === 1
//@ ensures \result[0] === "2.1"
export function spotWordCharacters(): string[] {
  return glibcVersions("Name: GLIBC_2.1A Name: GLIBC_2.1z Name: GLIBC_2.1_ Name: GLIBC_2.1-");
}

// pdd_spot: a version ends before a dot nothing numeric follows.
//@ ensures \result.length === 1
//@ ensures \result[0] === "2.38"
export function spotTrailingDot(): string[] {
  return glibcVersions("Name: GLIBC_2.38.");
}

// pdd_spot: the newest version is the one with the larger number, not the longer or the later one.
//@ ensures \result === 1
export function spotNewestByNumber(): number {
  return floorIndex(["2.4", "2.34", "2.17"]);
}

// pdd_spot: of equal versions, 2.38 and 2.038, the first is the floor.
//@ ensures \result === 0
export function spotFirstOfEqual(): number {
  return floorIndex(["2.38", "2.038", "2.4"]);
}

// pdd_spot: a third field counts: 2.17.1 is newer than 2.17.
//@ ensures \result === 1
export function spotThirdField(): number {
  return floorIndex(["2.17", "2.17.1"]);
}

// pdd_spot: no version, no floor.
//@ ensures \result === 0 - 1
export function spotNoVersions(): number {
  return floorIndex([]);
}

// pdd_spot: machine 62 is linux-x64 and 183 linux-arm64, read in the file's own byte order, and another machine is none.
//@ ensures \result.length === 4
//@ ensures \result[0] === "linux-arm64"
//@ ensures \result[1] === ""
//@ ensures \result[2] === "linux-x64"
//@ ensures \result[3] === "linux-arm64"
export function spotPlatforms(): string[] {
  return [platformOf(2, 0, 183), platformOf(2, 62, 0), platformOf(1, 62, 0), platformOf(1, 183, 0)];
}

// pdd_spot: the machine field is the two bytes at offsets 18 and 19 read little-endian, or big-endian when EI_DATA is 2.
//@ ensures \result.length === 4
//@ ensures \result[0] === 4660
//@ ensures \result[1] === 13330
//@ ensures \result[2] === 65535
//@ ensures \result[3] === 256
export function spotMachines(): number[] {
  return [machineOf(1, 52, 18), machineOf(2, 52, 18), machineOf(1, 255, 255), machineOf(2, 1, 0)];
}

// pdd_spot: each ASCII digit is its own value in the order's fields, and any other character is -1.
//@ ensures \result.length === 11
//@ ensures \result[0] === 0
//@ ensures \result[1] === 1
//@ ensures \result[2] === 2
//@ ensures \result[3] === 3
//@ ensures \result[4] === 4
//@ ensures \result[5] === 5
//@ ensures \result[6] === 6
//@ ensures \result[7] === 7
//@ ensures \result[8] === 8
//@ ensures \result[9] === 9
//@ ensures \result[10] === -1
export function spotDigitValues(): number[] {
  return [digitValue("0"), digitValue("1"), digitValue("2"), digitValue("3"), digitValue("4"), digitValue("5"), digitValue("6"), digitValue("7"), digitValue("8"), digitValue("9"), digitValue(".")];
}
