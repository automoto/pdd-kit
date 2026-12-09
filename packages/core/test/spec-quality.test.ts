import "./support/setup.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type { Resolution } from "../src/backends/types.ts";
import { applyMutant, codeMask, mutantLanguage, mutantsOf, sampleMutants } from "../src/workflows/lib/mutants.ts";
import {
    judgeSpecQuality, mutationScore, requiredRuns, settleSpecQuality, specQualityThresholds,
    type JudgeInput, type MutationReport, type UnitRuns,
} from "../src/workflows/lib/spec-quality.ts";
import type { Evidence } from "../src/workflows/lib/verdicts.ts";
import { differentialReport, mutationReport, qualityFiles, qualityTexts, writeQualityFiles } from "./support/spec-quality.ts";

const edits = (text: string, language: Parameters<typeof mutantsOf>[1]) => mutantsOf(text, language).map(mutant => `${mutant.operator}:${mutant.original}->${mutant.replacement}`);

test("mutants edit only code: never a comment, a string, a Rust generic, an arrow or a macro's bang", () => {
    const rust = `fn f(v: Vec<u8>, x: u32) -> u32 { // x < 3\n    if x < 3 && !done { return x + 1; } let s = "a<b"; println!("{}", x); x\n}\n`;
    assert.deepEqual(edits(rust, "c-like"), [
        "relational:<-><=", "constant:3->4", "constant:3->2", "logical:&&->||", "negation:!->", "arithmetic:+->-", "constant:1->2", "constant:1->0",
    ]);
    const mask = codeMask(rust, "c-like");
    assert.equal(mask[rust.indexOf("// x < 3") + 5], false, "a comment is not code");
    assert.equal(mask[rust.indexOf("a<b") + 1], false, "a string is not code");
    assert.deepEqual(edits("Inv == x <= 3 \\* x < 9\n(* x = 1 *)\n", "tla"), ["relational:<=-><", "constant:3->4", "constant:3->2"]);
    assert.deepEqual(edits("def inc (x : Int) : Int := x + 1 -- x - 1\n/- x * 2 -/\n", "lean"), ["arithmetic:+->-", "constant:1->2", "constant:1->0"]);
    assert.deepEqual(edits('def f(x):\n    """x - 1"""\n    return not x > 0  # x < 2\n', "python"), ["negation:not ->", "relational:>->>=", "constant:0->1"]);
});

test("a spec written where a comment or a string would be is mutated too: LemmaScript's //@ lines and pal-csharp's spec attributes", () => {
    const typescript = "//@ ensures \\result >= 0\nexport function abs(x: number): number { // x < 0 flips it\n  return x < 0 ? -x : x;\n}\n";
    assert.deepEqual(edits(typescript, mutantLanguage("abs.ts")!).slice(0, 3), ["relational:>=->>", "constant:0->1", "relational:<-><="]);
    const csharp = "[Requires(\"x >= 0\"), Ensures(\"Result == x + 1\")]\npublic static int Inc(int x) { Log(\"x + 1\"); return x + 1; }\n";
    assert.deepEqual(edits(csharp, mutantLanguage("Inc.cs")!), [
        "relational:>=->>", "constant:0->1", "relational:==->!=", "arithmetic:+->-", "constant:1->2", "constant:1->0", "arithmetic:+->-", "constant:1->2", "constant:1->0",
    ], "the attributes' strings are the spec; the log message stays a string");
});

