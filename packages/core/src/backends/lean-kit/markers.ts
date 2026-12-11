import type { SourceMarker } from "../types.ts";
import { blankLean, dotRaws, hasHiddenCharacter, stringBraces, usesLocalInstance, usesSetOption, watchedWords } from "./marker-rules.ts";

/** The Lean words whose use a reader should look at: a proof left open, a trust declaration, a construct that changes what other text means, or one that runs code while the file elaborates. */
const watched: Readonly<Record<string, string>> = {
  sorry: "a proof left open (sorryAx)", admit: "a proof left open",
  axiom: "an axiom: assumed, not proven", opaque: "an opaque constant: its value is hidden from proofs",
  native_decide: "native_decide trusts the compiler (Lean.ofReduceBool)", implemented_by: "compiled code runs another constant", extern: "compiled code runs foreign code",
  partial: "a partial def: no termination proof, opaque to proofs", unsafe: "unsafe code",
  macro: "a macro can change what later text means", macro_rules: "a macro can change what later text means", syntax: "new syntax can change what later text means", notation: "notation can change what later text means",
  infix: "notation can change what later text means", infixl: "notation can change what later text means", infixr: "notation can change what later text means", prefix: "notation can change what later text means", postfix: "notation can change what later text means",
  elab: "an elaborator runs code while the file elaborates", elab_rules: "an elaborator runs code while the file elaborates", initialize: "runs code when the module loads",
  run_cmd: "runs code while the file elaborates", run_elab: "runs code while the file elaborates", run_meta: "runs code while the file elaborates",
  unseal: "unseals a definition", seal: "seals a definition",
};

/** The characters JavaScript's `\s` reads as spaces. */
const spaces = "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";

/** The characters that make a file read differently from how it renders: direction marks and overrides, and whitespace that isn't ASCII. */
const hidden = "\u061c\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069\u0085\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";

/**
 * The lines of Lean source that use a word in `watched`, `local instance`, `scoped instance`, `set_option`, or hold a
 * character that makes the file read differently from how it renders. A plain scan with comments and strings blanked,
 * for an agent to read; Lean's own audit (`pdd-kit tool lemmascript report --axioms`) is the account of what a declaration depends on.
 */
export function leanMarkers(source: string): SourceMarker[] {
  const found: SourceMarker[] = [];
  const original = source.split("\n");
  const names = Object.keys(watched);
  const dots = dotRaws(source).split("\n");
  const braces = stringBraces(source).split("\n");
  for (const [index, line] of blankLean(source).split("\n").entries()) {
    const note = (marker: string) => found.push({ line: index + 1, marker, text: original[index]!.trim().slice(0, 160) });
    for (const word of watchedWords(line, names)) note(`${word}: ${watched[word]}`);
    if (usesLocalInstance(line, spaces)) note("local instance: can change which instance a statement means");
    if (usesSetOption(line, spaces)) note("set_option: an option that changes what is checked or how a statement is read");
    if (dots[index]!.includes(".")) note("a dot before r and a quote: a hint from the text alone, since Lean reads a name or a raw string there by the syntax around it; the scan reads a name, so a marker after it, on this line or later, may be missed");
    if (braces[index]!.includes("{")) note("a brace in a string: a hint from the text alone, since a syntax around the string, as throwErrorAt's or trace's, can read it as an interpolated string whose braces hold code; the scan reads a plain string, so a marker in the braces or after the string may be missed");
    if (hasHiddenCharacter(original[index]!, hidden)) note("hidden or non-ASCII whitespace character");
  }
  return found;
}
