import "./support/setup.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";

import { containedFolder } from "../src/backends/contained-writes.ts";
import { mutantOrder, mutantsOf, runMutants } from "../src/workflows/lib/mutants.ts";
import { judgeSpecQuality, type JudgeInput, type UnitRuns } from "../src/workflows/lib/spec-quality.ts";
import type { EquivalenceReview } from "../src/workflows/lib/verdicts.ts";
import { temporary } from "./support/hermetic.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

// The evidence-ablation suite for the spec-quality gate. It starts from runs that passed it, as mutate and differential
// wrote them, each file pinned to the text the run hashed (fixtures/spec-quality, with each run's root and check written
// out of the reports): process-stat-rules.ts's spec run and code run, an in-place LemmaScript unit, and the InstallLock
// TLA+ model's model run, with its three survivors claimed equivalent and the reviews that confirmed them, and its
// differential replay. One field of a report, one pinned file, or one claim or review is changed at a time. Every
// variant must keep the gate from passing, name why, and give exactly the problems, gaps and pending claims it causes:
// a gate that still passes rests on something other than the runs it names.

type Bundle = { reports: Record<string, Record<string, unknown>>; files: Record<string, string>; survivors?: UnitRuns["mutation"][number]["survivors"]; review?: EquivalenceReview };
const bundle = async (name: string): Promise<Bundle> => JSON.parse(await readFile(join(import.meta.dirname, "fixtures", "spec-quality", `${name}.json`), "utf8")) as Bundle;
type Report = Record<string, any>;
type Mutant = { id: string; file: string; outcome: string };

const core = "packages/core/src/process-stat-rules.ts";
const spots = "packages/core/src/process-stat-rules.test.ts";
const replay = "models/tla/InstallLock/crosscheck/replay.mjs";
const rules = "packages/core/src/backends/install-lock-rules.ts";

/** Which gate call a variant changes: process-stat's plan (its spec run) or prove (its code run), or InstallLock's prove. */
type Judge = "plan" | "prove" | "model";

/**
 * One variant: what it changes (one report, by its name, to a new one or none; one pinned file's text; or the gate's
 * input), the lines it must cause, and exactly how many problems, gaps and pending claims the gate must give.
 */
type Ablation = {
    name: string;
    judge: Judge;
    report?: { name: "spec" | "code" | "model" | "differential"; change: (report: Report) => Report | undefined };
    file?: { path: string; change: (text: string) => string };
    input?: (input: JudgeInput) => JudgeInput;
    shows: RegExp[];
    problems: number;
    gaps?: number;
    pending?: number;
    windows?: true;
};

/** `report`, its mutants changed by `change`, and its counts made to add up again, so only the change itself is judged. */
const outcomes = (report: Report, change: (mutants: Mutant[]) => Mutant[]): Report => {
    const mutants = change(structuredClone(report.mutants) as Mutant[]);
    const counted = (outcome: string) => mutants.filter(mutant => mutant.outcome === outcome).length;
    return { ...report, mutants, generated: mutants.length, killed: counted("killed") + counted("timeout"), timed_out: counted("timeout"), unviable: counted("unviable") };
};
/** The mutants of `report` with the first `n` given `outcome`. */
const first = (n: number, outcome: string) => (mutants: Mutant[]) => mutants.map((mutant, at) => at < n ? { ...mutant, outcome } : mutant);
const without = (key: string) => (report: Report): Report => Object.fromEntries(Object.entries(report).filter(([name]) => name !== key));
const harness = (report: Report, keep: (path: string) => boolean) => ({ ...report, inputs: (report.inputs as { path: string }[]).filter(file => keep(file.path)) });

