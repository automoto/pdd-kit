import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { shellLine } from "../src/backends/knowledge.ts";
import { specQualityTools } from "../src/backends/spec-quality-tools.ts";
import { tla } from "../src/backends/tla/index.ts";
import { tlcConfig } from "../src/backends/tla/config.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { UsageError } from "../src/backends/tool-help.ts";
import type { DifferentialReport, MutationReport } from "../src/workflows/lib/spec-quality.ts";
import { differentialReport, mutationReport, qualityFiles, qualityTexts, writeQualityFiles } from "./support/spec-quality.ts";
import { realTlaTools } from "./support/tla-tools.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

const signal = new AbortController().signal;
const { mutate, differential } = specQualityTools("model", []);

/** Runs `pdd-kit tool <backend> spec-quality` as the command line does: what it printed, and its exit code. */
async function gate(backend: string, args: readonly string[]) {
    let printed = "";
    const code = await runTool(backend, "spec-quality", args, { out: text => { printed += text; }, err: text => { printed += text; } }, signal);
    return { code, printed };
}
const node = JSON.stringify(process.execPath);
const posix = { skip: process.platform === "win32" ? "the checks are POSIX shell commands" : false };

/** A project whose increment has a test that pins only increment(2), so most mutants of it survive. */
async function project() {
    const root = temporary("mutate-project-");
    await writeFile(join(root, "inc.js"), "export function increment(x) {\n  if (x < 0) return 0; // clamp below zero\n  return x + 1;\n}\n");
    await writeFile(join(root, "check.mjs"), "import { increment } from './inc.js';\nif (increment(2) !== 3) process.exit(1);\n");
    const scratch = temporary("mutate-scratch-");
    return { root, scratch };
}

