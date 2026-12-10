/**
 * The rules that turn what a plan writes about a unit into the paths, settings and names the backends use, apart from
 * the I/O and tables around them so that they are proved with LemmaScript. The proofs read strings as Unicode
 * characters and Node reads them as UTF-16 code units; they agree on every well-formed string, and the tests check
 * lone surrogates in Node.
 */

/** Whether `c` is one of the digits 0 to 9, all a line range or anchor allows. */
//@ pure
export function isLocationDigit(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isLocationDigit(c)
  return c.length === 1 && "0123456789".indexOf(c) >= 0;
}

/**
 * Whether `text` from `i` to its end is a line range's numbers: digits, then any number of `-` or `:` each followed by
 * digits. `digits` says whether digits were read since the start or the last `-` or `:`.
 */
//@ pure
export function locationRangeFrom(text: string, i: number, digits: boolean): boolean {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return digits;
  const c = text.slice(i, i + 1);
  if (isLocationDigit(c)) return locationRangeFrom(text, i + 1, true);
  if (digits && (c === "-" || c === ":")) return locationRangeFrom(text, i + 1, false);
  return false;
}

/**
 * Whether `text` from `i` to its end is an anchor's lines after its `#L`: digits, then optionally `-`, an optional `L`
 * and digits. `state` is 0 before any digit, 1 in the first digits, 2 after the `-`, 3 after its `L` and 4 in the
 * second digits.
 */
//@ pure
export function locationAnchorFrom(text: string, i: number, state: number): boolean {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return state === 1 || state === 4;
  const c = text.slice(i, i + 1);
  const next = state <= 1 ? 1 : 4;
  if (isLocationDigit(c)) return locationAnchorFrom(text, i + 1, next);
  if (c === "-" && state === 1) return locationAnchorFrom(text, i + 1, 2);
  if (c === "L" && state === 2) return locationAnchorFrom(text, i + 1, 3);
  return false;
}

/** Whether a line range (`:18-27`) or an anchor (`#L18-L27`) starts at `i` and runs to the end of `text`. */
//@ pure
export function locationAt(text: string, i: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === locationAt(text, i)
  //@ type i nat
  return (text.slice(i, i + 1) === ":" && locationRangeFrom(text, i + 1, false)) || (text.slice(i, i + 2) === "#L" && locationAnchorFrom(text, i + 2, 0));
}

/** Whether `text` from `start` to its end is a line range's numbers, as `locationRangeFrom` says, read in one loop that stops at the first character that can't follow. */
export function rangeRunsFrom(text: string, start: number): boolean {
  //@ type start nat
  //@ type pos nat
  // Note: the rule itself, read with a loop so that a long text can't exhaust the stack.
  //@ ensures \result === locationRangeFrom(text, start, false)
  let alive = true;
  let digits = false;
  let pos = start;
  while (pos < text.length && alive) {
    //@ invariant locationRangeFrom(text, start, false) === (alive && locationRangeFrom(text, pos, digits))
    //@ decreases text.length - pos
    const c = text.slice(pos, pos + 1);
    if (isLocationDigit(c)) digits = true;
    else if (digits && (c === "-" || c === ":")) digits = false;
    else alive = false;
    pos = pos + 1;
  }
  return alive && digits;
}

/** Whether `text` from `start` to its end is an anchor's lines after its `#L`, as `locationAnchorFrom` says, read in one loop that stops at the first character that can't follow. */
export function anchorRunsFrom(text: string, start: number): boolean {
  //@ type start nat
  //@ type pos nat
  // Note: the rule itself, read with a loop so that a long text can't exhaust the stack.
  //@ ensures \result === locationAnchorFrom(text, start, 0)
  let alive = true;
  let state = 0;
  let pos = start;
  while (pos < text.length && alive) {
    //@ invariant locationAnchorFrom(text, start, 0) === (alive && locationAnchorFrom(text, pos, state))
    //@ decreases text.length - pos
    const c = text.slice(pos, pos + 1);
    const next = state <= 1 ? 1 : 4;
    if (isLocationDigit(c)) state = next;
    else if (c === "-" && state === 1) state = 2;
    else if (c === "L" && state === 2) state = 3;
    else alive = false;
    pos = pos + 1;
  }
  return alive && (state === 1 || state === 4);
}