test("a spec run mutates only the spec written into a file, a code run only the code, and the two divide the file's mutants", () => {
    const typescript = "export function abs(x: number): number {\n  //@ ensures \\result >= 0 && (x < 0 ==> \\result === -x)\n  //@ ensures x >= 0 ==> \\result === x\n  return x < 0 ? -x : x;\n}\n";
    const csharp = "[Requires(\"x >= 0\"), Ensures(\"Result == x + 1\")]\npublic static int Inc(int x) { Log(\"x + 1\"); return x > 0 ? x + 1 : 1; }\n";
    const specSpans = (text: string) => [...text.matchAll(/\/\/@[^\n]*|(?<=(?:Requires|Ensures)\()"[^"]*"/g)].map(match => [match.index, match.index + match[0].length] as const);
    for (const [text, language] of [[typescript, mutantLanguage("abs.ts")!], [csharp, mutantLanguage("Inc.cs")!]] as const) {
        const inSpec = (offset: number) => specSpans(text).some(([from, to]) => offset >= from && offset < to);
        const all = mutantsOf(text, language);
        const spec = mutantsOf(text, language, "spec");
        const code = mutantsOf(text, language, "code");
        assert.ok(spec.length > 0 && code.length > 0, "the file has both");
        assert.ok(spec.every(mutant => inSpec(mutant.start)), "a spec run touches no code site");
        assert.ok(code.every(mutant => !inSpec(mutant.start)), "a code run touches no spec site");
        assert.deepEqual([...spec, ...code].map(mutant => mutant.id).sort(), all.map(mutant => mutant.id).sort(), "together they are every mutant, each once");
        assert.equal(spec.length + code.length, all.length);
        assert.deepEqual(mutantsOf(text, language, "model"), all, "a model run takes the whole file");
    }
    const plain = "function f(x) { return x > 1 ? x + 2 : -x; }\n";
    for (const kind of ["spec", "code"] as const) {
        assert.deepEqual(mutantsOf(plain, "c-like", kind), mutantsOf(plain, "c-like"), `a file with no spec of its own is all ${kind} to a ${kind} run`);
        assert.deepEqual(mutantsOf("Inv == x <= 3\n", "tla", kind), mutantsOf("Inv == x <= 3\n", "tla"));
    }
});

test("only a TypeScript file's //@ lines and a C# file's spec attributes are its own spec: in any other file they stay a comment or a string", () => {
    const files = {
        "lib.rs": "fn inc(x: u32) -> u32 {\n    //@ ensures x < 3\n    x + 1\n}\n",
        "Inc.cs": "public static int Inc(int x) {\n    //@ ensures x > 0\n    return x + 1;\n}\n",
        "checks.ts": "const checks = [Requires(\"x >= 0\")];\nexport const inc = (x: number) => x + 1;\n",
    };
    for (const [path, text] of Object.entries(files)) {
        const language = mutantLanguage(path)!;
        const quoted = /\/\/@[^\n]*|"[^"]*"/.exec(text)!;
        const all = mutantsOf(text, language);
        assert.ok(all.length > 0, `${path} has code to mutate`);
        assert.ok(all.every(mutant => mutant.start < quoted.index || mutant.start >= quoted.index + quoted[0].length), `${path}: no mutant lands in ${quoted[0]}`);
        for (const kind of ["spec", "code"] as const) assert.deepEqual(mutantsOf(text, language, kind), all, `${path}: a ${kind} run takes the whole file`);
    }
});

test("TLA+ mutants swap /\\ and \\/, = and #, and drop a conjunct that isn't the head of its definition", () => {
    const spec = "Next == /\\ x < 3\n        /\\ x' = x + 1\nInv == x # 4\n";
    const all = mutantsOf(spec, "tla");
    const dropped = all.find(mutant => mutant.operator === "drop-conjunct")!;
    assert.equal(dropped.line, 2, "the second conjunct can go; the first heads Next");
    assert.equal(applyMutant(spec, dropped), "Next == /\\ x < 3\nInv == x # 4\n");
    assert.ok(all.some(mutant => mutant.operator === "relational" && mutant.original === "#" && mutant.replacement === "="));
    assert.ok(all.some(mutant => mutant.operator === "logical" && mutant.replacement === "\\/"));
    assert.ok(!all.some(mutant => mutant.original === "==" || mutant.original === "'"), "definitions and primes are never mutated");
});

test("a file's mutants are the same every time, and a sample is seeded and keeps one of every operator it can", () => {
    const text = "function f(x) { return x > 1 && x < 10 ? x + 2 : -x; }\n";
    assert.deepEqual(mutantsOf(text, "c-like"), mutantsOf(text, "c-like"));
    assert.deepEqual(mutantsOf(text, "c-like").map(mutant => mutant.id), [...new Set(mutantsOf(text, "c-like").map(mutant => mutant.id))], "ids are unique");
    const all = mutantsOf(text, "c-like");
    const sample = sampleMutants(all, 4, "seed");
    assert.equal(sample.length, 4);
    assert.deepEqual(sample, sampleMutants(all, 4, "seed"));
    assert.deepEqual(new Set(sample.map(mutant => mutant.operator)), new Set(["relational", "logical", "arithmetic", "constant"]));
    assert.deepEqual(sampleMutants(all, 100, "seed"), all, "a sample as large as the list is the list");
    assert.equal(mutantLanguage("src/lib.rs"), "c-like");
    assert.equal(mutantLanguage("verified/tla/Lock/Lock.tla"), "tla");
    assert.equal(mutantLanguage("README.md"), undefined);
});

test("a mutation score is the killed share of every mutant that isn't a confirmed equivalent", () => {
    assert.equal(mutationScore({ generated: 20, killed: 18 }, 0), 0.9);
    assert.equal(mutationScore({ generated: 20, killed: 18 }, 2), 1);
    assert.equal(mutationScore({ generated: 0, killed: 0 }, 0), 0, "no mutant is no score");
    assert.equal(specQualityThresholds.mutationScore, 1);
});

test("what a stage must run depends on the phase and on how the formal artifact stands to the code", () => {
    assert.deepEqual(requiredRuns("plan", "model"), { mutation: ["spec", "model"], differential: true });
    assert.deepEqual(requiredRuns("plan", "extraction"), { mutation: ["spec", "model"], differential: true });
    assert.deepEqual(requiredRuns("plan", "in-place"), { mutation: ["spec"], differential: false });
    assert.deepEqual(requiredRuns("prove", "in-place"), { mutation: ["code"], differential: false });
    assert.deepEqual(requiredRuns("prove", "model"), { mutation: ["model"], differential: true });
    assert.deepEqual(requiredRuns("plan", null), { mutation: [], differential: false }, "a trusted boundary has no spec to judge");
});

/** A worktree holding the scripted Increment unit's spec, model and harness, and a verifier's scratch directory. */
async function project() {
    const cwd = await mkdtemp(join(tmpdir(), "spec-quality-"));
    await writeQualityFiles(cwd);
    const scratch = join(await mkdtemp(join(tmpdir(), "spec-quality-scratch-")), "verify-a-1");
    await mkdir(scratch, { recursive: true });
    return { cwd, scratch };
}

const cited: Evidence = { check: "mutation", unit: "Increment", claim: "ran", command: "pdd-kit tool tla mutate --out r.json", exit_code: 0, output: "MUTATION spec: 17 mutants", artifact: "r.json" };

async function judge(cwd: string, scratch: string, reports: UnitRuns[], patch: Partial<JudgeInput> = {}) {
    return await judgeSpecQuality({
        phase: "plan", scratch, cwd, units: [{ name: "Increment", relation: "model", tests: 1 }], reports, specFiles: [qualityFiles.spec], ...patch,
    });
}

async function reports(cwd: string, scratch: string, options: { specSurvived?: number; modelGenerated?: number; differential?: Parameters<typeof differentialReport>[1]; survivors?: UnitRuns["mutation"][number]["survivors"] } = {}) {
    const spec = join(scratch, "spec.json");
    const model = join(scratch, "model.json");
    const differential = join(scratch, "differential.json");
    await writeFile(spec, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.spec], { survived: options.specSurvived ?? 0 })));
    await writeFile(model, JSON.stringify(await mutationReport(cwd, "model", [qualityFiles.model], { ...options.modelGenerated === undefined ? {} : { generated: options.modelGenerated } })));
    await writeFile(differential, JSON.stringify(await differentialReport(cwd, options.differential)));
    return [{
        unit: "Increment", evidence: [cited], differential: [{ report: differential, coverage_note: "" }],
        mutation: [{ kind: "spec" as const, report: spec, survivors: options.survivors ?? [] }, { kind: "model" as const, report: model, survivors: [] }],
    }];
}