test("mutate runs the check on each mutant in a copy of the project, lists every survivor, writes the report and never touches the project", posix, async () => {
    const { root, scratch } = await project();
    const before = await readFile(join(root, "inc.js"), "utf8");
    const out = join(scratch, "report.json");
    const printed = await mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "work"), "--out", out, "--root", root, "--seed", "s1", "inc.js"], signal);
    assert.equal(await readFile(join(root, "inc.js"), "utf8"), before, "the project's file is never mutated");
    const report = JSON.parse(await readFile(out, "utf8")) as MutationReport;
    assert.equal(report.schema, "pdd-kit/mutation-report/v2");
    assert.equal(report.kind, "code");
    assert.equal(report.generated, report.available);
    assert.ok(report.generated >= 6, `${report.generated} mutants`);
    const survived = report.mutants.filter(mutant => mutant.outcome === "survived").map(mutant => mutant.after.trim());
    assert.ok(survived.includes("if (x <= 0) return 0; // clamp below zero"), "a test that pins only increment(2) leaves the clamp's edge free");
    assert.ok(!survived.includes("return x - 1;"), "the one behavior the test pins kills its mutant");
    assert.equal(report.killed + survived.length, report.generated);
    assert.equal(report.unviable, 0);
    assert.match(printed, /^MUTATION code: \d+ mutants of \d+ sites, \d+ killed, \d+ survived; score \d+% before any equivalent is confirmed\./);
    assert.match(printed, /\+ if \(x <= 0\) return 0; \/\/ clamp below zero/);
    assert.match(printed, new RegExp(`Report: ${out.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
});

test("mutate --shard k/n runs part k of n of a run's mutants, and the gate reads the n parts' reports as that one run", posix, async () => {
    const { root, scratch } = await project();
    const run = async (name: string, ...more: string[]) => {
        const out = join(scratch, `${name}.json`);
        await mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, name), "--out", out, "--root", root, "--seed", "s1", ...more, "inc.js"], signal);
        return { out, report: JSON.parse(await readFile(out, "utf8")) as MutationReport };
    };
    const whole = await run("whole");
    const parts = [await run("part-1", "--shard", "1/3"), await run("part-2", "--shard", "2/3"), await run("part-3", "--shard", "3/3")];
    const outcomes = (reports: MutationReport[]) => reports.flatMap(report => report.mutants.map(mutant => `${mutant.id} ${mutant.outcome}`)).sort();
    assert.deepEqual(outcomes(parts.map(part => part.report)), outcomes([whole.report]), "the parts run every mutant of the whole run once, with its outcome");
    for (const [index, { report }] of parts.entries()) {
        assert.deepEqual(report.shard, { index: index + 1, of: 3 });
        assert.equal(report.planned, report.generated, "each part runs all of its own mutants");
        assert.equal(report.partial, false);
    }
    assert.equal(whole.report.shard, undefined);
    const judged = async (reports: string[]) => await gate("verus", ["--phase", "prove", "--unit", "Increment", "--spec", "inc.js", ...reports.flatMap(report => ["--report", report]), "--root", root]);
    const wholeVerdict = await judged([whole.out]);
    assert.match(wholeVerdict.printed, /^SPEC QUALITY FAIL: .*\n  Increment: code mutants: 3 of 6 killed, 3 survived/, wholeVerdict.printed);
    assert.deepEqual(await judged(parts.map(part => part.out)), wholeVerdict, "the gate gives the parts the whole run's verdict, every line of it");
    const many = [];
    for (let index = 1; index <= 8; index++) many.push(await run(`part-${index}-of-8`, "--shard", `${index}/8`));
    assert.deepEqual(many.map(part => part.report.planned), [1, 1, 1, 1, 1, 1, 0, 0], "a run split more ways than it has mutants leaves the last parts empty");
    assert.deepEqual(await judged(many.map(part => part.out)), wholeVerdict, "and the gate still reads the parts as the whole run");
    const dropped = await judged([parts[0]!.out, parts[1]!.out]);
    assert.equal(dropped.code, 1, dropped.printed);
    assert.match(dropped.printed, /split 3 ways \(mutate --shard k\/3\), but part 3 is missing: give every part, from 1 to 3, once/, "a dropped part could hold the only survivors");
    await writeFile(join(scratch, "part-2-again.json"), await readFile(parts[1]!.out, "utf8"));
    const twice = await judged([parts[0]!.out, parts[1]!.out, join(scratch, "part-2-again.json"), parts[2]!.out]);
    assert.equal(twice.code, 1, twice.printed);
    assert.match(twice.printed, /part 2 is given twice/);
    const smaller = await run("part-1-max-2", "--shard", "1/3", "--max", "2");
    const uneven = await judged([smaller.out, parts[1]!.out, parts[2]!.out]);
    assert.equal(uneven.code, 1, uneven.printed);
    assert.match(uneven.printed, /split runs of different sizes: .*part-1-max-2\.json chose 1 mutant, .*not the even share of 5; run every part with the same --max/);
    const otherSeed = JSON.parse(await readFile(parts[2]!.out, "utf8")) as MutationReport;
    otherSeed.seed = "s2";
    await writeFile(join(scratch, "part-3-s2.json"), `${JSON.stringify(otherSeed)}\n`);
    const mixed = await judged([parts[0]!.out, parts[1]!.out, join(scratch, "part-3-s2.json")]);
    assert.equal(mixed.code, 1, mixed.printed);
    assert.match(mixed.printed, /part 3 is missing/, "a part of another run doesn't complete this one");
    for (const bad of ["0/3", "4/3", "3", "a/b", "1/0"]) {
        await assert.rejects(mutate.run(["--kind", "code", "--check", "true", "--work", join(scratch, "bad"), "--out", join(scratch, "bad.json"), "--root", root, "--shard", bad, "inc.js"], signal), (error: unknown) => error instanceof UsageError && /--shard is k\/n/.test(error.message), bad);
    }
    for (const cut of [["--sample", "2"], ["--budget", "60"]]) {
        await assert.rejects(mutate.run(["--kind", "code", "--check", "true", "--work", join(scratch, "bad"), "--out", join(scratch, "bad.json"), "--root", root, "--shard", "1/2", ...cut, "inc.js"], signal), /--shard runs a full part of a run/, cut[0]);
    }
    const huge = JSON.parse(await readFile(parts[0]!.out, "utf8")) as MutationReport;
    huge.shard = { index: 1, of: Number.MAX_SAFE_INTEGER };
    await writeFile(join(scratch, "part-1-of-huge.json"), `${JSON.stringify(huge)}\n`);
    const claimed = await judged([join(scratch, "part-1-of-huge.json")]);
    assert.equal(claimed.code, 1, claimed.printed);
    assert.match(claimed.printed, /parts 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 and 9007199254740980 more are missing/, "a part count a report claims costs no more than the parts it names");
    const beyond = JSON.parse(await readFile(parts[0]!.out, "utf8")) as MutationReport;
    beyond.shard = { index: 4, of: 3 };
    await writeFile(join(scratch, "part-4-of-3.json"), `${JSON.stringify(beyond)}\n`);
    const outside = await judged([parts[0]!.out, parts[1]!.out, parts[2]!.out, join(scratch, "part-4-of-3.json")]);
    assert.equal(outside.code, 1, outside.printed);
    assert.match(outside.printed, /part 4 isn't between 1 and 3/);
});

test("the gate passes a split run whose check kills every mutant, as it passes the same run whole", posix, async () => {
    const { root, scratch } = await project();
    await writeFile(join(root, "check.mjs"), "import { increment } from './inc.js';\nfor (const [x, y] of [[-2, 0], [-1, 0], [0, 1], [1, 2], [2, 3]]) if (increment(x) !== y) process.exit(1);\n");
    const run = async (name: string, ...more: string[]) => {
        const out = join(scratch, `${name}.json`);
        await mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, name), "--out", out, "--root", root, "--seed", "s1", ...more, "inc.js"], signal);
        return out;
    };
    const judged = async (reports: string[]) => await gate("verus", ["--phase", "prove", "--unit", "Increment", "--spec", "inc.js", ...reports.flatMap(report => ["--report", report]), "--root", root]);
    const whole = await judged([await run("whole")]);
    assert.equal(whole.code, 0, whole.printed);
    assert.match(whole.printed, /^SPEC QUALITY PASS: Increment/);
    const split = await judged([await run("part-1", "--shard", "1/2"), await run("part-2", "--shard", "2/2")]);
    assert.deepEqual(split, whole);
});

test("a mutant whose check exits 125, as one does when its tool can't read the mutated files, is unviable: neither killed nor survived, and in no score", posix, async () => {
    const { root, scratch } = await project();
    // The check can't read a file whose return was mutated, as a translator refuses a file it can't parse; it judges the rest.
    await writeFile(join(root, "check.mjs"), "import { readFileSync } from 'node:fs';\nif (!readFileSync('inc.js', 'utf8').includes('return x + 1;')) process.exit(125);\nconst { increment } = await import('./inc.js');\nif (increment(2) !== 3) process.exit(1);\n");
    const out = join(scratch, "report.json");
    const printed = await mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "work"), "--out", out, "--root", root, "--seed", "s1", "inc.js"], signal);
    const report = JSON.parse(await readFile(out, "utf8")) as MutationReport;
    const outcome = (after: string) => report.mutants.find(mutant => mutant.after.trim() === after)?.outcome;
    assert.equal(outcome("return x - 1;"), "unviable", "the check never judged the mutant it couldn't read");
    assert.equal(outcome("return x + 2;"), "unviable");
    assert.equal(outcome("if (x <= 0) return 0; // clamp below zero"), "survived");
    const unviable = report.mutants.filter(mutant => mutant.outcome === "unviable").length;
    const survived = report.mutants.filter(mutant => mutant.outcome === "survived").length;
    assert.deepEqual([report.unviable, report.killed + survived + unviable], [unviable, report.generated]);
    assert.equal(report.killed, report.mutants.filter(mutant => mutant.outcome === "killed").length, "no unviable mutant counts as killed");
    assert.match(printed, new RegExp(`^MUTATION code: ${report.generated} mutants of \\d+ sites, ${report.killed} killed, ${survived} survived, ${unviable} unviable; score ${Math.round(report.killed / (report.generated - unviable) * 100)}% before`));
    assert.match(printed, /\nUnviable: the check exited 125, as when the backend's tool refuses to read the mutated files, so no contract judged them;[^\n]*\n {2}inc\.js:\S+ {2}inc\.js:3\n {4}- return x \+ 1;/);
    // An iteration run caches an unviable outcome as it caches a killed one, and never reruns it alone. This check fails
    // on every change it can read, so no survivor stops the run, and the second run reuses every outcome.
    const original = await readFile(join(root, "inc.js"), "utf8");
    await writeFile(join(root, "strict.mjs"), `import { readFileSync } from 'node:fs';\nconst text = readFileSync('inc.js', 'utf8');\nif (!text.includes('return x + 1;')) process.exit(125);\nif (text !== ${JSON.stringify(original)}) process.exit(1);\n`);
    const iterate = async () => {
        const said = await mutate.run(["--kind", "code", "--check", `${node} strict.mjs`, "--work", join(scratch, "cached"), "--out", join(scratch, "cached.json"), "--root", root, "--seed", "s1", "--sample", "100", "--jobs", "2", "inc.js"], signal);
        return { said, run: JSON.parse(await readFile(join(scratch, "cached.json"), "utf8")) as MutationReport };
    };
    const first = await iterate();
    assert.ok(first.run.unviable >= 2 && first.run.killed > 0, first.said);
    assert.doesNotMatch(first.said, /ran again alone/, "an unviable outcome is settled, like a killed one");
    const again = await iterate();
    assert.deepEqual(again.run.mutants.map(mutant => [mutant.id, mutant.outcome]), first.run.mutants.map(mutant => [mutant.id, mutant.outcome]));
    assert.match(again.said, new RegExp(` ${first.run.generated} of ${first.run.generated} outcomes reused from --work's cache\\.`));
    // An earlier pdd-kit kept each outcome without a schema, and read exit 125 as killed: none of its outcomes is reused.
    const cache = join(scratch, "cached", "cache");
    for (const name of await readdir(cache)) await writeFile(join(cache, name), `${JSON.stringify({ outcome: "killed" })}\n`);
    const fresh = await iterate();
    assert.deepEqual(fresh.run.mutants.map(mutant => [mutant.id, mutant.outcome]), first.run.mutants.map(mutant => [mutant.id, mutant.outcome]));
    assert.match(fresh.said, / 0 of \d+ outcomes reused from --work's cache\./);
    // A check that exits 125 on the unmutated files judges nothing, so the run stops as for any other failure.
    await assert.rejects(
        mutate.run(["--kind", "code", "--check", "exit 125", "--work", join(scratch, "unread"), "--out", join(scratch, "unread.json"), "--root", root, "inc.js"], signal),
        (error: Error) => /^the check fails on the unmutated files \(exit 125\), so no mutant can be judged\./.test(error.message),
    );
});

test("mutate refuses to judge mutants when the check already fails unmutated, and says what it needs", posix, async () => {
    const { root, scratch } = await project();
    const out = join(scratch, "report.json");
    await assert.rejects(
        mutate.run(["--kind", "code", "--check", "exit 3", "--work", join(scratch, "work"), "--out", out, "--root", root, "inc.js"], signal),
        (error: Error) => !(error instanceof UsageError) && /^the check fails on the unmutated files \(exit 3\), so no mutant can be judged\. Fix the check first\./.test(error.message),
    );
    await assert.rejects(readFile(out), "no report, so the gate finds the run missing");
    await assert.rejects(mutate.run(["--check", "true", "inc.js"], signal), (error: Error) => error instanceof UsageError && /^--kind spec, model or code is required/.test(error.message));
    await assert.rejects(mutate.run(["--kind", "spec", "--check", "true", "--work", scratch, "--out", out, "--root", root, "notes.md"], signal), (error: Error) => error instanceof UsageError && /no mutation operators for notes\.md/.test(error.message));
});

/** A harness whose model is the real code unless `wrong` names an input it gets wrong. */
async function harness(root: string, wrong?: number) {
    const dir = join(root, "crosscheck", "Increment");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "generate.mjs"), "let s = Number.parseInt(process.env.PDD_SEED, 16) || 1; const n = Number(process.env.PDD_CASES); for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) % 2147483648; console.log(JSON.stringify(s % 2001 - 1000)); }\n");
    const reader = "const lines = require('node:fs').readFileSync(0, 'utf8').split('\\n').filter(Boolean).map(line => JSON.parse(line));";
    await writeFile(join(dir, "original.cjs"), `${reader}\nfor (const x of lines) console.log(JSON.stringify(x < 0 ? 0 : x + 1));\n`);
    await writeFile(join(dir, "model.cjs"), `${reader}\nfor (const x of lines) console.log(JSON.stringify(x < 0 ? 0 : x + 1 + (x === ${wrong ?? "null"} ? 1 : 0)));\n`);
    await writeFile(join(dir, "coverage.cjs"), "require('node:fs').readFileSync(0); console.log('87.5');\n");
    await writeFile(join(dir, "edges.jsonl"), "-1\n0\n2\n");
    await writeFile(join(dir, "manifest.json"), JSON.stringify({
        generate: [process.execPath, "generate.mjs"], run_original: [process.execPath, "original.cjs"], run_model: [process.execPath, "model.cjs"], edge_cases: "edges.jsonl", coverage: [process.execPath, "coverage.cjs"],
        files: ["inc.js", "crosscheck/Increment/original.cjs", "crosscheck/Increment/model.cjs", "crosscheck/Increment/generate.mjs"],
    }));
    return dir;
}

