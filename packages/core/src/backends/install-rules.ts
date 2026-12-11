/**
 * The decisions pdd-kit's own installs make, kept apart from the files they write and the programs they run so that
 * they are proved with LemmaScript: whether a tool's name and version are each lexically one path component, so that
 * joining them to the tools home names `<tools home>/<tool>/<version>`, and each of a portable-name syntax that leaves
 * out what Windows reads otherwise (device names, a trailing dot) and names differing only in case, whether a Linux's
 * glibc is at least the floor
 * of each build an install unpacks, and what a stop for a failed install says to do. The pure recursive functions below
 * are the specification; `glibcAtLeast` and `glibcAllows`, and the field readers they call, run as loops over them, so
 * no version, however long, deepens the stack.
 *
 * A glibc version is a string of dot-separated fields, each read as a number, a missing field as 0, as
 * `version.split(".").map(Number)` read them. The domain is the versions a pin or this machine gives: fields of ASCII
 * digits, each under 2^53 so that Node's number holds it exactly. There, the rules read each field as that number does.
 * A field holding anything else is unreadable, and a comparison that reaches it, before an earlier field decided it,
 * fails there: 3.x is at least 2.0, but not at least 3.0, and an install whose glibc the comparison can't read stops.
 * `test/install-rules-domain.test.ts` checks the rules against the expressions install.ts used before, in the domain
 * and out of it.
 */

/**
 * Whether `name`, a tool's name or version, is lexically one path component: not empty, `.` or `..`, and without `/`
 * or `\`, so that joining it to a folder adds exactly that one component. It reads the name as text only: whether a
 * platform accepts it as a file name, and where the folder it names is on disk, are the filesystem's.
 */
export function isOneFolder(name: string): boolean {
  // The folder rule takes a tool's name or version only when it is lexically one path component: not empty, . or .., and without / or \, so joining them to the tools home names <tools home>/<tool>/<version>
  //@ ensures \result <==> (name !== "" && name !== "." && name !== ".." && name.indexOf("/") < 0 && name.indexOf("\\") < 0)
  return name !== "" && name !== "." && name !== ".." && name.indexOf("/") < 0 && name.indexOf("\\") < 0;
}

/**
 * Whether `c`, one character, may appear in a portable name: a lowercase ASCII letter, a digit, `.`, `_`, `-` or `+`.
 * Capitals are left out, so two names that differ only in case are never both taken.
 */
//@ pure
export function isPortableChar(c: string): boolean {
  // Note: a call is the function itself, which isPortableName's loop relies on.
  //@ ensures \result === isPortableChar(c)
  return c.length === 1 && (c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "." || c === "_" || c === "-" || c === "+");
}

/** Whether `c`, one character, is the letter `upper` or `lower`. */
//@ pure
export function isLetter(c: string, upper: string, lower: string): boolean {
  return c === upper || c === lower;
}

/** Whether `stem`, a name before its first `.`, is one of Windows' device names, in any case: CON, PRN, AUX, NUL, COM0–COM9 or LPT0–LPT9. */
//@ pure
export function isDeviceStem(stem: string): boolean {
  // Note: a call is the function itself, which isPortableName's contract relies on.
  //@ ensures \result === isDeviceStem(stem)
  const a = stem.slice(0, 1);
  const b = stem.slice(1, 2);
  const c = stem.slice(2, 3);
  const d = stem.slice(3, 4);
  if (stem.length === 3) {
    return isLetter(a, "C", "c") && isLetter(b, "O", "o") && isLetter(c, "N", "n")
      || isLetter(a, "P", "p") && isLetter(b, "R", "r") && isLetter(c, "N", "n")
      || isLetter(a, "A", "a") && isLetter(b, "U", "u") && isLetter(c, "X", "x")
      || isLetter(a, "N", "n") && isLetter(b, "U", "u") && isLetter(c, "L", "l");
  }
  if (stem.length === 4) {
    return (isLetter(a, "C", "c") && isLetter(b, "O", "o") && isLetter(c, "M", "m") || isLetter(a, "L", "l") && isLetter(b, "P", "p") && isLetter(c, "T", "t")) && d >= "0" && d <= "9";
  }
  return false;
}

