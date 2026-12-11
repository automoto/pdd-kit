/**
 * The rules of the TypeScript marker scan, as functions of plain values. Each reads one line of a file and says
 * whether it holds one of the forms markers.ts reports, read exactly as the regular expressions it replaces read them.
 * `spaces` is the characters `\s` reads as spaces and `hidden` the characters a reader can't see; markers.ts passes
 * both in, splits the file into lines and reports what these find.
 */

/** Whether `c` is a character of `\w`: an ASCII letter, a digit or `_`. */
//@ pure
function isWordCharacter(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isWordCharacter(c)
  return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}

/** Whether `c` is an ASCII letter. */
//@ pure
function isLetter(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isLetter(c)
  return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz".indexOf(c) >= 0;
}

/** Whether `c` is an ASCII letter, `_` or `$`: a character an identifier can start with. */
//@ pure
function isIdentifierStart(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isIdentifierStart(c)
  return isLetter(c) || c === "_" || c === "$";
}

/** Whether `c` is a hexadecimal digit, either case. */
//@ pure
function isHexDigit(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isHexDigit(c)
  return c !== "" && "0123456789ABCDEFabcdef".indexOf(c) >= 0;
}

/** Where the run of characters of `chars` that starts at `p` in `line` ends. */
//@ pure
function runEnd(line: string, p: number, chars: string): number {
  //@ type p nat
  //@ type \result nat
  //@ decreases line.length - p
  if (p >= line.length || chars.indexOf(line.slice(p, p + 1)) < 0) return p;
  return runEnd(line, p + 1, chars);
}

/** The end of the run of characters of `chars` that starts at `p` in `line`, as {@link runEnd} says. */
function runEndOf(line: string, p: number, chars: string): number {
  //@ type p nat
  //@ type stop nat
  //@ type \result nat
  //@ ensures \result === runEnd(line, p, chars)
  let stop = p;
  while (stop < line.length && chars.indexOf(line.slice(stop, stop + 1)) >= 0) {
    //@ invariant stop >= p
    //@ invariant runEnd(line, stop, chars) === runEnd(line, p, chars)
    //@ decreases line.length - stop
    stop = stop + 1;
  }
  return stop;
}

/** Where the first `=` at or after `p` in `line` is, or the line's length when there is none. */
//@ pure
function equalsFrom(line: string, p: number): number {
  //@ type p nat
  //@ type \result nat
  //@ decreases line.length - p
  if (p >= line.length || line.slice(p, p + 1) === "=") return p;
  return equalsFrom(line, p + 1);
}

/** The first `=` at or after `p` in `line`, as {@link equalsFrom} says. */
function firstEquals(line: string, p: number): number {
  //@ type p nat
  //@ type stop nat
  //@ type \result nat
  //@ ensures \result === equalsFrom(line, p)
  let stop = p;
  while (stop < line.length && line.slice(stop, stop + 1) !== "=") {
    //@ invariant stop >= p
    //@ invariant equalsFrom(line, stop) === equalsFrom(line, p)
    //@ decreases line.length - stop
    stop = stop + 1;
  }
  return stop;
}

/**
 * The name of the `//@` annotation `line` starts with, or "" when it starts with none, as `^\s*\/\/@\s*([A-Za-z][\w-]*)`
 * reads it: spaces, `//@`, spaces, then a letter and the run of `[\w-]` it starts.
 */