test("differential feeds the edge cases and the seeded inputs to the code and the model, compares every output itself and writes the report", async () => {
    const { root, scratch } = await project();
    await harness(root);
    const out = join(scratch, "differential.json");
    const printed = await differential.run(["crosscheck/Increment", "--out", out, "--root", root, "--seed", "2a", "--cases", "1000"], signal);
    const report = JSON.parse(await readFile(out, "utf8")) as DifferentialReport;
    assert.deepEqual({ mode: report.mode, seed: report.seed, cases: report.cases, edges: report.edge_cases, disagreements: report.disagreements, coverage: report.coverage, errors: report.errors }, { mode: "pairwise", seed: "2a", cases: 1000, edges: 3, disagreements: 0, coverage: 87.5, errors: [] });
    assert.equal(report.manifest.path, "crosscheck/Increment/manifest.json");
    assert.deepEqual(report.files.map(file => file.path), ["inc.js", "crosscheck/Increment/original.cjs", "crosscheck/Increment/model.cjs", "crosscheck/Increment/generate.mjs", "crosscheck/Increment/edges.jsonl"], "the files the manifest names, and its edge cases, are hashed");
    assert.match(printed, /^DIFFERENTIAL pairwise: 1000 generated inputs and 3 edge cases, seed 2a: 0 disagreements; 87\.5% line coverage of the real code\./);

    await harness(root, 2);
    const wrong = join(scratch, "wrong.json");
    const told = await differential.run(["crosscheck/Increment", "--out", wrong, "--root", root, "--seed", "2a", "--cases", "50"], signal);
    const found = JSON.parse(await readFile(wrong, "utf8")) as DifferentialReport;
    assert.ok(found.disagreements >= 1);
    assert.deepEqual(found.examples[0], { input: "2", original: "3", model: "4" }, "an edge case finds what the generator may miss");
    assert.match(told, /input 2\n {4}code {2}3\n {4}model 4/);
});