/** The part of `name` before its first `.`, or all of it. */
//@ pure
export function stemOf(name: string): string {
  // Note: a call is the function itself, which isPortableName's contract relies on.
  //@ ensures \result === stemOf(name)
  const dot = name.indexOf(".");
  if (dot < 0) return name;
  return name.slice(0, dot);
}

/**
 * Whether `name`, a tool's name or version, is of the portable-name syntax: not empty, of lowercase ASCII letters,
 * digits, `.`, `_`, `-` and `+` only, not ending in `.`, which Windows drops, and not one of Windows' device names, with
 * or without an extension. It is a check of the text only: whether a filesystem accepts the name (its length
 * included), or opens another name's folder for it, is the filesystem's.
 */
export function isPortableName(name: string): boolean {
  // The portable-name rule takes a tool's name or version only when it is lowercase letters, digits, . _ - and + only, not empty, doesn't end in ., and isn't a Windows device name with or without an extension
  //@ type i nat
  //@ ensures \result <==> (name.length >= 1 && forall(k: nat, k < name.length ==> isPortableChar(name.slice(k, k + 1))) && name.slice(name.length - 1) !== "." && !isDeviceStem(stemOf(name)))
  if (name.length < 1 || name.slice(name.length - 1) === "." || isDeviceStem(stemOf(name))) return false;
  let portable = true;
  let i = 0;
  while (i < name.length) {
    //@ invariant i <= name.length
    //@ invariant portable <==> forall(k: nat, k < i ==> isPortableChar(name.slice(k, k + 1)))
    //@ decreases name.length - i
    if (!isPortableChar(name.slice(i, i + 1))) portable = false;
    i = i + 1;
  }
  return portable;
}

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

/**
 * Whether a Linux may install a build whose parts need glibc `floors`: only when it has a glibc, `host`, and that is at
 * least every floor. A build with no floor needs none.
 */
export function glibcAllows(hasHost: boolean, host: string, floors: string[]): boolean {
  // The floor rule installs a Linux build only on a machine with a glibc at least each floor its parts name, and on any Linux when they name none
  //@ type k nat
  //@ ensures \result <==> ((floors.length === 0 || hasHost) && forall(j: nat, j < floors.length ==> atLeastFrom(host, floors[j], 0)))
  if (floors.length === 0) return true;
  if (!hasHost) return false;
  let allowed = true;
  let k = 0;
  while (k < floors.length) {
    //@ invariant k <= floors.length
    //@ invariant allowed <==> forall(j: nat, j < k ==> atLeastFrom(host, floors[j], 0))
    //@ decreases floors.length - k
    if (!glibcAtLeast(host, floors[k]!)) allowed = false;
    k = k + 1;
  }
  return allowed;
}

/**
 * What a stop for the failed install of `tool` at `version` says to do. Its install downloads from `hosts`, which the
 * machine's network or sandbox must allow; otherwise `remedy` when the tool names one. On Windows, the failure quoted
 * may instead be the tool's own install refusing Windows at its pin: a unit that needs such a tool is checked on Linux.
 */
export function installRemedy(tool: string, version: string, hosts: string[], hasRemedy: boolean, remedy: string, windows: boolean): string {
  // The remedy rule names every host the install downloads from and says to allow them, then the tool's own remedy or pdd-setup, and on Windows first says to check the unit on Linux
  //@ ensures !windows ==> \result === "Its install downloads from " + hosts.join(", ") + ": when a network or sandbox blocks them, allow them; otherwise " + (hasRemedy ? remedy : "check the network, or install it with pdd-setup") + ". Then run this again."
  //@ ensures windows ==> \result === "This is Windows, and its install ran here as it is: when what it said is " + tool + " " + version + " itself not installing on Windows, check this unit on Linux, such as in WSL. " + "Its install downloads from " + hosts.join(", ") + ": when a network or sandbox blocks them, allow them; otherwise " + (hasRemedy ? remedy : "check the network, or install it with pdd-setup") + ". Then run this again."
  const network = "Its install downloads from " + hosts.join(", ") + ": when a network or sandbox blocks them, allow them; otherwise " + (hasRemedy ? remedy : "check the network, or install it with pdd-setup") + ". Then run this again.";
  if (!windows) return network;
  return "This is Windows, and its install ran here as it is: when what it said is " + tool + " " + version + " itself not installing on Windows, check this unit on Linux, such as in WSL. " + network;
}