/** Whether a line range or an anchor starts at `i` and runs to the end of `text`, as `locationAt` says, read with loops. */
export function locationStartsAt(text: string, i: number): boolean {
  //@ type i nat
  // Note: the rule itself, read with loops so that a long text can't exhaust the stack.
  //@ ensures \result === locationAt(text, i)
  const range = text.slice(i, i + 1) === ":" && rangeRunsFrom(text, i + 1);
  const anchor = text.slice(i, i + 2) === "#L" && anchorRunsFrom(text, i + 2);
  return range || anchor;
}

/** `text` without the line range or anchor an agent may write after a file's path. */
export function withoutLocation(text: string): string {
  //@ type pos nat
  //@ type cut nat
  // A unit's file is its path without the line range or anchor an agent may write after it, the text before the first place one starts
  //@ ensures exists(k: nat, k <= text.length && \result === text.slice(0, k) && (k === text.length || locationAt(text, k)) && forall(j: nat, j < k ==> !locationAt(text, j)))
  let cut = text.length;
  let pos = 0;
  while (pos < text.length) {
    //@ invariant pos <= text.length
    //@ invariant cut === text.length || (cut < pos && locationAt(text, cut))
    //@ invariant forall(j: nat, j < pos && j < cut ==> !locationAt(text, j))
    //@ decreases text.length - pos
    if (cut === text.length && locationStartsAt(text, pos)) cut = pos;
    pos = pos + 1;
  }
  return text.slice(0, cut);
}

/** Whether a test folder's name, test, tests or __tests__, starts at `i` of `path`, at its start or after a `/`, with a `/` after it. */
//@ pure
export function testFolderAt(path: string, i: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === testFolderAt(path, i)
  //@ type i nat
  return (i === 0 || path.slice(i - 1, i) === "/") && (path.slice(i, i + 5) === "test/" || path.slice(i, i + 6) === "tests/" || path.slice(i, i + 10) === "__tests__/");
}

/** Where the last name of `path`'s first `n` characters starts: just after its last `/`, or 0 when there is none. */
//@ pure
export function lastNameStart(path: string, n: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === lastNameStart(path, n)
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  if (path.slice(n - 1, n) === "/") return n;
  return lastNameStart(path, n - 1);
}

/** Where the last `.` of `name`'s first `n` characters is, or -1 when there is none. */
//@ pure
export function lastDotIn(name: string, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0 - 1;
  if (name.slice(n - 1, n) === ".") return n - 1;
  return lastDotIn(name, n - 1);
}

/** Whether a file's name marks a test: it starts with test_, or _test, .test or .spec comes right before its last `.` and something follows that `.`. */
//@ pure
export function isTestName(name: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isTestName(name)
  if (name.slice(0, 5) === "test_") return true;
  const dot = lastDotIn(name, name.length);
  if (dot < 5 || dot + 1 >= name.length) return false;
  const before = name.slice(dot - 5, dot);
  return before === "_test" || before === ".test" || before === ".spec";
}

/** Whether a file's name marks a test, as `isTestName` says, finding its last `.` with a loop. */
export function testName(name: string): boolean {
  //@ type pos nat
  // Note: the rule itself, read with a loop so that a long name can't exhaust the stack.
  //@ ensures \result === isTestName(name)
  let dot = 0 - 1;
  let pos = 0;
  while (pos < name.length) {
    //@ invariant pos <= name.length
    //@ invariant dot === lastDotIn(name, pos)
    //@ decreases name.length - pos
    if (name.slice(pos, pos + 1) === ".") dot = pos;
    pos = pos + 1;
  }
  if (name.slice(0, 5) === "test_") return true;
  if (dot < 5 || dot + 1 >= name.length) return false;
  const before = name.slice(dot - 5, dot);
  return before === "_test" || before === ".test" || before === ".spec";
}