/** The first spec mutant of the scripted spec: `x < 0` becomes `x ≤ 0`. */
const firstSpecMutant = `${qualityFiles.spec}:relational@2:11`;

test("the gate passes a unit whose runs are on the current files and clear every bar, and scores and summarizes each run", async () => {
    const { cwd, scratch } = await project();
    const result = await judge(cwd, scratch, await reports(cwd, scratch));
    assert.deepEqual({ status: result.status, pass: result.pass, gaps: result.gaps, problems: result.problems, pending: result.pending }, { status: "pass", pass: true, gaps: [], problems: [], pending: [] });
    assert.deepEqual(result.summary, ["Increment: spec mutants: 17 of 17 killed, score 100%; model mutants: 21 of 21 killed, score 100%; differential: 1000 generated inputs and 1 edge cases, 0 disagreements, seed s1, 92% coverage"]);
    assert.deepEqual(result.mutation.map(run => [run.kind, run.available, run.generated, run.killed, run.score]), [["spec", 17, 17, 17, 1], ["model", 21, 21, 21, 1]]);
    assert.deepEqual(result.differential.map(run => [run.cases, run.disagreements, run.coverage]), [[1000, 0, 92]]);
});

test("the gate reads only a full mutation run: one that is partial, short of its plan, cached, ended abnormally or timed out too often is a problem, and none of its mutants count", async () => {
    const { cwd, scratch } = await project();
    const runs = await reports(cwd, scratch);
    const spec = runs[0]!.mutation[0]!.report;
    const full = JSON.parse(await readFile(spec, "utf8")) as MutationReport;
    const sampled = { ...full, generated: 10, killed: 10, mutants: full.mutants.slice(0, 10), planned: 30 };
    const prefix = `Increment: the gate reads only a full mutation run, and the spec run ${spec} isn't one: `;
    const refused = async (report: object) => {
        await writeFile(spec, JSON.stringify(report));
        const result = await judge(cwd, scratch, runs);
        assert.equal(result.status, "fail");
        assert.ok(result.problems.includes("Increment: no spec mutation run (pdd-kit tool <backend> mutate --kind spec)."), "none of its mutants count");
        assert.ok(result.problems[0]!.startsWith(prefix), result.problems.join("\n"));
        return result.problems[0]!.slice(prefix.length);
    };
    assert.equal(await refused({ ...sampled, partial: true, stopped: "sample" }), "it is partial: it stopped at the end of its --sample, after 10 of 30 mutants; run mutate again without --sample or --budget.");
    // A --sample report made to look full one field at a time: whichever field still tells, the gate reads it.
    assert.match(await refused({ ...sampled, partial: false, planned: 10, stopped: "sample" }), /^it is partial: it stopped at the end of its --sample, after 10 of 10 mutants/);
    assert.match(await refused({ ...sampled, partial: false, stopped: "budget" }), /^it is partial: it stopped when its --budget ran out/);
    assert.match(await refused({ ...sampled, partial: false }), /^it ran 10 of the 30 mutants it chose/);
    assert.match(await refused({ ...sampled, partial: false, planned: 5 }), /^it ran 10 of the 5 mutants it chose/);
    assert.match(await refused({ ...full, cached: 3 }), /^it reused 3 outcomes from a cache, which only an iteration run reads/);
    assert.match(await refused({ ...full, killed: 16, mutants: full.mutants.map((mutant, index) => index ? mutant : { ...mutant, outcome: "error" }) }), /^1 of its mutants ended abnormally even run alone \(a signal, or an exit status of 128 or more\); make the check exit 1 to 127 when it fails/);

    // A timed-out mutant counts as killed, but no more than a tenth of a run's may time out: one of ten does, two don't.
    const ten = { ...full, generated: 10, killed: 10, planned: 10, mutants: full.mutants.slice(0, 10) };
    const timingOut = (count: number) => ({ ...ten, timed_out: count, mutants: ten.mutants.map((mutant, index) => index < count ? { ...mutant, outcome: "timeout" } : mutant) });
    await writeFile(spec, JSON.stringify(timingOut(1)));
    const tenth = await judge(cwd, scratch, runs);
    assert.equal(tenth.status, "pass", tenth.problems.join("\n"));
    assert.match(tenth.summary[0]!, /spec mutants: 10 of 10 killed \(1 by timeout\), score 100%/);
    assert.equal(await refused(timingOut(2)), "too many timeouts: 2 of its 10 mutants timed out, more than a tenth; raise the per-mutant timeout (--timeout) and run mutate again.");

    await writeFile(spec, JSON.stringify(full));
    assert.equal((await judge(cwd, scratch, runs)).status, "pass", "a full run passes as before");
});

