/**
 * How pulse-c's trust gate reads the F* PAL generated, on plain strings: which `assume` lines are facts PAL itself
 * writes, which are an outside function's assumed contract, and whether a function module defines its function's body.
 * The caller reads the files, lexes them, and keeps every other `assume` and `admit` as an escape, never trusted.
 *
 * Each rule reads a line as a regular expression did before it (named beside each rule), character for character:
 * `\d` is an ASCII digit, `\s` is JavaScript's white space, and no line holds a line feed, since each is one line of a
 * file split at line feeds.
 */

/** The line at `i` of `lines`, or "" past the last line. */
//@ pure
export function lineAt(lines: readonly string[], i: number): string {
  //@ type i nat
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === lineAt(lines, i)
  const one = lines.slice(i, i + 1);
  return one.length > 0 ? one[0]! : "";
}

/** Whether `s` starts with `p`. */
//@ pure
export function startsWithText(s: string, p: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === startsWithText(s, p)
  return s.length >= p.length && s.slice(0, p.length) === p;
}

/** Whether `s` ends with `p`. */
//@ pure
export function endsWithText(s: string, p: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === endsWithText(s, p)
  return s.length >= p.length && s.slice(s.length - p.length, s.length) === p;
}

/** Whether `c` is one ASCII digit, as `\d` reads it. */
//@ pure
export function isDigit(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isDigit(c)
  return c.length === 1 && "0123456789".indexOf(c) >= 0;
}

/** Whether every character of `s` from `k` up to `stop` is an ASCII digit. */
//@ pure
export function digitsFrom(s: string, k: number, stop: number): boolean {
  //@ type k nat
  //@ type stop nat
  //@ decreases stop - k
  if (k >= stop) return true;
  if (!isDigit(s.slice(k, k + 1))) return false;
  return digitsFrom(s, k + 1, stop);
}