/** Whether `path`, a unit's file without its line range, is a test by the usual conventions. */
export function isTestPath(path: string): boolean {
  //@ type pos nat
  // A path is a test when a folder above it is named test, tests or __tests__, or its name starts with test_, or ends in _test, .test or .spec and one more extension
  //@ ensures \result === (exists(i: nat, i < path.length && testFolderAt(path, i)) || isTestName(path.slice(lastNameStart(path, path.length), path.length)))
  let byFolder = false;
  let nameStart = 0;
  let pos = 0;
  while (pos < path.length) {
    //@ invariant pos <= path.length
    //@ invariant byFolder === exists(i: nat, i < pos && testFolderAt(path, i))
    //@ invariant nameStart === lastNameStart(path, pos)
    //@ decreases path.length - pos
    if (testFolderAt(path, pos)) byFolder = true;
    if (path.slice(pos, pos + 1) === "/") nameStart = pos + 1;
    pos = pos + 1;
  }
  const byName = testName(path.slice(nameStart, path.length));
  return byFolder || byName;
}

/** Whether `part` appears in `text` at index `i` or after it, as JavaScript's `includes` finds it: the empty text appears everywhere. */
//@ pure
export function mentionsFrom(text: string, part: string, i: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === mentionsFrom(text, part, i)
  //@ type i nat
  //@ decreases text.length - i
  if (text.slice(i, i + part.length) === part) return true;
  if (i >= text.length) return false;
  return mentionsFrom(text, part, i + 1);
}

/** Whether `part` appears in `text`, as `mentionsFrom` from 0 says, read with a loop. */
export function mentions(text: string, part: string): boolean {
  //@ type pos nat
  // Note: the rule itself, read with a loop so that a long text can't exhaust the stack.
  //@ ensures \result === mentionsFrom(text, part, 0)
  let found = text.slice(0, part.length) === part;
  let pos = 0;
  while (pos < text.length) {
    //@ invariant pos <= text.length
    //@ invariant mentionsFrom(text, part, 0) === (found || mentionsFrom(text, part, pos))
    //@ invariant text.slice(pos, pos + part.length) === part ==> found
    //@ decreases text.length - pos
    pos = pos + 1;
    if (text.slice(pos, pos + part.length) === part) found = true;
  }
  return found;
}

/** The first of `paths` that `text` mentions, by its index, or -1 when it mentions none. */
export function firstMentioned(text: string, paths: string[]): number {
  //@ type pos nat
  // A unit's source written as a phrase names the first of the unit's files the phrase mentions, in the order the plan lists them
  //@ ensures \result >= 0 - 1 && \result < paths.length
  //@ ensures \result >= 0 ==> mentionsFrom(text, paths[\result], 0)
  //@ ensures forall(j: nat, j < paths.length && (\result < 0 || j < \result) ==> !mentionsFrom(text, paths[j], 0))
  let found = 0 - 1;
  let pos = 0;
  while (pos < paths.length) {
    //@ invariant pos <= paths.length
    //@ invariant found >= 0 - 1 && found < pos
    //@ invariant found >= 0 ==> mentionsFrom(text, paths[found], 0)
    //@ invariant forall(j: nat, j < pos && (found < 0 || j < found) ==> !mentionsFrom(text, paths[j], 0))
    //@ decreases paths.length - pos
    if (found < 0 && mentions(text, paths[pos]!)) found = pos;
    pos = pos + 1;
  }
  return found;
}

/** The first of `candidates` that is one of `keys`, by its index, or -1 when none is. */
export function exactSetting(candidates: string[], keys: string[]): number {
  //@ type pos nat
  // The exact setting is the first candidate that is a settings key, or no setting when none is
  //@ ensures \result >= 0 - 1 && \result < candidates.length
  //@ ensures \result >= 0 ==> keys.includes(candidates[\result])
  //@ ensures forall(j: nat, j < candidates.length && (\result < 0 || j < \result) ==> !keys.includes(candidates[j]))
  let found = 0 - 1;
  let pos = 0;
  while (pos < candidates.length) {
    //@ invariant pos <= candidates.length
    //@ invariant found >= 0 - 1 && found < pos
    //@ invariant found >= 0 ==> keys.includes(candidates[found])
    //@ invariant forall(j: nat, j < pos && (found < 0 || j < found) ==> !keys.includes(candidates[j]))
    //@ decreases candidates.length - pos
    if (found < 0 && keys.includes(candidates[pos]!)) found = pos;
    pos = pos + 1;
  }
  return found;
}

