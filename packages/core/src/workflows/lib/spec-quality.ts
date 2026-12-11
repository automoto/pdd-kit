import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep, win32 } from "node:path";

import { Type, type Static, type TSchema } from "typebox";
import { Check, Errors } from "typebox/value";

import { leavesFolder } from "../../leaves-folder.ts";
import { mutantLanguage, mutantOrder, mutantsOf, runMutants, type MutantLanguage } from "./mutants.ts";
import { TrustLedger } from "../../trust/ledger.ts";
import { printedPath } from "./printed-path.ts";
import { pathFrom, shownPath } from "./repository-paths.ts";
import { claimsTooMany, countProblem, fullRunProblem, gateStatus, mutantsWanted, requiredRuns as requiredRunsOf, scoredMutants, settledStatus, standing, stopReason } from "./score-rules.ts";
import { isCited, mutationKinds, type EquivalenceReview, type Evidence, type MutationKind } from "./verdicts.ts";

export { equivalenceReviewSchema, mutationKinds, type EquivalenceReview, type MutationKind } from "./verdicts.ts";

/**
 * How good a formal spec is, judged by two machine-checked measures beside the verifiers' own checks:
 *
 * - **Mutation testing.** `pdd-kit tool <backend> mutate` edits a file one small step at a time (an operator, a
 *   constant, a negation, a TLA+ conjunct) and runs a check on each mutant. A spec mutant (a weakened or strengthened
 *   clause) must make the SPOTs, T's soundness and completeness checks or the verifier's held-out checks fail; a model
 *   mutant must make the differential harness disagree with the real code; after a proof, a code or model mutant must
 *   make the proof fail. A mutant nothing notices is a behavior the spec, the SPOTs or the harness doesn't pin.
 * - **Differential testing.** `pdd-kit tool <backend> differential` runs the unit's crosscheck harness: the real code and
 *   its model (or its extracted code) on the same seeded, generated inputs plus the edge cases, comparing every output,
 *   or the harness's own replay of the code's traces into the model. Any disagreement is a model or translation defect.
 *
 * Both tools write a JSON report. {@link judgeSpecQuality} reads the reports itself, without running anything: the
 * counts, the survivors and the files' hashes come from the reports, never from what a model says about them.
 * `pdd-kit tool <backend> spec-quality` is the same judgement on the command line, for a verifier, an adversary or a
 * skill to run, and a workflow can call the function to check the reports a verdict names.
 */

/** The marks the tools stamp on their reports, so a report written any other way is never read as one. */
export const mutationReportSchemaId = "pdd-kit/mutation-report/v2";
/** The mark of a mutation report from before mutate told an unviable mutant from a killed one, which the gate can't trust. */
const earlierMutationReport = "pdd-kit/mutation-report/v1";
export const differentialReportSchemaId = "pdd-kit/differential-report/v1";
export const gateReportSchemaId = "pdd-kit/spec-quality-gate/v1";

/**
 * The bars a unit's spec must clear. Every number is a minimum a verifier's own runs must reach on the current files.
 *
 * - Every non-equivalent mutant is killed: a surviving one is, by definition, a behavior the spec, its SPOTs or the
 *   differential harness lets change unnoticed. A formal spec has no flaky tests to excuse a survivor, so 100%.
 * - A survivor counts as equivalent (it changes nothing observable) only when an independent reviewer confirms it with
 *   evidence of its own, and at most a fifth of a run's mutants may be claimed equivalent: more than that means the run
 *   mutated code nothing calls, or the operators found nothing that matters.
 * - Enough mutants that a pass means something: 20 of the model or the code, 10 of the spec, or every site the
 *   generator found when a file has fewer.
 * - At most a tenth of a run's mutants timed out. A timed-out mutant counts as killed, but a verifier that ran out of
 *   time didn't reject it, so a run where many did looks stronger than it is: raise the per-mutant timeout.
 * - An unviable mutant, one the check couldn't judge because the backend's tool refused to read the mutated files, is
 *   neither killed nor survived: it counts toward no score and no bar, which then asks for every mutant that could be
 *   judged when there are fewer than the number above. At most half of a kind's mutants may be unviable: more means
 *   the operators mostly made files the tool can't read, so the run judged little.
 * - Differential testing on at least 1,000 generated inputs (100 recorded traces for a replay harness), plus every edge
 *   case and every input T gives for the unit, with no disagreement, a seed to reproduce it, and line coverage of the
 *   real code of at least 80% where the language's coverage tool can measure it.
 */
export const specQualityThresholds = {
    mutationScore: 1,
    equivalentShare: 0.2,
    timeoutShare: 0.1,
    unviableShare: 0.5,
    mutants: { spec: 10, model: 20, code: 20 } satisfies Record<MutationKind, number>,
    differentialCases: 1000,
    replayCases: 100,
    coverage: 80,
} as const;

/** A count in a report: a whole number Node holds exactly, the range the score rules are proved over. */
const count = Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER });
const time = Type.String();
/** A file a run read, relative to the report's root, with the SHA-256 of its text when the run started. */
const hashedFile = Type.Object({ path: Type.String({ minLength: 1 }), sha256: Type.String({ pattern: "^[0-9a-f]{64}$" }) });

/** One mutant in a report: where it is, what it changed, and what the check did with it. */
const reportedMutantSchema = Type.Object({
    id: Type.String({ minLength: 1 }),
    file: Type.String({ minLength: 1 }),
    operator: Type.String(),
    line: Type.Integer({ minimum: 1 }),
    before: Type.String(),
    after: Type.String(),
    /**
     * killed: the check exited with its own failure status (1 to 127, but 125). survived: it exited 0. unviable: it exited
     * 125, as git bisect run's checks do for a version they can't test: the backend's tool refused to read the mutated
     * files, so no contract judged the mutant. timeout: the per-mutant limit ended it, run alone. error: it ended some
     * other way, run alone (a signal, an exit status of 128 or more), which says nothing about the mutant.
     */
    outcome: Type.Union([Type.Literal("killed"), Type.Literal("survived"), Type.Literal("unviable"), Type.Literal("timeout"), Type.Literal("error")]),
});
export type ReportedMutant = Static<typeof reportedMutantSchema>;