test("a surviving spec mutant is a gap that names its key, and a run that is missing, stale, too small or in another stage's directory is a problem", async () => {
    const { cwd, scratch } = await project();
    const survived = await judge(cwd, scratch, await reports(cwd, scratch, { specSurvived: 1, survivors: [{ id: firstSpecMutant, disposition: "open", reason: "f (-1) = 1 passes" }] }));
    assert.equal(survived.status, "fail");
    assert.equal(survived.gaps.length, 1);
    assert.match(survived.gaps[0]!, /^Increment: spec mutant spec\/Increment\.lean:relational@2:11 survived \(spec\/Increment\.lean:2 ∀ x, \(x < 0 .* → ∀ x, \(x ≤ 0 .*\), key \S+#[0-9a-f]{12}: nothing the run checked noticed it, so the SPOTs and T's checks don't pin that clause\.$/);
    assert.equal(survived.mutation[0]!.score, 16 / 17);

    const missing = await judge(cwd, scratch, []);
    assert.deepEqual(missing.problems, [
        "Increment: no spec mutation run (pdd-kit tool <backend> mutate --kind spec).",
        "Increment: no model mutation run (pdd-kit tool <backend> mutate --kind model).",
        "Increment: no differential run (pdd-kit tool <backend> differential).",
    ]);
    const uncited = await judge(cwd, scratch, (await reports(cwd, scratch)).map(entry => ({ ...entry, evidence: [] })));
    assert.deepEqual(uncited.problems, ["Increment: the spec-quality runs cite no command with its output."], "a verdict's runs must be cited; the command line passes none and isn't asked");

    const current = await reports(cwd, scratch, { modelGenerated: 12 });
    await writeFile(join(cwd, qualityFiles.spec), qualityTexts.spec.replace("x + 1", "x + 2"));
    const stale = await judge(cwd, scratch, current);
    assert.ok(stale.problems.includes(`Increment: the spec mutation report ${join(scratch, "spec.json")} is stale: spec/Increment.lean changed since the run.`), stale.problems.join("\n"));
    assert.ok(stale.problems.includes("Increment: 12 distinct model mutants ran, fewer than the 20 required (20, or every site when the files have fewer)."), stale.problems.join("\n"));

    const elsewhere = await judge(cwd, join(scratch, "..", "elsewhere"), await reports(cwd, scratch));
    assert.ok(elsewhere.problems.some(problem => /isn't in the scratch directory .* \(--scratch\), so this check didn't write it/.test(problem)));
    assert.equal(elsewhere.pass, false);
});

test("a differential disagreement is a gap; too few cases or edge cases, no seed, low or unexplained coverage are problems", async () => {
    const { cwd, scratch } = await project();
    const disagree = await judge(cwd, scratch, await reports(cwd, scratch, { differential: { disagreements: 3, examples: [{ input: "9", original: "10", model: "11" }] } }));
    assert.deepEqual(disagree.gaps, ["Increment: the model and the real code disagree on 3 of 1001 inputs, such as 9: the code gives 10, the model 11: a model or translation defect."]);
    const thin = await judge(cwd, scratch, await reports(cwd, scratch, { differential: { cases: 50, edge_cases: 0, seed: "", coverage: 40 } }), { units: [{ name: "Increment", relation: "model", tests: 2 }] });
    assert.deepEqual(thin.problems, [
        "Increment: the differential run compared 50 generated inputs, fewer than 1000.",
        "Increment: the differential run fed 0 edge cases, fewer than the 2 it needs: every input T gives for the unit, and the divergence probes.",
        "Increment: the differential run names no seed, so nobody can replay it.",
        "Increment: the differential inputs cover 40% of the real code's lines, under 80%.",
    ]);
    const replay = await judge(cwd, scratch, await reports(cwd, scratch, { differential: { mode: "replay", cases: 100, coverage: null } }));
    assert.deepEqual(replay.problems, ["Increment: the differential run measured no coverage of the real code and says nothing about why."], "100 traces are enough for a replay");
});

test("editing the real code or the model after a differential run makes the report stale, and a report that hashes nothing but its manifest is a problem", async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    await writeFile(join(cwd, qualityFiles.model), qualityTexts.model.replace("x + 1", "x + 2"));
    const edited = await judge(cwd, scratch, given);
    assert.ok(edited.problems.includes(`Increment: the differential report ${join(scratch, "differential.json")} is stale: model/Increment.lean changed since the run.`), edited.problems.join("\n"));
    await writeQualityFiles(cwd);
    const bare = await judge(cwd, scratch, await reports(cwd, scratch, { differential: { files: [] } }));
    assert.deepEqual(bare.problems, [`Increment: the differential report ${join(scratch, "differential.json")} hashes no file but its manifest, so it can't tell when the code or the model changed; name them in the manifest's files.`]);
});

test("a report missing a count or a field a full run must state, with a count out of range, or with an outcome no tool writes is never read as a pass", async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const differential = given[0]!.differential[0]!.report;
    const { disagreements: _dropped, ...withoutCount } = await differentialReport(cwd);
    for (const broken of [withoutCount, { ...await differentialReport(cwd), disagreements: -5 }, { ...await differentialReport(cwd), coverage: 1e9 }, { ...await differentialReport(cwd), mode: "guess" }]) {
        await writeFile(differential, JSON.stringify(broken));
        const result = await judge(cwd, scratch, given);
        assert.equal(result.pass, false, JSON.stringify(broken));
        assert.ok(result.problems.some(problem => problem.startsWith(`Increment: ${differential} isn't a whole differential report: `)), result.problems.join("\n"));
    }
    const spec = given[0]!.mutation[0]!.report;
    const whole = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    const { available: _available, ...withoutSites } = whole;
    // A report from before iteration runs states none of partial, planned, cached and jobs: the gate can't tell it was full.
    const { partial: _partial, planned: _planned, cached: _cached, jobs: _jobs, ...legacy } = whole;
    for (const broken of [withoutSites, legacy, { ...whole, mutants: whole.mutants.map((mutant, index) => index ? mutant : { ...mutant, outcome: "skipped" }) }, { ...whole, files: [] }]) {
        await writeFile(spec, JSON.stringify(broken));
        const result = await judge(cwd, scratch, given);
        assert.equal(result.pass, false, JSON.stringify(broken).slice(0, 200));
        assert.ok(result.problems.some(problem => problem.startsWith(`Increment: ${spec} isn't a whole mutation report: `)), result.problems.join("\n"));
    }
});

test("a mutation report naming a mutant of a file it doesn't hash, or a mutant pdd-kit's mutate doesn't make, is a problem", async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const spec = given[0]!.mutation[0]!.report;
    const whole = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    await writeFile(spec, JSON.stringify({ ...whole, mutants: whole.mutants.map((mutant, index) => index ? mutant : { ...mutant, file: "elsewhere.lean" }) }));
    assert.ok((await judge(cwd, scratch, given)).problems.includes(`Increment: ${spec} lists mutants of elsewhere.lean, which it doesn't hash.`));
    await writeFile(spec, JSON.stringify({ ...whole, mutants: whole.mutants.map((mutant, index) => index ? mutant : { ...mutant, id: `${qualityFiles.spec}:invented@9:9` }) }));
    assert.ok((await judge(cwd, scratch, given)).problems.includes(`Increment: the spec mutation reports list ${qualityFiles.spec}:invented@9:9, which pdd-kit's mutate doesn't make of ${qualityFiles.spec}.`));
});