/** How long `key`'s first `n` characters are without the `/`s at their end. */
//@ pure
export function keyEnd(key: string, n: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === keyEnd(key, n)
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  if (key.slice(n - 1, n) === "/") return keyEnd(key, n - 1);
  return n;
}

/** Whether one of `paths`, from index `j`, starts with `start`. */
//@ pure
export function startsAnyFrom(start: string, paths: string[], j: number): boolean {
  //@ type j nat
  //@ decreases paths.length - j
  if (j >= paths.length) return false;
  if (paths[j]!.slice(0, start.length) === start) return true;
  return startsAnyFrom(start, paths, j + 1);
}

/** Whether `key`, without the `/`s at its end, is a folder that holds one of `paths`. */
//@ pure
export function folderKey(key: string, paths: string[]): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === folderKey(key, paths)
  return keyEnd(key, key.length) > 0 && startsAnyFrom(key.slice(0, keyEnd(key, key.length)) + "/", paths, 0);
}

/** How many UTF-16 code units `c`, one character of a string, takes: 2 for a character past U+FFFF, else 1. */
//@ pure
export function unitWidth(c: string): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === unitWidth(c)
  return c > "\uFFFF" ? 2 : 1;
}

/**
 * How many UTF-16 code units the first `n` characters of `text` take, as JavaScript's `length` counts them. Node reads
 * each code unit as a character no wider than U+FFFF, so there it is `n`; the proof reads characters, so it counts 2 for
 * each one past U+FFFF.
 */
//@ pure
export function widthOf(text: string, n: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === widthOf(text, n)
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  return widthOf(text, n - 1) + unitWidth(text.slice(n - 1, n));
}

/** How long `key` is without the `/`s at its end, in UTF-16 code units, as the settings were ranked before this rule. */
//@ pure
export function keyWidth(key: string): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === keyWidth(key)
  const trimmed = key.slice(0, keyEnd(key, key.length));
  return widthOf(trimmed, trimmed.length);
}

/** How long `key` is without the `/`s at its end, as `keyEnd` says, read with a loop. */
export function trimmedEnd(key: string): number {
  //@ type end nat
  // Note: the rule itself, read with a loop so that a long key can't exhaust the stack.
  //@ ensures \result === keyEnd(key, key.length)
  let end = key.length;
  while (end > 0 && key.slice(end - 1, end) === "/") {
    //@ invariant end <= key.length
    //@ invariant keyEnd(key, key.length) === keyEnd(key, end)
    //@ decreases end
    end = end - 1;
  }
  return end;
}

/** Whether `key` is a folder that holds one of `paths`, as `folderKey` says, read with loops. */
export function isFolderKey(key: string, paths: string[]): boolean {
  //@ type j nat
  // Note: the rule itself, read with loops so that a long key or many paths can't exhaust the stack.
  //@ ensures \result === folderKey(key, paths)
  const end = trimmedEnd(key);
  const start = key.slice(0, end) + "/";
  let found = false;
  let j = 0;
  while (j < paths.length) {
    //@ invariant j <= paths.length
    //@ invariant startsAnyFrom(start, paths, 0) === (found || startsAnyFrom(start, paths, j))
    //@ decreases paths.length - j
    if (paths[j]!.slice(0, start.length) === start) found = true;
    j = j + 1;
  }
  return end > 0 && found;
}

/** How long `key` is without the `/`s at its end in UTF-16 code units, as `keyWidth` says, read with loops. */
export function keyWidthOf(key: string): number {
  //@ type pos nat
  // Note: the rule itself, read with loops so that a long key can't exhaust the stack.
  //@ ensures \result === keyWidth(key)
  const trimmed = key.slice(0, trimmedEnd(key));
  let width = 0;
  let pos = 0;
  while (pos < trimmed.length) {
    //@ invariant pos <= trimmed.length
    //@ invariant width === widthOf(trimmed, pos)
    //@ decreases trimmed.length - pos
    width = width + unitWidth(trimmed.slice(pos, pos + 1));
    pos = pos + 1;
  }
  return width;
}

