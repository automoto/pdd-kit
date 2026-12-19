/**
 * The faithful subset: the TypeScript the pinned `lsc` translates to Lean that computes what Node computes, and the
 * check that keeps a LemmaScript unit inside it.
 *
 * Review found lsc's mistranslations one at a time, each fixed by a check of its own: a union field read with no
 * narrowing, a bare block flattened into its function, a `for` counter that replaces a module binding, an out-of-range
 * element read that gives Lean's default where Node gives undefined, a negative slice bound counted as 0, a length minus
 * a number computed as a natural number, a closure over a `let`, a change used as a value. Each made a proof hold that
 * Node falsifies, and a list of what to refuse always has a next entry. So this check works the other way round: it
 * admits a node of the unit's files only when an entry of faithful-subset.json admits it, under that entry's
 * constraints, and refuses everything else with the construct and the rewrite. Each entry stands on a test that runs
 * the generated Lean and Node on the same inputs and finds them equal (packages/core/test/lemmascript-faithful-differential.test.ts).
 *
 * The subset is checked against one lsc: faithful-subset.json names its version and commit, and the check refuses
 * every unit when the pinned lsc is another, so a pin change can't land before the subset is checked again.
 *
 * What the subset promises holds on a value domain: numbers that are safe integers whose results stay within
 * ±(2^53 - 1), and strings with no character outside the BMP (faithful-subset.json's `domain`). A unit's callers keep its
 * values inside it.
 * A function's own or a callee's `//@ ensures` is a fact only because the trust gate refuses a unit with an extracted
 * function it holds no proof of: the promise is about units whose proofs hold.
 *
 * The `//@` clauses are checked too, as lsc parsed them (`lsc info --typed --bodies`): a clause is a Lean Prop, so an
 * out-of-range element read or a natural-number subtraction in one changes what it says, and Node's reading of the clause
 * is another (faithfulClauseProblemsIn).
 *
 * `report` runs it. supports() refuses with it once every unit pdd-kit commits is inside the subset; until then
 * lemmascript-faithful.test.ts holds the units still outside, a list that only shrinks.
 *
 * The other soundness checks beside it in supports() and `report` (closures, defaults, changes, union fields) stay as
 * they are: what a closure captures, what an import may be and what a call may change are theirs, and the subset admits
 * the node only as syntax.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { clauseEvidenceProblems, clauseProblems, faithfulAssumptions, faithfulProblems, type FaithfulAssumption, type FaithfulSubset } from "./faithful.mjs";
import { lscHome } from "./lsc-package.ts";
import { lscPin, runLsc, type lscExtract } from "./lsc.ts";
import type { LscRunner } from "./lsc-gen.ts";
import { lscMorph, lscProgram, type Morph } from "./mutations.ts";

/** faithful-subset.json, read once. */
export const faithfulSubset: FaithfulSubset = JSON.parse(readFileSync(fileURLToPath(new URL("faithful-subset.json", import.meta.url)), "utf8")) as FaithfulSubset;

/**
 * lsc's program for `path` (`lscProgram`) as the faithful subset reads its types: with strictNullChecks on, whatever the
 * project's tsconfig says. lsc writes a value as an Option by how it is declared, a `?`, a `| undefined` type or a Map's
 * get, and without strictNullChecks the type checker reads each of those as a plain number, string or boolean.
 */
export const faithfulProgram = (morph: Morph, path: string) => lscProgram(morph, path, [], { strictNullChecks: true });

/**
 * The nodes of `file` outside the faithful subset, each with its line and why; one problem with no line when the check
 * can't run (the TypeScript compiler of the pinned lsc can't be loaded, the file can't be read, or the subset was
 * checked at another lsc than the pin).
 */
export function faithfulProblemsIn(file: string, folder = lscHome()): { line?: number; detail: string }[] {
  const morph = lscMorph(folder);
  if (typeof morph === "string") return [{ detail: `can't be checked against the faithful subset, since the TypeScript compiler of the pinned lsc can't be loaded: ${morph}` }];
  const path = resolve(file);
  if (!existsSync(path)) return [{ detail: "can't be checked against the faithful subset" }];
  try {
    const program = faithfulProgram(morph, path);
    const source = program.getSourceFile(path);
    if (source === undefined) return [{ detail: "can't be checked against the faithful subset" }];
    return faithfulProblems(morph.ts, program, source, faithfulSubset, { version: lscPin.version, commit: lscPin.commit }).map(problem => ({ ...problem.line === undefined ? {} : { line: problem.line }, detail: `${problem.detail} (faithful subset: ${problem.construct})` }));
  } catch (error) {
    return [{ detail: `can't be checked against the faithful subset: ${error instanceof Error ? error.message : String(error)}` }];
  }
}

