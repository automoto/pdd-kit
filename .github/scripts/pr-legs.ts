import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

import { imports, type Repository } from "./test-plan.ts";
import { provesEverything, readUnitTimes, runnerPlan, unitSeconds, unitTimesFile, type Change } from "./unit-shards.ts";

/**
 * A pull request runs some of test.yml's costlier legs only when its change can reach what they test. A push to main,
 * the merge queue, the nightly run and a run by hand run every leg, and so does a pull request whose change the plan
 * can't read: a listing git couldn't give, a deleted file, a change to CI or the dependencies.
 */

/** Why every leg runs for a change, or undefined when the change can be read leg by leg. */
function everyLeg(changes: readonly Change[] | undefined): string | undefined {
  if (changes === undefined) return "git can't list what the pull request changes";
  if (changes.length === 0) return "git lists no file the pull request changes";
  for (const { path, deleted } of changes) {
    if (deleted) return `it deletes ${path}, which the tree after the change can't show a leg reading`;
    if (path.startsWith(".github/")) return `${path} is CI's own`;
    if (/(?:^|\/)package(?:-lock)?\.json$/.test(path) || path === "npm-shrinkwrap.json") return `${path} changes the installed dependencies`;
  }
  return undefined;
}

/** Words in a change's lines or paths that name another platform's behavior, so Windows may run it differently. */
const platformWords = /win32|windows|cygpath|process\.platform|path\.sep|path\.win32|\.cmd\b|\.ps1\b|\.bat\b|\.exe\b/i;

/** The lines a unified diff adds or removes: those inside its hunks, never its files' header lines. */
export function changedLines(diff: string): string[] {
  const lines: string[] = [];
  let inHunk = false;
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) inHunk = false;
    else if (line.startsWith("@@")) inHunk = true;
    else if (inHunk && (line.startsWith("+") || line.startsWith("-"))) lines.push(line);
  }
  return lines;
}

/**
 * Whether a TypeScript or JavaScript file's text may declare what every file of its project sees, as lsc reads it with
 * every unit: it has no import or export, so it's a script; it holds a triple-slash directive, a global augmentation,
 * an ambient module or a namespace export; or, for TypeScript, Node can't strip its types, so it may not parse. Read
 * from the text alone, it says yes wherever unit-shards.ts's compiler-read `declaresGlobally` could.
 */