test("citing one run twice, or two runs over the same sites, doesn't add mutants, and a mutant either run saw survive survived", async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const half = join(scratch, "spec-half.json");
    await writeFile(half, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.spec], { generated: 8 })));
    const twice = [{ ...given[0]!, mutation: [{ kind: "spec" as const, report: half, survivors: [] }, { kind: "spec" as const, report: half, survivors: [] }, given[0]!.mutation[1]!] }];
    const result = await judge(cwd, scratch, twice);
    assert.deepEqual(result.mutation.find(run => run.kind === "spec"), { unit: "Increment", kind: "spec", reports: [half], available: 17, generated: 8, killed: 8, timedOut: 0, survived: 0, equivalent: 0, score: 1 });
    assert.ok(result.problems.includes("Increment: 8 distinct spec mutants ran, fewer than the 10 required (10, or every site when the files have fewer)."), result.problems.join("\n"));

    const other = join(scratch, "spec-other-seed.json");
    await writeFile(other, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.spec], { generated: 8, survived: 1 })));
    const overlapping = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: half, survivors: [] }, { kind: "spec", report: other, survivors: [] }, given[0]!.mutation[1]!] }]);
    assert.deepEqual(overlapping.mutation.find(run => run.kind === "spec")!.generated, 8, "the same eight sites are eight mutants");
    assert.deepEqual(overlapping.survivors.map(survivor => survivor.mutant.id), [firstSpecMutant], "killed in one run and survived in another is a survivor");
    const reversed = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: other, survivors: [] }, { kind: "spec", report: half, survivors: [] }, given[0]!.mutation[1]!] }]);
    assert.deepEqual(reversed.survivors.map(survivor => survivor.mutant.id), [firstSpecMutant], "whichever run comes last");
    assert.equal(reversed.status, "fail");
});

test("a claimed equivalent waits for review, counts only when every decision on it confirms it with evidence, and never past a fifth of a run", async () => {
    const { cwd, scratch } = await project();
    const result = await judge(cwd, scratch, await reports(cwd, scratch, { specSurvived: 1, survivors: [{ id: firstSpecMutant, disposition: "equivalent", reason: "no input differs" }] }));
    assert.deepEqual({ status: result.status, gaps: result.gaps }, { status: "pending-review", gaps: [] });
    assert.equal(result.pending.length, 1);
    assert.match(result.pending[0]!, /claimed equivalent \(no input differs\), waiting for an independent reviewer to confirm it\.$/);
    const [claim] = result.survivors;
    assert.equal(claim!.status, "claimed");

    const evidence = [{ ...cited, artifact: "check.lean" }];
    const equivalent = { key: claim!.key, decision: "equivalent" as const, input: "", reason: "same", evidence };
    const distinguishable = { key: claim!.key, decision: "distinguishable" as const, input: "f 0: 1 against 0", reason: "", evidence };
    const confirmed = settleSpecQuality(result, [{ decisions: [equivalent] }]);
    assert.equal(confirmed.status, "pass");
    assert.equal(confirmed.mutation[0]!.score, 1, "a confirmed equivalent leaves the score");
    assert.match(confirmed.summary[0]!, /spec mutants: 16 of 17 killed, 1 survived \(1 confirmed equivalent\), score 100%/);

    const unbacked = settleSpecQuality(result, [{ decisions: [{ ...equivalent, evidence: [] }] }]);
    assert.match(unbacked.gaps[0]!, /claimed equivalent, but the reviewer cited no command with its output, so it is a gap the spec must close\.$/);
    const otherText = settleSpecQuality(result, [{ decisions: [{ ...equivalent, key: `${firstSpecMutant}#000000000000` }] }]);
    assert.equal(otherText.status, "pending-review", "a review of the same id on other text confirms nothing");

    for (const reviews of [[{ decisions: [distinguishable] }, { decisions: [equivalent] }], [{ decisions: [equivalent] }, { decisions: [distinguishable] }], [{ decisions: [equivalent, distinguishable] }]]) {
        const told = settleSpecQuality(result, reviews);
        assert.equal(told.status, "fail", "a reviewer's distinguishing input stands whatever review comes after or before it");
        assert.deepEqual(told.gaps, [`Increment: spec mutant ${firstSpecMutant} survived (${qualityFiles.spec}:2 ${claim!.mutant.before.trim()} → ${claim!.mutant.after.trim()}), key ${claim!.key}: claimed equivalent, but the reviewer told them apart: f 0: 1 against 0, so it is a gap the spec must close.`]);
        assert.deepEqual(settleSpecQuality(told, reviews).gaps, told.gaps, "settling again rebuilds the gaps rather than adding to them");
    }
    assert.match(settleSpecQuality(result, [{ decisions: [{ ...equivalent, decision: "unsure" }] }]).gaps[0]!, /the reviewer couldn't settle it/);

    const many = await judge(cwd, scratch, await reports(cwd, scratch, { specSurvived: 4, survivors: (await mutationReport(cwd, "spec", [qualityFiles.spec])).mutants.slice(0, 4).map(mutant => ({ id: mutant.id, disposition: "equivalent" as const, reason: "no input differs" })) }));
    assert.deepEqual(many.problems, ["Increment: 4 of 17 spec mutants are claimed equivalent, more than a fifth: mutate the code the spec is about, not code nothing observes."]);
});

test("a differential disagreement survives settling, whatever its example says", async () => {
    const { cwd, scratch } = await project();
    const result = await judge(cwd, scratch, await reports(cwd, scratch, {
        specSurvived: 1, survivors: [{ id: firstSpecMutant, disposition: "equivalent", reason: "no input differs" }],
        differential: { disagreements: 1, examples: [{ input: `the mutant ${firstSpecMutant} case`, original: "1", model: "2" }] },
    }));
    const settled = settleSpecQuality(result, [{ decisions: [{ key: result.survivors[0]!.key, decision: "equivalent", input: "", reason: "same", evidence: [cited] }] }]);
    assert.equal(settled.status, "fail");
    assert.deepEqual(settled.gaps, [`Increment: the model and the real code disagree on 1 of 1001 inputs, such as the mutant ${firstSpecMutant} case: the code gives 1, the model 2: a model or translation defect.`]);
});

test("a report that doesn't add up, or that no tool wrote, is never read as a pass", async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const forged = join(scratch, "forged.json");
    await writeFile(forged, JSON.stringify({ ...await mutationReport(cwd, "spec", [qualityFiles.spec]), killed: 17, mutants: [] }));
    const bogus = join(scratch, "bogus.json");
    await writeFile(bogus, JSON.stringify({ generated: 10, killed: 10 }));
    const result = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: forged, survivors: [] }, { kind: "model", report: bogus, survivors: [] }] }]);
    assert.ok(result.problems.includes(`Increment: ${forged} doesn't add up: it lists 0 mutants, 0 killed and 0 timed out, against 17 generated, 17 killed and 0 timed out.`), result.problems.join("\n"));
    assert.ok(result.problems.includes(`Increment: ${bogus} isn't a report pdd-kit's mutate or differential tool wrote.`));
    assert.equal(result.pass, false);
});

