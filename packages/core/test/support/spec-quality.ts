import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { mutantLanguage, mutantOrder, runMutants } from "../../src/workflows/lib/mutants.ts";
import {
    differentialReportSchemaId, mutationReportSchemaId, type DifferentialReport, type MutationKind, type MutationReport, type UnitRuns,
} from "../../src/workflows/lib/spec-quality.ts";
import type { Evidence } from "../../src/workflows/lib/verdicts.ts";

/** The files of the scripted Increment unit the spec-quality tests judge. */
export const qualityFiles = {
    spec: "spec/Increment.lean",
    model: "model/Increment.lean",
    spots: "spots/Increment.lean",
    manifest: "crosscheck/Increment/manifest.json",
} as const;

/** Their text: the spec has 17 mutation sites and the model 21. A spec run's check reads the SPOTs, and a model run's the harness. */
export const qualityTexts: Record<keyof typeof qualityFiles, string> = {
    spec: "def IncrementSpec (f : Int → Int) : Prop :=\n  ∀ x, (x < 0 → f x = 0) ∧ (0 ≤ x → f x = x + 1) ∧ (f 2 = 3)\n",
    model: "def increment (x : Int) : Int :=\n  if x < 0 then 0 else x + 1\n\ndef twice (x : Int) : Int := x * 2 + 0\n\ndef clamp (x : Int) : Int := if x > 100 then 100 else if x < 1 then 1 else x\n",
    spots: "theorem spot_two (f : Int → Int) (h : IncrementSpec f) : f 2 = 3 := by sorry\n",
    manifest: JSON.stringify({ generate: ["node", "gen.js"], run_original: ["python3", "orig.py"], run_model: ["node", "model.js"], files: ["model/Increment.lean"] }),
};

/** Writes the Increment unit's files into `cwd`. */
export async function writeQualityFiles(cwd: string): Promise<void> {
    for (const name of Object.keys(qualityFiles) as (keyof typeof qualityFiles)[]) {
        await mkdir(join(cwd, qualityFiles[name], ".."), { recursive: true });
        await writeFile(join(cwd, qualityFiles[name]), qualityTexts[name]);
    }
}

const sha256 = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");

/** What each kind of run's check reads, as `--input` names it by default here. */
const checkInputs: Record<MutationKind, readonly string[]> = { spec: [qualityFiles.spots], model: [qualityFiles.manifest, qualityFiles.model], code: [qualityFiles.spec] };

/**
 * A mutation report as the mutate tool writes it over `files` in `cwd`: the first `generated` of the files' real mutants
 * in seed s1's order (all of them by default), as mutate chooses them, listed in file order, the first `survived` of which
 * survived and the next `unviable` unviable, with the check's `inputs` hashed.
 */
export async function mutationReport(cwd: string, kind: MutationKind, files: readonly string[], options: { generated?: number; survived?: number; unviable?: number; inputs?: readonly string[] } = {}): Promise<MutationReport> {
    const texts = await Promise.all(files.map(async path => ({ path, text: await readFile(join(cwd, path), "utf8") })));
    const inputs = await Promise.all((options.inputs ?? checkInputs[kind]).map(async path => ({ path, sha256: sha256(await readFile(join(cwd, path))) })));
    const all = runMutants(texts.map(({ path, text }) => ({ file: path, text, language: mutantLanguage(path)! })), kind);
    const chosen = mutantOrder(all, "s1").slice(0, options.generated ?? all.length).sort((left, right) => left - right).map(index => all[index]!);
    const survived = options.survived ?? 0;
    const unviable = options.unviable ?? 0;
    return {
        schema: mutationReportSchemaId, kind, root: cwd, files: texts.map(({ path, text }) => ({ path, sha256: sha256(text) })), inputs,
        check: kind === "spec" ? "sh check-spots.sh" : "pdd-kit tool tla differential crosscheck/Increment --out d.json",
        seed: "s1", available: all.length, generated: chosen.length, killed: chosen.length - survived - unviable, timed_out: 0, unviable, partial: false, planned: chosen.length, cached: 0, jobs: 1,
        mutants: chosen.map((mutant, index) => ({
            id: `${mutant.file}:${mutant.id}`, file: mutant.file, operator: mutant.operator, line: mutant.line, before: mutant.before, after: mutant.after,
            outcome: index < survived ? "survived" as const : index < survived + unviable ? "unviable" as const : "killed" as const,
        })),
        started: "2026-11-20T00:00:00Z", finished: "2026-11-20T00:01:00Z",
    };
}

/** A differential report as the differential tool writes it for the scripted harness, hashing the manifest and the model. */
export async function differentialReport(cwd: string, patch: Partial<DifferentialReport> = {}): Promise<DifferentialReport> {
    const hashed = async (path: string) => ({ path, sha256: sha256(await readFile(join(cwd, path))) });
    return {
        schema: differentialReportSchemaId, root: cwd, manifest: await hashed(qualityFiles.manifest), files: [await hashed(qualityFiles.model)],
        mode: "pairwise", seed: "s1", cases: 1000, edge_cases: 1, disagreements: 0, examples: [], coverage: 92, errors: [],
        started: "2026-11-20T00:00:00Z", finished: "2026-11-20T00:01:00Z", ...patch,
    };
}

/** The scratch directory a verifier or adversary prompt names for its spec-quality runs. */
export const qualityScratch = (prompt: string) => /--work (\S+?)\/mutate-(?:spec|code)-<Unit>/.exec(prompt)?.[1];

const evidence = (report: string): Evidence => ({
    check: "mutation", unit: "Increment", claim: "The spec-quality run finished.", command: `pdd-kit tool tla mutate --out ${report}`, exit_code: 0,
    output: "MUTATION spec: every mutant killed; score 100%.", artifact: report,
});

/**
 * Writes passing spec-quality reports for the scripted Increment unit into `scratch` and returns the spec_quality a
 * verifier (`plan`: spec and model mutants and a differential run) or an adversary (`prove`: model mutants and a
 * differential run) reports with them.
 */
export async function passingQuality(cwd: string, scratch: string, phase: "plan" | "prove", units: readonly string[] = ["Increment"]): Promise<UnitRuns[]> {
    await mkdir(scratch, { recursive: true });
    const write = async (name: string, value: unknown) => {
        const path = join(scratch, name);
        await writeFile(path, JSON.stringify(value));
        return path;
    };
    // The unit's real code, which the harness reads and so its runs hash.
    const source = await readFile(join(cwd, "app.py")).then(text => [{ path: "app.py", sha256: sha256(text) }], () => []);
    const mutation = [
        ...phase === "plan" ? [{ kind: "spec" as const, report: await write("mutate-spec-Increment.json", await mutationReport(cwd, "spec", [qualityFiles.spec])), survivors: [] }] : [],
        { kind: "model" as const, report: await write("mutate-model-Increment.json", await mutationReport(cwd, "model", [qualityFiles.model], { inputs: [qualityFiles.manifest, qualityFiles.model, ...phase === "prove" ? [qualityFiles.spec] : [], ...source.map(file => file.path)] })), survivors: [] },
    ];
    const harness = await differentialReport(cwd);
    const differential = [{ report: await write("differential-Increment.json", { ...harness, files: [...harness.files, ...source] }), coverage_note: "" }];
    return units.map(unit => ({ unit, mutation, differential, evidence: [{ ...evidence(mutation[0]!.report), unit }] }));
}