/** The key that is a folder holding one of `paths` and is longest in UTF-16 code units without its trailing `/`s, by its index in `keys`, the first of the longest, or -1 when none holds one. */
export function folderSetting(paths: string[], keys: string[]): number {
  //@ type pos nat
  // Otherwise the project setting is the folder key holding the unit's source path or one of its files that is longest in UTF-16 code units without its trailing slashes, the first in the settings
  //@ ensures \result >= 0 - 1 && \result < keys.length
  //@ ensures \result >= 0 ==> folderKey(keys[\result], paths)
  //@ ensures forall(k: nat, k < keys.length && folderKey(keys[k], paths) ==> \result >= 0 && keyWidth(keys[k]) <= keyWidth(keys[\result]))
  //@ ensures forall(k: nat, \result >= 0 && k < \result && folderKey(keys[k], paths) ==> keyWidth(keys[k]) < keyWidth(keys[\result]))
  let best = 0 - 1;
  let pos = 0;
  while (pos < keys.length) {
    //@ invariant pos <= keys.length
    //@ invariant best >= 0 - 1 && best < pos
    //@ invariant best >= 0 ==> folderKey(keys[best], paths)
    //@ invariant forall(k: nat, k < pos && folderKey(keys[k], paths) ==> best >= 0 && keyWidth(keys[k]) <= keyWidth(keys[best]))
    //@ invariant forall(k: nat, best >= 0 && k < best && folderKey(keys[k], paths) ==> keyWidth(keys[k]) < keyWidth(keys[best]))
    //@ decreases keys.length - pos
    const key = keys[pos]!;
    if (isFolderKey(key, paths) && (best < 0 || keyWidthOf(key) > keyWidthOf(keys[best]!))) best = pos;
    pos = pos + 1;
  }
  return best;
}

/** Whether `c` is an ASCII letter or digit, the characters a TLA+ module name is made of. */
//@ pure
export function isModuleChar(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isModuleChar(c)
  return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".indexOf(c) >= 0 && c.length === 1;
}

/** `c` as a capital: a lowercase ASCII letter's capital, and any other character as it is. */
//@ pure
export function capitalOf(c: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === capitalOf(c)
  const pos = "abcdefghijklmnopqrstuvwxyz".indexOf(c);
  if (c === "" || c.length !== 1 || pos < 0) return c;
  return "ABCDEFGHIJKLMNOPQRSTUVWXYZ".slice(pos, pos + 1);
}

/** The module name's characters from `name`'s first `n`: each letter or digit, the first of each word as a capital. */
//@ pure
export function moduleWordsPrefix(name: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  const c = name.slice(n - 1, n);
  if (!isModuleChar(c)) return moduleWordsPrefix(name, n - 1);
  const starts = n === 1 || !isModuleChar(name.slice(n - 2, n - 1));
  return moduleWordsPrefix(name, n - 1) + (starts ? capitalOf(c) : c);
}

/**
 * A unit's name as a TLA+ module name, the name of its folder and modules: its runs of ASCII letters and digits joined,
 * each run's first character capitalized if lowercase, so `send a Chat message` is `SendAChatMessage` and `foo 2pc` is
 * `Foo2pc`. A name that starts with a digit gets a `U` before it, since a module name may not be a number.
 */