/** What `mutate --out` writes. Every mutant's file is one of `files`. */
export const mutationReportSchema = Type.Object({
    schema: Type.Literal(mutationReportSchemaId),
    kind: Type.Union([Type.Literal("spec"), Type.Literal("model"), Type.Literal("code")]),
    /** The project the files are relative to, absolute. */
    root: Type.String({ minLength: 1 }),
    files: Type.Array(hashedFile, { minItems: 1 }),
    /** What the check reads besides the mutated files, as `--input` named them: inside the project relative to it, else absolute. */
    inputs: Type.Array(hashedFile),
    check: Type.String({ minLength: 1 }),
    seed: Type.String(),
    /** Mutation sites the generator found in the files, before any sampling. */
    available: count,
    generated: count,
    /** Mutants killed, the timed-out ones among them. */
    killed: count,
    timed_out: count,
    /** Mutants the check couldn't judge (it exited 125): neither killed nor survived. */
    unviable: count,
    /** True when a mutant the run chose has no outcome: an iteration run (--sample or --budget) that stopped at its first survivor or its limit. */
    partial: Type.Boolean(),
    /** The mutants the run chose (--max of the sites, by the seed), of which `generated` ran. */
    planned: count,
    /** Why a partial run stopped: at its first survivor, at the end of its --sample, or when its --budget ran out. */
    stopped: Type.Optional(Type.Union([Type.Literal("survivor"), Type.Literal("sample"), Type.Literal("budget")])),
    /** The part of a run this one is, when mutate ran with --shard k/n: the mutants at places k, k + n… of the run's seed order. */
    shard: Type.Optional(Type.Object({ index: Type.Integer({ minimum: 1 }), of: Type.Integer({ minimum: 1 }) })),
    /** Outcomes an iteration run reused from an earlier run of the byte-identical mutant, project, inputs, check and toolchain. */
    cached: count,
    /** How many mutants ran side by side. */
    jobs: Type.Integer({ minimum: 1 }),
    mutants: Type.Array(reportedMutantSchema),
    started: time,
    finished: time,
});
export type MutationReport = Static<typeof mutationReportSchema>;

/** Why a partial mutation run stopped, as its report says it. */
export const stoppedBecause: Record<NonNullable<MutationReport["stopped"]>, string> = {
    survivor: stopReason("survivor"),
    sample: stopReason("sample"),
    budget: stopReason("budget"),
};

/**
 * How many of the parts 1 to `of` aren't in `indices`, and the first few of them, found from the given parts alone, so
 * a report that claims a huge part count costs no more than the parts it names.
 */
function missingParts(indices: readonly number[], of: number): { count: number; first: number[] } {
    const present = [...new Set(indices.filter(index => index >= 1 && index <= of))].sort((a, b) => a - b);
    const first: number[] = [];
    let next = 1;
    for (const index of [...present, of + 1]) {
        for (let gap = next; gap < index && first.length < 10; gap++) first.push(gap);
        next = index + 1;
    }
    return { count: of - present.length, first };
}

/**
 * What makes a set of `mutate --shard` reports of one kind less than whole runs, one sentence each; empty when every run
 * they split is complete. Reports are parts of one run when they agree on how many parts there are, the seed, the files
 * and what the check reads; each such run needs every part from 1 to its count exactly once, each part the size an equal
 * split of their total gives it, as one --max over the whole run makes. A missing part could hold the only survivors.
 */
export function shardedRunProblems(reports: readonly { report: MutationReport; path: string }[]): string[] {
    const runs = new Map<string, { report: MutationReport; path: string }[]>();
    for (const each of reports) {
        const { shard } = each.report;
        if (shard === undefined) continue;
        const run = JSON.stringify([shard.of, each.report.seed, each.report.available, each.report.check, each.report.files, each.report.inputs]);
        runs.set(run, [...runs.get(run) ?? [], each]);
    }
    const problems: string[] = [];
    for (const parts of runs.values()) {
        const of = parts[0]!.report.shard!.of;
        const named = parts.map(part => `${printedPath(part.path)} (${part.report.shard!.index}/${of})`).join(", ");
        const indices = parts.map(part => part.report.shard!.index);
        const outside = indices.filter(index => index < 1 || index > of);
        const twice = indices.filter((index, at) => indices.indexOf(index) !== at);
        const missing = missingParts(indices, of);
        if (outside.length || twice.length || missing.count) {
            problems.push(`the reports ${named} are parts of one run split ${of} ways (mutate --shard k/${of}), but ${[
                missing.count ? `part${missing.count === 1 ? "" : "s"} ${missing.first.join(", ")}${missing.count > missing.first.length ? ` and ${missing.count - missing.first.length} more` : ""} ${missing.count === 1 ? "is" : "are"} missing` : "",
                twice.length ? `part${twice.length === 1 ? "" : "s"} ${[...new Set(twice)].join(", ")} ${twice.length === 1 ? "is" : "are"} given twice` : "",
                outside.length ? `part${outside.length === 1 ? "" : "s"} ${outside.join(", ")} ${outside.length === 1 ? "isn't" : "aren't"} between 1 and ${of}` : "",
            ].filter(Boolean).join(", and ")}: give every part, from 1 to ${of}, once`);
            continue;
        }
        const total = parts.reduce((sum, part) => sum + part.report.planned, 0);
        const uneven = parts.filter(part => part.report.planned !== Math.floor((total + of - part.report.shard!.index) / of));
        if (uneven.length) problems.push(`the reports ${named} split runs of different sizes: ${uneven.map(part => `${printedPath(part.path)} chose ${part.report.planned} mutant${part.report.planned === 1 ? "" : "s"}`).join(", ")}, not the even share of ${total}; run every part with the same --max`);
    }
    return problems;
}

/**
 * Why a mutation report isn't a full run the gate can judge, and what to do; undefined when it is one. A full run checked
 * every mutant it chose, in this run (it isn't partial, names no stop, ran as many as it planned and reused none from a
 * cache), each of which ended on its own: killed, survived or timed out, and too few timed out to hide a weak spec.
 */
export function notFullRun(report: MutationReport): string | undefined {
    const errors = report.mutants.filter(mutant => mutant.outcome === "error").length;
    const timedOut = report.mutants.filter(mutant => mutant.outcome === "timeout").length;
    const problem = fullRunProblem(report.partial, report.stopped !== undefined, report.stopped ?? "sample", report.generated, report.planned, report.cached, errors, timedOut, report.mutants.length);
    return problem === "" ? undefined : problem;
}

/** What `differential --out` writes. */
export const differentialReportSchema = Type.Object({
    schema: Type.Literal(differentialReportSchemaId),
    /** The project the manifest and the files are relative to, absolute. */
    root: Type.String({ minLength: 1 }),
    manifest: hashedFile,
    /** Every file the harness reads, as the manifest's `files` and `edge_cases` name them: the real code, the model or extracted code, the harness's own programs and the edge cases. */
    files: Type.Array(hashedFile),
    /** pairwise: pdd-kit compared the code's and the model's outputs itself; replay: the harness replayed traces and counted. */
    mode: Type.Union([Type.Literal("pairwise"), Type.Literal("replay")]),
    seed: Type.String(),
    cases: count,
    edge_cases: count,
    disagreements: count,
    /** The first few disagreements, each with its input and both outputs. */
    examples: Type.Array(Type.Object({ input: Type.String(), original: Type.String(), model: Type.String() })),
    /** Line coverage of the real code by these inputs, 0 to 100, or null when the manifest names no coverage command. */
    coverage: Type.Union([Type.Number({ minimum: 0, maximum: 100 }), Type.Null()]),
    /** Whatever kept the run from finishing: a harness that crashed, printed fewer lines than inputs, or timed out. */
    errors: Type.Array(Type.String()),
    started: time,
    finished: time,
});
export type DifferentialReport = Static<typeof differentialReportSchema>;

