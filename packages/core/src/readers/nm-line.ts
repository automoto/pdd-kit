/**
 * The grammar of one line of an `nm -P` listing, and what its letter says of the symbol, as plain functions of text with
 * no regular expression and no table, so each is proved as written. readers/nm.ts reads every `nm -P` listing through
 * them.
 */

/** Whether `c` is a letter `nm -P` prints for a definition another object can't override. */
export function isStrongLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
  //@ ensures \result <==> (c === "T" || c === "D" || c === "B" || c === "R" || c === "G" || c === "S" || c === "A")
  return c === "T" || c === "D" || c === "B" || c === "R" || c === "G" || c === "S" || c === "A";
}

/** Whether `c` is a letter `nm -P` prints for a definition any strong one overrides: a weak one, or a common one. */
export function isWeakLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
  //@ ensures \result <==> (c === "W" || c === "V" || c === "C" || c === "c")
  return c === "W" || c === "V" || c === "C" || c === "c";
}

/** Whether `c` is a letter `nm -P` prints for a symbol the object needs from another one. */
export function isUndefinedLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
  //@ ensures \result <==> (c === "U" || c === "w" || c === "v")
  return c === "U" || c === "w" || c === "v";
}

/** Whether `c` is a letter `nm -P` prints for a definition only its own object's file sees. */
export function isLocalLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
  //@ ensures \result <==> (c === "t" || c === "d" || c === "b" || c === "r" || c === "g" || c === "s" || c === "a")
  return c === "t" || c === "d" || c === "b" || c === "r" || c === "g" || c === "s" || c === "a";
}

/**
 * Whether `c` is a letter GNU or LLVM `nm -P` documents: one of the four classes above, or one whose binding the letter
 * doesn't tell (`i` an indirect function, `I` an indirect reference, `N` and `n` debugging, `p` a stack unwind section,
 * `u` a unique global, `-` a stabs symbol, `?` one nm can't place).
 */
export function isNmLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
  //@ ensures \result <==> (isStrongLetter(c) || isWeakLetter(c) || isUndefinedLetter(c) || isLocalLetter(c) || c === "i" || c === "I" || c === "N" || c === "n" || c === "p" || c === "u" || c === "-" || c === "?")
  return isStrongLetter(c) || isWeakLetter(c) || isUndefinedLetter(c) || isLocalLetter(c)
    || c === "i" || c === "I" || c === "N" || c === "n" || c === "p" || c === "u" || c === "-" || c === "?";
}

/**
 * What the link makes of a symbol with the ELF `nm -P` letter `c`: `strong`, `weak`, `undefined`, `local`, or `unknown`
 * for a letter that doesn't tell its binding and for any other text.
 */
export function symbolClass(c: string): string {
  // Any text reads as a strong, weak, undefined or local nm -P letter exactly as the ELF letter table GNU and LLVM nm document lists it, and as unknown otherwise.
  //@ ensures \result === "strong" <==> isStrongLetter(c)
  //@ ensures \result === "weak" <==> isWeakLetter(c)
  //@ ensures \result === "undefined" <==> isUndefinedLetter(c)
  //@ ensures \result === "local" <==> isLocalLetter(c)
  //@ ensures \result === "unknown" <==> !(isStrongLetter(c) || isWeakLetter(c) || isUndefinedLetter(c) || isLocalLetter(c))
  if (isStrongLetter(c)) return "strong";
  if (isWeakLetter(c)) return "weak";
  if (isUndefinedLetter(c)) return "undefined";
  if (isLocalLetter(c)) return "local";
  return "unknown";
}

/** Whether `c` is one hexadecimal digit, of either case. */
export function isHexDigit(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f" || c >= "A" && c <= "F"))
  return c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f" || c >= "A" && c <= "F");
}

