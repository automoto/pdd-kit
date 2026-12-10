import type { SourceMarker } from "../types.ts";
import {
  hasHiddenCharacter, hasNegativeIndex, hasUnicodeEscape, isEffectImport, isMutableDeclaration, patchesBuiltin, readAnnotation,
  shadowsGlobal,
} from "./ts-marker-rules.ts";

/** The `//@` annotations that take something on trust or limit what is verified, with what each does. */
const trust: Readonly<Record<string, string>> = {
  assume: "an assumption nothing proves",
  havoc: "forgets what is known about a variable",
  autohavoc: "forgets what is known about the variables a loop changes",
  extern: "a function whose body is not verified and whose contract is taken on trust",
  skip: "a statement left out of the verification",
  verify: "limits verification to the functions that carry it",
  type: "a type binding lsc takes as given",
  ghost: "ghost state",
};

/** The characters JavaScript's `\s` reads as spaces. */
const spaces = " \t\n\v\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";

/** The characters a reader can't see or tell from a space: direction marks and overrides, and non-ASCII whitespace. */
const hidden = "\u061c\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069\u0085\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";

/**
 * The `//@` lines of a TypeScript file that name a trust annotation, a name spelled with a Unicode escape, or a hidden
 * character. A plain scan for an agent to read: a `//@` comment is what lsc reads, so every one is part of the claim.
 * Each form is decided by a rule in ts-marker-rules.ts.
 */
export function tsMarkers(source: string): SourceMarker[] {
  const found: SourceMarker[] = [];
  for (const [index, line] of source.split("\n").entries()) {
    const note = (marker: string) => found.push({ line: index + 1, marker, text: line.trim().slice(0, 160) });
    const annotation = readAnnotation(line, spaces);
    if (annotation !== "" && Object.hasOwn(trust, annotation)) note(`//@ ${annotation}: ${trust[annotation]}`);
    if (shadowsGlobal(line, spaces)) note("a name that shadows a built-in global: lsc translates Math.floor as Lean's floor whatever this defines");
    if (patchesBuiltin(line, spaces)) note("an assignment to a built-in or a prototype: the proof assumes the real one");
    if (isEffectImport(line, spaces)) note("a side-effect import: code that runs before this file and that no proof reads");
    if (isMutableDeclaration(line, spaces)) note("module-level mutable state: the translation doesn't model it");
    if (hasNegativeIndex(line, spaces)) note("a negative index: JavaScript counts from the end, Lean's arrays don't");
    if (hasUnicodeEscape(line)) note("a Unicode escape: a name or string spelled so a text search misses it");
    if (hasHiddenCharacter(line, hidden)) note("hidden or non-ASCII whitespace character");
  }
  return found;
}