//@ pure
export function annotationName(line: string, spaces: string): string {
  const lead = runEnd(line, 0, spaces);
  const name = runEnd(line, lead + 3, spaces);
  return line.slice(lead, lead + 3) === "//@" && isLetter(line.slice(name, name + 1))
    ? line.slice(name, runEnd(line, name, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-"))
    : "";
}

/** The name of the `//@` annotation `line` starts with, or "", as {@link annotationName} says. */
export function readAnnotation(line: string, spaces: string): string {
  // The TypeScript marker scan reads a line's annotation name, a letter and the letters, digits, underscores and hyphens after it, only when the line starts with spaces, //@ and spaces before it
  //@ ensures \result === annotationName(line, spaces)
  const lead = runEndOf(line, 0, spaces);
  if (line.slice(lead, lead + 3) !== "//@") return "";
  const name = runEndOf(line, lead + 3, spaces);
  if (!isLetter(line.slice(name, name + 1))) return "";
  return line.slice(name, runEndOf(line, name, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-"));
}

/** Whether `keyword` starts at `p` in `line` as a word's start: at the line's start, or after a character not of `\w`. */
//@ pure
function wordAt(line: string, p: number, keyword: string): boolean {
  //@ type p nat
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === wordAt(line, p, keyword)
  return line.slice(p, p + keyword.length) === keyword && (p === 0 || !isWordCharacter(line.slice(p - 1, p)));
}

/** Whether `name` is at `q` in `line` as a whole word's end: no character of `\w` follows it. */
//@ pure
function wordEndsAfter(line: string, q: number, name: string): boolean {
  //@ type q nat
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === wordEndsAfter(line, q, name)
  return line.slice(q, q + name.length) === name && !isWordCharacter(line.slice(q + name.length, q + name.length + 1));
}

/** Whether a built-in global's name a declaration can shadow is at `q` in `line`, as a word's end. */
//@ pure
function shadowableAt(line: string, q: number): boolean {
  //@ type q nat
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === shadowableAt(line, q)
  return wordEndsAfter(line, q, "Math") || wordEndsAfter(line, q, "Number") || wordEndsAfter(line, q, "String")
    || wordEndsAfter(line, q, "Array") || wordEndsAfter(line, q, "Object") || wordEndsAfter(line, q, "JSON")
    || wordEndsAfter(line, q, "Map") || wordEndsAfter(line, q, "Set") || wordEndsAfter(line, q, "Date");
}

/** Whether `keyword` starts at `p` in `line` as a word, then spaces, then a shadowable global's name as a word. */
//@ pure
function shadowAt(line: string, p: number, keyword: string, spaces: string): boolean {
  //@ type p nat
  const name = runEnd(line, p + keyword.length, spaces);
  return wordAt(line, p, keyword) && name > p + keyword.length && shadowableAt(line, name);
}

/** Whether a declaration that shadows a built-in global starts at `p` in `line`, as {@link shadowAt} says for each keyword. */
//@ pure
export function shadowingAt(line: string, p: number, spaces: string): boolean {
  //@ type p nat
  return shadowAt(line, p, "const", spaces) || shadowAt(line, p, "let", spaces) || shadowAt(line, p, "var", spaces)
    || shadowAt(line, p, "function", spaces) || shadowAt(line, p, "class", spaces);
}

/** Whether `keyword`, spaces and a shadowable global's name start at `p` in `line`, as {@link shadowAt} says. */
function shadowFollows(line: string, p: number, keyword: string, spaces: string): boolean {
  //@ type p nat
  //@ ensures \result === shadowAt(line, p, keyword, spaces)
  if (!wordAt(line, p, keyword)) return false;
  const name = runEndOf(line, p + keyword.length, spaces);
  return name > p + keyword.length && shadowableAt(line, name);
}

/** Whether a declaration that shadows a built-in global starts at `p` in `line`, as {@link shadowingAt} says. */
function shadowingFollows(line: string, p: number, spaces: string): boolean {
  //@ type p nat
  //@ ensures \result === shadowingAt(line, p, spaces)
  return shadowFollows(line, p, "const", spaces) || shadowFollows(line, p, "let", spaces) || shadowFollows(line, p, "var", spaces)
    || shadowFollows(line, p, "function", spaces) || shadowFollows(line, p, "class", spaces);
}

/**
 * Whether `line` declares a name that shadows a built-in global, as
 * `\b(?:const|let|var|function|class)\s+(?:Math|Number|String|Array|Object|JSON|Map|Set|Date)\b` reads it.
 */
export function shadowsGlobal(line: string, spaces: string): boolean {
  //@ type i nat
  // The TypeScript marker scan names a line exactly when it declares a name shadowing a built-in global, or assigns to a built-in's member or a prototype's, as the Watched TypeScript forms say
  //@ ensures \result <==> exists(p: nat, p < line.length && shadowingAt(line, p, spaces))
  let found = false;
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant found <==> exists(p: nat, p < i && shadowingAt(line, p, spaces))
    //@ decreases line.length - i
    if (shadowingFollows(line, i, spaces)) found = true;
    i = i + 1;
  }
  return found;
}

/** Whether an identifier starts at `q` in `line`, and after it spaces and an `=` that no `=` follows. */
//@ pure
function assignedAt(line: string, q: number, spaces: string): boolean {
  //@ type q nat
  const equals = runEnd(line, runEnd(line, q + 1, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_$"), spaces);
  return isIdentifierStart(line.slice(q, q + 1)) && line.slice(equals, equals + 1) === "=" && line.slice(equals + 1, equals + 2) !== "=";
}

/** Whether `builtin` starts at `p` in `line` as a word, then `.`, then an assignment to its member or to its prototype's. */
//@ pure
function builtinPatchAt(line: string, p: number, builtin: string, spaces: string): boolean {
  //@ type p nat
  const dot = p + builtin.length;
  return wordAt(line, p, builtin) && line.slice(dot, dot + 1) === "."
    && (assignedAt(line, dot + 1, spaces) || line.slice(dot + 1, dot + 11) === "prototype." && assignedAt(line, dot + 11, spaces));
}

/** Whether an assignment to a built-in's member, or to any prototype's, starts at `p` in `line`. */
//@ pure
export function patchAt(line: string, p: number, spaces: string): boolean {
  //@ type p nat
  return builtinPatchAt(line, p, "Math", spaces) || builtinPatchAt(line, p, "Number", spaces) || builtinPatchAt(line, p, "String", spaces)
    || builtinPatchAt(line, p, "Array", spaces) || builtinPatchAt(line, p, "Object", spaces) || builtinPatchAt(line, p, "JSON", spaces)
    || line.slice(p, p + 11) === ".prototype." && assignedAt(line, p + 11, spaces);
}

/** Whether an identifier, spaces and an `=` that no `=` follows start at `q` in `line`, as {@link assignedAt} says. */
function assignmentFollows(line: string, q: number, spaces: string): boolean {
  //@ type q nat
  //@ ensures \result === assignedAt(line, q, spaces)
  if (!isIdentifierStart(line.slice(q, q + 1))) return false;
  const equals = runEndOf(line, runEndOf(line, q + 1, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_$"), spaces);
  return line.slice(equals, equals + 1) === "=" && line.slice(equals + 1, equals + 2) !== "=";
}

/** Whether `builtin`, `.` and an assignment to its member or its prototype's start at `p` in `line`, as {@link builtinPatchAt} says. */
function builtinPatchFollows(line: string, p: number, builtin: string, spaces: string): boolean {
  //@ type p nat
  //@ ensures \result === builtinPatchAt(line, p, builtin, spaces)
  const dot = p + builtin.length;
  if (!wordAt(line, p, builtin) || line.slice(dot, dot + 1) !== ".") return false;
  return assignmentFollows(line, dot + 1, spaces) || line.slice(dot + 1, dot + 11) === "prototype." && assignmentFollows(line, dot + 11, spaces);
}

/** Whether an assignment to a built-in's member, or to any prototype's, starts at `p` in `line`, as {@link patchAt} says. */
function patchFollows(line: string, p: number, spaces: string): boolean {
  //@ type p nat
  //@ ensures \result === patchAt(line, p, spaces)
  return builtinPatchFollows(line, p, "Math", spaces) || builtinPatchFollows(line, p, "Number", spaces) || builtinPatchFollows(line, p, "String", spaces)
    || builtinPatchFollows(line, p, "Array", spaces) || builtinPatchFollows(line, p, "Object", spaces) || builtinPatchFollows(line, p, "JSON", spaces)
    || line.slice(p, p + 11) === ".prototype." && assignmentFollows(line, p + 11, spaces);
}

/**
 * Whether `line` assigns to a built-in's member or to a prototype's, as
 * `\b(?:Math|Number|String|Array|Object|JSON)\.(?:prototype\.)?[A-Za-z_$][\w$]*\s*=(?!=)|\.prototype\.[A-Za-z_$][\w$]*\s*=(?!=)`
 * reads it.
 */
export function patchesBuiltin(line: string, spaces: string): boolean {
  //@ type i nat
  // The TypeScript marker scan names a line exactly when it declares a name shadowing a built-in global, or assigns to a built-in's member or a prototype's, as the Watched TypeScript forms say
  //@ ensures \result <==> exists(p: nat, p < line.length && patchAt(line, p, spaces))
  let found = false;
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant found <==> exists(p: nat, p < i && patchAt(line, p, spaces))
    //@ decreases line.length - i
    if (patchFollows(line, i, spaces)) found = true;
    i = i + 1;
  }
  return found;
}

/** Whether `line` is an import for side effects only, as `^\s*import\s+["']` reads it: spaces, `import`, spaces, a quote. */
//@ pure
export function importsForEffect(line: string, spaces: string): boolean {
  const lead = runEnd(line, 0, spaces);
  const quote = runEnd(line, lead + 6, spaces);
  return line.slice(lead, lead + 6) === "import" && quote > lead + 6 && (line.slice(quote, quote + 1) === "\"" || line.slice(quote, quote + 1) === "'");
}

/** Whether `line` is an import for side effects only, as {@link importsForEffect} says. */
export function isEffectImport(line: string, spaces: string): boolean {
  // The TypeScript marker scan names a line exactly when it imports a module only for its effects, or starts a module-level declaration whose value is an array, an object or a new instance
  //@ ensures \result === importsForEffect(line, spaces)
  const lead = runEndOf(line, 0, spaces);
  if (line.slice(lead, lead + 6) !== "import") return false;
  const quote = runEndOf(line, lead + 6, spaces);
  return quote > lead + 6 && (line.slice(quote, quote + 1) === "\"" || line.slice(quote, quote + 1) === "'");
}

/**
 * Whether `line` starts with `keyword`, spaces, a name, an optional type after `:` up to the first `=`, then `=`, spaces
 * and `[`, `{` or the word `new`.
 */
//@ pure
function declaresMutableWith(line: string, keyword: string, spaces: string): boolean {
  const name = runEnd(line, keyword.length, spaces);
  const after = runEnd(line, name, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_$");
  const mark = runEnd(line, after, spaces);
  const equals = line.slice(mark, mark + 1) === ":" ? equalsFrom(line, mark + 1) : mark;
  const value = runEnd(line, equals + 1, spaces);
  return line.slice(0, keyword.length) === keyword && name > keyword.length && after > name
    && (line.slice(mark, mark + 1) === "=" || line.slice(mark, mark + 1) === ":" && equals > mark + 1 && equals < line.length)
    && (line.slice(value, value + 1) === "[" || line.slice(value, value + 1) === "{" || wordEndsAfter(line, value, "new"));
}

/** Whether `line` declares module-level state, as {@link declaresMutableWith} says for `let`, `var` or `const`. */
//@ pure
export function declaresMutable(line: string, spaces: string): boolean {
  return declaresMutableWith(line, "let", spaces) || declaresMutableWith(line, "var", spaces) || declaresMutableWith(line, "const", spaces);
}

/** Whether `line` starts a declaration with `keyword` whose value is mutable, as {@link declaresMutableWith} says. */
function mutableDeclarationWith(line: string, keyword: string, spaces: string): boolean {
  //@ type equals nat
  //@ ensures \result === declaresMutableWith(line, keyword, spaces)
  if (line.slice(0, keyword.length) !== keyword) return false;
  const name = runEndOf(line, keyword.length, spaces);
  if (name <= keyword.length) return false;
  const after = runEndOf(line, name, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_$");
  if (after <= name) return false;
  const mark = runEndOf(line, after, spaces);
  let equals = mark;
  if (line.slice(mark, mark + 1) === ":") {
    equals = firstEquals(line, mark + 1);
    if (equals <= mark + 1 || equals >= line.length) return false;
  } else if (line.slice(mark, mark + 1) !== "=") return false;
  const value = runEndOf(line, equals + 1, spaces);
  const isNew = wordEndsAfter(line, value, "new");
  return line.slice(value, value + 1) === "[" || line.slice(value, value + 1) === "{" || isNew;
}

/**
 * Whether `line` declares module-level state holding an array, an object or a new instance, as
 * `^(?:let|var|const)\s+[\w$]+\s*(?::[^=]+)?=\s*(?:\[|\{|new\b)` reads it.
 */
export function isMutableDeclaration(line: string, spaces: string): boolean {
  // The TypeScript marker scan names a line exactly when it imports a module only for its effects, or starts a module-level declaration whose value is an array, an object or a new instance
  //@ ensures \result === declaresMutable(line, spaces)
  return mutableDeclarationWith(line, "let", spaces) || mutableDeclarationWith(line, "var", spaces) || mutableDeclarationWith(line, "const", spaces);
}

/** Whether `callee`, `(`, spaces and `-` start at `q` in `line`. */
//@ pure
function negativeArgumentAt(line: string, q: number, callee: string, spaces: string): boolean {
  //@ type q nat
  const minus = runEnd(line, q + callee.length + 1, spaces);
  return line.slice(q, q + callee.length) === callee && line.slice(q + callee.length, q + callee.length + 1) === "(" && line.slice(minus, minus + 1) === "-";
}

/** Whether a negative index starts at `p` in `line`: `[`, spaces and `-`, or `.slice(`, `.splice(` or `.at(`, spaces and `-`. */
//@ pure
export function negativeIndexAt(line: string, p: number, spaces: string): boolean {
  //@ type p nat
  const minus = runEnd(line, p + 1, spaces);
  return line.slice(p, p + 1) === "[" && line.slice(minus, minus + 1) === "-"
    || line.slice(p, p + 1) === "." && (negativeArgumentAt(line, p + 1, "slice", spaces) || negativeArgumentAt(line, p + 1, "splice", spaces) || negativeArgumentAt(line, p + 1, "at", spaces));
}

/** Whether `callee`, `(`, spaces and `-` start at `q` in `line`, as {@link negativeArgumentAt} says. */
function negativeArgumentFollows(line: string, q: number, callee: string, spaces: string): boolean {
  //@ type q nat
  //@ ensures \result === negativeArgumentAt(line, q, callee, spaces)
  if (line.slice(q, q + callee.length) !== callee || line.slice(q + callee.length, q + callee.length + 1) !== "(") return false;
  const minus = runEndOf(line, q + callee.length + 1, spaces);
  return line.slice(minus, minus + 1) === "-";
}

/** Whether a negative index starts at `p` in `line`, as {@link negativeIndexAt} says. */
function negativeIndexFollows(line: string, p: number, spaces: string): boolean {
  //@ type p nat
  //@ ensures \result === negativeIndexAt(line, p, spaces)
  if (line.slice(p, p + 1) === "[") {
    const minus = runEndOf(line, p + 1, spaces);
    return line.slice(minus, minus + 1) === "-";
  }
  return line.slice(p, p + 1) === "." && (negativeArgumentFollows(line, p + 1, "slice", spaces) || negativeArgumentFollows(line, p + 1, "splice", spaces) || negativeArgumentFollows(line, p + 1, "at", spaces));
}

/** Whether `line` holds a negative index, as `\.(?:slice|splice|at)\(\s*-|\[\s*-` reads it. */
export function hasNegativeIndex(line: string, spaces: string): boolean {
  //@ type i nat
  // The TypeScript marker scan names a line exactly when it holds a negative index, a Unicode escape or a hidden character, as the Watched TypeScript forms say
  //@ ensures \result <==> exists(p: nat, p < line.length && negativeIndexAt(line, p, spaces))
  let found = false;
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant found <==> exists(p: nat, p < i && negativeIndexAt(line, p, spaces))
    //@ decreases line.length - i
    if (negativeIndexFollows(line, i, spaces)) found = true;
    i = i + 1;
  }
  return found;
}

/** Whether a Unicode escape starts at `p` in `line`: `\u` and four hexadecimal digits, or `\u{`, hexadecimal digits and `}`. */
//@ pure
export function unicodeEscapeAt(line: string, p: number): boolean {
  //@ type p nat
  const close = runEnd(line, p + 3, "0123456789ABCDEFabcdef");
  return line.slice(p, p + 2) === "\\u"
    && (isHexDigit(line.slice(p + 2, p + 3)) && isHexDigit(line.slice(p + 3, p + 4)) && isHexDigit(line.slice(p + 4, p + 5)) && isHexDigit(line.slice(p + 5, p + 6))
      || line.slice(p + 2, p + 3) === "{" && close > p + 3 && line.slice(close, close + 1) === "}");
}

/** Whether a Unicode escape starts at `p` in `line`, as {@link unicodeEscapeAt} says. */
function unicodeEscapeFollows(line: string, p: number): boolean {
  //@ type p nat
  //@ ensures \result === unicodeEscapeAt(line, p)
  if (line.slice(p, p + 2) !== "\\u") return false;
  if (isHexDigit(line.slice(p + 2, p + 3)) && isHexDigit(line.slice(p + 3, p + 4)) && isHexDigit(line.slice(p + 4, p + 5)) && isHexDigit(line.slice(p + 5, p + 6))) return true;
  if (line.slice(p + 2, p + 3) !== "{") return false;
  const close = runEndOf(line, p + 3, "0123456789ABCDEFabcdef");
  return close > p + 3 && line.slice(close, close + 1) === "}";
}

/** Whether `line` holds a Unicode escape, as `\\u[0-9A-Fa-f]{4}|\\u\{[0-9A-Fa-f]+\}` reads it. */
export function hasUnicodeEscape(line: string): boolean {
  //@ type i nat
  // The TypeScript marker scan names a line exactly when it holds a negative index, a Unicode escape or a hidden character, as the Watched TypeScript forms say
  //@ ensures \result <==> exists(p: nat, p < line.length && unicodeEscapeAt(line, p))
  let found = false;
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant found <==> exists(p: nat, p < i && unicodeEscapeAt(line, p))
    //@ decreases line.length - i
    if (unicodeEscapeFollows(line, i)) found = true;
    i = i + 1;
  }
  return found;
}

/** Whether `line` holds a character of `hidden`, the characters a reader can't see or tell from a space. */
export function hasHiddenCharacter(line: string, hidden: string): boolean {
  //@ type i nat
  // The TypeScript marker scan names a line exactly when it holds a negative index, a Unicode escape or a hidden character, as the Watched TypeScript forms say
  //@ ensures \result <==> exists(k: nat, k < line.length && hidden.indexOf(line.slice(k, k + 1)) >= 0)
  let found = false;
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant found <==> exists(k: nat, k < i && hidden.indexOf(line.slice(k, k + 1)) >= 0)
    //@ decreases line.length - i
    if (hidden.indexOf(line.slice(i, i + 1)) >= 0) found = true;
    i = i + 1;
  }
  return found;
}

// The spot functions: exact answers, each proved and each run by ts-marker-rules.test.ts. They sit here, beside the helpers
// the contracts above name: lsc 0.6.6 writes an imported function's contract into another module without those helpers,
// so a spot in the test file couldn't build. The refuted spots, in ts-marker-rules.test.ts, call these.

// pdd_spot: a trust annotation after spaces is read by its name.
//@ ensures \result === "skip"
export function spotAnnotationSkip(): string {
  return readAnnotation("  //@ skip", " ");
}

// pdd_spot: a name runs over letters, digits, underscores and hyphens, and stops at a space.
//@ ensures \result === "done_with-x"
export function spotAnnotationHyphen(): string {
  return readAnnotation("//@done_with-x y", " ");
}

// pdd_spot: a name must start with a letter.
//@ ensures \result === ""
export function spotAnnotationDigitStart(): string {
  return readAnnotation("//@ 1x", " ");
}

// pdd_spot: an annotation after code isn't read.
//@ ensures \result === ""
export function spotAnnotationAfterCode(): string {
  return readAnnotation("x //@ skip", " ");
}

// pdd_spot: a const named Math shadows a built-in.
//@ ensures \result === true
export function spotShadowMath(): boolean {
  return shadowsGlobal("const Math = 1", " ");
}

// pdd_spot: a longer name that starts with Math doesn't.
//@ ensures \result === false
export function spotShadowLonger(): boolean {
  return shadowsGlobal("const Mathx", " ");
}

// pdd_spot: a keyword at the end of a longer word doesn't.
//@ ensures \result === false
export function spotShadowGlued(): boolean {
  return shadowsGlobal("xconst Math", " ");
}

// pdd_spot: a keyword after an uppercase letter is inside a longer word, so it doesn't.
//@ ensures \result === false
export function spotShadowAfterCapital(): boolean {
  return shadowsGlobal("Aconst Math", " ");
}

// pdd_spot: a keyword with no space before the name doesn't.
//@ ensures \result === false
export function spotShadowNoSpace(): boolean {
  return shadowsGlobal("constMath", " ");
}

// pdd_spot: an assignment to a built-in's member is a patch.
//@ ensures \result === true
export function spotPatchFloor(): boolean {
  return patchesBuiltin("Math.floor = f", " ");
}

// pdd_spot: a comparison isn't.
//@ ensures \result === false
export function spotPatchCompare(): boolean {
  return patchesBuiltin("Math.floor == f", " ");
}

// pdd_spot: an assignment to any prototype's member is a patch.
//@ ensures \result === true
export function spotPatchPrototype(): boolean {
  return patchesBuiltin("x.prototype.y=1", " ");
}

// pdd_spot: an import of a path alone is for its effects.
//@ ensures \result === true
export function spotImportEffect(): boolean {
  return isEffectImport("import \"./a\"", " ");
}

// pdd_spot: an import that names what it takes isn't.
//@ ensures \result === false
export function spotImportNamed(): boolean {
  return isEffectImport("import x from \"y\"", " ");
}

// pdd_spot: an import with no space before its quote isn't.
//@ ensures \result === false
export function spotImportGlued(): boolean {
  return isEffectImport("import\"x\"", " ");
}

// pdd_spot: a let holding an array is module-level mutable state.
//@ ensures \result === true
export function spotMutableArray(): boolean {
  return isMutableDeclaration("let a = []", " ");
}

// pdd_spot: a typed const holding a new instance is too.
//@ ensures \result === true
export function spotMutableTyped(): boolean {
  return isMutableDeclaration("const m: M = new M", " ");
}

// pdd_spot: a var holding an object is module-level mutable state.
//@ ensures \result === true
export function spotMutableVarObject(): boolean {
  return isMutableDeclaration("var a = {}", " ");
}

// pdd_spot: a let holding a number isn't.
//@ ensures \result === false
export function spotMutableNumber(): boolean {
  return isMutableDeclaration("let a = 1", " ");
}

// pdd_spot: an indented declaration isn't at module level.
//@ ensures \result === false
export function spotMutableIndented(): boolean {
  return isMutableDeclaration(" let a = []", " ");
}

// pdd_spot: a value that only starts with new isn't a new instance.
//@ ensures \result === false
export function spotMutableNewer(): boolean {
  return isMutableDeclaration("let a = newer", " ");
}

// pdd_spot: slice of a negative number is a negative index.
//@ ensures \result === true
export function spotNegativeSlice(): boolean {
  return hasNegativeIndex("a.slice(-1)", " ");
}

// pdd_spot: a bracket, spaces and a minus are too.
//@ ensures \result === true
export function spotNegativeBracket(): boolean {
  return hasNegativeIndex("a[ -1]", " ");
}

// pdd_spot: splice of a negative number is a negative index.
//@ ensures \result === true
export function spotNegativeSplice(): boolean {
  return hasNegativeIndex("a.splice(-1, 1)", " ");
}

// pdd_spot: at of a negative number is too.
//@ ensures \result === true
export function spotNegativeAt(): boolean {
  return hasNegativeIndex("a.at(-1)", " ");
}

// pdd_spot: slice of a positive number isn't.
//@ ensures \result === false
export function spotNegativeNone(): boolean {
  return hasNegativeIndex("a.slice(1)", " ");
}

// pdd_spot: a backslash, u and four hexadecimal digits are a Unicode escape.
//@ ensures \result === true
export function spotEscapeFour(): boolean {
  return hasUnicodeEscape("\\u0041");
}

// pdd_spot: so are hexadecimal digits in braces.
//@ ensures \result === true
export function spotEscapeBraces(): boolean {
  return hasUnicodeEscape("\\u{1F}");
}

// pdd_spot: three digits aren't.
//@ ensures \result === false
export function spotEscapeShort(): boolean {
  return hasUnicodeEscape("\\u004");
}

// pdd_spot: empty braces aren't.
//@ ensures \result === false
export function spotEscapeEmptyBraces(): boolean {
  return hasUnicodeEscape("\\u{}");
}

// pdd_spot: a line holding one of the hidden characters is named.
//@ ensures \result === true
export function spotHidden(): boolean {
  return hasHiddenCharacter("ab", "b");
}

// pdd_spot: a line holding none isn't.
//@ ensures \result === false
export function spotHiddenNone(): boolean {
  return hasHiddenCharacter("ab", "c");
}