export function tlaModuleName(name: string): string {
  //@ type pos nat
  // A unit's TLA+ module name joins its runs of ASCII letters and digits, each run's first character capitalized if lowercase, with U before it if it starts with a digit, and Unit if there is no run
  //@ ensures moduleWordsPrefix(name, name.length) === "" ==> \result === "Unit"
  //@ ensures moduleWordsPrefix(name, name.length) !== "" && isLocationDigit(moduleWordsPrefix(name, name.length).slice(0, 1)) ==> \result === "U" + moduleWordsPrefix(name, name.length)
  //@ ensures moduleWordsPrefix(name, name.length) !== "" && !isLocationDigit(moduleWordsPrefix(name, name.length).slice(0, 1)) ==> \result === moduleWordsPrefix(name, name.length)
  let words = "";
  let pos = 0;
  while (pos < name.length) {
    //@ invariant pos <= name.length
    //@ invariant words === moduleWordsPrefix(name, pos)
    //@ decreases name.length - pos
    const c = name.slice(pos, pos + 1);
    if (isModuleChar(c)) {
      if (pos === 0 || !isModuleChar(name.slice(pos - 1, pos))) words = words + capitalOf(c);
      else words = words + c;
    }
    pos = pos + 1;
  }
  if (words === "") return "Unit";
  if (isLocationDigit(words.slice(0, 1))) return "U" + words;
  return words;
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by unit-rules.test.ts.
// They sit here, beside the helpers their contracts name: lsc 0.6.6 writes an imported function's contract into another
// module with those helpers unqualified and without their module, so a spot in unit-rules.test.ts can't build.

// pdd_spot: a line range after the path is cut off.
//@ ensures \result === "src/a.c"
export function spotLineRangeCut(): string {
  return withoutLocation("src/a.c:18-27");
}

// pdd_spot: an anchor after the path is cut off.
//@ ensures \result === "src/a.c"
export function spotAnchorCut(): string {
  return withoutLocation("src/a.c#L18-L27");
}

// pdd_spot: a colon that no line number follows, such as a drive's, stays in the path.
//@ ensures \result === "C:/a.c"
export function spotDriveColonKept(): string {
  return withoutLocation("C:/a.c:3");
}

// pdd_spot: a colon at the end, with no number after it, is no line range.
//@ ensures \result === "src/a.c:"
export function spotBareColonKept(): string {
  return withoutLocation("src/a.c:");
}

// pdd_spot: a line range may join its numbers with a colon too.
//@ ensures \result === "src/a.c"
export function spotColonJoinedRange(): string {
  return withoutLocation("src/a.c:3:4");
}

// pdd_spot: a colon that a dash follows starts no line range.
//@ ensures \result === "src/a.c:-3"
export function spotDashFirstKept(): string {
  return withoutLocation("src/a.c:-3");
}

// pdd_spot: a line range's numbers may hold a 0.
//@ ensures \result === "src/a.c"
export function spotZeroInRange(): string {
  return withoutLocation("src/a.c:10");
}

// pdd_spot: an anchor to one line is cut off.
//@ ensures \result === "src/a.c"
export function spotOneLineAnchorCut(): string {
  return withoutLocation("src/a.c#L5");
}

// pdd_spot: an anchor's second line may leave out its L.
//@ ensures \result === "src/a.c"
export function spotAnchorWithoutSecondL(): string {
  return withoutLocation("src/a.c#L18-27");
}

// pdd_spot: an anchor that stops after its dash is no anchor.
//@ ensures \result === "src/a.c#L18-"
export function spotOpenAnchorKept(): string {
  return withoutLocation("src/a.c#L18-");
}

// pdd_spot: a file under a __tests__ folder is a test.
//@ ensures \result === true
export function spotTestsFolder(): boolean {
  return isTestPath("src/__tests__/a.ts");
}

// pdd_spot: a spec folder holds formal source, not tests.
//@ ensures \result === false
export function spotSpecFolderNotTest(): boolean {
  return isTestPath("spec/loans.rs");
}

// pdd_spot: a file named *.test.* is a test.
//@ ensures \result === true
export function spotTestName(): boolean {
  return isTestPath("src/a.test.ts");
}

// pdd_spot: .test with no extension after it is no test name.
//@ ensures \result === false
export function spotTestWithoutExtension(): boolean {
  return isTestPath("src/a.test");
}

// pdd_spot: a name that merely ends in test before its extension, such as contest.ts, is no test.
//@ ensures \result === false
export function spotContestNotTest(): boolean {
  return isTestPath("src/contest.ts");
}

// pdd_spot: a test folder at the path's start counts.
//@ ensures \result === true
export function spotTestFolderFirst(): boolean {
  return isTestPath("test/a.c");
}

// pdd_spot: a tests folder counts.
//@ ensures \result === true
export function spotTestsFolderNamed(): boolean {
  return isTestPath("lib/tests/a.c");
}

// pdd_spot: a file named test_* is a test.
//@ ensures \result === true
export function spotTestPrefix(): boolean {
  return isTestPath("src/test_a.py");
}

// pdd_spot: a file named *_test.* is a test.
//@ ensures \result === true
export function spotTestSuffix(): boolean {
  return isTestPath("src/a_test.go");
}

// pdd_spot: a file named *.spec.* is a test.
//@ ensures \result === true
export function spotSpecName(): boolean {
  return isTestPath("src/a.spec.ts");
}

// pdd_spot: a file named .test.* is a test, .test taking the whole name before the dot.
//@ ensures \result === true
export function spotDotTestName(): boolean {
  return isTestPath("src/.test.ts");
}

// pdd_spot: a name that ends in .test. has nothing after its last dot, so it is no test.
//@ ensures \result === false
export function spotTrailingDotNotTest(): boolean {
  return isTestPath("src/a.test.");
}

// pdd_spot: a phrase names the first file it mentions in the plan's order, not in its own.
//@ ensures \result === 0
export function spotPlanOrder(): number {
  return firstMentioned("f in src/a.ts, beside src/b.ts", ["src/b.ts", "src/a.ts"]);
}

// pdd_spot: a phrase that mentions none of the unit's files names none.
//@ ensures \result === 0 - 1
export function spotNoFileMentioned(): number {
  return firstMentioned("the parser", ["src/a.ts"]);
}

// pdd_spot: the unit's name comes before its files.
//@ ensures \result === 0
export function spotNameFirst(): number {
  return exactSetting(["Checksum", "lib/sum.c::checksum", "lib/sum.c", "lib/sum.c"], ["lib/sum.c", "Checksum"]);
}

// pdd_spot: of two folder keys, the one longer without its trailing / wins.
//@ ensures \result === 1
export function spotDeepestFolder(): number {
  return folderSetting(["lib/crypto/sum.c"], ["lib", "lib/crypto/"]);
}

// pdd_spot: a key matches whole folder names only.
//@ ensures \result === 1
export function spotWholeFolderNames(): number {
  return folderSetting(["lib/crypto/sum.c"], ["lib/cry", "lib"]);
}

// pdd_spot: of two keys for the same folder, the first in the settings wins.
//@ ensures \result === 0
export function spotFirstOfEqualFolders(): number {
  return folderSetting(["lib/sum.c"], ["lib/", "lib"]);
}

// pdd_spot: an emoji is two UTF-16 code units, as wide as two ASCII letters, so the first of the two keys wins.
//@ ensures \result === 0
export function spotAstralWidth(): number {
  return folderSetting(["\u{1F600}/a.ts", "ab/b.ts"], ["\u{1F600}", "ab"]);
}

// pdd_spot: a key that is only slashes names no folder.
//@ ensures \result === 0 - 1
export function spotSlashesNoFolder(): number {
  return folderSetting(["/lib/sum.c"], ["/", "//"]);
}

// pdd_spot: words run together, each starting with a capital.
//@ ensures \result === "SendAChatMessage"
export function spotModuleWords(): string {
  return tlaModuleName("send a Chat message");
}

// pdd_spot: a name that starts with a digit gets U before it.
//@ ensures \result === "U2pcCommit"
export function spotLeadingDigit(): string {
  return tlaModuleName("2pc commit");
}

// pdd_spot: a name with no letter or digit is Unit.
//@ ensures \result === "Unit"
export function spotNoWord(): string {
  return tlaModuleName("--");
}

// pdd_spot: a capital A is a letter like any other.
//@ ensures \result === "AToZ"
export function spotCapitalAKept(): string {
  return tlaModuleName("A to Z");
}

// pdd_spot: the capital rule leaves a text that isn't one character as it is.
//@ ensures \result === "ab"
export function spotCapitalOfTwoCharacters(): string {
  return capitalOf("ab");
}

// pdd_spot: a letter outside ASCII ends a word.
//@ ensures \result === "CafAuLait"
export function spotNonAsciiSplits(): string {
  return tlaModuleName("café au lait");
}