/** Whether `c` is one character of JavaScript's white space, as `\s` reads it. */
//@ pure
export function isSpace(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isSpace(c)
  return c === " " || c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r" || c === "\u00a0" || c === "\u1680"
    || c === "\u2000" || c === "\u2001" || c === "\u2002" || c === "\u2003" || c === "\u2004" || c === "\u2005" || c === "\u2006"
    || c === "\u2007" || c === "\u2008" || c === "\u2009" || c === "\u200a" || c === "\u2028" || c === "\u2029" || c === "\u202f"
    || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/** Where the white space of `s` that starts at `k` ends: the first character from `k` on that isn't white space, or `s`'s end. */
//@ pure
export function spaceEnd(s: string, k: number): number {
  //@ type k nat
  //@ type \result nat
  //@ decreases s.length - k
  if (k >= s.length) return s.length;
  if (!isSpace(s.slice(k, k + 1))) return k;
  return spaceEnd(s, k + 1);
}

/** The one-word endings of `Palow_little_endian` and `Palow_ptr_64`'s facts, before `true` or `false`. */
const littleEndian = "assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == ";
const ptr64 = "assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == ";
const maxAlign = "assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == ";

/**
 * Whether `line` is one of the facts PAL states about the target it translates for, as
 * `/^assume Palow_(?:little_endian : Pulse\.Lib\.C\.Palow\.Target\.little_endian == (?:true|false)|ptr_64 : Pulse\.Lib\.C\.Palow\.Target\.ptr_64 == (?:true|false)|max_align : FStar\.SizeT\.v Pulse\.Lib\.C\.Palow\.Target\.max_align == \d+)$/`
 * reads it.
 */
export function isTargetFact(line: string): boolean {
  // A target fact is little_endian or ptr_64 set to true or false, or max_align set to one or more ASCII digits, and nothing else on the line
  //@ ensures \result <==> (line === "assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == true" || line === "assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == false" || line === "assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == true" || line === "assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == false" || (line.length > 77 && line.slice(0, 77) === "assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == " && forall(k: nat, 77 <= k && k < line.length ==> isDigit(line.slice(k, k + 1)))))
  if (line === littleEndian + "true" || line === littleEndian + "false") return true;
  if (line === ptr64 + "true" || line === ptr64 + "false") return true;
  return line.length > maxAlign.length && startsWithText(line, maxAlign) && digitsFrom(line, maxAlign.length, line.length);
}

/**
 * Whether `line` declares one of the names PAL writes into a C global `name`'s module, as
 * `` new RegExp(`^assume val (?:addr_var_${name}|addr_var_${name}_not_null|var_${name}|acquire_var_${name}|elem_off_var_${name}|acquire_elem_var_${name}) :`) ``
 * reads it, with `name` taken literally.
 */
export function isGlobalFact(line: string, name: string): boolean {
  // A global's fact is an assume val of addr_var, addr_var then _not_null, var, acquire_var, elem_off_var or acquire_elem_var with the global's own name, then a space and a colon
  //@ ensures \result <==> (startsWithText(line, "assume val addr_var_" + name + " :") || startsWithText(line, "assume val addr_var_" + name + "_not_null :") || startsWithText(line, "assume val var_" + name + " :") || startsWithText(line, "assume val acquire_var_" + name + " :") || startsWithText(line, "assume val elem_off_var_" + name + " :") || startsWithText(line, "assume val acquire_elem_var_" + name + " :"))
  return startsWithText(line, "assume val addr_var_" + name + " :")
    || startsWithText(line, "assume val addr_var_" + name + "_not_null :")
    || startsWithText(line, "assume val var_" + name + " :")
    || startsWithText(line, "assume val acquire_var_" + name + " :")
    || startsWithText(line, "assume val elem_off_var_" + name + " :")
    || startsWithText(line, "assume val acquire_elem_var_" + name + " :");
}

const literalHead = "assume val acquire_literal_";
const literalTail = " : unit -> stt_ghost unit emp_inames emp";

/** Whether `line` is the ghost step PAL writes to acquire a string literal, as `/^assume val acquire_literal_\d+ : unit -> stt_ghost unit emp_inames emp$/` reads it. */
export function isLiteralFact(line: string): boolean {
  // A literal's fact is assume val acquire_literal_, one or more ASCII digits, then the ghost step's type and nothing after it
  //@ ensures \result <==> (line.length > 67 && line.slice(0, 27) === "assume val acquire_literal_" && line.slice(line.length - 40, line.length) === " : unit -> stt_ghost unit emp_inames emp" && forall(k: nat, 27 <= k && k < line.length - 40 ==> isDigit(line.slice(k, k + 1))))
  return line.length > literalHead.length + literalTail.length && startsWithText(line, literalHead) && endsWithText(line, literalTail)
    && digitsFrom(line, literalHead.length, line.length - literalTail.length);
}

/**
 * Whether line `index` of `lines` is the `assume (pure False)` PAL writes as the body of a function it has none of,
 * with the four lines around it exactly as PAL writes them.
 */
export function isExternalWindow(lines: readonly string[], index: number): boolean {
  //@ type index nat
  // An external body is the assume of pure False, after an opening brace and the comment that the contract is assumed, and before unreachable and a closing brace
  //@ ensures \result <==> (index >= 2 && lineAt(lines, index) === "  assume (pure False);" && lineAt(lines, index - 1) === "  (* external: the contract is assumed *)" && lineAt(lines, index - 2) === "{" && lineAt(lines, index + 1) === "  unreachable ()" && lineAt(lines, index + 2) === "}")
  if (index < 2) return false;
  return lineAt(lines, index) === "  assume (pure False);" && lineAt(lines, index - 1) === "  (* external: the contract is assumed *)"
    && lineAt(lines, index - 2) === "{" && lineAt(lines, index + 1) === "  unreachable ()" && lineAt(lines, index + 2) === "}";
}

/**
 * What line `index` of a generated module `module`'s `lines` is: `"pal"`, a fact PAL writes; `"pure"`, a `_pure`
 * function's assumed declaration; `"external"`, the body PAL writes for a function it has none of; or `""`, none of
 * these. `declName` is the C declaration PAL names as the module's source, when `known`.
 */
export function palWrote(lines: readonly string[], index: number, module: string, declName: string, known: boolean): string {
  //@ type index nat
  // A line is PAL's if a target fact, its global's fact in that global's module, or a literal's fact in its function's module, where a pure declaration or external body is assumed; else none
  //@ ensures \result === (isTargetFact(lineAt(lines, index)) ? "pal" : !known ? "" : module === "Global_" + declName && isGlobalFact(lineAt(lines, index), declName) ? "pal" : module !== "Func_" + declName ? "" : isLiteralFact(lineAt(lines, index)) ? "pal" : startsWithText(lineAt(lines, index), "assume val func_" + declName + " ") ? "pure" : isExternalWindow(lines, index) ? "external" : "")
  const line = lineAt(lines, index);
  if (isTargetFact(line)) return "pal";
  if (!known) return "";
  if (module === "Global_" + declName && isGlobalFact(line, declName)) return "pal";
  if (module !== "Func_" + declName) return "";
  if (isLiteralFact(line)) return "pal";
  if (startsWithText(line, "assume val func_" + declName + " ")) return "pure";
  if (isExternalWindow(lines, index)) return "external";
  return "";
}

/**
 * Which definition of `func_<name>` `line` starts, as `` new RegExp(`^(fn|let)(?: rec)? func_${name}(?: |$)`) `` reads
 * it with `name` taken literally: 1 for a Pulse `fn`, 2 for a `let`, each maybe `rec`, and 0 for none.
 */
export function headKind(line: string, name: string): number {
  //@ type \result nat
  // A definition's head is fn or let, maybe then rec, then func_ and the function's name, then a space or the line's end
  //@ ensures \result === (line === "fn func_" + name || startsWithText(line, "fn func_" + name + " ") || line === "fn rec func_" + name || startsWithText(line, "fn rec func_" + name + " ") ? 1 : line === "let func_" + name || startsWithText(line, "let func_" + name + " ") || line === "let rec func_" + name || startsWithText(line, "let rec func_" + name + " ") ? 2 : 0)
  if (line === "fn func_" + name || startsWithText(line, "fn func_" + name + " ")) return 1;
  if (line === "fn rec func_" + name || startsWithText(line, "fn rec func_" + name + " ")) return 1;
  if (line === "let func_" + name || startsWithText(line, "let func_" + name + " ")) return 2;
  if (line === "let rec func_" + name || startsWithText(line, "let rec func_" + name + " ")) return 2;
  return 0;
}

/** Whether `line` is indented and says something, as `/^\s+\S/` reads it: white space, then a character that isn't. */
export function isIndented(line: string): boolean {
  // An indented line starts with one or more white space characters and then has a character that isn't white space
  //@ ensures \result <==> exists(j: nat, 1 <= j && j < line.length && !isSpace(line.slice(j, j + 1)) && forall(i: nat, i < j ==> isSpace(line.slice(i, i + 1))))
  const stop = spaceEnd(line, 0);
  return stop >= 1 && stop < line.length;
}

/** The first line of `lines` from `k` on that isn't indented, or the number of lines. */
//@ pure
export function indentedEnd(lines: readonly string[], k: number): number {
  //@ type k nat
  //@ type \result nat
  //@ decreases lines.length - k
  if (k >= lines.length) return lines.length;
  if (!isIndented(lineAt(lines, k))) return k;
  return indentedEnd(lines, k + 1);
}

/** Whether a line from `k` on, before the first empty one, ends with ` =`, where a `let` gives its value. */
//@ pure
export function letValueFrom(lines: readonly string[], k: number): boolean {
  //@ type k nat
  //@ decreases lines.length - k
  if (k >= lines.length) return false;
  if (lineAt(lines, k) === "") return false;
  if (endsWithText(lineAt(lines, k), " =")) return true;
  return letValueFrom(lines, k + 1);
}

/**
 * Whether a definition of `func_<name>` with a body starts at line `pos` of `lines`: a `fn` head whose indented lines
 * are followed by a line that is only `{`, or a `let` head with a line ending in ` =` before the next empty line.
 */
//@ pure
export function bodyAt(lines: readonly string[], name: string, pos: number): boolean {
  //@ type pos nat
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === bodyAt(lines, name, pos)
  const kind = headKind(lineAt(lines, pos), name);
  return (kind === 2 && letValueFrom(lines, pos)) || (kind === 1 && lineAt(lines, indentedEnd(lines, pos + 1)) === "{");
}

/**
 * Whether the generated F* `lines`, read as F*'s lexer reads them (comments and strings blanked), define `func_<name>`
 * with a body: a Pulse `fn` whose signature's indented lines are followed by its body's `{`, or a `let` with a line
 * ending in ` =` before the blank line its declaration ends at.
 */
export function definesBody(lines: readonly string[], name: string): boolean {
  // A module defines a function's body when a line starts its fn, followed past the indented lines by a lone brace, or its let, with a line ending in an equals sign before the next empty line
  //@ ensures \result <==> exists(pos: nat, pos < lines.length && bodyAt(lines, name, pos))
  //@ type pos nat
  let pos = 0;
  while (pos < lines.length) {
    //@ invariant pos <= lines.length
    //@ invariant forall(j: nat, j < pos ==> !bodyAt(lines, name, j))
    //@ decreases lines.length - pos
    //@ done_with pos < lines.length ==> bodyAt(lines, name, pos)
    if (bodyAt(lines, name, pos)) break;
    pos = pos + 1;
  }
  return pos < lines.length;
}

// pdd_spot: a target fact PAL states is PAL's, in any module.
//@ ensures \result === "pal"
export function spotTargetFact(): string {
  return palWrote(["assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == true"], 0, "Global_g", "f", true);
}

// pdd_spot: max_align is a target fact with a number after it.
//@ ensures \result === true
export function spotMaxAlign(): boolean {
  return isTargetFact("assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == 16");
}

// pdd_spot: max_align with no number after it is no target fact.
//@ ensures \result === false
export function spotMaxAlignNoNumber(): boolean {
  return isTargetFact("assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == ");
}

// pdd_spot: anything after a target fact makes it none.
//@ ensures \result === false
export function spotTargetFactLonger(): boolean {
  return isTargetFact("assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == true /\\ False");
}

// pdd_spot: a global's addr_var_..._not_null is PAL's in that global's module.
//@ ensures \result === "pal"
export function spotGlobalFact(): string {
  return palWrote(["assume val addr_var_g_not_null : squash (not (is_null addr_var_g))"], 0, "Global_g", "g", true);
}

// pdd_spot: the same line in a function's module is none of PAL's, beside a line that is.
//@ ensures \result === ""
export function spotGlobalFactElsewhere(): string {
  return palWrote(["assume val addr_var_g_not_null : squash (not (is_null addr_var_g))", "assume val func_g : int"], 0, "Func_g", "g", true);
}

// pdd_spot: a literal's ghost step is PAL's in its function's module.
//@ ensures \result === "pal"
export function spotLiteralFact(): string {
  return palWrote(["assume val acquire_literal_3 : unit -> stt_ghost unit emp_inames emp"], 0, "Func_f", "f", true);
}

// pdd_spot: a literal's ghost step with another type is none of PAL's.
//@ ensures \result === ""
export function spotLiteralOtherType(): string {
  return palWrote(["assume val acquire_literal_3 : unit -> stt_ghost unit emp_inames pure_false"], 0, "Func_f", "f", true);
}

// pdd_spot: a _pure function's declaration is its assumed contract.
//@ ensures \result === "pure"
export function spotPureDeclaration(): string {
  return palWrote(["assume val func_f : x:int -> int"], 0, "Func_f", "f", true);
}

// pdd_spot: another function's name that starts with the function's is none.
//@ ensures \result === ""
export function spotPureOtherName(): string {
  return palWrote(["assume val func_fg : x:int -> int"], 0, "Func_f", "f", true);
}

// pdd_spot: a name is read as written, never as a pattern: a.b names no aXb.
//@ ensures \result === ""
export function spotNameAsWritten(): string {
  return palWrote(["assume val func_aXb : int"], 0, "Func_a.b", "a.b", true);
}

// pdd_spot: the external body, with its four lines around it, is an assumed contract.
//@ ensures \result === "external"
export function spotExternalBody(): string {
  return palWrote(["{", "  (* external: the contract is assumed *)", "  assume (pure False);", "  unreachable ()", "}"], 2, "Func_f", "f", true);
}

// pdd_spot: assume (pure False) without the comment before it is none, between lines that are PAL's.
//@ ensures \result === ""
export function spotExternalWithoutComment(): string {
  return palWrote(["{", "assume val func_f : int", "  assume (pure False);", "assume val acquire_literal_1 : unit -> stt_ghost unit emp_inames emp", "}"], 2, "Func_f", "f", true);
}

// pdd_spot: with no declaration PAL names as the module's source, only a target fact is PAL's.
//@ ensures \result === ""
export function spotUnknownSource(): string {
  return palWrote(["assume val func_f : x:int -> int"], 0, "Func_f", "f", false);
}

// pdd_spot: a fn whose indented signature is followed by its brace defines its body.
//@ ensures \result === true
export function spotFnBody(): boolean {
  return definesBody(["fn func_f", "  (x: int)", "  returns int", "{", "  x", "}"], "f");
}

// pdd_spot: a fn followed by a blank line defines no body.
//@ ensures \result === false
export function spotFnWithoutBody(): boolean {
  return definesBody(["fn func_f", "  (x: int)", "", "{"], "f");
}

// pdd_spot: a let whose line ends in an equals sign defines its value.
//@ ensures \result === true
export function spotLetValue(): boolean {
  return definesBody(["let rec func_f (x: int) : int =", "  x"], "f");
}

// pdd_spot: an equals sign after the blank line ending a let is none of its.
//@ ensures \result === false
export function spotLetDeclarationOnly(): boolean {
  return definesBody(["let func_f : int -> int", "", "let other_f ="], "f");
}