/**
 * The reads in `file`'s `//@` clauses outside the faithful subset, each with its line (the clause's, when it can be found
 * in the function, else the function's) and why; one problem with no line, marked `unread`, when the file or lsc's typed
 * IR of it can't be read, so nothing was checked. `file` is a path from `root`, where lsc runs. `extracted` is what lsc
 * extract read from it, which the caller has already run, and every function and clause in it must be in the typed IR
 * too; without it, only the typed IR is read, as CI's clause check reads it. A file with no `//@` line has no clause to
 * read, and lsc isn't run for it. `lsc` runs the pinned lsc in `root`.
 */
export async function faithfulClauseProblemsIn(file: string, root: string, extracted: Awaited<ReturnType<typeof lscExtract>> | undefined, signal: AbortSignal, lsc: LscRunner = args => runLsc(args, root, signal)): Promise<{ line?: number; detail: string; unread?: true }[]> {
  let source: string;
  try {
    source = readFileSync(resolve(root, file), "utf8");
  } catch (error) {
    return [{ detail: `can't have its //@ clauses checked against the faithful subset: it can't be read: ${error instanceof Error ? error.message : String(error)}`, unread: true }];
  }
  if (!source.includes("//@")) return [];
  const run = await lsc(["info", "--typed", "--bodies", file]);
  if (!run.ok) return [{ detail: `can't have its //@ clauses checked against the faithful subset: lsc info failed: ${run.why}`, unread: true }];
  let info: unknown;
  try {
    info = JSON.parse(run.stdout);
  } catch {
    return [{ detail: "can't have its //@ clauses checked against the faithful subset: lsc info printed no JSON", unread: true }];
  }
  if (extracted !== undefined) {
    // Every function and clause lsc extract reads must be in its typed IR too, or a clause would go unchecked.
    if ("problem" in extracted) return [{ detail: `can't have its //@ clauses checked against the faithful subset: ${extracted.problem}`, unread: true }];
    const missing = clauseEvidenceProblems(info, extracted.report.functions);
    if (missing.length) return missing.map(problem => ({ detail: problem.detail }));
  }
  const text = source.split(/\r?\n/);
  return clauseProblems(info, faithfulSubset, { version: lscPin.version, commit: lscPin.commit }).map(problem => {
    const line = problem.function === undefined ? undefined : clauseLine(text, problem.function, problem.clause!, problem.read);
    return { ...line === undefined ? {} : { line }, detail: `${problem.function === undefined ? "" : `\`${problem.function}\`'s ${problem.clause} `}${problem.detail} (faithful subset: ${problem.construct})` };
  });
}

/** The line of the first `//@ <clause>` in function `name` that holds `read`, or the function's own line. */
function clauseLine(lines: readonly string[], name: string, clause: string, read: string | undefined): number | undefined {
  const start = lines.findIndex(line => new RegExp(`\\bfunction\\s+${name}\\b`).test(line));
  if (start < 0) return undefined;
  for (let at = Math.max(0, start - 20); at < lines.length; at++) {
    if (at > start && /^\s*(?:export\s+)?function\b/.test(lines[at]!)) break;
    if (new RegExp(`^\\s*//@\\s*${clause}\\b`).test(lines[at]!) && (read === undefined || lines[at]!.includes(read))) return at + 1;
  }
  return start + 1;
}

/**
 * The nodes of `file` the faithful subset admits only because a `//@` annotation holds, each with its line and the
 * annotation: the verdict is faithful if the unit's proofs hold, which the trust gate checks. None when the check can't
 * run, which faithfulProblemsIn reports.
 */
export function faithfulAssumptionsIn(file: string, folder = lscHome()): { line: number; detail: string }[] {
  const morph = lscMorph(folder);
  const path = resolve(file);
  if (typeof morph === "string" || !existsSync(path)) return [];
  try {
    const program = lscProgram(morph, path);
    const source = program.getSourceFile(path);
    if (source === undefined) return [];
    return assumptionMessages(faithfulAssumptions(morph.ts, program, source, faithfulSubset, { version: lscPin.version, commit: lscPin.commit }));
  } catch {
    return [];
  }
}

/**
 * Assumptions as a door prints them: one for each source line and the annotations it rests on, however many nodes of
 * the line rest on them (an assignment and the subtraction it holds), named by the first.
 */
export function assumptionMessages(assumptions: readonly FaithfulAssumption[]): { line: number; detail: string }[] {
  const seen = new Set<string>();
  const lines: { line: number; detail: string }[] = [];
  for (const assumption of assumptions) {
    const key = JSON.stringify([assumption.line, assumption.annotations.map(annotation => [annotation.kind, annotation.text, annotation.callee ?? ""])]);
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push({ line: assumption.line, detail: `${assumption.detail} (faithful subset: ${assumption.construct})` });
  }
  return lines;
}
