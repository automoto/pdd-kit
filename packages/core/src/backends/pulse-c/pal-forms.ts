import { rm } from "node:fs/promises";

import { structuralMatches } from "../../tools/ast-grep.ts";
import { pinnedSourceFiles } from "../source.ts";
import { palSource } from "./sources.ts";

/**
 * How PAL's C writes a specification, as the pinned PAL defines it: the clause macros a contract carries its predicates
 * in, such as `_requires`, and the markers that make a function one a contract may call, such as `_pure`.
 */
export interface PalForms {
  clauses: ReadonlySet<string>;
  pure: ReadonlySet<string>;
}

/** PAL's forms, read from its source at the pinned commit (test/pal.h and cpp/impl.cpp). */
export async function palForms(signal: AbortSignal): Promise<PalForms> {
  const paths = ["test/pal.h", "cpp/impl.cpp"];
  const { folder, files: [header, frontEnd] } = await pinnedSourceFiles(palSource, paths, signal);
  try {
    return await formsOf(header!, frontEnd!, signal);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** Whether a macro's expansion annotates a declaration with `annotation`: `__attribute__((annotate("pal-pure")))`. */
const annotates = (expansion: string, annotation: string) => {
  const quoted = JSON.stringify(annotation).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^__attribute(?:__)?\\s*\\(\\(\\s*annotate\\s*\\(\\s*${quoted}\\s*\\)`).test(expansion.trim());
};

/** An expansion PAL reads a predicate from: an annotation attribute that captures its argument. */
const capturesPredicate = (expansion: string) =>
  /^__attribute(?:__)?\s*\(\(\s*annotate\s*\(\s*"[^"]*"[^]*\b__capture_args\s*\(/.test(expansion.trim());

/**
 * PAL's forms in its pal.h (`header`) and its front end (`frontEnd`, cpp/impl.cpp), read by ast_grep with the C and
 * C++ grammars:
 * - a clause macro is a function-like macro of pal.h that expands to an annotation attribute capturing its argument,
 *   as `_requires(p)` expands to `__attribute__((annotate("pal-requires", __capture_args(p))))`, or to another clause
 *   macro, as `_preserves(p)` expands to `_requires(p) _ensures(p)`. A macro that expands to a statement, as `_assert`
 *   does, is no clause;
 * - a pure marker is a pal.h macro that expands to the annotation PAL's front end marks a function pure for: the one
 *   the condition before `builder.set_pure()` compares.
 * A macro's expansion is read as the tokens it is: to C's grammar, a macro's body is text. Either set empty means the
 * source changed shape, and the plan check can't read PAL's C contracts: it throws.
 */
export async function formsOf(header: string, frontEnd: string, signal?: AbortSignal): Promise<PalForms> {
  const functionLike = await structuralMatches(["#define $NAME($$$PARAMS) $VALUE\n"], [header], signal);
  const objectLike = await structuralMatches(["#define $NAME $VALUE\n"], [header], signal);
  const definitions = (matches: typeof functionLike.matches) => matches.flatMap(match => {
    const { NAME: name, VALUE: expansion } = match.metaVariables ?? {};
    return name && expansion ? [{ name, expansion }] : [];
  });
  const macros = definitions(functionLike.matches);
  const clauses = new Set(macros.filter(({ expansion }) => capturesPredicate(expansion)).map(({ name }) => name));
  for (let grew = true; grew; ) {
    grew = false;
    for (const { name, expansion } of macros) {
      const first = /^\s*([A-Za-z_]\w*)\s*\(/.exec(expansion)?.[1];
      if (!clauses.has(name) && first !== undefined && clauses.has(first)) {
        clauses.add(name);
        grew = true;
      }
    }
  }
  const setsPure = await structuralMatches(["if ($$$CONDITION) { builder.set_pure(); }"], [frontEnd], signal);
  const annotations = setsPure.matches.flatMap(match =>
    [...(match.metaVariables?.CONDITION ?? "").matchAll(/"([^"\\]+)"/g)].map(found => found[1]!));
  const pure = new Set(definitions(objectLike.matches)
    .filter(({ expansion }) => annotations.some(annotation => annotates(expansion, annotation)))
    .map(({ name }) => name));
  if (!clauses.size || !pure.size) {
    throw new Error("PAL's source no longer shows its clause macros or its pure marker (test/pal.h, and "
      + "builder.set_pure() in cpp/impl.cpp), so its C contracts can't be read");
  }
  return { clauses, pure };
}