test("a run is the kind its report says, a spec run must mutate the plan's spec files, and a model run must not", async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const swapped = given[0]!.mutation.map(run => ({ ...run, kind: run.kind === "spec" ? "model" as const : "spec" as const }));
    const cited = await judge(cwd, scratch, [{ ...given[0]!, mutation: swapped }]);
    assert.ok(cited.problems.includes(`Increment: ${join(scratch, "spec.json")} is a spec run, cited as model.`), cited.problems.join("\n"));
    const spec = join(scratch, "spec-of-model.json");
    const model = join(scratch, "model-of-spec.json");
    await writeFile(spec, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.model])));
    await writeFile(model, JSON.stringify(await mutationReport(cwd, "model", [qualityFiles.spec])));
    const result = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: spec, survivors: [] }, { kind: "model", report: model, survivors: [] }] }]);
    assert.ok(result.problems.includes(`Increment: the spec mutation run mutated ${qualityFiles.model}, which isn't a spec file of the plan.`));
    assert.ok(result.problems.includes(`Increment: the model mutation run mutated the spec file ${qualityFiles.spec}; a model run mutates the model.`));
});

test("after a proof an in-place unit needs only code mutants, a trusted boundary nothing, and a unit no resolution names or no unit at all never passes", async () => {
    const { cwd, scratch } = await project();
    const code = join(scratch, "code.json");
    await writeFile(code, JSON.stringify(await mutationReport(cwd, "code", [qualityFiles.model], { survived: 1 })));
    const result = await judgeSpecQuality({ phase: "prove", cwd, units: [{ name: "Increment", relation: "in-place", tests: 0 }, { name: "Raw", relation: null, tests: 0 }], reports: [{ unit: "Increment", mutation: [{ report: code }], differential: [] }], specFiles: [qualityFiles.spec] });
    assert.deepEqual(result.problems, []);
    const unnamed = await judgeSpecQuality({ phase: "prove", cwd, units: [{ name: "Increment", relation: "in-place", tests: 0 }], reports: [{ unit: "Increment", mutation: [{ report: code }], differential: [] }], specFiles: [] });
    assert.deepEqual(unnamed.problems, [`Increment: the code mutation run ${code} is judged with no spec file named, so the gate can't tell when the spec its check reads changes; name the spec files (--spec).`], "a code run judged with no spec files named never passes");
    assert.match(result.gaps[0]!, /code mutant .* survived .*: nothing the run checked noticed it, so the spec doesn't pin that behavior\.$/);
    assert.deepEqual(result.summary, ["Increment: code mutants: 20 of 21 killed, 1 survived, score 95%"]);

    const proof = "proofs/Increment.lean";
    await mkdir(join(cwd, proof, ".."), { recursive: true });
    await writeFile(join(cwd, proof), "theorem increment_spec : IncrementSpec increment := by sorry\n");
    const proved = join(scratch, "code-proved.json");
    await writeFile(proved, JSON.stringify(await mutationReport(cwd, "code", [qualityFiles.model], { inputs: [qualityFiles.spec, proof] })));
    const proving = { phase: "prove" as const, cwd, units: [{ name: "Increment", relation: "in-place" as const, tests: 0 }], reports: [{ unit: "Increment", mutation: [{ report: proved }], differential: [] }], specFiles: [qualityFiles.spec], proofFiles: [proof] };
    assert.equal((await judgeSpecQuality(proving)).status, "pass");
    await writeFile(join(cwd, proof), "theorem increment_spec : IncrementSpec increment := by simp [increment]\n");
    assert.deepEqual((await judgeSpecQuality(proving)).problems, [`Increment: the code mutation report ${proved} is stale: ${proof} changed since the run.`], "editing the proof after a code mutation run makes its report stale");
    await writeFile(proved, JSON.stringify(await mutationReport(cwd, "code", [qualityFiles.model], { inputs: [qualityFiles.spec] })));
    assert.deepEqual((await judgeSpecQuality(proving)).problems, [`Increment: the code mutation run ${proved} doesn't name ${proof} with --input, though its check reads it.`]);

    const lost = await judgeSpecQuality({ phase: "prove", cwd, units: [{ name: "Lost", relation: undefined, tests: 0 }], reports: [], specFiles: [] });
    assert.deepEqual({ status: lost.status, problems: lost.problems }, { status: "fail", problems: ["Lost: no backend resolution names this unit, so the gate can't tell which runs it needs."] });
    const nothing = await judgeSpecQuality({ phase: "plan", cwd, units: [], reports: [], specFiles: [] });
    assert.deepEqual({ status: nothing.status, problems: nothing.problems }, { status: "fail", problems: ["No unit to judge: the gate passes only units whose runs it read."] });
});

test("editing what a mutation run's check reads (the SPOTs, the harness or the real code) makes its report stale, and a run that names no input, or misses one, is a problem", async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    await writeFile(join(cwd, qualityFiles.spots), qualityTexts.spots.replace("f 2 = 3", "True"));
    const spots = await judge(cwd, scratch, given);
    assert.ok(spots.problems.includes(`Increment: the spec mutation report ${join(scratch, "spec.json")} is stale: ${qualityFiles.spots} changed since the run.`), spots.problems.join("\n"));
    await writeQualityFiles(cwd);
    await writeFile(join(cwd, qualityFiles.manifest), qualityTexts.manifest.replace("gen.js", "gen2.js"));
    const manifest = await judge(cwd, scratch, given);
    assert.ok(manifest.problems.includes(`Increment: the model mutation report ${join(scratch, "model.json")} is stale: ${qualityFiles.manifest} changed since the run.`), manifest.problems.join("\n"));
    assert.ok(manifest.problems.includes(`Increment: the differential report ${join(scratch, "differential.json")} is stale: ${qualityFiles.manifest} changed since the run.`), manifest.problems.join("\n"));
    await writeQualityFiles(cwd);

    const spec = join(scratch, "spec-blind.json");
    const model = join(scratch, "model-blind.json");
    await writeFile(spec, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.spec], { inputs: [] })));
    await writeFile(model, JSON.stringify(await mutationReport(cwd, "model", [qualityFiles.model], { inputs: [qualityFiles.model] })));
    const blind = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: spec, survivors: [] }, { kind: "model", report: model, survivors: [] }] }], { spotFiles: [qualityFiles.spots] });
    assert.deepEqual(blind.problems, [
        `Increment: the spec mutation run ${spec} names no --input, so the gate can't tell when what its check reads changes.`,
        `Increment: the model mutation run ${model} doesn't name ${qualityFiles.manifest} with --input, though its check, the differential harness, reads it.`,
    ]);
    await writeFile(spec, JSON.stringify(await mutationReport(cwd, "spec", [qualityFiles.spec], { inputs: [qualityFiles.manifest] })));
    const noSpots = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: spec, survivors: [] }, given[0]!.mutation[1]!] }], { spotFiles: [qualityFiles.spots] });
    assert.deepEqual(noSpots.problems, [`Increment: the spec mutation run ${spec} doesn't name ${qualityFiles.spots} with --input, though its check reads it.`]);
});