test("spec-quality gate, evidence ablation: on runs that passed it, each field of a report, each file a run hashed, and each claim or review, changed in turn, keeps the gate from passing, naming why", { skip: needsNativeAddon }, async () => {
    const processStat = await bundle("process-stat");
    const installLock = await bundle("install-lock");
    const cwd = temporary("spec-quality-ablation-");
    const scratch = temporary("spec-quality-ablation-runs-");
    for (const [path, text] of [...Object.entries(processStat.files), ...Object.entries(installLock.files)]) {
        await mkdir(dirname(join(cwd, path)), { recursive: true });
        await writeFile(join(cwd, path), text);
    }
    const reports = { ...processStat.reports, ...installLock.reports };
    const reportPath = (name: string) => join(scratch, `${name}.json`);
    const write = async (name: string, report: Report | undefined) => {
        if (report === undefined) await rm(reportPath(name), { force: true });
        else await writeFile(reportPath(name), JSON.stringify({ ...report, root: cwd }));
    };
    for (const [name, report] of Object.entries(reports)) await write(name, report);

    const inputs: Record<Judge, JudgeInput> = {
        plan: {
            phase: "plan", cwd, scratch, contained: containedFolder, units: [{ name: "ProcessStat", relation: "in-place", tests: 1 }],
            reports: [{ unit: "ProcessStat", mutation: [{ kind: "spec", report: reportPath("spec") }], differential: [] }],
            specFiles: [core], spotFiles: [spots],
        },
        prove: {
            phase: "prove", cwd, scratch, contained: containedFolder, units: [{ name: "ProcessStat", relation: "in-place", tests: 1 }],
            reports: [{ unit: "ProcessStat", mutation: [{ kind: "code", report: reportPath("code") }], differential: [] }],
            specFiles: [core], proofFiles: ["packages/core/src/process-stat-rules.proof.lean", "packages/core/src/process-stat-rules.spec.lean"],
        },
        model: {
            phase: "prove", cwd, scratch, contained: containedFolder,
            // The differential run's edge cases are the 6 inputs T gives for the unit.
            units: [{ name: "InstallLock", relation: "model", tests: 6, files: ["packages/core/src/backends/install.ts", rules] }],
            reports: [{ unit: "InstallLock", mutation: [{ kind: "model", report: reportPath("model"), survivors: installLock.survivors! }], differential: [{ report: reportPath("differential") }] }],
            specFiles: ["models/tla/InstallLock/InstallLockSpec.tla"], proofFiles: ["models/tla/InstallLock/MCInstallLock.tla", "models/tla/InstallLock/MCInstallLock.cfg"],
            reviews: [installLock.review!],
        },
    };
    for (const judge of ["plan", "prove", "model"] as const) {
        const passed = await judgeSpecQuality(inputs[judge]);
        assert.deepEqual({ status: passed.status, problems: passed.problems, gaps: passed.gaps, pending: passed.pending }, { status: "pass", problems: [], gaps: [], pending: [] }, judge);
    }

    const review = installLock.review!;
    const claimed = installLock.survivors!;
    // A spec site of the core the spec run didn't choose: an outcome for it is evidence for nothing the run had to check.
    const chosen = new Set((reports.spec!.mutants as Mutant[]).map(mutant => mutant.id));
    const unchosen = mutantsOf(processStat.files[core]!, "typescript", "spec").map(mutant => `${core}:${mutant.id}`).find(id => !chosen.has(id))!;
    // The 9 mutants a spec run with --max 9 chooses, as mutate chooses them by the seed: one fewer than the bar's 10.
    const sites = runMutants([{ file: core, text: processStat.files[core]!, language: "typescript" }], "spec");
    const nine = new Set(mutantOrder(sites, reports.spec!.seed as string).slice(0, 9).map(at => `${core}:${sites[at]!.id}`));
    /** A mutant of `file` the run chose that its report holds no outcome for. */
    const unproved = (file: string) => new RegExp(`^UNPROVED {3}${file.replaceAll(".", "\\.")}:\\d+ {2}mutant `, "m");
    const ablations: Ablation[] = [
        // A run that can't be read, or isn't a whole, full run, counts nothing, and the gate then has no run of its kind.
        { name: "the spec run's report taken away", judge: "plan", report: { name: "spec", change: () => undefined }, shows: [/ProcessStat: .*spec\.json can't be read: /, /ProcessStat: no spec mutation run /], problems: 2 },
        { name: "a count taken out of the spec run's report", judge: "plan", report: { name: "spec", change: without("generated") }, shows: [/isn't a whole mutation report: /], problems: 2 },
        { name: "the spec run's report stamped as one from before mutate told unviable from killed", judge: "plan", report: { name: "spec", change: report => ({ ...report, schema: "pdd-kit/mutation-report/v1" }) }, shows: [/is a mutation report from an earlier pdd-kit/], problems: 2 },
        { name: "the spec run's report saying the run stopped part way", judge: "plan", report: { name: "spec", change: report => ({ ...report, partial: true, stopped: "survivor" }) }, shows: [/the gate reads only a full mutation run, and the spec run .* isn't one: /], problems: 2 },
        { name: "a spec mutant of a file the report doesn't hash", judge: "plan", report: { name: "spec", change: report => ({ ...report, mutants: (report.mutants as Mutant[]).map((mutant, at) => at === 0 ? { ...mutant, file: spots } : mutant) }) }, shows: [/lists mutants of packages\/core\/src\/process-stat-rules\.test\.ts, which it doesn't hash/], problems: 2 },
        { name: "the spec run's report outside the checker's scratch folder", judge: "plan", input: input => ({ ...input, scratch: join(scratch, "elsewhere") }), shows: [/the mutation report .*spec\.json isn't in the scratch directory/, /no spec mutation run /], problems: 2 },
        { name: "the runs cited with no command and its output", judge: "plan", input: input => ({ ...input, reports: [{ ...input.reports[0]!, evidence: [{ check: "mutation", unit: "ProcessStat", claim: "ran", command: "", exit_code: 0, output: "", artifact: "" }] }] }), shows: [/the spec-quality runs cite no command with its output\./], problems: 1 },
        { name: "the spec run's report cited as a code run", judge: "plan", input: input => ({ ...input, reports: [{ unit: "ProcessStat", mutation: [{ kind: "code", report: reportPath("spec") }], differential: [] }] }), shows: [/spec\.json is a spec run, cited as code\./], problems: 1 },
        // A run on files changed since, or a run that leaves out what its check reads, is stale or incomplete.
        { name: "the core changed since the spec run", windows: true, judge: "plan", file: { path: core, change: text => `${text}\n` }, shows: [/the spec mutation report .*spec\.json is stale: packages\/core\/src\/process-stat-rules\.ts changed since the run\./], problems: 1 },
        { name: "the SPOTs changed since the spec run", judge: "plan", file: { path: spots, change: text => `${text}\n` }, shows: [/is stale: packages\/core\/src\/process-stat-rules\.test\.ts changed since the run\./], problems: 1 },
        { name: "the SPOTs, its only input, left out of the spec run's inputs", judge: "plan", report: { name: "spec", change: report => harness(report, path => path !== spots) }, shows: [/the spec mutation run .* names no --input, so the gate can't tell when what its check reads changes\./], problems: 1 },
        { name: "the proof left out of the code run's inputs", judge: "prove", report: { name: "code", change: report => harness(report, path => !path.endsWith(".proof.lean")) }, shows: [/the code mutation run .* doesn't name packages\/core\/src\/process-stat-rules\.proof\.lean with --input/], problems: 1 },
        // The mutants a run had to check are rebuilt from its files and its seed, never taken from its list.
        { name: "the spec run's seed changed", windows: true, judge: "plan", report: { name: "spec", change: report => ({ ...report, seed: "another" }) }, shows: [unproved(core), /^STRAY {6}/m], problems: 40 },
        { name: "the code run's seed changed", judge: "prove", report: { name: "code", change: report => ({ ...report, seed: "another" }) }, shows: [unproved(core), /^STRAY {6}/m], problems: 78 },
        { name: "an outcome taken out of the spec run's list", judge: "plan", report: { name: "spec", change: report => ({ ...report, mutants: (report.mutants as Mutant[]).slice(1) }) }, shows: [/doesn't add up: it lists 29 mutants/, unproved(core)], problems: 2 },
        { name: "an outcome for a mutant the spec run didn't choose", judge: "plan", report: { name: "spec", change: report => ({ ...report, mutants: (report.mutants as Mutant[]).map((mutant, at) => at === 0 ? { ...mutant, id: unchosen } : mutant) }) }, shows: [unproved(core), /^STRAY {6}/m], problems: 2 },
        // What each mutant's check did, and how many there were.
        { name: "a spec mutant the check let survive", windows: true, judge: "plan", report: { name: "spec", change: report => outcomes(report, first(1, "survived")) }, shows: [/ProcessStat: spec mutant .* survived .*nothing the run checked noticed it/], problems: 0, gaps: 1 },
        { name: "a spec mutant that survived, with the report's counts left as they were", judge: "plan", report: { name: "spec", change: report => ({ ...report, mutants: first(1, "survived")(report.mutants as Mutant[]) }) }, shows: [/doesn't add up: it lists 30 mutants, 29 killed/], problems: 1, gaps: 1 },
        { name: "a spec run of 9 mutants, one fewer than the bar", judge: "plan", report: { name: "spec", change: report => ({ ...outcomes(report, mutants => mutants.filter(mutant => nine.has(mutant.id))), planned: 9 }) }, shows: [/9 distinct spec mutants ran, fewer than the 10 required/], problems: 1 },
        { name: "more than a tenth of the code run's mutants timed out", judge: "prove", report: { name: "code", change: report => outcomes(report, first(7, "timeout")) }, shows: [/the gate reads only a full mutation run, and the code run .* isn't one: /], problems: 2 },
        { name: "more than half of the spec run's mutants unviable", judge: "plan", report: { name: "spec", change: report => outcomes(report, first(16, "unviable")) }, shows: [/16 of 30 spec mutants couldn't be judged/], problems: 1 },
        { name: "every spec mutant unviable", judge: "plan", report: { name: "spec", change: report => outcomes(report, first(30, "unviable")) }, shows: [/none of the 30 spec mutants could be judged/], problems: 1 },
        // The model run's survivors: each counts only as a claim an independent review confirmed with evidence.
        { name: "a review's decision on a claimed survivor taken away", windows: true, judge: "model", input: input => ({ ...input, reviews: [{ decisions: review.decisions.slice(1) }] }), shows: [/InstallLock: model mutant .* survived .*claimed equivalent .*waiting for an independent reviewer/], problems: 0, pending: 1 },
        { name: "a reviewer telling a claimed survivor apart", judge: "model", input: input => ({ ...input, reviews: [{ decisions: review.decisions.map((decision, at) => at === 0 ? { ...decision, decision: "distinguishable" as const, input: "two installs at once" } : decision) }] }), shows: [/the reviewer told them apart: two installs at once/], problems: 0, gaps: 1 },
        { name: "a review that confirms a survivor with no command cited", judge: "model", input: input => ({ ...input, reviews: [{ decisions: review.decisions.map((decision, at) => at === 0 ? { ...decision, evidence: [] } : decision) }] }), shows: [/the reviewer cited no command with its output/], problems: 0, gaps: 1 },
        { name: "a survivor's claim taken away", judge: "model", input: input => ({ ...input, reports: [{ ...input.reports[0]!, mutation: [{ ...input.reports[0]!.mutation[0]!, survivors: claimed.slice(1) }] }] }), shows: [/nothing the run checked noticed it, so the differential harness doesn't reach that behavior/], problems: 0, gaps: 1 },
        { name: "more than a fifth of the model run's mutants claimed equivalent", judge: "model", report: { name: "model", change: report => outcomes(report, mutants => mutants.map((mutant, at) => at < 10 && mutant.outcome === "killed" ? { ...mutant, outcome: "survived" } : mutant)) }, input: input => ({ ...input, reports: [{ ...input.reports[0]!, mutation: [{ ...input.reports[0]!.mutation[0]!, survivors: [...claimed, ...(reports.model!.mutants as Mutant[]).slice(0, 10).filter(mutant => mutant.outcome === "killed").map(mutant => ({ id: mutant.id, disposition: "equivalent" as const, reason: "changes nothing" }))] }] }] }), shows: [/13 of 60 model mutants are claimed equivalent, more than a fifth/], problems: 1, pending: 10 },
        { name: "the model run's seed changed", judge: "model", report: { name: "model", change: report => ({ ...report, seed: "another" }) }, shows: [unproved("models/tla/InstallLock/InstallLock.tla"), /^STRAY {6}/m], problems: 98 },
        { name: "the differential harness's verdict left out of the model run's inputs", judge: "model", report: { name: "model", change: report => harness(report, path => !path.endsWith("verdict.mjs")) }, shows: [/the model mutation run .* doesn't name models\/tla\/InstallLock\/crosscheck\/verdict\.mjs with --input, though its check, the differential harness, reads it\./], problems: 1 },
        // The differential run: its report, its files, and each bar it must clear.
        { name: "the differential report taken away", judge: "model", report: { name: "differential", change: () => undefined }, shows: [/InstallLock: .*differential\.json can't be read: /], problems: 1 },
        { name: "the differential report's coverage written as text", judge: "model", report: { name: "differential", change: report => ({ ...report, coverage: "82.6%" }) }, shows: [/isn't a whole differential report: /], problems: 1 },
        { name: "coverage under 80%", judge: "model", report: { name: "differential", change: report => ({ ...report, coverage: 79.9 }) }, shows: [/the differential inputs cover 79\.9% of the real code's lines, under 80%\./], problems: 1 },
        { name: "no coverage measured, and nothing said about why", judge: "model", report: { name: "differential", change: report => ({ ...report, coverage: null }) }, shows: [/measured no coverage of the real code and says nothing about why/], problems: 1 },
        { name: "no seed", judge: "model", report: { name: "differential", change: report => ({ ...report, seed: "" }) }, shows: [/names no seed, so nobody can replay it/], problems: 1 },
        { name: "the replay run read as a pairwise run, which needs 1,000 inputs", judge: "model", report: { name: "differential", change: report => ({ ...report, mode: "pairwise" }) }, shows: [/compared 100 generated inputs, fewer than 1000\./], problems: 1 },
        { name: "one trace fewer than 100", judge: "model", report: { name: "differential", change: report => ({ ...report, cases: 99 }) }, shows: [/compared 99 generated traces, fewer than 100\./], problems: 1 },
        { name: "one edge case fewer than T's inputs", judge: "model", report: { name: "differential", change: report => ({ ...report, edge_cases: 5 }) }, shows: [/fed 5 edge cases, fewer than the 6 it needs/], problems: 1 },
        { name: "a disagreement", judge: "model", report: { name: "differential", change: report => ({ ...report, disagreements: 1 }) }, shows: [/the model and the real code disagree on 1 of 106 inputs/], problems: 0, gaps: 1 },
        { name: "a harness error", judge: "model", report: { name: "differential", change: report => ({ ...report, errors: ["the harness printed fewer lines than inputs"] }) }, shows: [/didn't finish cleanly: the harness printed fewer lines than inputs\./], problems: 1 },
        { name: "the unit's real code left out of what the differential run hashed", judge: "model", report: { name: "differential", change: report => ({ ...report, files: (report.files as { path: string }[]).filter(file => file.path !== rules) }) }, shows: [/doesn't hash packages\/core\/src\/backends\/install-lock-rules\.ts, the unit's real code/], problems: 1 },
        { name: "the replay harness changed since the runs", judge: "model", file: { path: replay, change: text => `${text}\n` }, shows: [/the model mutation report .* is stale: models\/tla\/InstallLock\/crosscheck\/replay\.mjs changed since the run\./, /the differential report .* is stale: models\/tla\/InstallLock\/crosscheck\/replay\.mjs changed since the run\./], problems: 2 },
        { name: "the unit's real code changed since the runs", judge: "model", file: { path: rules, change: text => `${text}\n` }, shows: [/the differential report .* is stale: packages\/core\/src\/backends\/install-lock-rules\.ts changed since the run\./], problems: 2 },
    ];

    // What the two folders hold: each folder, and each file by a digest of its bytes, by its path in its folder.
    const holds = async () => Object.fromEntries((await Promise.all([cwd, scratch].map(async top => await Promise.all((await readdir(top, { recursive: true, withFileTypes: true })).map(async found => {
        const path = join(found.parentPath, found.name);
        return [`${top === cwd ? "project" : "runs"}/${relative(top, path)}`, found.isDirectory() ? "folder" : createHash("sha256").update(await readFile(path)).digest("hex")] as const;
    }))))).flat());
    /** What the folders held with every run passing, which every variant starts from and leaves as it found it. */
    const start = await holds();
    /** Each variant that let the gate pass, or whose lines or counts weren't the ones it causes. */
    const held: string[] = [];
    // The gate reads only files, so all of these take well under a second; what they check doesn't depend on the system.
    // On Windows one of each outcome runs: a stale run, the mutants a seed chooses, a gap and a pending claim.
    for (const ablation of process.platform === "win32" ? ablations.filter(entry => entry.windows) : ablations) {
        if (ablation.report !== undefined) await write(ablation.report.name, ablation.report.change(structuredClone(reports[ablation.report.name]!)));
        const path = ablation.file === undefined ? undefined : join(cwd, ablation.file.path);
        const text = path === undefined ? undefined : await readFile(path, "utf8");
        if (path !== undefined) await writeFile(path, ablation.file!.change(text!));
        const input = (ablation.input ?? (given => given))(inputs[ablation.judge]);
        const result = await judgeSpecQuality(input);
        const counts = { problems: result.problems.length, gaps: result.gaps.length, pending: result.pending.length };
        const expected = { problems: ablation.problems, gaps: ablation.gaps ?? 0, pending: ablation.pending ?? 0 };
        const lines = [...result.problems, ...result.gaps, ...result.pending].join("\n");
        if (result.pass || JSON.stringify(counts) !== JSON.stringify(expected) || !ablation.shows.every(line => line.test(lines))) held.push(`${ablation.name}: ${result.status} ${JSON.stringify(counts)}\n${lines}`);
        // The variant takes back what it changed, so none sees another's: the folders hold what they held at the start.
        if (ablation.report !== undefined) await write(ablation.report.name, reports[ablation.report.name]);
        if (path !== undefined) await writeFile(path, text!);
        assert.deepEqual(await holds(), start, `${ablation.name}: the folders hold what they held at the start`);
    }
    assert.deepEqual(held, []);
});
