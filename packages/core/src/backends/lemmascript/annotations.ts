import { rm } from "node:fs/promises";

import { nodesOfKinds, structuralMatches } from "../../tools/ast-grep.ts";
import { pinnedSourceFiles } from "../source.ts";
import { lemmascriptToolSource } from "./sources.ts";

/**
 * How LemmaScript writes a specification, as its pinned `lsc` reads one: a comment that starts with `prefix` (`//@ `),
 * then one of `keywords` (`requires`, `ensures`, …), then the expression.
 */
export interface LemmaScriptAnnotations {
  prefix: string;
  keywords: ReadonlySet<string>;
}

/** LemmaScript's annotations, read from its source at the pinned commit (tools/src/extract.ts and tools/src/ir.ts). */
export async function lemmaScriptAnnotations(signal: AbortSignal): Promise<LemmaScriptAnnotations> {
  const paths = ["tools/src/extract.ts", "tools/src/ir.ts"];
  const { folder, files: [extract, ir] } = await pinnedSourceFiles(lemmascriptToolSource, paths, signal);
  try {
    return await annotationsOf(extract!, ir!, signal);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** The text of each string literal in `code`, such as each of an array literal's items. */
const strings = (code: string) =>
  [...code.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(match => JSON.parse(`"${match[1]}"`) as string);

/** A keyword as an IR property names it: `done_with` as `doneWith`. */
const camel = (keyword: string) => keyword.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase());

/**
 * LemmaScript's annotations, read by ast_grep with the TypeScript grammar: the `PREFIX` and the `KEYWORDS` lsc's
 * annotation parser reads (extract.ts), each kept only when lsc's IR (ir.ts) holds an expression for it, a property of
 * `Expr` type under its name in camelCase, or its plural (`invariants`). So `requires`, `ensures`, `decreases`,
 * `done_with` and `invariant` are read as code, and `contract`, which is prose, and `type` never are. Either missing
 * means the source changed shape, and the plan check can't read LemmaScript contracts: it throws.
 */
export async function annotationsOf(
  extract: string,
  ir: string,
  signal?: AbortSignal,
): Promise<LemmaScriptAnnotations> {
  const prefix = await structuralMatches(["const PREFIX = $PREFIX;"], [extract], signal);
  const keywords = await structuralMatches(["const KEYWORDS = [$$$KEYWORDS] as const;"], [extract], signal);
  const properties = await nodesOfKinds(["property_signature"], ["name", "type"], [ir], signal);
  const expressions = new Set(properties.matches.flatMap(({ metaVariables: read = {} }) =>
    read.name && /\bExpr\b/.test(read.type ?? "") ? [read.name] : []));
  const [written] = strings(prefix.matches[0]?.metaVariables?.PREFIX ?? "");
  const kept = new Set(strings(keywords.matches[0]?.text ?? "")
    .filter(keyword => expressions.has(camel(keyword)) || expressions.has(`${camel(keyword)}s`)));
  if (!written || !kept.size) {
    throw new Error("LemmaScript's source no longer shows how lsc reads an annotation (PREFIX and KEYWORDS in "
      + "tools/src/extract.ts, each an Expr in tools/src/ir.ts), so its contracts can't be read");
  }
  return { prefix: written, keywords: kept };
}