test("the bars hold at their edges: one disagreement, 999 cases, one mutant short, 79% coverage, and no edge case for a unit T gives no input are each held back", async () => {
    const { cwd, scratch } = await project();
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { differential: { disagreements: 1, examples: [] } }))).gaps, ["Increment: the model and the real code disagree on 1 of 1001 inputs: a model or translation defect."]);
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { differential: { cases: 999 } }))).problems, ["Increment: the differential run compared 999 generated inputs, fewer than 1000."]);
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { modelGenerated: 19 }))).problems, ["Increment: 19 distinct model mutants ran, fewer than the 20 required (20, or every site when the files have fewer)."]);
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { modelGenerated: 20 }))).problems, [], "20 of 21 sites is enough");
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { differential: { coverage: 79 } }))).problems, ["Increment: the differential inputs cover 79% of the real code's lines, under 80%."]);
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { differential: { coverage: 80 } }))).problems, []);
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { differential: { edge_cases: 0 } }), { units: [{ name: "Increment", relation: "model", tests: 0 }] })).problems, ["Increment: the differential run fed 0 edge cases, fewer than the 1 it needs: every input T gives for the unit, and the divergence probes."]);
    assert.deepEqual((await judge(cwd, scratch, await reports(cwd, scratch, { differential: { errors: ["run_model printed 6 outputs for 1001 inputs"] } }))).problems, ["Increment: the differential run didn't finish cleanly: run_model printed 6 outputs for 1001 inputs."]);
});

test("a run with no site to mutate, a report from another project, and a killed count its mutants don't bear out are problems", async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const empty = "spec/Empty.lean";
    await writeFile(join(cwd, empty), "def Name : Type := Nat\n");
    const none = join(scratch, "none.json");
    await writeFile(none, JSON.stringify(await mutationReport(cwd, "spec", [empty])));
    const nothing = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: none, survivors: [] }, given[0]!.mutation[1]!] }], { specFiles: [empty] });
    assert.deepEqual(nothing.problems, ["Increment: the spec mutation runs' files have no site to mutate; mutate the file that holds the spec."]);

    const spec = given[0]!.mutation[0]!.report;
    const whole = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    await writeFile(spec, JSON.stringify({ ...whole, root: "/elsewhere" }));
    assert.ok((await judge(cwd, scratch, given)).problems.includes(`Increment: the spec mutation report ${spec} is stale: its project is /elsewhere, not ${cwd}.`));
    await writeFile(spec, JSON.stringify({ ...whole, killed: whole.killed - 1 }));
    assert.ok((await judge(cwd, scratch, given)).problems.includes(`Increment: ${spec} doesn't add up: it lists 17 mutants, 17 killed and 0 timed out, against 17 generated, 16 killed and 0 timed out.`));
    const { schema: _mark, ...unmarked } = whole;
    await writeFile(spec, JSON.stringify(unmarked));
    assert.ok((await judge(cwd, scratch, given)).problems.includes(`Increment: ${spec} isn't a report pdd-kit's mutate or differential tool wrote.`), "a report without the tool's mark is no report, however whole");
});

