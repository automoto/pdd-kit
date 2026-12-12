import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { lscTypeScript } from "../../packages/core/src/backends/lemmascript/trust.ts";
import { isTypeScript } from "../../packages/core/src/backends/lemmascript/unit.ts";
import type { Repository } from "./test-plan.ts";
import { generatedDefinition } from "./unit-backends.ts";

/**
 * Fails when a tracked TypeScript file that LemmaScript would check has no committed generated file. The LemmaScript
 * steps after it find the units by `git ls-files '*.def.lean'`, so such a file would never be regenerated, built or
 * given to the trust gate, and CI would pass without checking it. It runs on the whole tree, before a runner keeps its
 * part of the units, and reads only what git tracks.
 *
 *   node .github/scripts/unit-sources.ts
 */

type Ts = NonNullable<ReturnType<typeof lscTypeScript>>;

/**
 * The folders whose TypeScript files are inputs that a test, or the Lean tool set's smoke test, copies elsewhere and
 * proves there. They're never units of this repository.
 */
export const notUnits: readonly RegExp[] = [/^packages\/core\/test\/fixtures\//, /^scripts\/tools\/lean\/smoke\//];

const isTest = (file: string) => /\.test\.[cm]?ts$/.test(file);

/** The test file beside a unit, as the check and prove line and `committedUnits` name it: `.test` before the extension. */
export function besideTest(source: string): string {
  const extension = /\.[cm]?ts$/.exec(source)![0];
  return `${source.slice(0, -extension.length)}.test${extension}`;
}

/**
 * Whether a TypeScript file holds a LemmaScript clause: a line comment that starts with `//@`, as TypeScript's parser
 * reads the file's comments, in the trivia before and after each token. A `//@` inside a string, a template or a block
 * comment is no clause.
 */
export function hasClause(ts: Ts, file: string, text: string): boolean {
  if (!text.includes("//@")) return false;
  type Node = { pos: number; end: number; getChildren(tree: unknown): Node[] };
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true) as unknown as Node;
  const clause = (ranges: readonly { pos: number }[] | undefined) => (ranges ?? []).some(range => text.startsWith("//@", range.pos));
  const holds = (node: Node): boolean =>
    clause(ts.getLeadingCommentRanges(text, node.pos)) || clause(ts.getTrailingCommentRanges(text, node.end)) || node.getChildren(tree).some(holds);
  return holds(tree);
}

/** Whether a test file holds a SPOT or a refuted SPOT, as the check and prove line's `grep -e pdd_spot -e pdd_refute` reads it. */
export const holdsSpot = (text: string) => text.includes("pdd_spot") || text.includes("pdd_refute");

/**
 * The tracked TypeScript files that LemmaScript would check but CI never would, each with the generated file whose
 * commit would make CI check it:
 * - a committed unit's test file that holds a SPOT or a refuted SPOT, whose `.test.def.lean` isn't committed;
 * - any file, outside `notUnits`, that holds a LemmaScript clause, whose `.def.lean` isn't committed.
 * A committed unit is a TypeScript file, not a test, whose `.def.lean` is committed, as `committedUnits` reads them.
 */
export function uncheckedSources(ts: Ts, repository: Repository): { file: string; generated: string; why: string }[] {
  const tracked = new Set(repository.files);
  const sources = repository.files.filter(isTypeScript);
  const unchecked = new Map<string, { file: string; generated: string; why: string }>();
  for (const source of sources) {
    if (isTest(source) || !tracked.has(generatedDefinition(source, repository.read(source)))) continue;
    const test = besideTest(source);
    if (!tracked.has(test)) continue;
    const text = repository.read(test);
    const generated = generatedDefinition(test, text);
    if (holdsSpot(text) && !tracked.has(generated)) unchecked.set(test, { file: test, generated, why: `holds a SPOT or a refuted SPOT beside the unit ${source}` });
  }
  for (const file of sources) {
    if (unchecked.has(file) || notUnits.some(folder => folder.test(file))) continue;
    const text = repository.read(file);
    const generated = generatedDefinition(file, text);
    if (!tracked.has(generated) && hasClause(ts, file, text)) unchecked.set(file, { file, generated, why: "holds a LemmaScript clause (a //@ line comment)" });
  }
  return [...unchecked.values()].sort((left, right) => (left.file < right.file ? -1 : left.file > right.file ? 1 : 0));
}

function main(): number {
  const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
  const ts = lscTypeScript();
  if (ts === undefined) {
    console.error("The pinned lsc isn't installed, so its TypeScript compiler can't read the files' comments as LemmaScript does: install the pinned lemmascript package first.");
    return 1;
  }
  const unchecked = uncheckedSources(ts, { files, read: path => readFileSync(path, "utf8") });
  if (unchecked.length > 0) {
    console.error(`The LemmaScript steps find the units by their committed generated files, so these files would never be checked. Prove each one's unit with pdd-kit prove, then commit the files it writes:`);
    for (const { file, generated, why } of unchecked) console.error(`  ${file} ${why}, but ${generated} isn't committed`);
    return 1;
  }
  console.log(`Every TypeScript file with a LemmaScript clause, and every committed unit's test file with a SPOT or a refuted SPOT, has its generated file committed (${files.filter(isTypeScript).length} TypeScript files read).`);
  return 0;
}

if (import.meta.main) process.exitCode = main();
