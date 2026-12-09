import type { SourceMarker } from "../types.ts";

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

/**
 * The `//@` lines of a TypeScript file that name a trust annotation, a name spelled with a Unicode escape, or a hidden
 * character. A plain scan for an agent to read: a `//@` comment is what lsc reads, so every one is part of the claim.
 */
export function tsMarkers(source: string): SourceMarker[] {
  const found: SourceMarker[] = [];
  for (const [index, line] of source.split("\n").entries()) {
    const note = (marker: string) => found.push({ line: index + 1, marker, text: line.trim().slice(0, 160) });
    const annotation = /^\s*\/\/@\s*([A-Za-z][\w-]*)/.exec(line)?.[1];
    if (annotation !== undefined && Object.hasOwn(trust, annotation)) note(`//@ ${annotation}: ${trust[annotation]}`);
    if (/\b(?:const|let|var|function|class)\s+(?:Math|Number|String|Array|Object|JSON|Map|Set|Date)\b/.test(line)) note("a name that shadows a built-in global: lsc translates Math.floor as Lean's floor whatever this defines");
    if (/\b(?:Math|Number|String|Array|Object|JSON)\.(?:prototype\.)?[A-Za-z_$][\w$]*\s*=(?!=)|\.prototype\.[A-Za-z_$][\w$]*\s*=(?!=)/.test(line)) note("an assignment to a built-in or a prototype: the proof assumes the real one");
    if (/^\s*import\s+["']/.test(line)) note("a side-effect import: code that runs before this file and that no proof reads");
    if (/^(?:let|var|const)\s+[\w$]+\s*(?::[^=]+)?=\s*(?:\[|\{|new\b)/.test(line)) note("module-level mutable state: the translation doesn't model it");
    if (/\.(?:slice|splice|at)\(\s*-|\[\s*-/.test(line)) note("a negative index: JavaScript counts from the end, Lean's arrays don't");
    if (/\\u[0-9A-Fa-f]{4}|\\u\{[0-9A-Fa-f]+\}/.test(line)) note("a Unicode escape: a name or string spelled so a text search misses it");
    if (/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/.test(line)) note("hidden or non-ASCII whitespace character");
  }
  return found;
}