/** The score of a mutation run: the killed share of every mutant judged (every one but the unviable) that isn't a confirmed equivalent. */
export function mutationScore(report: Pick<MutationReport, "generated" | "killed" | "unviable">, confirmedEquivalents: number): number {
    const counted = scoredMutants(report.generated, report.unviable, confirmedEquivalents);
    return counted <= 0 ? 0 : Math.min(1, report.killed / counted);
}

/** How a unit's formal artifact stands to its code, as its backend resolved it: the backend's `ArtifactRelation` kind. */
export type RelationKind = "in-place" | "extraction" | "model";

/** A unit the gate judges: its name, the relation of its formal artifact to the code, and its inputs in T. */
export interface GatedUnit {
    name: string;
    /**
     * in-place, extraction or model; null for a unit its backend resolution gave no backend, a trusted boundary with tests,
     * which has no spec to judge; undefined for a unit no resolution names, which the gate can't judge and never passes.
     */
    relation: RelationKind | null | undefined;
    tests: number;
    /** The unit's source files: a differential run must hash each, so an edit to the real code makes it stale. */
    files?: readonly string[];
}

/**
 * The runs a unit needs: when planning, spec mutants for every backend, and model mutants and a differential run where a
 * model or extracted code stands between the spec and the real code; after a proof, code or model mutants against the
 * finished proof, and the differential run again where there is a model or extraction.
 */
export function requiredRuns(phase: "plan" | "prove", relation: RelationKind | null): { mutation: MutationKind[]; differential: boolean } {
    const runs = requiredRunsOf(phase, relation ?? "none");
    return { mutation: mutationKinds.filter(kind => runs[kind]), differential: runs.differential };
}

/** One unit's runs as a verdict or the command line names them: the reports, and the survivors claimed equivalent. */
export interface UnitRuns {
    unit: string;
    mutation: readonly {
        /** What the run mutated, as the verdict says; the report's own kind is what counts, and a mismatch is a problem. */
        kind?: MutationKind;
        report: string;
        /** Survivors by the report's mutant id: `equivalent` with a reason claims it changes nothing observable. */
        survivors?: readonly { id: string; disposition: "open" | "equivalent"; reason: string }[];
    }[];
    differential: readonly { report: string; coverage_note?: string }[];
    /** A verdict's citations of the runs; when given, at least one must name a command with its output. */
    evidence?: readonly Evidence[];
}

/** A surviving mutant, with what became of it. */
export interface Survivor {
    /** `<mutant id>#<first 12 hex of the mutated file's SHA-256>`: the same edit of the same text has the same key in any report. */
    key: string;
    unit: string;
    kind: MutationKind;
    mutant: ReportedMutant;
    /** The check it survived. */
    check: string;
    /** open: nobody claimed it equivalent. claimed: claimed, with no review yet. confirmed or rejected: the reviews' decision. */
    status: "open" | "claimed" | "confirmed" | "rejected";
    reason: string;
}

/** The measured runs of one unit, for a reader and for a report. */
export interface MeasuredMutation {
    unit: string;
    kind: MutationKind;
    reports: string[];
    /** Mutation sites the generator finds in the runs' files as they are now. */
    available: number;
    /** Distinct mutants the runs checked, however many runs checked each, the unviable among them. */
    generated: number;
    killed: number;
    /** Mutants no run could judge: each run's check exited 125 on it, as when the backend's tool refused to read it. */
    unviable: number;
    /** The killed mutants that timed out rather than failing the check. */
    timedOut: number;
    survived: number;
    /** Survivors the reviews confirmed equivalent. */
    equivalent: number;
    /** The killed share of every judged mutant that isn't a confirmed equivalent, 0 to 1. */
    score: number;
}

export interface MeasuredDifferential {
    unit: string;
    report: string;
    mode: DifferentialReport["mode"];
    seed: string;
    cases: number;
    edge_cases: number;
    disagreements: number;
    coverage: number | null;
    examples: DifferentialReport["examples"];
}

/**
 * The gate's judgement. `gaps` are what the spec, its SPOTs or the harness let through: a surviving mutant or a
 * differential disagreement, which only a change to the formal files or the harness fixes. `problems` are runs that are
 * missing, stale, too small or unreadable, which only running them again fixes. `pending` lists the claimed equivalents
 * no review has decided. It passes only with none of the three. `gaps` and `summary` are always rebuilt from the
 * measured runs and the survivors, never edited.
 */
export interface SpecQualityJudgement {
    status: "pass" | "pending-review" | "fail";
    pass: boolean;
    /** The units judged, in order. */
    units: string[];
    gaps: string[];
    problems: string[];
    pending: string[];
    survivors: Survivor[];
    mutation: MeasuredMutation[];
    differential: MeasuredDifferential[];
    /** One line per unit, for a verdict, a pull request or a plan. */
    summary: string[];
}

/**
 * Binds `folder`, at its repository's top or, in none, at `folder` itself, following the person's own link to it once,
 * and reads the regular files below it through folder handles: undefined for a file that isn't there, and an error for
 * a link on the way down, anything but a regular file, or text that isn't UTF-8. The backends hand the gate
 * `containedFolder`; it is the only way the gate reads a report's files.
 */
export type ContainedFiles = (folder: string) => Promise<{ read(path: string): Promise<{ text: string; file: string } | undefined>; close(): void }>;

export interface JudgeInput {
    /** plan: a verifier judges the plan's spec; prove: an adversary judges the finished proof. */
    phase: "plan" | "prove";
    /** The worktree the files are in: every report must be about this project's current files. */
    cwd: string;
    /** How the gate reads the files a report names. */
    contained: ContainedFiles;
    units: readonly GatedUnit[];
    reports: readonly UnitRuns[];
    /** The plan's spec files: a spec run must mutate only these, a model run none of them, and a code run's check reads them. Empty skips those checks. */
    specFiles: readonly string[];
    /** The plan's SPOT files, which a spec run's check reads: each must be among its inputs. */
    spotFiles?: readonly string[];
    /** The formal files a code run's prove command checks besides the spec (proofs, model-check configurations): each must be among its inputs. */
    proofFiles?: readonly string[];
    /**
     * The checker's own scratch directory: when given, every report must be inside it, so the checker wrote it, and a
     * report may name an input in it, such as a held-out check, though it is outside the project.
     */
    scratch?: string;
    /** Reviews of the claimed equivalents. A claim counts only when every review decision on it confirms it with evidence. */
    reviews?: readonly EquivalenceReview[];
}

const inside = (directory: string, path: string) => {
    const from = relative(resolve(directory), resolve(path));
    return from !== "" && !from.startsWith(`..${sep}`) && from !== ".." && !isAbsolute(from);
};

const sha256 = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");