test("a timed-out mutant counts as killed, a claim with no reason stays open, and a review of a survivor nobody claimed confirms nothing", async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const spec = given[0]!.mutation[0]!.report;
    const whole = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    await writeFile(spec, JSON.stringify({ ...whole, timed_out: 1, mutants: whole.mutants.map((mutant, index) => index ? mutant : { ...mutant, outcome: "timeout" }) }));
    const timedOut = await judge(cwd, scratch, given);
    assert.deepEqual({ status: timedOut.status, killed: timedOut.mutation[0]!.killed }, { status: "pass", killed: 17 }, "a check that hangs on a mutant noticed it");

    const blank = await judge(cwd, scratch, await reports(cwd, scratch, { specSurvived: 1, survivors: [{ id: firstSpecMutant, disposition: "equivalent", reason: "  " }] }));
    assert.deepEqual({ status: blank.status, survivors: blank.survivors.map(survivor => survivor.status) }, { status: "fail", survivors: ["open"] });
    const open = await judge(cwd, scratch, await reports(cwd, scratch, { specSurvived: 1 }));
    const reviewed = settleSpecQuality(open, [{ decisions: [{ key: open.survivors[0]!.key, decision: "equivalent", input: "", reason: "same", evidence: [cited] }] }]);
    assert.deepEqual({ status: reviewed.status, survivors: reviewed.survivors.map(survivor => survivor.status) }, { status: "fail", survivors: ["open"] });
});

test("a differential report whose manifest leaves out a unit's source file is a problem, and one that hashes it goes stale when the code changes", async () => {
    const { cwd, scratch } = await project();
    await writeFile(join(cwd, "app.py"), "def increment(x):\n    return 0 if x < 0 else x + 1\n");
    const units = [{ name: "Increment", relation: "model" as const, tests: 1, files: ["app.py"] }];
    const blind = await judge(cwd, scratch, await reports(cwd, scratch), { units });
    assert.deepEqual(blind.problems, [`Increment: the differential report ${join(scratch, "differential.json")} doesn't hash app.py, the unit's real code, so an edit to it would go unseen; name it in the manifest's files.`]);
    const full = await differentialReport(cwd);
    const seeing = await reports(cwd, scratch);
    await writeFile(seeing[0]!.differential[0]!.report, JSON.stringify({ ...full, files: [...full.files, { path: "app.py", sha256: createHash("sha256").update(await readFile(join(cwd, "app.py"))).digest("hex") }] }));
    assert.deepEqual((await judge(cwd, scratch, seeing, { units })).problems, [`Increment: the model mutation run ${join(scratch, "model.json")} doesn't name app.py with --input, though its check, the differential harness, reads it.`], "the model run's check reads the real code too");
    await writeFile(seeing[0]!.mutation[1]!.report, JSON.stringify(await mutationReport(cwd, "model", [qualityFiles.model], { inputs: [qualityFiles.manifest, qualityFiles.model, "app.py"] })));
    assert.equal((await judge(cwd, scratch, seeing, { units })).status, "pass");
    await writeFile(join(cwd, "app.py"), "def increment(x):\n    return x + 1\n");
    assert.deepEqual((await judge(cwd, scratch, seeing, { units })).problems, [
        `Increment: the model mutation report ${join(scratch, "model.json")} is stale: app.py changed since the run.`,
        `Increment: the differential report ${join(scratch, "differential.json")} is stale: app.py changed since the run.`,
    ]);
});

test("a mutation run over a file pdd-kit has no operators for, or one that is gone, is a problem", async () => {
    const { cwd, scratch } = await project();
    const given = await reports(cwd, scratch);
    const notes = "spec/notes.md";
    await writeFile(join(cwd, notes), "x < 0\n");
    const spec = join(scratch, "spec-notes.json");
    const whole = await mutationReport(cwd, "spec", [qualityFiles.spec]);
    await writeFile(spec, JSON.stringify({ ...whole, files: [...whole.files, { path: notes, sha256: createHash("sha256").update(await readFile(join(cwd, notes))).digest("hex") }] }));
    const unsupported = await judge(cwd, scratch, [{ ...given[0]!, mutation: [{ kind: "spec", report: spec, survivors: [] }, given[0]!.mutation[1]!] }], { specFiles: [qualityFiles.spec, notes] });
    assert.deepEqual(unsupported.problems, [`Increment: ${notes} can't be read for its mutation sites, or pdd-kit has no mutation operators for its language.`]);
});

test("after a proof a model run's check is the prove command too, so it must name the spec and the proofs", async () => {
    const { cwd, scratch } = await project();
    const proof = "proofs/Increment.lean";
    await mkdir(join(cwd, proof, ".."), { recursive: true });
    await writeFile(join(cwd, proof), "theorem increment_spec : IncrementSpec increment := by sorry\n");
    const model = join(scratch, "model-proved.json");
    const differential = join(scratch, "differential.json");
    await writeFile(differential, JSON.stringify(await differentialReport(cwd)));
    const runs = [{ unit: "Increment", mutation: [{ report: model }], differential: [{ report: differential }] }];
    const proving = { phase: "prove" as const, cwd, units: [{ name: "Increment", relation: "model" as const, tests: 1 }], reports: runs, specFiles: [qualityFiles.spec], proofFiles: [proof] };
    await writeFile(model, JSON.stringify(await mutationReport(cwd, "model", [qualityFiles.model])));
    assert.deepEqual((await judgeSpecQuality(proving)).problems, [`Increment: the model mutation run ${model} doesn't name ${qualityFiles.spec}, ${proof} with --input, though its check reads them.`]);
    await writeFile(model, JSON.stringify(await mutationReport(cwd, "model", [qualityFiles.model], { inputs: [qualityFiles.manifest, qualityFiles.model, qualityFiles.spec, proof] })));
    assert.equal((await judgeSpecQuality(proving)).status, "pass");
    assert.deepEqual((await judgeSpecQuality({ ...proving, specFiles: [] })).problems, [`Increment: the model mutation run ${model} is judged with no spec file named, so the gate can't tell when the spec its check reads changes; name the spec files (--spec).`]);
});
