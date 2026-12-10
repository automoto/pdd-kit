import { extname, resolve } from "node:path";

import { filesOnDisk } from "../planned.ts";
import type { Support, Unit } from "../types.ts";
import { accessorProblemsIn } from "./accessors.ts";
import { closureProblems } from "./closures.ts";
import { defaultProblems } from "./defaults.ts";
import { isTypeScript, sourcePath, unitFiles } from "./unit.ts";
import { generateLean, lscExtract, pinnedLsc, type LscReport } from "./lsc.ts";
import { changeProblems } from "./mutations.ts";
import { declaresUnion, unionFieldProblems } from "./union-fields.ts";

/** What each JavaScript-family extension is, for the reason a refused unit gives. */
const notTypeScript = (file: string) => extname(file) === ".tsx"
  ? `${file} is TSX, which LemmaScript doesn't read`
  : `${file} is ${[".js", ".mjs", ".cjs", ".jsx"].includes(extname(file)) ? "JavaScript" : extname(file) ? `a ${extname(file)} file` : "a file with no extension"}, and LemmaScript reads TypeScript only`;

/**
 * Whether the LemmaScript backend takes `unit`: every file it covers must be TypeScript, none may have a closure that
 * captures anything but primitive `const` literals and primitive parameters, or a function that mentions module-scope
 * state (anything at module scope but a function, a type or a primitive `const` literal), and `lsc gen --backend=lean`
 * must accept each, since the subset is whatever lsc's Lean path accepts and, for closures and module-scope state, less
 * than that: lsc generates Lean for them that either doesn't build or proves what the TypeScript falsifies, a function with a default parameter that
 * isn't a literal (lsc drops the default, and with it whatever its evaluation does), and a unit lsc warns about (it exits 0 and
 * generates Lean that proves what the code doesn't do, as when `===` compares arrays) is refused too, and so is a change to an
 * array or object that lsc's Lean doesn't follow, or a call it can't read (mutations.ts: lsc gives objects value semantics),
 * and a union read or binding outside the allowlist union-fields.ts keeps (lsc's own narrowing of a union has holes), and an
 * accessor, a proxy or a property definition (accessors.ts: lsc reads every object as plain data). A refusal names the closure or function or lsc's own message, and names no fallback: the unit
 * goes to the model its subject names, or stays a trusted boundary with tests; the resolver's plan line carries it. The TypeScript grammar decides about
 * closures and module-scope state before lsc runs. `lsc` writes beside the source, so the probe puts the tree back as it found it. A unit
 * takes the in-place relation, because the `//@` lines are comments and the stock TypeScript build ignores them. A file
 * the plan will create isn't there to parse or hand to lsc, so only its name is judged. The `lsc` asked is the pinned one
 * (`pinnedLsc` installs it when it isn't there); one that can't be installed stops resolution.
 */
export async function lemmascriptSupports(unit: Unit, root: string, signal: AbortSignal): Promise<Support> {
  const covered = [sourcePath(unit), ...unit.files];
  const foreign = [...new Set(covered.filter(file => !isTypeScript(file) && /\.(?:[cm]?jsx?|tsx)$/.test(file)))];
  if (!isTypeScript(sourcePath(unit)) || foreign.length) {
    return { ok: false, reasons: (isTypeScript(sourcePath(unit)) ? foreign : [sourcePath(unit)]).map(notTypeScript) };
  }
  const { existing: files } = await filesOnDisk(unitFiles(unit), root);
  if (files.length) await pinnedLsc(signal);
  const closures: string[] = [];
  for (const file of files) {
    for (const problem of accessorProblemsIn(resolve(root, file), files.map(other => resolve(root, other)))) closures.push(`${file}${problem.line === undefined ? "" : ` line ${problem.line}`}: ${problem.detail}`);
    for (const problem of await closureProblems(resolve(root, file), signal, { root, unit: files })) closures.push(problem.kind === "unreadable" ? `${file} ${problem.detail}` : `${file} line ${problem.line}: ${problem.detail}`);
  }
  if (closures.length) return { ok: false, reasons: closures };
  const reports = new Map<string, LscReport>();
  for (const file of files) {
    const extracted = await lscExtract(resolve(root, file), root, signal);
    if ("problem" in extracted) return { ok: false, reasons: [`${file}: ${extracted.problem}`] };
    const defaults = defaultProblems(extracted.report);
    if (defaults.length) return { ok: false, reasons: defaults.map(problem => `${file} line ${problem.line}: ${problem.detail}`) };
    reports.set(file, extracted.report);
  }
  for (const file of files) {
    const generated = await generateLean(resolve(root, file), root, signal);
    if (generated.refused !== undefined) return { ok: false, reasons: [`lsc gen --backend=lean refuses ${file}: ${generated.refused}`] };
    if (generated.warnings.length) return { ok: false, reasons: [...new Set(generated.warnings)].map(warning => `lsc gen --backend=lean warns about ${file}: ${warning}`) };
    // A change lsc's Lean doesn't follow and a union read outside the allowlist are refused together, each with its line.
    const problems = changeProblems(resolve(root, file), new Map(files.map(other => [resolve(root, other), reports.get(other)!.functions])), new Set(reports.get(file)!.externs.map(entry => entry.qualified)));
    if (await declaresUnion(file, root, signal)) problems.push(...await unionFieldProblems(file, root, reports.get(file)!, generated.files, signal));
    if (problems.length) return { ok: false, reasons: problems.map(problem => `${file}${problem.line === undefined ? "" : ` line ${problem.line}`}: ${problem.detail}`) };
  }
  return { ok: true, relation: { kind: "in-place", erasure: { argv: ["tsc", "--noEmit", ...unitFiles(unit)], cwd: root } } };
}