/**
 * A path as the gate compares and shows it: the path from the project's real top to the file's real path, with / between
 * names, so every way of naming one file (through a link to the project or inside it, in another case, by an 8.3 name)
 * is one file to the gate; for a file that isn't there, from the project as written, else absolute.
 */
const inProject = (cwd: string, path: string) => shownPath(cwd, resolve(cwd, path));

const firstErrors = (schema: TSchema, value: unknown) =>
    [...Errors(schema, value)].slice(0, 3).map(error => `${printedPath(error.instancePath || "/")} ${error.message}`).join("; ");

/** Reads a report of either tool: the kind it is, or why it is neither. A report missing a field, or with a count out of range, is neither. */
export async function readReport(path: string): Promise<{ mutation: MutationReport } | { differential: DifferentialReport } | { problem: string }> {
    let value: unknown;
    try {
        value = JSON.parse(await readFile(path, "utf8"));
    } catch (error) {
        return { problem: `${printedPath(path)} can't be read: ${printedPath((error as Error).message)}` };
    }
    const stamp = typeof value === "object" && value !== null ? (value as { schema?: unknown }).schema : undefined;
    if (stamp === earlierMutationReport) return { problem: `${printedPath(path)} is a mutation report from an earlier pdd-kit, which counted a mutant the backend's tool refused to read as killed; run mutate again` };
    if (stamp === mutationReportSchemaId) {
        if (!Check(mutationReportSchema, value)) return { problem: `${printedPath(path)} isn't a whole mutation report: ${firstErrors(mutationReportSchema, value)}` };
        const files = new Set(value.files.map(file => file.path));
        const strays = [...new Set(value.mutants.filter(mutant => !files.has(mutant.file)).map(mutant => mutant.file))];
        if (strays.length) return { problem: `${printedPath(path)} lists mutants of ${strays.map(printedPath).join(", ")}, which it doesn't hash` };
        return { mutation: value };
    }
    if (stamp === differentialReportSchemaId) {
        if (!Check(differentialReportSchema, value)) return { problem: `${printedPath(path)} isn't a whole differential report: ${firstErrors(differentialReportSchema, value)}` };
        return { differential: value };
    }
    return { problem: `${printedPath(path)} isn't a report pdd-kit's mutate or differential tool wrote` };
}

/**
 * Whether a report's files still hold the text the run mutated or compared: a report on files changed since is stale.
 * Only the files' content decides, never the folder the report says it was made in, which it states about itself; which
 * files the gate may read comes only from the caller. So a report, wherever it was made, counts only when it names each
 * file inside the project as the repository writes it, with no `.`, `..` or other spelling, or outside the project as a
 * file the plan names or, for a check's input (`held`), a file inside the checker's scratch folder. Each file is read
 * once through a folder handle: the project's, the scratch folder's, or for a plan's file outside the project its own
 * folder's. A link anywhere on the way down, anything but a regular file, or text that isn't UTF-8 makes the report
 * stale. A file the report names twice, mutated and as an input, is read once and both records are compared with that
 * one text. The texts read come back with the problems, so the gate reads those files no more, and with each its file's
 * identity, which the read gives from the very handle it read the text through.
 */
async function stale(contained: ContainedFiles, cwd: string, files: readonly { path: string; sha256: string; held: boolean }[], allowed: { planned: ReadonlySet<string>; scratch?: string }): Promise<{ changed: string[]; read: Map<string, string>; identities: Map<string, string> }> {
    const changed: string[] = [];
    const read = new Map<string, string>();
    const identities = new Map<string, string>();
    const folders: Awaited<ReturnType<ContainedFiles>>[] = [];
    const bind = async (folder: string) => {
        const bound = await contained(folder);
        folders.push(bound);
        return bound;
    };
    let project: ReturnType<ContainedFiles> | undefined;
    let scratch: ReturnType<ContainedFiles> | undefined;
    const once = new Map<string, Promise<{ text: string; file: string } | Error | undefined>>();
    try {
        for (const file of files) {
            const path = resolve(cwd, file.path);
            const inside = !isAbsolute(file.path) && !win32.isAbsolute(file.path) && pathFrom(cwd, path) === file.path;
            const outside = !inside && leavesFolder(relative(cwd, path));
            const planned = outside && allowed.planned.has(path);
            const held = outside && !planned && file.held && allowed.scratch !== undefined && !leavesFolder(relative(allowed.scratch, path));
            if (!inside && !planned && !held) {
                changed.push(`it names ${printedPath(file.path)}, which isn't a path inside the project as the repository writes it, a file the plan names, or a check's input in the scratch folder (--scratch)`);
                continue;
            }
            if (!once.has(path)) {
                // A file is reached from its folder's own handle, so no link below that folder is followed.
                const folder = inside ? project ??= bind(cwd) : held ? scratch ??= bind(allowed.scratch!) : bind(dirname(path));
                once.set(path, folder.then(async bound => await bound.read(path)).catch((error: Error) => error));
            }
            const found = await once.get(path)!;
            if (found instanceof Error) changed.push(`${printedPath(file.path)} can't be read: ${found.message}`);
            else if (found === undefined) changed.push(`${printedPath(file.path)} is gone`);
            else if (sha256(found.text) !== file.sha256) changed.push(`${printedPath(file.path)} changed since the run`);
            else {
                read.set(file.path, found.text);
                identities.set(file.path, found.file);
            }
        }
    } finally {
        for (const folder of folders) folder.close();
    }
    return { changed, read, identities };
}

const where = (mutant: ReportedMutant) => `${mutant.file}:${mutant.line} ${mutant.before.trim()} → ${mutant.after.trim() || "(line removed)"}`;

/** What a surviving mutant of each kind says nothing pins. */
const unpinned: Record<MutationKind, string> = {
    spec: "the SPOTs and T's checks don't pin that clause",
    model: "the differential harness doesn't reach that behavior",
    code: "the spec doesn't pin that behavior",
};

/** A file's mutation sites for a run of `kind` in `text`, the file as the gate read it, by the same generator mutate uses; undefined when pdd-kit has no operators for its language. */
function sitesOf(path: string, kind: MutationKind, text: string): Set<string> | undefined {
    const language = mutantLanguage(path);
    return language === undefined ? undefined : new Set(mutantsOf(text, language, kind).map(mutant => `${path}:${mutant.id}`));
}

/**
 * The key a mutant of a mutation report is held to in the gate's trust ledger: the report, as a JSON string, then the
 * gate's own key for the mutant (its id and the first 12 characters of its file's hash), so one report's outcomes are
 * evidence only for the mutants that report's run chose. The JSON string ends at its first unescaped quote, so no two
 * pairs of report and key give one ledger key, whatever either holds.
 */
const ledgerKey = (report: string, key: string) => `${JSON.stringify(report)} ${key}`;

