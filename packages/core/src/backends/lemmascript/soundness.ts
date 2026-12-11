/**
 * Every LemmaScript soundness check, in one place: what `lsc` accepts and then translates to Lean that proves what the
 * TypeScript falsifies. The backend's resolution (`supports()`) and the trust gate (`lemmascriptTrust`, prove's last
 * step and the CI gate) both run `soundnessProblems`, so a unit routed to LemmaScript before a check existed, or edited
 * after it was routed, meets every check again before its proof counts. It imports only Node's own modules and
 * pdd-kit's plain ones, so the trust gate, one file, carries it.
 */
import { relative, resolve } from "node:path";

import { printedPath } from "../../workflows/lib/printed-path.ts";
import { accessorProblemsIn } from "./accessors.ts";
import { closureProblems } from "./closures.ts";
import { defaultProblems } from "./defaults.ts";
import type { LscReport } from "./lsc.ts";
import { generateLeanWith, type LscRunner } from "./lsc-gen.ts";
import { changeProblems } from "./mutations.ts";
import { declaresUnion, unionFieldProblems } from "./union-fields.ts";

/** One construct a check refuses: its file as given, its line when the check names one, the check, why, and the reason resolution gives for it. */
export type SoundnessProblem = { file: string; line?: number; check: string; detail: string; reason: string };

/** How the checks ask the pinned lsc: its extract report of a file, and any other command it runs, both in the project's root. */
export type SoundnessLsc = {
  extract: (file: string) => Promise<{ report: LscReport } | { problem: string }>;
  run: LscRunner;
};

/**
 * What the soundness checks refuse in `files`, paths from `root` or absolute, one unit's files read together, in the
 * order resolution has always met them, stopping at the first stage that refuses something:
 * - an accessor, a proxy or a property definition (accessors.ts), and a closure over what can change, module-scope
 *   state or a name lsc may tie to another binding (closures.ts), in every file;
 * - lsc's extract failing, or a default that isn't a literal (defaults.ts), file by file;
 * - `lsc gen --backend=lean` refusing a file or warning about it, then a change to an array or object lsc's Lean
 *   doesn't follow (mutations.ts) and a union read outside the allowlist (union-fields.ts), file by file.
 * `gen` runs in place, and pdd-kit keeps what it would write without letting it write (lsc-gen.ts, `generateLeanWith`). With `importsAccounted`, the caller
 * (the trust gate) carries an imported function's unproved `//@` contract itself, proved by a file it checks or by a
 * TRUSTED comment at the import, so a finding about an import only for that contract is left to it
 * (`ClosureProblem.contract`); a finding about an impure import stays, whatever comment the import has.
 */
export async function soundnessProblems(files: readonly string[], root: string, lsc: SoundnessLsc, signal: AbortSignal, options: { importsAccounted?: boolean } = {}): Promise<SoundnessProblem[]> {
  const unit = files.map(file => relative(root, resolve(root, file)));
  const problems: SoundnessProblem[] = [];
  const at = (file: string, line: number | undefined) => `${printedPath(file)}${line === undefined ? "" : ` line ${line}`}`;
  for (const file of files) {
    const path = resolve(root, file);
    for (const problem of accessorProblemsIn(path, unit.map(other => resolve(root, other)))) {
      problems.push({ file, ...problem.line === undefined ? {} : { line: problem.line }, check: "accessor", detail: problem.detail, reason: `${at(file, problem.line)}: ${problem.detail}` });
    }
    for (const problem of await closureProblems(path, signal, { root, unit })) {
      if (problem.contract && options.importsAccounted) continue;
      if (problem.kind === "unreadable") problems.push({ file, check: "closure", detail: problem.detail, reason: `${printedPath(file)} ${problem.detail}` });
      else problems.push({ file, line: problem.line, check: problem.kind === "closure" ? "closure" : problem.kind === "scope" ? "scope" : "module state", detail: problem.detail, reason: `${at(file, problem.line)}: ${problem.detail}` });
    }
  }
  if (problems.length) return problems;
  const reports = new Map<string, LscReport>();
  for (const file of files) {
    const extracted = await lsc.extract(file);
    if ("problem" in extracted) return [{ file, check: "lsc extract", detail: extracted.problem, reason: `${printedPath(file)}: ${extracted.problem}` }];
    const defaults = defaultProblems(extracted.report);
    if (defaults.length) return defaults.map(problem => ({ file, line: problem.line, check: "default", detail: problem.detail, reason: `${at(file, problem.line)}: ${problem.detail}` }));
    reports.set(file, extracted.report);
  }
  for (const file of files) {
    const path = resolve(root, file);
    const generated = await generateLeanWith(lsc.run, path, root);
    if (generated.refused !== undefined) return [{ file, check: "lsc gen", detail: `lsc gen --backend=lean refuses it: ${generated.refused}`, reason: `lsc gen --backend=lean refuses ${printedPath(file)}: ${generated.refused}` }];
    if (generated.warnings.length) return [...new Set(generated.warnings)].map(warning => ({ file, check: "lsc gen", detail: `lsc gen --backend=lean warns: ${warning}`, reason: `lsc gen --backend=lean warns about ${printedPath(file)}: ${warning}` }));
    // A change lsc's Lean doesn't follow and a union read outside the allowlist are refused together, each with its line.
    const found = changeProblems(path, new Map(files.map(other => [resolve(root, other), reports.get(other)!.functions])), new Set(reports.get(file)!.externs.map(entry => entry.qualified)), undefined, root)
      .map(problem => ({ file, ...problem.line === undefined ? {} : { line: problem.line }, check: "change", detail: problem.detail, reason: `${at(file, problem.line)}: ${problem.detail}` }));
    if (await declaresUnion(lsc.run, file)) {
      for (const problem of await unionFieldProblems(file, root, reports.get(file)!, generated.files)) found.push({ file, ...problem.line === undefined ? {} : { line: problem.line }, check: "union", detail: problem.detail, reason: `${at(file, problem.line)}: ${problem.detail}` });
    }
    if (found.length) return found;
  }
  return [];
}