// The spot functions: exact answers, each proved from the rules' contracts alone, and each run by install-rules.test.ts,
// which holds their refuted twins. They sit here, beside the pure functions the contracts name, so the contracts never
// have to be carried into another module. Each holds the rules' answers in a `let`, which lsc translates as a step of a
// method, so its proof sees each rule only through the rule's contract, never its body.

// pdd_spot: a pin's names are each one path component, dots inside a name included; an empty name, . and .., and a name with / or \ aren't.
//@ ensures \result.length === 11
//@ ensures \result[0] === true
//@ ensures \result[1] === false
//@ ensures \result[2] === true
//@ ensures \result[3] === false
//@ ensures \result[4] === true
//@ ensures \result[5] === false
//@ ensures \result[6] === true
//@ ensures \result[7] === false
//@ ensures \result[8] === true
//@ ensures \result[9] === false
//@ ensures \result[10] === true
export function spotFolders(): boolean[] {
  let answers = [isOneFolder("verus"), isOneFolder(""), isOneFolder("0.2026.11.29.f823b28"), isOneFolder("."), isOneFolder("..."), isOneFolder(".."), isOneFolder(".hidden"), isOneFolder("a/b"), isOneFolder("1.100.0"), isOneFolder("a\\b"), isOneFolder("lean4")];
  return answers;
}

// pdd_spot: a pin's names are portable, com10 included; a Windows device name in either case, with or without an extension, a trailing dot, a colon, a trailing space and a capital aren't.
//@ ensures \result.length === 17
//@ ensures \result[0] === true
//@ ensures \result[1] === false
//@ ensures \result[2] === true
//@ ensures \result[3] === false
//@ ensures \result[4] === true
//@ ensures \result[5] === false
//@ ensures \result[6] === true
//@ ensures \result[7] === false
//@ ensures \result[8] === true
//@ ensures \result[9] === false
//@ ensures \result[10] === true
//@ ensures \result[11] === false
//@ ensures \result[12] === true
//@ ensures \result[13] === false
//@ ensures \result[14] === true
//@ ensures \result[15] === false
//@ ensures \result[16] === true
export function spotPortableNames(): boolean[] {
  let answers = [isPortableName("verus"), isPortableName("prn"), isPortableName("0.2026.11.29.f823b28"), isPortableName("nul.txt"), isPortableName("v4.34.0"), isPortableName("COM1"), isPortableName("pal-csharp"), isPortableName("1.2."), isPortableName("x+y_z"), isPortableName("a:b"), isPortableName("com10"), isPortableName("x "), isPortableName("lean4"), isPortableName("Widget"), isPortableName("tla2tools"), isPortableName("lpt9"), isPortableName("apalache")];
  return answers;
}

// pdd_spot: a newer glibc is at least an older floor, and an older one isn't, the same glibc included.
//@ ensures \result.length === 3
//@ ensures \result[0] === true
//@ ensures \result[1] === false
//@ ensures \result[2] === true
export function spotNewerAndOlder(): boolean[] {
  let answers = [glibcAtLeast("2.39", "2.38"), glibcAtLeast("2.35", "2.38"), glibcAtLeast("2.38", "2.38")];
  return answers;
}

// pdd_spot: fields compare as numbers, not as text: 2.4 is older than 2.38, 2.038 is 2.38, 2.19 is older than 2.20, and 10 is newer than 9.
//@ ensures \result.length === 5
//@ ensures \result[0] === true
//@ ensures \result[1] === false
//@ ensures \result[2] === true
//@ ensures \result[3] === false
//@ ensures \result[4] === true
export function spotNumbersNotText(): boolean[] {
  let answers = [glibcAtLeast("2.38", "2.4"), glibcAtLeast("2.4", "2.38"), glibcAtLeast("2.038", "2.38"), glibcAtLeast("2.19", "2.20"), glibcAtLeast("10", "9")];
  return answers;
}