/**
 * The obligation source of the gate's trust ledger: the mutants a full mutation run chose, rebuilt from `read`, the
 * text of each of its files as the gate read it once and found it matched the run's hash (the very text its sites are
 * counted from), and from its seed and planned count, as mutate chooses them (runMutants, then mutantOrder's first
 * `planned`), never taken from the report's own list. Each of the run's files is a source, named by `source`. Each
 * chosen mutant is an obligation of its file, under its report-scoped key (ledgerKey). A file whose sites the choice
 * didn't reach holds nothing to check. A file with no text read or no mutation operators for its language leaves nothing
 * built and makes the account incomplete at once. A planned count the files can't give is refused. Gives back the lines
 * to print, and whether it built the run's obligations, so the run's outcomes are evidence only for those.
 */
function mutationObligations(ledger: TrustLedger, source: (file: string) => string, report: MutationReport, path: string, read: ReadonlyMap<string, string>): { lines: string[]; built: boolean } {
    const lines: string[] = [];
    const files: { file: string; text: string; language: MutantLanguage }[] = [];
    for (const { path: file } of report.files) {
        const language = mutantLanguage(file);
        const text = read.get(file);
        if (language === undefined || text === undefined) {
            lines.push(ledger.incomplete(`${path}: ${file} can't be read to rebuild the mutants its run chose, or pdd-kit has no mutation operators for its language`));
            return { lines, built: false };
        }
        files.push({ file, text, language });
    }
    const all = runMutants(files, report.kind);
    const { shard } = report;
    if (shard !== undefined && shard.index > shard.of) {
        lines.push(ledger.refusal(`${path} says it is part ${shard.index} of ${shard.of} of a split run, and a run split ${shard.of} ways has no part ${shard.index}`));
        return { lines, built: false };
    }
    // A part of a split run holds the places k, k + n… of the run's seed order, so its files give it at most this many,
    // and only a part after the first can hold none: the first part holds the run's first mutant.
    const capacity = shard === undefined ? all.length : Math.floor((all.length + shard.of - shard.index) / shard.of);
    if (report.planned > capacity || (report.planned === 0 && all.length > 0 && (shard === undefined || shard.index === 1))) {
        lines.push(ledger.refusal(`${path} says its run chose ${report.planned} mutants, but its files give ${shard === undefined ? all.length : `${capacity} to part ${shard.index} of ${shard.of}`}: a run chooses every site, or --max of them, and never none`));
        return { lines, built: false };
    }
    for (const { file } of files) ledger.source(source(file));
    const hashes = new Map(report.files.map(file => [file.path, file.sha256]));
    const order = mutantOrder(all, report.seed);
    const chosen = (shard === undefined ? order : order.filter((_, place) => place % shard.of === shard.index - 1)).slice(0, report.planned).map(index => all[index]!);
    for (const mutant of chosen) {
        const unknown = ledger.obligation(source(mutant.file), "mutant", ledgerKey(path, `${mutant.file}:${mutant.id}#${hashes.get(mutant.file)!.slice(0, 12)}`), `${mutant.file}:${mutant.line}`);
        if (unknown !== undefined) lines.push(unknown);
    }
    for (const { file } of files) {
        if (chosen.some(mutant => mutant.file === file)) continue;
        const unknown = ledger.nothingToCheck(source(file));
        if (unknown !== undefined) lines.push(unknown);
    }
    return { lines, built: true };
}

/**
 * Reads the reports each unit's runs name and judges them against {@link specQualityThresholds}: a missing, malformed or
 * stale run, too few mutants, a survivor nobody confirmed equivalent, too many claimed equivalents, a differential
 * disagreement, too few cases, no seed or too little coverage. A report cited twice counts once, and a mutant checked by
 * several runs counts once, as survived if any run saw it survive. It runs nothing and writes nothing.
 */