export function mayDeclareGlobally(path: string, text: string): boolean {
  if (!/^\s*(?:import|export)\b/m.test(text)) return true;
  if (/^\s*\/\/\/\s*</m.test(text) || /\bdeclare\s+global\b/.test(text) || /\bdeclare\s+module\s*["'`]/.test(text) || /\bexport\s+as\s+namespace\b/.test(text)) return true;
  if (!/\.[cm]?tsx?$/.test(path)) return false;
  try {
    stripTypeScriptTypes(text);
    return false;
  } catch {
    return true;
  }
}

/**
 * `changes`, each TypeScript or JavaScript file marked global when it may declare globally (see `mayDeclareGlobally`)
 * at the head (`head` reads it) or the base (`base` reads it, undefined when the file wasn't there).
 */
export function markGlobal(changes: readonly Change[], head: (path: string) => string, base: (path: string) => string | undefined): Change[] {
  return changes.map(change => {
    if (!/\.[cm]?[jt]sx?$/.test(change.path)) return change;
    const sides = [...change.deleted ? [] : [head(change.path)], base(change.path)].filter(text => text !== undefined);
    return { ...change, global: sides.some(text => mayDeclareGlobally(change.path, text)) };
  });
}

/** Folders and scripts that set a machine up, which Windows runs its own way. */
const setupFiles = /^(?:packages\/setup\/|apps\/|bin\/|scripts\/install\.)/;

/**
 * Why a pull request runs the Windows test legs (test-more's windows-latest runners), or undefined when it can skip
 * them: every leg runs (see `everyLeg`), it changes setup, an installer, a plugin or bin/, or a path it changes or a line
 * it adds or removes names Windows or a platform (`diff` is the change's unified diff; undefined when git couldn't give
 * it).
 */
export function windowsTests(changes: readonly Change[] | undefined, diff: string | undefined): string | undefined {
  const every = everyLeg(changes);
  if (every !== undefined) return every;
  const setup = changes!.find(({ path }) => setupFiles.test(path));
  if (setup !== undefined) return `${setup.path} sets a machine up, which Windows does its own way`;
  const named = changes!.find(({ path }) => platformWords.test(path));
  if (named !== undefined) return `${named.path} names a platform`;
  if (diff === undefined) return "git can't show the change's lines";
  const line = changedLines(diff).find(text => platformWords.test(text));
  return line === undefined ? undefined : `a line it changes names a platform: ${line.slice(0, 120)}`;
}

/** The LemmaScript runners a full run uses, and the fewest a pull request that proves only some units uses. */
export const lemmascriptRunners = { full: 24, fewest: 6 } as const;

/** The seconds of Lean work a runner should take at most on a pull request that proves only some units. */
const runnerSeconds = 600;

/**
 * How many LemmaScript runners a run uses. Every runner checks its part of every unit with `pdd-kit tool backend`, so
 * every unit is checked whatever the count; the count only sets how many share the Lean work. A pull request whose Lean
 * steps prove only the units it touches, as unit-shards.ts plans them with the test plan's reading of imports, uses
 * enough runners for those units' measured seconds, at least `fewest`; anything else uses `full`.
 */
export function lemmascriptRunnerCount(repository: Repository, changes: readonly Change[] | undefined): { count: number; why: string } {
  if (changes === undefined || changes.length === 0) return { count: lemmascriptRunners.full, why: "every unit is proved: git lists no change it can read" };
  try {
    const every = provesEverything(changes);
    if (every !== undefined) return { count: lemmascriptRunners.full, why: `every unit is proved: ${every}` };
    const edges = imports(repository);
    const seconds = unitSeconds(readUnitTimes(readFileSync(unitTimesFile, "utf8")));
    const { parts, why } = runnerPlan(repository, lemmascriptRunners.full, file => [...edges.get(file) ?? []], changes, seconds);
    if (why.startsWith("every unit")) return { count: lemmascriptRunners.full, why };
    const total = parts.reduce((sum, part) => sum + part.seconds, 0);
    const count = Math.min(lemmascriptRunners.full, Math.max(lemmascriptRunners.fewest, Math.ceil(total / runnerSeconds)));
    return { count, why: `${why}, measured at ${Math.round(total)} s` };
  } catch (error) {
    return { count: lemmascriptRunners.full, why: `the plan couldn't read the change (${(error as Error).message.split("\n")[0]}), so every unit is proved` };
  }
}

/** What the clause check reads besides the units: a change to any runs it on every unit. */
const clauseCheckInputs = [
  /^packages\/core\/src\/backends\/lemmascript\/faithful[^/]*\.(?:mjs|ts|d\.mts|json)$/,
  /^packages\/core\/src\/backends\/lemmascript\/faithful-[^/]*\.json$/,
  /^packages\/core\/test\/lemmascript-faithful[^/]*$/,
  /^packages\/core\/test\/faithful-pending\//,
  /^packages\/core\/test\/support\/(?:faithful-cases|hermetic)\.ts$/,
  /^packages\/core\/src\/backends\/lemmascript\/(?:lsc|lsc-package|pins)\.ts$/,
  /(?:^|\/)tsconfig[^/]*\.json$/,
];

/** The clause check's runners on a run that reads every unit, and how many units one runner reads on a pull request. */
export const clauseRunners = { full: 6, unitsEach: 10 } as const;

/** Each TypeScript file under a package's src with a `//@` contract: the units the clause check reads. */
export function clauseUnits(repository: Repository): string[] {
  return repository.files.filter(file => /^packages\/[^/]+\/src\/.*\.ts$/.test(file) && /^\s*\/\/@ (?:requires|ensures|verify|contract)\b/m.test(repository.read(file))).sort();
}

/**
 * The units the clause check reads: every one (`units` undefined) when every leg runs (see `everyLeg`) or the change
 * touches what the check reads besides the units; otherwise each unit the change edits, or whose imports reach a file
 * it changes, however deep, since lsc reads what a unit imports. With how many runners share them.
 */
export function clausePlan(repository: Repository, changes: readonly Change[] | undefined): { units?: string[]; runners: number; why: string } {
  const input = changes?.find(change => clauseCheckInputs.some(pattern => pattern.test(change.path)));
  const global = changes?.find(change => change.global);
  const every = everyLeg(changes)
    ?? (input === undefined ? undefined : `${input.path} is what the check reads besides the units`)
    ?? (global === undefined ? undefined : `${global.path} may declare globally, before or after the change, and lsc reads what it declares with every unit`);
  if (every !== undefined) return { runners: clauseRunners.full, why: `every unit: ${every}` };
  const changed = new Set(changes!.map(change => change.path));
  const edges = imports(repository);
  const reaches = (unit: string) => {
    const seen = new Set([unit]);
    const next = [unit];
    while (next.length > 0) {
      const file = next.pop()!;
      if (changed.has(file)) return true;
      for (const target of edges.get(file) ?? []) if (!seen.has(target)) { seen.add(target); next.push(target); }
    }
    return false;
  };
  const units = clauseUnits(repository).filter(reaches);
  return { units, runners: Math.min(clauseRunners.full, Math.ceil(units.length / clauseRunners.unitsEach)), why: `the ${units.length} units the change reaches` };
}
