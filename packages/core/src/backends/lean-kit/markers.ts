import type { SourceMarker } from "../types.ts";

/** The Lean words whose use a reader should look at: a proof left open, a trust declaration, a construct that changes what other text means, or one that runs code while the file elaborates. */
const watched: Readonly<Record<string, string>> = {
  sorry: "a proof left open (sorryAx)", admit: "a proof left open",
  axiom: "an axiom: assumed, not proved", opaque: "an opaque constant: its value is hidden from proofs",
  native_decide: "native_decide trusts the compiler (Lean.ofReduceBool)", implemented_by: "compiled code runs another constant", extern: "compiled code runs foreign code",
  partial: "a partial def: no termination proof, opaque to proofs", unsafe: "unsafe code",
  macro: "a macro can change what later text means", macro_rules: "a macro can change what later text means", syntax: "new syntax can change what later text means", notation: "notation can change what later text means",
  infix: "notation can change what later text means", infixl: "notation can change what later text means", infixr: "notation can change what later text means", prefix: "notation can change what later text means", postfix: "notation can change what later text means",
  elab: "an elaborator runs code while the file elaborates", elab_rules: "an elaborator runs code while the file elaborates", initialize: "runs code when the module loads",
  run_cmd: "runs code while the file elaborates", run_elab: "runs code while the file elaborates", run_meta: "runs code while the file elaborates",
  unseal: "unseals a definition", seal: "seals a definition",
};

/** Whole lines of Lean with `--` comments, nested `/- … -/` blocks and string literals blanked. */
function blanked(source: string): string[] {
  let depth = 0;
  let out = "";
  for (let index = 0; index < source.length; index++) {
    const character = source[index]!;
    if (depth === 0 && source.startsWith("/-", index)) { depth = 1; out += "  "; index++; continue; }
    if (depth > 0 && source.startsWith("/-", index)) { depth++; out += "  "; index++; continue; }
    if (depth > 0 && source.startsWith("-/", index)) { depth--; out += "  "; index++; continue; }
    if (depth > 0) { out += character === "\n" ? "\n" : " "; continue; }
    if (source.startsWith("--", index)) { while (index < source.length && source[index] !== "\n") { out += " "; index++; } index--; continue; }
    if (character === "\"") {
      out += "\"";
      index++;
      while (index < source.length && source[index] !== "\"") { out += source[index] === "\n" ? "\n" : " "; index += source[index] === "\\" ? 2 : 1; }
      out += "\"";
      continue;
    }
    out += character;
  }
  return out.split("\n");
}

/**
 * The lines of Lean source that use a word in `watched`, `local instance`, `scoped instance`, `set_option`, or hold a
 * character that makes the file read differently from how it renders. A plain scan with comments and strings blanked,
 * for an agent to read; Lean's own audit (`pdd-kit tool lemmascript report --axioms`) is the account of what a declaration depends on.
 */
export function leanMarkers(source: string): SourceMarker[] {
  const found: SourceMarker[] = [];
  const original = source.split("\n");
  for (const [index, line] of blanked(source).entries()) {
    const note = (marker: string) => found.push({ line: index + 1, marker, text: (original[index] ?? "").trim().slice(0, 160) });
    for (const word of new Set(line.match(/(?<![\w'.«])[A-Za-z_][\w']*/g) ?? [])) if (Object.hasOwn(watched, word)) note(`${word}: ${watched[word]}`);
    if (/\b(?:local|scoped)\s+instance\b/.test(line)) note("local instance: can change which instance a statement means");
    if (/\bset_option\s+(?:debug\.skipKernelTC|maxRecDepth|autoImplicit|pp\.|linter\.)/.test(line)) note("set_option: an option that changes what is checked or how a statement is read");
    if (/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/.test(original[index] ?? "")) note("hidden or non-ASCII whitespace character");
  }
  return found;
}
