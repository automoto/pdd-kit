import { basename, dirname, join } from "node:path";

/**
 * lsc's module-name directive as lsc reads it: the first `//@ lean-module <name>` anywhere in a file's text, a string's
 * or a clause's included (tools/src/lsc.ts, `leanModuleDirective`).
 */
export const leanModuleDirective = /\/\/@ lean-module ([A-Za-z0-9_.-]+)/;

/** Where lsc writes a TypeScript file's Lean files, and the name it gives them: `<dir>/<name>.<part>.lean`, module `«<name>.<part>»`. */
export type LeanBase = { dir: string; name: string };

export type LeanPart = "types" | "def" | "spec" | "proof";

/**
 * The Lean files of the TypeScript file `file`, whose text is `text`, as lsc names them: beside the file, after its
 * `//@ lean-module <name>` when it has one, else after the file's own name without a final `.ts` (lsc's
 * `path.basename(file, ".ts")`, so `x.mts` keeps its extension). The one place pdd-kit names a
 * unit's Lean modules; the shell steps' `lean_base` (index.ts) is its twin.
 */
export function leanBase(file: string, text: string): LeanBase {
  const named = leanModuleDirective.exec(text)?.[1];
  return { dir: dirname(file), name: named ?? basename(file, ".ts") };
}

/** One of the Lean files lsc writes, or a person writes, for a TypeScript file, as lsc joins its name: `.` and `..` stay names in its folder. */
export const leanFile = (base: LeanBase, part: LeanPart) => join(base.dir, `${base.name}.${part}.lean`);

/** The Lean module of one of those files, as Lean names it. */
export const leanModule = (base: LeanBase, part: LeanPart) => `«${base.name}.${part}»`;