// pdd_spot: a missing field is 0, so 2 and 2.0 are each at least the other, a third field counts, and an empty version is 0.
//@ ensures \result.length === 5
//@ ensures \result[0] === true
//@ ensures \result[1] === false
//@ ensures \result[2] === true
//@ ensures \result[3] === false
//@ ensures \result[4] === true
export function spotMissingFieldIsZero(): boolean[] {
  let answers = [glibcAtLeast("2", "2.0"), glibcAtLeast("2", "2.1"), glibcAtLeast("2.0", "2"), glibcAtLeast("", "0.1"), glibcAtLeast("2.38.1", "2.38")];
  return answers;
}

// pdd_spot: a field that isn't digits fails the comparison on either side when the comparison reaches it, and not when an earlier field decided it.
//@ ensures \result.length === 7
//@ ensures \result[0] === true
//@ ensures \result[1] === false
//@ ensures \result[2] === true
//@ ensures \result[3] === false
//@ ensures \result[4] === true
//@ ensures \result[5] === false
//@ ensures \result[6] === true
export function spotUnreadableFieldFails(): boolean[] {
  let answers = [glibcAtLeast("3.x", "2.38"), glibcAtLeast("3.x", "3.0"), glibcAtLeast("2.38", "1.y"), glibcAtLeast("2.38", "2.y"), glibcAtLeast("2.x", "1.0"), glibcAtLeast("2.38", "2.38-1"), glibcAtLeast("9.x.y", "2.38")];
  return answers;
}

// pdd_spot: a build that names no glibc installs on any Linux, one found or not.
//@ ensures \result === true
export function spotNoFloors(): boolean {
  const floors: string[] = [];
  let allowed = glibcAllows(false, "", floors);
  return allowed;
}

// pdd_spot: a build that names a glibc doesn't install where no glibc is found.
//@ ensures \result === false
export function spotNoGlibcFound(): boolean {
  let allowed = glibcAllows(false, "", ["2.17"]);
  return allowed;
}

// pdd_spot: a build in parts installs only on a glibc at least the floor of every part, in either order.
//@ ensures \result.length === 4
//@ ensures \result[0] === false
//@ ensures \result[1] === true
//@ ensures \result[2] === false
//@ ensures \result[3] === true
export function spotEveryFloor(): boolean[] {
  let answers = [glibcAllows(true, "2.35", ["2.17", "2.38"]), glibcAllows(true, "2.38", ["2.17", "2.38"]), glibcAllows(true, "2.35", ["2.38", "2.17"]), glibcAllows(true, "2.39", ["2.38", "2.17"])];
  return answers;
}

// pdd_spot: a failed install elsewhere than Windows names its hosts and the default remedy.
//@ ensures \result === "Its install downloads from github.com, apt.llvm.org: when a network or sandbox blocks them, allow them; otherwise check the network, or install it with pdd-setup. Then run this again."
export function spotRemedyElsewhere(): string {
  let text = installRemedy("pal", "124d56f8", ["github.com", "apt.llvm.org"], false, "", false);
  return text;
}

// pdd_spot: a tool's own remedy replaces the default one.
//@ ensures \result === "Its install downloads from registry.npmjs.org: when a network or sandbox blocks them, allow them; otherwise run this again online. Then run this again."
export function spotOwnRemedy(): string {
  let text = installRemedy("lemmascript", "0.6.19", ["registry.npmjs.org"], true, "run this again online", false);
  return text;
}

// pdd_spot: on Windows the remedy first says the failure may be the tool's own, and to check the unit on Linux.
//@ ensures \result === "This is Windows, and its install ran here as it is: when what it said is pal 124d56f8 itself not installing on Windows, check this unit on Linux, such as in WSL. Its install downloads from github.com: when a network or sandbox blocks them, allow them; otherwise check the network, or install it with pdd-setup. Then run this again."
export function spotRemedyOnWindows(): string {
  let text = installRemedy("pal", "124d56f8", ["github.com"], false, "", true);
  return text;
}