export async function judgeSpecQuality(input: JudgeInput): Promise<SpecQualityJudgement> {
    const problems: string[] = [];
    /** The account of every mutation run the gate reads: each problem it finds is a refusal, printed as it is found. */
    const ledger = new TrustLedger();
    const refuse = (line: string) => problems.push(ledger.refusal(line));
    /** Each file name the judged reports give: its one hash, and the first report that gave it. */
    const revisions = new Map<string, { sha256: string; report: string }>();
    /** Each file the judged reports' files were read from, by the identity stale() gave it: its one name, and the first report that gave it. */
    const identities = new Map<string, { name: string; report: string }>();
    /**
     * Whether a current report's files, mutated, read or hashed, can join the judgment. Each is named as pdd-kit's tools
     * write a file's name (pathFrom: inside the project relative to it, else absolute, with no `.`, `..` or other
     * spelling); a name given again, in the same report or an earlier one, has the same hash; and a file read again, by
     * the identity stale() gave it from the very handle it read and hashed the text through, has the same name. A folder
     * that compares names without case, a short alias or a hard link can give one file two names, and it is still one
     * file. So each file joins under one name, the files and mutants the gate counts by name are each one file's, and
     * every report describes one revision of each file. A report that can't join is refused and adds nothing.
     */
    const oneRevision = (unit: string, what: string, report: string, files: readonly { path: string; sha256: string }[], read: ReadonlyMap<string, string>) => {
        const named = (path: string) => pathFrom(input.cwd, resolve(input.cwd, path));
        const misnamed = files.filter(file => named(file.path) !== file.path);
        if (misnamed.length) {
            refuse(`${unit}: the ${what} names ${misnamed.map(file => `${printedPath(file.path)} for ${printedPath(named(file.path))}`).join(", ")}: a report names each file as pdd-kit's tools write it, so no file counts twice; run it again.`);
            return false;
        }
        const own = new Map<string, { sha256: string; report: string }>();
        const ownIdentities = new Map<string, { name: string; report: string }>();
        const conflicts: string[] = [];
        for (const file of files) {
            const earlier = own.get(file.path) ?? revisions.get(file.path);
            if (earlier === undefined) own.set(file.path, { sha256: file.sha256, report });
            else if (earlier.sha256 !== file.sha256) conflicts.push(earlier.report === report ? `hashes ${file.path} twice, each time otherwise` : `hashes ${file.path} otherwise than ${earlier.report} does`);
            const identity = read.get(file.path);
            if (identity === undefined) {
                conflicts.push(`names ${file.path}, which the gate's read couldn't say which file it is`);
                continue;
            }
            const first = ownIdentities.get(identity) ?? identities.get(identity);
            if (first === undefined) ownIdentities.set(identity, { name: file.path, report });
            else if (first.name !== file.path) conflicts.push(first.report === report ? `names one file as both ${first.name} and ${file.path}` : `names ${file.path}, the file ${first.report} names ${first.name}`);
        }
        if (conflicts.length) {
            refuse(`${unit}: the ${what} ${conflicts.join(", and ")}; the verdict rests on one revision of each file under one name, so none of its outcomes count: run it again on the current files.`);
            return false;
        }
        for (const [name, entry] of own) revisions.set(name, entry);
        for (const [identity, entry] of ownIdentities) identities.set(identity, entry);
        return true;
    };
    const survivors: Survivor[] = [];
    const mutation: MeasuredMutation[] = [];
    const differential: MeasuredDifferential[] = [];
    const judged: string[] = [];
    const thresholds = specQualityThresholds;
    /** The files outside the project a report may name: the plan's own, and those in the checker's scratch folder. */
    const allowed = {
        planned: new Set([...input.specFiles, ...input.spotFiles ?? [], ...input.proofFiles ?? []].map(file => resolve(input.cwd, file))),
        ...input.scratch === undefined ? {} : { scratch: resolve(input.cwd, input.scratch) },
    };
    if (!input.units.length) refuse("No unit to judge: the gate passes only units whose runs it read.");
    const located = (unit: string, report: string, what: string) => {
        if (input.scratch === undefined || inside(input.scratch, report)) return true;
        refuse(`${unit}: the ${what} report ${report} isn't in the scratch directory ${input.scratch} (--scratch), so this check didn't write it.`);
        return false;
    };
    for (const unit of input.units) {
        if (unit.relation === undefined) {
            refuse(`${unit.name}: no backend resolution names this unit, so the gate can't tell which runs it needs.`);
            continue;
        }
        const needed = requiredRuns(input.phase, unit.relation);
        if (!needed.mutation.length && !needed.differential) continue;
        judged.push(unit.name);
        const reported = input.reports.filter(entry => entry.unit === unit.name);
        if (reported.some(entry => entry.evidence !== undefined) && !reported.some(entry => entry.evidence?.some(isCited))) {
            refuse(`${unit.name}: the spec-quality runs cite no command with its output.`);
        }
        const runs: { report: MutationReport; path: string; claims: Map<string, string> }[] = [];
        /** What each model run's check reads, to hold against the harness the differential runs hash. */
        const modelInputs: { path: string; read: Set<string> }[] = [];
        const read = new Set<string>();
        for (const run of reported.flatMap(entry => entry.mutation)) {
            if (read.has(resolve(run.report))) continue;
            read.add(resolve(run.report));
            if (!located(unit.name, run.report, "mutation")) continue;
            const report = await readReport(run.report);
            if (!("mutation" in report)) {
                refuse(`${unit.name}: ${"problem" in report ? report.problem : `${run.report} is a differential report, cited as a mutation run`}.`);
                continue;
            }
            const notFull = notFullRun(report.mutation);
            if (notFull !== undefined) {
                refuse(`${unit.name}: the gate reads only a full mutation run, and the ${report.mutation.kind} run ${run.report} isn't one: ${notFull}.`);
                continue;
            }
            if (run.kind !== undefined && report.mutation.kind !== run.kind) refuse(`${unit.name}: ${run.report} is a ${report.mutation.kind} run, cited as ${run.kind}.`);
            runs.push({ report: report.mutation, path: run.report, claims: new Map((run.survivors ?? []).filter(entry => entry.disposition === "equivalent" && entry.reason.trim()).map(entry => [entry.id, entry.reason.trim()])) });
        }
        for (const kind of needed.mutation) {
            const ofKind = runs.filter(run => run.report.kind === kind);
            if (!ofKind.length) {
                refuse(`${unit.name}: no ${kind} mutation run (pdd-kit tool <backend> mutate --kind ${kind}).`);
                continue;
            }
            for (const problem of shardedRunProblems(ofKind)) refuse(`${unit.name}: ${kind} mutation: ${problem}.`);
            /**
             * Each distinct mutant by key: survived if any run saw it survive, with the claim made for it; unviable while no
             * run has judged it, since one run's check may read what another's couldn't.
             */
            const mutants = new Map<string, { mutant: ReportedMutant; survived: boolean; timedOut: boolean; unviable: boolean; check: string; claim: string | undefined }>();
            const files = new Map<string, string>();
            /** The text of each file the counted reports name, as the gate read it inside the project. */
            const texts = new Map<string, string>();
            const reports: string[] = [];
            let counted = 0;
            for (const { report, path, claims } of ofKind) {
                reports.push(path);
                const { changed, read, identities: found } = await stale(input.contained, input.cwd, [...report.files.map(({ path, sha256 }) => ({ path, sha256, held: false })), ...report.inputs.map(({ path, sha256 }) => ({ path, sha256, held: true }))], allowed);
                // A report counts only whole: none of a stale report's files is read again, by any name.
                if (changed.length) {
                    refuse(`${unit.name}: the ${kind} mutation report ${printedPath(path)} is stale: ${changed.join("; ")}.`);
                    continue;
                }
                // Its files, as the gate read them, must be the revision every earlier report saw, under the one name the gate gives each.
                if (!oneRevision(unit.name, `${kind} mutation report ${path}`, path, [...report.files, ...report.inputs], found)) continue;
                for (const [file, text] of read) texts.set(file, text);
                counted++;
                // The run's choice, rebuilt from the very text just read and hashed.
                const obligations = mutationObligations(ledger, file => `${unit.name} ${kind} ${file}`, report, path, read);
                problems.push(...obligations.lines);
                const named = new Set([...report.files, ...report.inputs].map(file => inProject(input.cwd, file.path)));
                // After a proof, a code or model run's check is the prove command, which reads the spec and the proofs.
                const proving = kind === "code" || (kind === "model" && input.phase === "prove");
                const unnamed = (kind === "spec" ? input.spotFiles ?? [] : proving ? [...input.specFiles, ...input.proofFiles ?? []] : []).filter(file => !named.has(inProject(input.cwd, file)));
                if (proving && !input.specFiles.length) refuse(`${unit.name}: the ${kind} mutation run ${printedPath(path)} is judged with no spec file named, so the gate can't tell when the spec its check reads changes; name the spec files (--spec).`);
                else if (kind !== "code" && !report.inputs.length) refuse(`${unit.name}: the ${kind} mutation run ${printedPath(path)} names no --input, so the gate can't tell when what its check reads changes.`);
                else if (unnamed.length) refuse(`${unit.name}: the ${kind} mutation run ${printedPath(path)} doesn't name ${unnamed.join(", ")} with --input, though its check reads ${unnamed.length === 1 ? "it" : "them"}.`);
                if (kind === "model") modelInputs.push({ path, read: named });
                const paths = report.files.map(file => file.path);
                const specFiles = new Set(input.specFiles.map(file => inProject(input.cwd, file)));
                const notSpec = paths.filter(file => !specFiles.has(inProject(input.cwd, file)));
                const spec = paths.filter(file => specFiles.has(inProject(input.cwd, file)));
                if (input.specFiles.length && kind === "spec" && notSpec.length) refuse(`${unit.name}: the spec mutation run mutated ${notSpec.map(printedPath).join(", ")}, which isn't a spec file of the plan.`);
                if (kind === "model" && spec.length) refuse(`${unit.name}: the model mutation run mutated the spec file ${spec.map(printedPath).join(", ")}; a model run mutates the model.`);
                const notSurvived = report.mutants.filter(mutant => mutant.outcome === "killed" || mutant.outcome === "timeout").length;
                const timedOut = report.mutants.filter(mutant => mutant.outcome === "timeout").length;
                const unviable = report.mutants.filter(mutant => mutant.outcome === "unviable").length;
                if (report.mutants.length !== report.generated || notSurvived !== report.killed || timedOut !== report.timed_out || unviable !== report.unviable) {
                    refuse(`${unit.name}: ${printedPath(path)} doesn't add up: it lists ${report.mutants.length} mutants, ${notSurvived} killed, ${timedOut} timed out and ${unviable} unviable, against ${report.generated} generated, ${report.killed} killed, ${report.timed_out} timed out and ${report.unviable} unviable.`);
                }
                const hashes = new Map(report.files.map(file => [file.path, file.sha256]));
                for (const file of report.files) files.set(file.path, file.sha256);
                for (const mutant of report.mutants) {
                    const key = `${mutant.id}#${hashes.get(mutant.file)!.slice(0, 12)}`;
                    if (obligations.built) ledger.evidence("mutant", ledgerKey(path, key), `${mutant.file}:${mutant.line}`);
                    const known = mutants.get(key);
                    if (mutant.outcome === "unviable") {
                        if (known === undefined) mutants.set(key, { mutant, check: report.check, survived: false, timedOut: false, unviable: true, claim: undefined });
                        continue;
                    }
                    const judged = known?.unviable === false ? known : undefined;
                    const survived = mutant.outcome === "survived";
                    mutants.set(key, {
                        mutant, check: judged?.survived ? judged.check : report.check, survived: survived || judged?.survived === true,
                        timedOut: mutant.outcome === "timeout" || judged?.timedOut === true, unviable: false,
                        claim: judged?.claim ?? (survived ? claims.get(mutant.id) : undefined),
                    });
                }
            }
            if (!counted) continue;
            // The sites come from the files as they are now, never from what a report says; a mutant no site gives is a problem.
            let available = 0;
            for (const [path, hash] of files) {
                const text = texts.get(path)!;
                const sites = sitesOf(path, kind, text);
                if (sites === undefined) {
                    refuse(`${unit.name}: ${printedPath(path)} has no mutation operators in pdd-kit for its language.`);
                    continue;
                }
                available += sites.size;
                if (sha256(text) !== hash) continue;
                const unknown = [...mutants.values()].filter(entry => entry.mutant.file === path && !sites.has(entry.mutant.id)).map(entry => entry.mutant.id);
                if (unknown.length) refuse(`${unit.name}: the ${kind} mutation reports list ${unknown.slice(0, 3).join(", ")}${unknown.length > 3 ? ` and ${unknown.length - 3} more` : ""}, which pdd-kit's mutate doesn't make of ${printedPath(path)}.`);
            }
            const entries = [...mutants.entries()];
            const judged = entries.filter(([, entry]) => !entry.unviable);
            const unviable = entries.length - judged.length;
            const killed = judged.filter(([, entry]) => !entry.survived).length;
            const timedOut = judged.filter(([, entry]) => !entry.survived && entry.timedOut).length;
            const claimed = judged.filter(([, entry]) => entry.survived && entry.claim !== undefined).length;
            for (const [key, entry] of judged.filter(([, value]) => value.survived)) {
                survivors.push({ key, unit: unit.name, kind, mutant: entry.mutant, check: entry.check, status: entry.claim === undefined ? "open" : "claimed", reason: entry.claim ?? "" });
            }
            if (claimsTooMany(claimed, judged.length)) {
                refuse(`${unit.name}: ${claimed} of ${judged.length} ${kind} mutants are claimed equivalent, more than a fifth: mutate the code the spec is about, not code nothing observes.`);
            }
            // An unviable mutant's site can't be judged, so the bar asks for every site that can when there are fewer than it.
            const wanted = mutantsWanted(thresholds.mutants[kind], available, unviable);
            const short = countProblem(available, entries.length, judged.length, unviable, wanted);
            if (short === "no-sites") refuse(`${unit.name}: the ${kind} mutation runs' files have no site to mutate; mutate the file that holds the ${kind}.`);
            else if (short === "none-judged") refuse(`${unit.name}: none of the ${unviable} ${kind} mutants could be judged: the check exited 125 on each, as when the backend's tool refuses to read the mutated files, so no contract was checked.`);
            else if (short === "too-many-unviable") refuse(`${unit.name}: ${unviable} of ${entries.length} ${kind} mutants couldn't be judged (the check exited 125, as when the backend's tool refuses to read the mutated files), more than half: the run judged too little of the files to count.`);
            else if (short === "too-few") {
                refuse(unviable
                    ? `${unit.name}: ${judged.length} distinct ${kind} mutants were judged and ${unviable} were unviable, fewer judged than the ${wanted} required (${thresholds.mutants[kind]}, or every site that can be judged when the files have fewer).`
                    : `${unit.name}: ${judged.length} distinct ${kind} mutants ran, fewer than the ${wanted} required (${thresholds.mutants[kind]}, or every site when the files have fewer).`);
            }
            mutation.push({ unit: unit.name, kind, reports, available, generated: mutants.size, killed, unviable, timedOut, survived: judged.length - killed, equivalent: 0, score: 0 });
        }
        if (needed.differential) {
            const cited = [...new Map(reported.flatMap(entry => entry.differential).map(run => [resolve(run.report), run])).values()];
            if (!cited.length) refuse(`${unit.name}: no differential run (pdd-kit tool <backend> differential).`);
            for (const run of cited) {
                if (!located(unit.name, run.report, "differential")) continue;
                const read = await readReport(run.report);
                if (!("differential" in read)) {
                    refuse(`${unit.name}: ${"problem" in read ? read.problem : `${run.report} is a mutation report, cited as a differential run`}.`);
                    continue;
                }
                const report = read.differential;
                if (!report.files.length) refuse(`${unit.name}: the differential report ${run.report} hashes no file but its manifest, so it can't tell when the code or the model changed; name them in the manifest's files.`);
                else {
                    const hashedPaths = new Set(report.files.map(file => inProject(input.cwd, file.path)));
                    const unhashed = (unit.files ?? []).filter(file => !hashedPaths.has(inProject(input.cwd, file)));
                    if (unhashed.length) refuse(`${unit.name}: the differential report ${run.report} doesn't hash ${unhashed.join(", ")}, the unit's real code, so an edit to it would go unseen; name it in the manifest's files.`);
                }
                const { changed, identities: found } = await stale(input.contained, input.cwd, [report.manifest, ...report.files].map(({ path, sha256 }) => ({ path, sha256, held: false })), allowed);
                if (changed.length) refuse(`${unit.name}: the differential report ${run.report} is stale: ${changed.join("; ")}.`);
                else if (!oneRevision(unit.name, `differential report ${run.report}`, run.report, [report.manifest, ...report.files], found)) continue;
                const minimum = report.mode === "replay" ? thresholds.replayCases : thresholds.differentialCases;
                if (report.errors.length) refuse(`${unit.name}: the differential run didn't finish cleanly: ${report.errors.slice(0, 3).join("; ")}.`);
                if (report.cases < minimum) refuse(`${unit.name}: the differential run compared ${report.cases} generated ${report.mode === "replay" ? "traces" : "inputs"}, fewer than ${minimum}.`);
                const edges = Math.max(1, unit.tests);
                if (report.edge_cases < edges) refuse(`${unit.name}: the differential run fed ${report.edge_cases} edge cases, fewer than the ${edges} it needs: every input T gives for the unit, and the divergence probes.`);
                if (!report.seed.trim()) refuse(`${unit.name}: the differential run names no seed, so nobody can replay it.`);
                if (report.coverage === null) {
                    if (!run.coverage_note?.trim()) refuse(`${unit.name}: the differential run measured no coverage of the real code and says nothing about why.`);
                } else if (report.coverage < thresholds.coverage) {
                    refuse(`${unit.name}: the differential inputs cover ${report.coverage}% of the real code's lines, under ${thresholds.coverage}%.`);
                }
                differential.push({ unit: unit.name, report: run.report, mode: report.mode, seed: report.seed, cases: report.cases, edge_cases: report.edge_cases, disagreements: report.disagreements, coverage: report.coverage, examples: report.examples });
                // A model run's check is this harness: it must name what the harness reads, so an edit to any of it makes the run stale.
                const harness = [report.manifest, ...report.files].map(file => inProject(input.cwd, file.path));
                for (const model of modelInputs) {
                    const unnamed = harness.filter(file => !model.read.has(file));
                    if (unnamed.length) refuse(`${unit.name}: the model mutation run ${printedPath(model.path)} doesn't name ${unnamed.join(", ")} with --input, though its check, the differential harness, reads ${unnamed.length === 1 ? "it" : "them"}.`);
                }
            }
        }
    }
    // The verdict's own lines: a run's file nothing accounts for, a chosen mutant with no outcome, an outcome for a mutant
    // the run didn't choose. A gate that judged no unit (each a trusted boundary) read no run, so it has none.
    // A gate that already refused needs no line saying it read no run, and a run it couldn't build obligations for was
    // refused or recorded as incomplete.
    if (judged.length) {
        const verdict = ledger.verdict();
        if (!verdict.justified) problems.push(...verdict.lines.slice(0, -1).filter(line => !(problems.length && line.startsWith("EMPTY "))));
    }
    return settleSpecQuality({ status: "fail", pass: false, units: judged, gaps: [], problems, pending: [], survivors, mutation, differential, summary: [] }, input.reviews ?? []);
}