/**
 * One line of an `nm -P` listing, read: `ok` when it is one symbol; the spaces before it (`at`), its `name`, its `letter`,
 * and its `value` and `size` in hex, each empty when nm prints none. Every field is read whatever `ok` is, as the
 * contract states it, so a line is read as a symbol exactly when its fields make it one. The fields count the host's
 * characters, Unicode scalars as proved and UTF-16 units in Node, so a refused line's fields can differ between the two
 * (an astral character where the letter is); a line read is the same in both.
 */
export interface PosixLine {
  ok: boolean;
  at: number; //@ type nat
  name: string;
  letter: string;
  value: string;
  size: string;
}

/**
 * A line of `nm -P` as nm prints one symbol: spaces, its name (no space in it), one space and a letter nm documents, then
 * nothing, or a space and its value in hex, or that and a space and its size in hex, then spaces. A symbol nm prints with
 * no value is one the object needs from another: a definition always has its address, so one without is not read.
 */
export function readPosixLine(line: string): PosixLine {
  //@ type at nat
  //@ type end nat
  //@ type valueEnd nat
  //@ type sizeEnd nat
  //@ type i nat
  // Any line of text reads as an nm -P symbol exactly when it is spaces, a name, a space, an nm letter, a hex value with an optional hex size or neither, then spaces, with a value unless it is needed.
  //@ ensures \result.at <= line.length && forall(i: nat, i < \result.at ==> line.slice(i, i + 1) === " ") && (\result.at === line.length || line.slice(\result.at, \result.at + 1) !== " ")
  //@ ensures \result.at + \result.name.length <= line.length && \result.name === line.slice(\result.at, \result.at + \result.name.length)
  //@ ensures forall(i: nat, \result.at <= i && i < \result.at + \result.name.length ==> line.slice(i, i + 1) !== " ") && (\result.at + \result.name.length === line.length || line.slice(\result.at + \result.name.length, \result.at + \result.name.length + 1) === " ")
  //@ ensures \result.letter === line.slice(\result.at + \result.name.length + 1, \result.at + \result.name.length + 2)
  //@ ensures (\result.at + \result.name.length + 2 < line.length && line.slice(\result.at + \result.name.length + 2, \result.at + \result.name.length + 3) === " ") ==> \result.at + \result.name.length + 3 + \result.value.length <= line.length && \result.value === line.slice(\result.at + \result.name.length + 3, \result.at + \result.name.length + 3 + \result.value.length) && forall(i: nat, i < \result.value.length ==> isHexDigit(\result.value.slice(i, i + 1))) && (\result.at + \result.name.length + 3 + \result.value.length === line.length || !isHexDigit(line.slice(\result.at + \result.name.length + 3 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length)))
  //@ ensures !(\result.at + \result.name.length + 2 < line.length && line.slice(\result.at + \result.name.length + 2, \result.at + \result.name.length + 3) === " ") ==> \result.value === ""
  //@ ensures (\result.value !== "" && \result.at + \result.name.length + 3 + \result.value.length < line.length && line.slice(\result.at + \result.name.length + 3 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length) === " ") ==> \result.at + \result.name.length + 4 + \result.value.length + \result.size.length <= line.length && \result.size === line.slice(\result.at + \result.name.length + 4 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length + \result.size.length) && forall(i: nat, i < \result.size.length ==> isHexDigit(\result.size.slice(i, i + 1))) && (\result.at + \result.name.length + 4 + \result.value.length + \result.size.length === line.length || !isHexDigit(line.slice(\result.at + \result.name.length + 4 + \result.value.length + \result.size.length, \result.at + \result.name.length + 5 + \result.value.length + \result.size.length)))
  //@ ensures !(\result.value !== "" && \result.at + \result.name.length + 3 + \result.value.length < line.length && line.slice(\result.at + \result.name.length + 3 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length) === " ") ==> \result.size === ""
  //@ ensures \result.value === "" ==> (\result.ok <==> (\result.name.length > 0 && \result.at + \result.name.length + 2 <= line.length && isUndefinedLetter(\result.letter) && forall(i: nat, \result.at + \result.name.length + 2 <= i && i < line.length ==> line.slice(i, i + 1) === " ")))
  //@ ensures \result.value !== "" && \result.size === "" ==> (\result.ok <==> (\result.name.length > 0 && isNmLetter(\result.letter) && forall(i: nat, \result.at + \result.name.length + 3 + \result.value.length <= i && i < line.length ==> line.slice(i, i + 1) === " ")))
  //@ ensures \result.size !== "" ==> (\result.ok <==> (\result.name.length > 0 && isNmLetter(\result.letter) && forall(i: nat, \result.at + \result.name.length + 4 + \result.value.length + \result.size.length <= i && i < line.length ==> line.slice(i, i + 1) === " ")))
  let at = 0;
  while (at < line.length && line.slice(at, at + 1) === " ") {
    //@ invariant at <= line.length
    //@ invariant forall(i: nat, i < at ==> line.slice(i, i + 1) === " ")
    //@ decreases line.length - at
    at = at + 1;
  }
  let end = at;
  while (end < line.length && line.slice(end, end + 1) !== " ") {
    //@ invariant at <= end && end <= line.length
    //@ invariant forall(i: nat, at <= i && i < end ==> line.slice(i, i + 1) !== " ")
    //@ decreases line.length - end
    end = end + 1;
  }
  const letter = line.slice(end + 1, end + 2);
  // The value: the hex digits after the space after the letter, all of them.
  let valueEnd = end + 3;
  let value = "";
  if (end + 2 < line.length && line.slice(end + 2, end + 3) === " ") {
    const first = isHexDigit(line.slice(valueEnd, valueEnd + 1));
    let hex = valueEnd < line.length && first;
    while (hex) {
      //@ invariant end + 3 <= valueEnd && valueEnd <= line.length
      //@ invariant forall(i: nat, end + 3 <= i && i < valueEnd ==> isHexDigit(line.slice(i, i + 1)))
      //@ invariant hex <==> (valueEnd < line.length && isHexDigit(line.slice(valueEnd, valueEnd + 1)))
      //@ decreases line.length - valueEnd
      valueEnd = valueEnd + 1;
      const next = isHexDigit(line.slice(valueEnd, valueEnd + 1));
      hex = valueEnd < line.length && next;
    }
    value = line.slice(end + 3, valueEnd);
  }
  // The size: the hex digits after the space after the value, all of them.
  let sizeEnd = valueEnd + 1;
  let size = "";
  if (value !== "" && valueEnd < line.length && line.slice(valueEnd, valueEnd + 1) === " ") {
    const sizeFirst = isHexDigit(line.slice(sizeEnd, sizeEnd + 1));
    let sizeHex = sizeEnd < line.length && sizeFirst;
    while (sizeHex) {
      //@ invariant valueEnd + 1 <= sizeEnd && sizeEnd <= line.length
      //@ invariant forall(i: nat, valueEnd + 1 <= i && i < sizeEnd ==> isHexDigit(line.slice(i, i + 1)))
      //@ invariant sizeHex <==> (sizeEnd < line.length && isHexDigit(line.slice(sizeEnd, sizeEnd + 1)))
      //@ decreases line.length - sizeEnd
      sizeEnd = sizeEnd + 1;
      const sizeNext = isHexDigit(line.slice(sizeEnd, sizeEnd + 1));
      sizeHex = sizeEnd < line.length && sizeNext;
    }
    size = line.slice(valueEnd + 1, sizeEnd);
  }
  // Only spaces may follow what was read.
  let blank = true;
  const rest = value === "" ? end + 2 : size === "" ? valueEnd : sizeEnd;
  let i = rest;
  while (i < line.length) {
    //@ invariant rest <= i && i <= line.length || rest >= line.length && i === rest
    //@ invariant blank <==> forall(k: nat, rest <= k && k < i ==> line.slice(k, k + 1) === " ")
    //@ decreases line.length - i
    if (line.slice(i, i + 1) !== " ") blank = false;
    i = i + 1;
  }
  const nmLetter = isNmLetter(letter);
  const neededLetter = isUndefinedLetter(letter);
  const ok = end > at && end + 2 <= line.length && nmLetter && blank && (value !== "" || neededLetter);
  return { ok, at, name: line.slice(at, end), letter, value, size };
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by nm-line.test.ts. They sit
// here, beside the helpers their contracts name: lsc 0.6.6 writes an imported function's contract into another module
// with those helpers unqualified and without their module, so a spot in nm-line.test.ts can't build.

// pdd_spot: T, a global function or data, is a strong definition.
//@ ensures \result === "strong"
export function spotStrongT(): string {
  return symbolClass("T");
}

// pdd_spot: W, a weak definition, is weak.
//@ ensures \result === "weak"
export function spotWeakW(): string {
  return symbolClass("W");
}

// pdd_spot: w, a weak reference, is one the object needs.
//@ ensures \result === "undefined"
export function spotUndefinedWeakReference(): string {
  return symbolClass("w");
}

// pdd_spot: t, a static function, is local.
//@ ensures \result === "local"
export function spotLocalT(): string {
  return symbolClass("t");
}

// pdd_spot: i, an indirect function, tells no binding, so it is unknown.
//@ ensures \result === "unknown"
export function spotIndirectUnknown(): string {
  return symbolClass("i");
}

// pdd_spot: u, a unique global, tells no binding either.
//@ ensures \result === "unknown"
export function spotUniqueUnknown(): string {
  return symbolClass("u");
}

// pdd_spot: two letters are no letter nm prints.
//@ ensures \result === "unknown"
export function spotTwoLettersUnknown(): string {
  return symbolClass("TT");
}

// pdd_spot: a line GNU nm prints for a defined symbol reads as its name, letter, value and size.
//@ ensures \result.ok === true && \result.at === 0 && \result.name === "strong_fn" && \result.letter === "T" && \result.value === "0" && \result.size === "f"
export function spotDefinedLine(): PosixLine {
  return readPosixLine("strong_fn T 0 f");
}

// pdd_spot: the value is every hex digit before the space after it, never a prefix of them.
//@ ensures \result.ok === true && \result.value === "1e" && \result.size === "f"
export function spotWholeValue(): PosixLine {
  return readPosixLine("weak_fn W 1e f");
}

// pdd_spot: a line GNU nm prints for a symbol the object needs, padded with spaces where a value would be, reads with no value.
//@ ensures \result.ok === true && \result.name === "undef_fn" && \result.letter === "U" && \result.value === "" && \result.size === ""
export function spotUndefinedPadded(): PosixLine {
  return readPosixLine("undef_fn U         ");
}

// pdd_spot: LLVM nm's line for the same symbol, with a value and size of 0, reads too.
//@ ensures \result.ok === true && \result.name === "undef_fn" && \result.letter === "U" && \result.value === "0" && \result.size === "0"
export function spotUndefinedZeros(): PosixLine {
  return readPosixLine("undef_fn U 0 0");
}

// pdd_spot: spaces before the name are read past.
//@ ensures \result.ok === true && \result.at === 2 && \result.name === "f" && \result.value === "10" && \result.size === ""
export function spotLeadingSpaces(): PosixLine {
  return readPosixLine("  f T 10");
}

// pdd_spot: a weak definition with no value isn't read, since only a symbol the object needs has none.
//@ ensures \result === false
export function spotDefinitionWithoutValue(): boolean {
  const read = readPosixLine("weak_fn W");
  return read.ok;
}

// pdd_spot: a letter nm doesn't document isn't read.
//@ ensures \result === false
export function spotUndocumentedLetter(): boolean {
  const read = readPosixLine("f Z 0 0");
  return read.ok;
}

// pdd_spot: a name with a space in it isn't read as a shorter name.
//@ ensures \result === false
export function spotNameWithSpaces(): boolean {
  const read = readPosixLine("name with spaces T 0 0");
  return read.ok;
}

// pdd_spot: what follows the letter is spaces and hex digits only.
//@ ensures \result === false
export function spotTextAfterValue(): boolean {
  const read = readPosixLine("f T 0 zz");
  return read.ok;
}