test("differential reads a replay harness's own count, and refuses a manifest that follows neither protocol", async () => {
    const { root, scratch } = await project();
    const dir = join(root, "crosscheck", "Lock");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "replay.cjs"), "console.log('replayed'); console.log(JSON.stringify({ cases: Number(process.env.PDD_CASES), edge_cases: 4, disagreements: 0, replayed: Number(process.env.PDD_CASES) + 4 }));\n");
    await writeFile(join(dir, "manifest.json"), JSON.stringify({ replay: [process.execPath, "replay.cjs"] }));
    const out = join(scratch, "replay.json");
    await differential.run(["crosscheck/Lock", "--out", out, "--root", root, "--seed", "7"], signal);
    const report = JSON.parse(await readFile(out, "utf8")) as DifferentialReport;
    assert.deepEqual({ mode: report.mode, cases: report.cases, edges: report.edge_cases, disagreements: report.disagreements, coverage: report.coverage }, { mode: "replay", cases: 100, edges: 4, disagreements: 0, coverage: null });
    assert.deepEqual(report.errors, [], "a summary that says TLC judged every trace is credited");

    await writeFile(join(dir, "manifest.json"), JSON.stringify({ run_model: ["lake", "exe", "crosscheck"] }));
    await assert.rejects(differential.run(["crosscheck/Lock", "--out", out, "--root", root], signal), /follows neither differential protocol: name `generate`, `run_original` and `run_model`/);
});