/** A disagreement as a gap: the model or the extracted code differs from the real code. */
const disagreement = (run: MeasuredDifferential) => {
    const example = run.examples[0];
    return `${run.unit}: the model and the real code disagree on ${run.disagreements} of ${run.cases + run.edge_cases} inputs${example ? `, such as ${example.input}: the code gives ${example.original}, the model ${example.model}` : ""}: a model or translation defect.`;
};

/**
 * The judgement once equivalence reviews are in. A claimed survivor is confirmed only when it has a decision and every
 * decision on its key, in every review, is equivalent with a cited command; any other decision (an input that tells
 * them apart, unsure, or equivalent without evidence) rejects it, whatever order the reviews come in; a claim with no
 * decision is pending. Pure, so a workflow can judge the reports, send the claims to a reviewer, and settle with the
 * review without reading anything again; the gaps and the summary are rebuilt from the runs each time.
 */
export function settleSpecQuality(judgement: SpecQualityJudgement, reviews: readonly EquivalenceReview[]): SpecQualityJudgement {
    const decisions = new Map<string, EquivalenceReview["decisions"]>();
    for (const decision of reviews.flatMap(review => review.decisions)) decisions.set(decision.key, [...decisions.get(decision.key) ?? [], decision]);
    const survivors = judgement.survivors.map((survivor): Survivor => {
        if (survivor.status === "open") return survivor;
        const said = decisions.get(survivor.key) ?? [];
        return { ...survivor, status: settledStatus(true, said.length, said.every(decision => decision.decision === "equivalent" && decision.evidence.some(isCited))) };
    });
    const gaps = judgement.differential.filter(run => run.disagreements > 0).map(disagreement);
    const pending: string[] = [];
    for (const survivor of survivors) {
        const counts = standing(survivor.status);
        if (counts === "cleared") continue;
        const head = `${survivor.unit}: ${survivor.kind} mutant ${survivor.mutant.id} survived (${where(survivor.mutant)}), key ${survivor.key}`;
        if (counts === "pending") pending.push(`${head}: claimed equivalent (${survivor.reason}), waiting for an independent reviewer to confirm it.`);
        else if (survivor.status === "open") gaps.push(`${head}: nothing the run checked noticed it, so ${unpinned[survivor.kind]}.`);
        else {
            const said = decisions.get(survivor.key)!;
            const told = said.find(decision => decision.decision === "distinguishable" && decision.input.trim());
            const why = told ? `the reviewer told them apart: ${told.input.trim()}` : said.some(decision => decision.decision !== "equivalent") ? "the reviewer couldn't settle it" : "the reviewer cited no command with its output";
            gaps.push(`${head}: claimed equivalent, but ${why}, so it is a gap ${survivor.kind === "model" ? "the harness" : "the spec"} must close.`);
        }
    }
    const mutation = judgement.mutation.map(measured => {
        const equivalent = survivors.filter(survivor => survivor.status === "confirmed" && survivor.unit === measured.unit && survivor.kind === measured.kind).length;
        return { ...measured, equivalent, score: mutationScore(measured, equivalent) };
    });
    const summary = judgement.units.flatMap(unit => {
        const parts = [
            ...mutation.filter(measured => measured.unit === unit).map(measured => `${measured.kind} mutants: ${measured.killed} of ${measured.generated - measured.unviable} killed${measured.timedOut ? ` (${measured.timedOut} by timeout)` : ""}${measured.survived ? `, ${measured.survived} survived` : ""}${measured.equivalent ? ` (${measured.equivalent} confirmed equivalent)` : ""}${measured.unviable ? `, ${measured.unviable} unviable and never judged` : ""}, score ${Math.round(measured.score * 100)}%`),
            ...judgement.differential.filter(run => run.unit === unit).map(run => `differential: ${run.cases} generated ${run.mode === "replay" ? "traces" : "inputs"} and ${run.edge_cases} edge cases, ${run.disagreements} disagreements, seed ${run.seed || "(none)"}${run.coverage === null ? "" : `, ${run.coverage}% coverage`}`),
        ];
        return parts.length ? [`${unit}: ${parts.join("; ")}`] : [];
    });
    const status = gateStatus(gaps.length, judgement.problems.length, pending.length);
    return { ...judgement, status, pass: status === "pass", gaps, pending, survivors, mutation, summary };
}