test("the gate reads what mutate wrote: a check that pins one input fails it with every survivor listed, and one that pins the boundary passes", { skip: posix.skip || needsNativeAddon }, async () => {
    const { root, scratch } = await project();
    const work = (name: string) => ["--work", join(scratch, name), "--out", join(scratch, `${name}.json`), "--root", root];
    await mutate.run(["--kind", "code", "--check", `${node} check.mjs`, ...work("weak"), "inc.js"], signal);
    const weak = await gate("verus", ["--phase", "prove", "--unit", "Increment", "--spec", "inc.js", "--report", join(scratch, "weak.json"), "--root", root, "--out", join(scratch, "weak-gate.json")]);
    assert.equal(weak.code, 1, weak.printed);
    assert.match(weak.printed, /^SPEC QUALITY FAIL: Increment, after the proof, in-place\.\n {2}Increment: code mutants: \d+ of \d+ killed, \d+ survived, score \d+%\n/);
    assert.match(weak.printed, /- Increment: code mutant inc\.js:relational@2:9 survived \(inc\.js:2 if \(x < 0\) return 0; \/\/ clamp below zero → if \(x <= 0\) return 0; \/\/ clamp below zero\), key inc\.js:relational@2:9#[0-9a-f]{12}: nothing the run checked noticed it, so the spec doesn't pin that behavior\./);
    const written = JSON.parse(await readFile(join(scratch, "weak-gate.json"), "utf8"));
    assert.deepEqual({ schema: written.schema, status: written.status, pass: written.pass, relation: written.relation }, { schema: "pdd-kit/spec-quality-gate/v1", status: "fail", pass: false, relation: "in-place" });
    assert.equal(written.survivors.length, written.mutation[0].survived);

    await writeFile(join(root, "check.mjs"), "import { increment } from './inc.js';\nconst cases = [[-5, 0], [-1, 0], [0, 1], [1, 2], [2, 3], [41, 42]];\nfor (const [x, y] of cases) if (increment(x) !== y) process.exit(1);\n");
    await mutate.run(["--kind", "code", "--check", `${node} check.mjs`, ...work("strong"), "inc.js"], signal);
    const strong = await gate("verus", ["--phase", "prove", "--unit", "Increment", "--spec", "inc.js", "--report", join(scratch, "strong.json"), "--root", root]);
    assert.equal(strong.code, 0, strong.printed);
    assert.match(strong.printed, /^SPEC QUALITY PASS: Increment, after the proof, in-place\.\n {2}Increment: code mutants: (\d+) of \1 killed, score 100%\n$/);

    await writeFile(join(root, "inc.js"), "export function increment(x) { return x + 1; }\n");
    const stale = await gate("verus", ["--phase", "prove", "--unit", "Increment", "--spec", "inc.js", "--report", join(scratch, "strong.json"), "--root", root]);
    assert.equal(stale.code, 1);
    assert.match(stale.printed, /is stale: inc\.js changed since the run\./);
});

test("the gate holds claimed equivalents for review (exit 3), passes once a review confirms them (0), fails when one tells them apart (1), and refuses a call it can't judge (2)", { skip: needsNativeAddon }, async () => {
    const root = temporary("gate-cli-");
    await writeQualityFiles(root);
    const report = join(root, "spec.json");
    const run = await mutationReport(root, "spec", [qualityFiles.spec], { generated: 10, survived: 1 });
    await writeFile(report, JSON.stringify(run));
    const id = run.mutants[0]!.id;
    const base = ["--relation", "in-place", "--unit", "Increment", "--spec", qualityFiles.spec, "--spot", qualityFiles.spots, "--report", report, "--root", root];

    const open = await gate("tla", base);
    assert.equal(open.code, 1, open.printed);
    assert.match(open.printed, /^SPEC QUALITY FAIL: Increment, planning, in-place\./);
    const key = /key (\S+): nothing the run checked noticed it/.exec(open.printed)![1]!;
    assert.match(key, new RegExp(`^${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}#[0-9a-f]{12}$`));

    await writeFile(join(root, "claims.json"), JSON.stringify([{ id, reason: "x + 1 and 1 + x agree on every input" }]));
    const pending = await gate("tla", [...base, "--claims", "claims.json"]);
    assert.equal(pending.code, 3, pending.printed);
    assert.match(pending.printed, /^SPEC QUALITY PENDING REVIEW: .*\nWaiting for an independent reviewer \(give it these keys; each it doesn't confirm is a gap\):\n {2}- Increment: spec mutant .* key \S+: claimed equivalent \(x \+ 1 and 1 \+ x agree on every input\), waiting/s);

    const evidence = [{ check: "mutation", unit: "Increment", claim: "both agree", command: "lake env lean Equiv.lean", exit_code: 0, output: "no errors", artifact: "Equiv.lean" }];
    await writeFile(join(root, "review.json"), JSON.stringify({ decisions: [{ key, decision: "equivalent", input: "", reason: "proved equal", evidence }] }));
    const confirmed = await gate("tla", [...base, "--claims", "claims.json", "--review", "review.json", "--out", join(root, "gate.json")]);
    assert.equal(confirmed.code, 0, confirmed.printed);
    assert.match(confirmed.printed, /spec mutants: 9 of 10 killed, 1 survived \(1 confirmed equivalent\), score 100%/);
    assert.equal(JSON.parse(await readFile(join(root, "gate.json"), "utf8")).survivors[0].status, "confirmed");

    await writeFile(join(root, "review.json"), JSON.stringify({ decisions: [{ key, decision: "distinguishable", input: "f 0: 1 against -1", reason: "", evidence }] }));
    const told = await gate("tla", [...base, "--claims", "claims.json", "--review", "review.json"]);
    assert.equal(told.code, 1);
    assert.match(told.printed, /claimed equivalent, but the reviewer told them apart: f 0: 1 against -1/);

    await writeFile(join(root, "claims.json"), JSON.stringify([{ id, reason: "x + 1 and 1 + x agree on every input" }, { id: "nowhere:constant@1:1", reason: "no input differs" }]));
    await writeFile(join(root, "review.json"), JSON.stringify({ decisions: [{ key, decision: "equivalent", input: "", reason: "proved equal", evidence }] }));
    const stray = await gate("tla", [...base, "--claims", "claims.json", "--review", "review.json"]);
    assert.equal(stray.code, 1, "a claim about a mutant no report lists fails the gate, though every real claim is confirmed");
    assert.match(stray.printed, /--claims names nowhere:constant@1:1, which no report lists as a survivor\./);
    assert.deepEqual((await gate("tla", ["--report", report])).code, 2, "no --unit");
    const unreported = await gate("tla", ["--unit", "Increment"]);
    assert.equal(unreported.code, 2);
    assert.match(unreported.printed, /^Name at least one --report\.\nUsage: pdd-kit tool <backend> spec-quality [^\n]+\nRun pdd-kit tool tla spec-quality --help for its options and an example\.\n$/);
    const shipped = await gate("tla", [...base, "--phase", "ship"]);
    assert.equal(shipped.code, 2);
    assert.match(shipped.printed, /^--phase is plan or prove, not ship\./);
    await writeFile(join(root, "review.json"), JSON.stringify({ decisions: [{ key, decision: "yes" }] }));
    assert.equal((await gate("tla", [...base, "--review", "review.json"])).code, 2, "a review that isn't one is refused, never read as no review");
});

test("the gate holds a differential run that measured no coverage until it says why, and mutate refuses an --input it can't read", { skip: needsNativeAddon }, async () => {
    const root = temporary("gate-cli-");
    await writeQualityFiles(root);
    const write = async (name: string, value: unknown) => {
        await writeFile(join(root, name), JSON.stringify(value));
        return join(root, name);
    };
    const reports = [
        "--report", await write("spec.json", await mutationReport(root, "spec", [qualityFiles.spec])),
        "--report", await write("model.json", await mutationReport(root, "model", [qualityFiles.model])),
        "--report", await write("differential.json", await differentialReport(root, { coverage: null })),
    ];
    const base = ["--unit", "Increment", "--spec", qualityFiles.spec, "--spot", qualityFiles.spots, "--root", root, ...reports];
    const silent = await gate("tla", base);
    assert.equal(silent.code, 1, silent.printed);
    assert.match(silent.printed, /the differential run measured no coverage of the real code and says nothing about why\./);
    const noted = await gate("tla", [...base, "--coverage-note", "The model has no coverage tool, and the real code is a shell script"]);
    assert.equal(noted.code, 0, noted.printed);
    assert.match(noted.printed, /^SPEC QUALITY PASS: Increment, planning, model\./);
    await writeFile(join(root, "app.py"), "def increment(x):\n    return x + 1\n");
    const unseen = await gate("tla", [...base, "--coverage-note", "no coverage tool", "--source", "app.py"]);
    assert.equal(unseen.code, 1, "a differential report that doesn't hash the unit's --source fails the gate");
    assert.match(unseen.printed, /doesn't hash app\.py, the unit's real code, so an edit to it would go unseen/);

    const scratch = temporary("gate-cli-scratch-");
    await assert.rejects(mutate.run(["--kind", "spec", "--check", "true", "--work", scratch, "--out", join(scratch, "r.json"), "--root", root, "--input", "spots/Missing.lean", qualityFiles.spec], signal), (error: Error) => !(error instanceof UsageError) && /^--input .*Missing\.lean can't be read\./.test(error.message), "a mistyped input is refused before it can be hashed as missing");
});

test("mutate hashes each --input into its report, and the gate holds a run whose inputs leave out a --spot or a --proof it names", { skip: posix.skip || needsNativeAddon }, async () => {
    const root = temporary("gate-cli-");
    await writeQualityFiles(root);
    const scratch = temporary("gate-cli-scratch-");
    const out = join(scratch, "spec.json");
    await mutate.run(["--kind", "spec", "--check", "true", "--work", join(scratch, "work"), "--out", out, "--root", root, "--input", qualityFiles.spots, qualityFiles.spec], signal);
    const report = JSON.parse(await readFile(out, "utf8")) as MutationReport;
    assert.deepEqual(report.inputs, [{ path: qualityFiles.spots, sha256: createHash("sha256").update(qualityTexts.spots).digest("hex") }]);

    const proof = "proofs/Increment.lean";
    await mkdir(join(root, proof, ".."), { recursive: true });
    await writeFile(join(root, proof), "theorem increment_spec : IncrementSpec increment := by sorry\n");
    const blind = join(scratch, "blind.json");
    await writeFile(blind, JSON.stringify(await mutationReport(root, "spec", [qualityFiles.spec], { inputs: [qualityFiles.manifest] })));
    const spot = await gate("tla", ["--relation", "in-place", "--unit", "Increment", "--spec", qualityFiles.spec, "--spot", qualityFiles.spots, "--report", blind, "--root", root]);
    assert.equal(spot.code, 1, spot.printed);
    assert.match(spot.printed, new RegExp(`doesn't name ${qualityFiles.spots.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} with --input, though its check reads it`));
    const code = join(scratch, "code.json");
    await writeFile(code, JSON.stringify(await mutationReport(root, "code", [qualityFiles.model], { inputs: [qualityFiles.spec] })));
    const proved = await gate("tla", ["--phase", "prove", "--relation", "in-place", "--unit", "Increment", "--spec", qualityFiles.spec, "--proof", proof, "--report", code, "--root", root]);
    assert.equal(proved.code, 1, proved.printed);
    assert.match(proved.printed, /doesn't name proofs\/Increment\.lean with --input, though its check reads it/);
});

test("differential says so when the manifest names a file it can't read, coverage isn't a percentage, or a replay's counts aren't whole", async () => {
    const { root, scratch } = await project();
    const dir = await harness(root);
    const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8"));
    await writeFile(join(dir, "manifest.json"), JSON.stringify({ ...manifest, files: [...manifest.files, "src/gone.js"] }));
    const out = join(scratch, "gone.json");
    const missing = await differential.run(["crosscheck/Increment", "--out", out, "--root", root, "--seed", "1", "--cases", "10"], signal);
    assert.match(missing, /PROBLEM src\/gone\.js, which the manifest names, can't be read/);
    assert.deepEqual((JSON.parse(await readFile(out, "utf8")) as DifferentialReport).errors, ["src/gone.js, which the manifest names, can't be read"]);

    await writeFile(join(dir, "manifest.json"), JSON.stringify(manifest));
    await writeFile(join(dir, "coverage.cjs"), "require('node:fs').readFileSync(0); console.log('150');\n");
    const over = join(scratch, "over.json");
    assert.match(await differential.run(["crosscheck/Increment", "--out", over, "--root", root, "--seed", "1", "--cases", "10"], signal), /PROBLEM coverage printed no percentage from 0 to 100 last/);
    assert.equal((JSON.parse(await readFile(over, "utf8")) as DifferentialReport).coverage, null);

    const lock = join(root, "crosscheck", "Lock");
    await mkdir(lock, { recursive: true });
    for (const summary of [{ cases: -1, edge_cases: 0, disagreements: 0 }, { cases: 2.5, edge_cases: 0, disagreements: 0 }]) {
        await writeFile(join(lock, "replay.cjs"), `console.log(JSON.stringify(${JSON.stringify(summary)}));\n`);
        await writeFile(join(lock, "manifest.json"), JSON.stringify({ replay: [process.execPath, "replay.cjs"], files: ["inc.js"] }));
        const counted = join(scratch, "replay.json");
        assert.match(await differential.run(["crosscheck/Lock", "--out", counted, "--root", root], signal), /PROBLEM replay's last line names no whole, non-negative cases, edge_cases and disagreements/, JSON.stringify(summary));
        assert.equal((JSON.parse(await readFile(counted, "utf8")) as DifferentialReport).cases, 0);
    }
});

test("real TLC: mutating a TLA+ model's actions makes TLC find the invariant broken, and a mutant the invariant can't see survives", { timeout: 900_000 }, async t => {
    const tools = await realTlaTools(t);
    if (tools === undefined) return;
    const root = temporary("mutate-tla-");
    t.after(() => rm(root, { recursive: true, force: true }));
    const folder = join(root, "verified", "tla", "Counter");
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, "Counter.tla"), "---- MODULE Counter ----\nEXTENDS Naturals\nVARIABLE x\nInit == x = 0\nNext == /\\ x < 3\n        /\\ x' = x + 1\nInv == x <= 3\n====\n");
    await writeFile(join(folder, "Counter.cfg"), tlcConfig({ init: "Init", next: "Next", invariants: ["Inv"], checkDeadlock: false }));
    const unit = { name: "Counter", language: "javascript", source: "src/counter.ts", files: ["src/counter.ts"], subject: "protocol" as const };
    const scratch = temporary("mutate-tla-scratch-");
    const saved = process.env.PDD_KIT_TOOLS_HOME;
    process.env.PDD_KIT_TOOLS_HOME = tools;
    try {
        const printed = await mutate.run(["--kind", "model", "--check", shellLine(tla.commands.check(unit)), "--work", join(scratch, "work"), "--out", join(scratch, "report.json"), "--root", root, "verified/tla/Counter/Counter.tla"], signal);
        const report = JSON.parse(await readFile(join(scratch, "report.json"), "utf8")) as MutationReport;
        const outcome = (after: string) => report.mutants.find(mutant => mutant.after.trim() === after)?.outcome;
        assert.equal(outcome("Next == /\\ x <= 3"), "killed", `x reaches 4 and breaks Inv:\n${printed}`);
        assert.equal(outcome("Init == x = 1"), "survived", "starting at 1 stays within Inv, so only a stronger spec would notice");
        assert.ok(report.mutants.some(mutant => mutant.operator === "drop-conjunct"), "the conjunct drop is among the mutants");
    } finally {
        if (saved === undefined) delete process.env.PDD_KIT_TOOLS_HOME;
        else process.env.PDD_KIT_TOOLS_HOME = saved;
    }
});
