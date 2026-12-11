import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import files from "node:fs/promises";
import { link, mkdir, readdir, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { basename, dirname, join } from "node:path";
import { test } from "node:test";

import { mutantJobs, specQualityTools } from "../src/backends/spec-quality-tools.ts";
import { registry } from "../src/backends/registry.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { UsageError } from "../src/backends/tool-help.ts";
import { isSafeProcessGroupId, isValidPositivePid } from "../src/process-group.ts";
import { mutantLanguage, mutantsOf } from "../src/workflows/lib/mutants.ts";
import type { MutationReport } from "../src/workflows/lib/spec-quality.ts";
import { eventually } from "./support/eventually.ts";
import { temporary } from "./support/hermetic.ts";

/**
 * How `pdd-kit tool <backend> mutate` runs a check on many mutants: side by side on fresh copies of the project, an
 * iteration run (--sample or --budget) that stops at its first survivor and may reuse cached outcomes, and a full run,
 * the only kind the gate reads, that runs every mutant itself. Each check is a node script on a small JavaScript file.
 */

const signal = new AbortController().signal;
const { mutate } = specQualityTools("in-place", []);
const node = JSON.stringify(process.execPath);
const posix = { skip: process.platform === "win32" ? "the checks are POSIX shell commands" : false };
const cli = join(process.cwd(), "bin", "pdd-kit.mjs");

const increment = "export function increment(x) {\n  if (x < 0) return 0; // clamp below zero\n  return x + 1;\n}\n";
/** A check that pins only increment(2), so the clamp's mutants survive. */
const weakCheck = "import { increment } from './inc.js';\nif (increment(2) !== 3) process.exit(1);\n";
/** A check that pins every behavior, so every mutant is killed. */
const strongCheck = "import { increment } from './inc.js';\nconst cases = [[-5, 0], [-1, 0], [0, 1], [1, 2], [2, 3], [41, 42]];\nfor (const [x, y] of cases) if (increment(x) !== y) process.exit(1);\n";

/** A project holding inc.js and `check` as check.mjs, and a scratch directory outside it. */
async function project(check: string) {
    const root = temporary("mutate-runs-project-");
    const scratch = temporary("mutate-runs-scratch-");
    await writeFile(join(root, "inc.js"), increment);
    await writeFile(join(root, "check.mjs"), check);
    return { root, scratch };
}

/** Runs mutate over inc.js with `check.mjs` as the check, in --work `scratch/<name>`, writing `scratch/<name>.json`. */
async function run(root: string, scratch: string, name: string, extra: readonly string[] = [], tool = mutate, check = `${node} check.mjs`) {
    const out = join(scratch, `${name}.json`);
    const printed = await tool.run(["--kind", "code", "--check", check, "--work", join(scratch, name), "--out", out, "--root", root, ...extra, "inc.js"], signal);
    const report = await readFile(out, "utf8").then(text => JSON.parse(text) as MutationReport, () => undefined);
    return { printed, report, outcomes: report?.mutants.map(mutant => `${mutant.id} ${mutant.outcome}`) ?? [] };
}

/** Runs `pdd-kit tool verus spec-quality` after the proof on inc.js: its exit code and what it printed. */
async function gate(root: string, report: string) {
    let printed = "";
    const code = await runTool("verus", "spec-quality", ["--phase", "prove", "--unit", "Increment", "--spec", "inc.js", "--report", report, "--scratch", dirname(report), "--root", root], { out: text => { printed += text; }, err: text => { printed += text; } }, signal);
    return { code, printed };
}

// On macOS the temporary folder is /var/folders/…, a link to /private/var/folders/…, so a project made there is named
// through a link: mutate records its real folder, and a file, --root or report named the other way is the same project.
test("with the temporary folder behind a link, as on macOS, mutate takes a file named through either path to the project, and the gate reads its report", posix, async () => {
    // support/hermetic.ts gives this process a temporary folder behind a link, so a project made there is named through it.
    const { root, scratch } = await project(strongCheck);
    assert.notEqual(await realpath(root), root, "the project is named through a link");
    // --root by the project's real folder, and the file through the link: one project.
    const out = join(scratch, "through.json");
    await mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "through"), "--out", out, "--root", await realpath(root), join(root, "inc.js")], signal);
    const report = JSON.parse(await readFile(out, "utf8")) as MutationReport;
    assert.deepEqual(report.files.map(file => file.path), ["inc.js"]);
    assert.equal(report.root, await realpath(root), "the report names the project's real folder");
    // The gate, its --root through the link, reads that report as its project's.
    const judged = await gate(root, out);
    assert.equal(judged.code, 0, judged.printed);
    // A file beside the project is outside it, named from --root as given.
    const beside = join(root, "..", `${basename(root)}-x.js`);
    await writeFile(beside, increment);
    await assert.rejects(
        mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "beside"), "--out", out, "--root", root, `../${basename(beside)}`], signal),
        (error: Error) => error instanceof UsageError && error.message.startsWith(`../${basename(beside)} is outside the project ${root}`),
    );
    // A --root through a link, beside a folder of the project's name that isn't the project: a file there stays outside,
    // never read as the project's own file of the same name.
    const alias = join(temporary("mutate-runs-alias-"), "alias");
    await mkdir(join(alias, "project"), { recursive: true });
    await symlink(root, join(alias, "link"));
    await writeFile(join(alias, "project", "inc.js"), increment);
    await writeFile(join(alias, "project", "held.txt"), "another project's cases\n");
    await assert.rejects(
        mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "alias"), "--out", out, "--root", join(alias, "link"), "../project/inc.js"], signal),
        (error: Error) => error instanceof UsageError && error.message.startsWith(`../project/inc.js is outside the project ${join(alias, "link")}`),
    );
    await mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "alias"), "--out", out, "--root", join(alias, "link"), "--input", "../project/held.txt", "inc.js"], signal);
    assert.deepEqual((JSON.parse(await readFile(out, "utf8")) as MutationReport).inputs.map(input => input.path), [join(alias, "project", "held.txt")], "an --input outside is named by its own path");
    // An --input whose path is in the project but whose file, every link followed, isn't, is the file the caller named.
    await symlink(join(alias, "project", "held.txt"), join(root, "held-link.txt"));
    await mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "alias"), "--out", out, "--root", root, "--input", "held-link.txt", "inc.js"], signal);
    assert.deepEqual((JSON.parse(await readFile(out, "utf8")) as MutationReport).inputs.map(input => input.path), [join(root, "held-link.txt")], "an --input that leads out is named as the caller named it");
    // A link inside the project back to its folder, reached through the other path to the project, is still a link of
    // the project's own on the file's way.
    await symlink(".", join(root, "self"));
    await assert.rejects(
        mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "self"), "--out", out, "--root", await realpath(root), join(root, "self", "inc.js")], signal),
        /reached through a symbolic link to a folder/,
    );
});

test("an iteration run stops at its first survivor or its budget and says it is partial; the gate refuses it until a full run replaces it", posix, async () => {
    const { root, scratch } = await project(weakCheck);
    const sampled = await run(root, scratch, "sampled", ["--sample", "20"]);
    assert.match(sampled.printed, /^PARTIAL MUTATION code: stopped at its first survivor, after \d+ of the run's \d+ mutants in seed pdd-kit's order: \d+ killed, 1 survived\. The gate never reads a partial run/);
    assert.deepEqual([sampled.report!.partial, sampled.report!.stopped, sampled.outcomes.filter(outcome => outcome.endsWith(" survived")).length], [true, "survivor", 1]);
    assert.ok(sampled.report!.generated < sampled.report!.planned, `${sampled.report!.generated} of ${sampled.report!.planned}`);
    const refused = await gate(root, join(scratch, "sampled.json"));
    assert.equal(refused.code, 1, refused.printed);
    assert.match(refused.printed, /the gate reads only a full mutation run, and the code run \S+ isn't one: it is partial: it stopped at its first survivor, after \d+ of \d+ mutants; run mutate again without --sample or --budget\./);
    assert.doesNotMatch(refused.printed, /code mutants: /, "none of a partial run's mutants count toward the verdict");

    await writeFile(join(root, "check.mjs"), strongCheck);
    const slow = `${node} -e "setTimeout(() => import('./check.mjs'), 400)"`;
    const budgeted = await run(root, scratch, "budgeted", ["--jobs", "1", "--budget", "1"], mutate, slow);
    assert.match(budgeted.printed, /^PARTIAL MUTATION code: stopped when its --budget ran out, after \d+ of the run's \d+ mutants/);
    assert.deepEqual([budgeted.report!.partial, budgeted.report!.stopped], [true, "budget"]);

    const full = await run(root, scratch, "full");
    assert.match(full.printed, /^MUTATION code: /);
    assert.deepEqual([full.report!.partial, full.report!.stopped, full.report!.cached], [false, undefined, 0]);
    const passed = await gate(root, join(scratch, "full.json"));
    assert.equal(passed.code, 0, passed.printed);

    for (const [args, problem] of [
        [["--sample"], "--sample needs a value."],
        [["--budget", "--sample", "3"], "--budget needs a value."],
        [["--max", "0.5"], "--max is a whole number of at least 1, not 0.5."],
        [["--jobs", "0"], "--jobs is a whole number of at least 1, not 0."],
        // A count past the safe integers isn't a whole number Node holds exactly: the proved job rules hold only on those.
        [["--jobs", "1e300"], "--jobs is a whole number of at least 1, not 1e300."],
        [["--timeout", "soon"], "--timeout is a number of seconds above 0 and at most 2147483 (the longest Node's timers keep), not soon."],
        // A limit or budget longer than Node's timers keep would fire after 1 ms: refused before anything runs.
        [["--timeout", "2147484"], "--timeout is a number of seconds above 0 and at most 2147483 (the longest Node's timers keep), not 2147484."],
        [["--budget", "1e9"], "--budget is a number of seconds above 0 and at most 2147483 (the longest Node's timers keep), not 1e9."],
    ] as const) {
        await assert.rejects(
            mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "refused"), "--out", join(scratch, "refused.json"), "--root", root, "inc.js", ...args], signal),
            (error: Error) => error instanceof UsageError && error.message.startsWith(problem),
        );
    }
});

// The unmutated check may reuse a build cache a mutated rebuild can't, so it can be far quicker than any mutant: an explicit
// --timeout is each mutant's limit as given, never cut to ten times that check.
test("each mutant may run as long as --timeout gives, however quick the unmutated check was; without it, ten times that check and at least a minute", posix, async () => {
    const { root, scratch } = await project(strongCheck);
    const longest = await run(root, scratch, "longest", ["--timeout", "2147483"]);
    assert.match(longest.printed, /^Time limit: 2147483 s per mutant \(--timeout\)\.$/m, "the longest a timer keeps is a limit as given, never 1 ms");
    assert.deepEqual(longest.outcomes.filter(outcome => !outcome.endsWith(" killed")), [], longest.printed);
    const given = await run(root, scratch, "given", ["--timeout", "900"]);
    assert.match(given.printed, /^Time limit: 900 s per mutant \(--timeout\)\.$/m, given.printed);
    assert.deepEqual(given.outcomes.filter(outcome => !outcome.endsWith(" killed")), [], "a quick check under a long limit kills every mutant");
    const defaulted = await run(root, scratch, "defaulted");
    assert.match(defaulted.printed, /^Time limit: 60 s per mutant, ten times the unmutated check's \d+\.\d s and at least 60 s; /m, defaulted.printed);
});

// mutate checks the caller's abort before it writes a mutant, whether it is the next mutant or one it runs again alone,
// so a run cancelled as it turns to a mutant writes no mutant there. The abort lands through the file system's own calls,
// at each wait on the way: as the first mutant's tree is removed to be copied afresh, as mutate reads the mode of the
// file it mutates, as it removes the copy, and as it opens the mutant's new file.
test("a run cancelled as mutate turns to a mutant writes no mutant into its tree, and ends with the caller's reason", posix, async () => {
    // What the mutant's file holds when the run stops at each boundary: the copy as it is, until mutate removes it; then
    // nothing, until it opens the new file; then that file, empty. Never the mutant.
    const left = { "refreshing the tree": increment, "reading the file's mode": increment, "removing the copy": undefined, "opening the mutant's file": "" };
    for (const boundary of ["refreshing the tree", "reading the file's mode", "removing the copy", "opening the mutant's file"] as const) {
        const { root, scratch } = await project(strongCheck);
        const controller = new AbortController();
        const reason = new Error(`cancelled as mutate is ${boundary}`);
        const real = { rm: files.rm, lstat: files.lstat, open: files.open };
        let refreshed = 0;
        const mutantFile = join("tree-1", "inc.js");
        // The unmutated check's tree is the first refreshed, the first mutant's the second.
        files.rm = async (path, options) => {
            if (/tree-\d+$/.test(String(path)) && ++refreshed === 2 && boundary === "refreshing the tree") controller.abort(reason);
            const removed = await real.rm(path, options);
            if (boundary === "removing the copy" && refreshed >= 2 && String(path).endsWith(mutantFile)) controller.abort(reason);
            return removed;
        };
        files.open = (async (path: Parameters<typeof files.open>[0], ...rest: unknown[]) => {
            const opened = await (real.open as (...args: unknown[]) => ReturnType<typeof files.open>)(path, ...rest);
            if (boundary === "opening the mutant's file" && refreshed >= 2 && String(path).endsWith(mutantFile)) controller.abort(reason);
            return opened;
        }) as typeof files.open;
        files.lstat = (async (path: Parameters<typeof files.lstat>[0], options?: Parameters<typeof files.lstat>[1]) => {
            const found = await real.lstat(path, options);
            if (boundary === "reading the file's mode" && refreshed >= 2 && String(path).endsWith(join("snapshot", "inc.js"))) controller.abort(reason);
            return found;
        }) as typeof files.lstat;
        syncBuiltinESMExports();
        try {
            await assert.rejects(
                mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "cancelled"), "--out", join(scratch, "cancelled.json"), "--root", root, "--jobs", "1", "inc.js"], controller.signal),
                (error: unknown) => error === reason,
                boundary,
            );
        } finally {
            Object.assign(files, real);
            syncBuiltinESMExports();
        }
        assert.equal(refreshed, 2, `${boundary}: the run stopped at the first mutant's tree`);
        assert.equal(await readFile(join(scratch, "cancelled", "tree-1", "inc.js"), "utf8").catch(() => undefined), left[boundary], `${boundary}: the tree holds no mutant`);
    }
});

// On Windows a folder can't go while a handle a check just let go of stays open for a moment: mutate removes a worker's
// temporary folder and tree again until they go, so a folder still busy as the next check starts never stops the run.
// Here every first try at removing one fails as Windows' does.
test("a worker's temporary folder or tree still busy as the next check starts goes on a later try, and the run goes on", posix, async () => {
    const { root, scratch } = await project(strongCheck);
    const real = { rm: files.rm };
    const tries = new Map<string, number>();
    const busy = new Set<string>();
    files.rm = async (path, options) => {
        const kind = /^(tmp|tree)-\d+$/.exec(basename(String(path)))?.[1];
        const tried = (tries.get(String(path)) ?? 0) + 1;
        tries.set(String(path), tried);
        if (kind !== undefined && tried % 2 === 1) {
            busy.add(kind);
            throw Object.assign(new Error(`EBUSY: resource busy or locked, rmdir '${String(path)}'`), { code: "EBUSY" });
        }
        return real.rm(path, options);
    };
    syncBuiltinESMExports();
    let ran: Awaited<ReturnType<typeof run>>;
    try {
        ran = await run(root, scratch, "busy", ["--jobs", "1"]);
    } finally {
        Object.assign(files, real);
        syncBuiltinESMExports();
    }
    assert.deepEqual([...busy].sort(), ["tmp", "tree"], "both folders were busy at first");
    assert.ok(ran.outcomes.length > 0, ran.printed);
    assert.deepEqual(ran.outcomes.filter(outcome => !outcome.endsWith(" killed")), [], ran.printed);
});

test("the same files and seed give the same mutants in the same order, and a sample is the head of that order", posix, async () => {
    const { root, scratch } = await project(strongCheck);
    const sampled = async (name: string, seed: string, size: string) => (await run(root, scratch, name, ["--seed", seed, "--sample", size])).outcomes;
    const first = await sampled("a", "s1", "3");
    assert.equal(first.length, 3);
    assert.deepEqual(await sampled("b", "s1", "3"), first, "a rerun with the seed tries the same mutants, with nothing cached in its fresh --work");
    const longer = await sampled("c", "s1", "5");
    assert.ok(first.every(mutant => longer.includes(mutant)), "a larger sample of the same seed keeps the smaller one");
    const seeds = await Promise.all(["s2", "s3", "s4"].map((seed, index) => sampled(`seed-${index}`, seed, "3")));
    assert.ok(seeds.some(other => JSON.stringify(other) !== JSON.stringify(first)), "another seed tries other mutants");
});

test("mutate --kind spec mutates only a file's //@ lines and --kind code only the rest, and the gate counts each kind's own sites", posix, async () => {
    const root = temporary("mutate-runs-project-");
    const scratch = temporary("mutate-runs-scratch-");
    const abs = "export function abs(x: number): number {\n  //@ ensures \\result >= 0\n  //@ ensures x < 0 ==> \\result === 0 - x\n  return x < 0 ? 0 - x : x;\n}\n";
    await writeFile(join(root, "abs.ts"), abs);
    await writeFile(join(root, "spots.ts"), "// the SPOTs a spec run's check reads\n");
    const reports = new Map<string, MutationReport>();
    for (const kind of ["spec", "code"]) {
        const out = join(scratch, `${kind}.json`);
        await mutate.run(["--kind", kind, "--check", "true", "--work", join(scratch, kind), "--out", out, "--root", root, "--max", "100", "--input", "spots.ts", "abs.ts"], signal);
        reports.set(kind, JSON.parse(await readFile(out, "utf8")) as MutationReport);
    }
    const lines = (kind: string) => reports.get(kind)!.mutants.map(mutant => mutant.before.trim());
    assert.ok(lines("spec").length > 0 && lines("spec").every(line => line.startsWith("//@")), "a spec run mutates only the //@ lines");
    assert.ok(lines("code").length > 0 && lines("code").every(line => !line.startsWith("//@")), "a code run mutates none of them");
    assert.equal(reports.get("spec")!.available + reports.get("code")!.available, mutantsOf(abs, mutantLanguage("abs.ts")!).length, "the two kinds divide the file's sites");
    let printed = "";
    await runTool("lemmascript", "spec-quality", ["--unit", "Abs", "--spec", "abs.ts", "--spot", "spots.ts", "--report", join(scratch, "spec.json"), "--root", root], { out: text => { printed += text; }, err: text => { printed += text; } }, signal);
    assert.doesNotMatch(printed, /which pdd-kit's mutate doesn't make/, "the gate reads the spec run's sites as the spec's own");
    assert.match(printed, new RegExp(`spec mutants: 0 of ${reports.get("spec")!.generated} killed`));
});

test("in a Rust file, mutate and the gate read a //@ line as a comment: a spec run mutates the code, never the comment", posix, async () => {
    const root = temporary("mutate-runs-project-");
    const scratch = temporary("mutate-runs-scratch-");
    const rust = "pub fn inc(x: u32) -> u32 {\n    //@ ensures x > 10\n    if x < 3 { x + 1 } else { x }\n}\n";
    await writeFile(join(root, "lib.rs"), rust);
    await writeFile(join(root, "spots.rs"), "// the SPOTs a spec run's check reads\n");
    const out = join(scratch, "spec.json");
    await mutate.run(["--kind", "spec", "--check", "true", "--work", join(scratch, "spec"), "--out", out, "--root", root, "--max", "100", "--input", "spots.rs", "lib.rs"], signal);
    const report = JSON.parse(await readFile(out, "utf8")) as MutationReport;
    assert.ok(report.mutants.length > 0 && report.mutants.every(mutant => !mutant.before.includes("//@")), "a spec run mutates the code, never the comment");
    assert.equal(report.available, mutantsOf(rust, mutantLanguage("lib.rs")!).length, "a spec run takes the whole file");
    let printed = "";
    await runTool("verus", "spec-quality", ["--unit", "Inc", "--spec", "lib.rs", "--spot", "spots.rs", "--report", out, "--root", root], { out: text => { printed += text; }, err: text => { printed += text; } }, signal);
    assert.doesNotMatch(printed, /which pdd-kit's mutate doesn't make/, "the gate reads the same sites as the run");
    assert.match(printed, new RegExp(`spec mutants: 0 of ${report.generated} killed`));
});

test("a budget binds the reruns too: a mutant it leaves no time to rerun alone has no outcome, so the run is partial", posix, async () => {
    const { root, scratch } = await project("");
    await writeFile(join(root, "inc.js"), "export function f(x) { return x + 1; }\n");
    const attempts = join(scratch, "attempts");
    // Beside another a mutant's check ends by a signal's status (137); alone it takes 1.2 s.
    await writeFile(join(root, "check.mjs"), [
        "import { appendFileSync, readFileSync } from 'node:fs';",
        "const mutant = process.env.PDD_KIT_MUTANT;",
        "if (!mutant) process.exit(0);",
        `appendFileSync(${JSON.stringify(attempts)}, mutant + '\\n');`,
        `const tries = readFileSync(${JSON.stringify(attempts)}, 'utf8').split('\\n').filter(line => line === mutant).length;`,
        "if (tries === 1) { await new Promise(done => setTimeout(done, 80)); process.exit(137); }",
        "await new Promise(done => setTimeout(done, 1200));",
        "process.exit(1);",
    ].join("\n"));
    const begun = Date.now();
    const budgeted = await run(root, scratch, "budget", ["--jobs", "2", "--budget", "0.6"]);
    const elapsed = Date.now() - begun;
    assert.ok(elapsed < 2_500, `the run took ${elapsed} ms; reruns past the budget would take over 3.6 s`);
    assert.deepEqual([budgeted.report!.partial, budgeted.report!.stopped], [true, "budget"], budgeted.printed);
    assert.ok(!budgeted.outcomes.some(outcome => outcome.endsWith(" error")), "a mutant not rerun alone is left out, never reported as it ended beside others");
    assert.equal((await gate(root, join(scratch, "budget.json"))).code, 1);
});

test("only an iteration run reuses cached outcomes, each for the byte-identical mutant, project, inputs, check script, toolchain and job count; a full run runs every mutant", posix, async t => {
    const saved = process.env.PDD_KIT_TOOLS_HOME;
    delete process.env.PDD_KIT_TOOLS_HOME;
    t.after(() => {
        if (saved === undefined) delete process.env.PDD_KIT_TOOLS_HOME;
        else process.env.PDD_KIT_TOOLS_HOME = saved;
    });
    const { root, scratch } = await project("");
    const log = join(scratch, "runs.log");
    const include = join(scratch, "include");
    await mkdir(include);
    await writeFile(join(include, "mode.txt"), "STRICT\n");
    // A check that reads a folder outside the project, named only by a flag, which no cache key can see.
    await writeFile(join(root, "check.mjs"), [
        "import { appendFileSync, readFileSync } from 'node:fs';",
        "import { join } from 'node:path';",
        `appendFileSync(${JSON.stringify(log)}, 'run\\n');`,
        "const folder = process.argv[process.argv.indexOf('-I') + 1];",
        "if (readFileSync(join(folder, 'mode.txt'), 'utf8').trim() === 'WEAK') process.exit(0);",
        strongCheck,
    ].join("\n"));
    const held = join(scratch, "held-out.txt");
    await writeFile(held, "the held-out cases\n");
    const script = join(scratch, "check.sh");
    await writeFile(script, `exec ${node} check.mjs -I ${include}\n`);
    const runs = async () => (await readFile(log, "utf8").catch(() => "")).split("\n").filter(Boolean).length;
    const measure = async (name: string, extra: readonly string[], tool = mutate) => {
        const before = await runs();
        const result = await run(root, scratch, name, ["--input", held, ...extra], tool, `sh ${script}`);
        return { cached: result.report!.cached, generated: result.report!.generated, checked: await runs() - before - 1, outcomes: result.outcomes };
    };
    // --sample covers every mutant here, so these iteration runs try them all.
    const iterate = (extra: readonly string[] = ["--jobs", "2"], tool = mutate) => measure("work", ["--sample", "100", ...extra], tool);
    const first = await iterate();
    assert.deepEqual([first.cached, first.checked], [0, first.generated]);
    assert.deepEqual(await iterate(), { ...first, cached: first.generated, checked: 0 }, "a rerun of the same mutants reuses every outcome and runs the check only unmutated");
    const reused = await gate(root, join(scratch, "work.json"));
    assert.equal(reused.code, 1, reused.printed);
    assert.match(reused.printed, /isn't one: it reused \d+ outcomes from a cache, which only an iteration run reads/);

    const text = await readFile(join(root, "inc.js"), "utf8");
    const changes: [what: string, change: () => Promise<unknown>, undo: () => Promise<unknown>, jobs?: readonly string[]][] = [
        ["one byte of the mutated file", () => writeFile(join(root, "inc.js"), text.replace("clamp below zero", "clamp below zero.")), () => writeFile(join(root, "inc.js"), text)],
        ["an --input outside the project", () => writeFile(held, "the held-out cases.\n"), () => writeFile(held, "the held-out cases\n")],
        ["another file of the project", () => writeFile(join(root, "notes.md"), "x\n"), () => rm(join(root, "notes.md"))],
        ["the check script the command names, outside the project", () => writeFile(script, `# edited\nexec ${node} check.mjs -I ${include}\n`), () => writeFile(script, `exec ${node} check.mjs -I ${include}\n`)],
        ["a variable that chooses a tool", async () => { process.env.PDD_KIT_TOOLS_HOME = join(scratch, "other-tools"); }, async () => { delete process.env.PDD_KIT_TOOLS_HOME; }],
        ["how many run at a time", async () => undefined, async () => undefined, ["--jobs", "1"]],
    ];
    for (const [what, change, undo, jobs] of changes) {
        await change();
        const changed = await iterate(jobs);
        assert.deepEqual([changed.cached, changed.checked], [0, changed.generated], `${what} changed, so nothing is reused`);
        await undo();
    }
    const repinned = await iterate(undefined, specQualityTools("in-place", [{ tool: "verifier", version: "2", source: "https://example.com/verifier" }]).mutate);
    assert.deepEqual([repinned.cached, repinned.checked], [0, repinned.generated], "a backend pinning another verifier reuses nothing");
    assert.deepEqual(await iterate(), { ...first, cached: first.generated, checked: 0 }, "with every change undone, the first run's outcomes are reused again");

    // What the key can't see, a file in a folder outside the project that only a flag names, an iteration run reuses as it was;
    // a full run, the only kind the gate reads, runs every mutant again and finds them all surviving.
    await writeFile(join(include, "mode.txt"), "WEAK\n");
    assert.equal((await iterate()).cached, first.generated);
    const full = await measure("work", ["--jobs", "2"]);
    assert.deepEqual([full.cached, full.checked], [0, full.generated]);
    assert.ok(full.outcomes.every(outcome => outcome.endsWith(" survived")), full.outcomes.join("\n"));
    assert.match((await gate(root, join(scratch, "work.json"))).printed, /^SPEC QUALITY FAIL: .*\n {2}Increment: code mutants: 0 of \d+ killed, \d+ survived/);
});

test("mutants run side by side give what they give one at a time: one that ends abnormally beside others runs again alone, and each check has its own TMPDIR and fresh copy", posix, async () => {
    // A check that can't share: beside another it ends by a signal, as the OOM killer would, or with a signal's status from a shell.
    for (const collision of ["process.kill(process.pid, 'SIGKILL')", "process.exit(143)"]) {
        const { root, scratch } = await project("");
        const lock = join(scratch, "lock");
        await writeFile(join(root, "check.mjs"), [
            "import { mkdirSync, rmdirSync } from 'node:fs';",
            "import { increment } from './inc.js';",
            `try { mkdirSync(${JSON.stringify(lock)}); } catch { ${collision}; }`,
            "await new Promise(done => setTimeout(done, 1000));",
            `rmdirSync(${JSON.stringify(lock)});`,
            "process.exit(increment(2) === 3 ? 0 : 1);",
        ].join("\n"));
        const serial = await run(root, scratch, "serial", ["--jobs", "1"]);
        const parallel = await run(root, scratch, "parallel", ["--jobs", "4"]);
        assert.equal(parallel.report!.jobs, 4);
        assert.match(parallel.printed, /that timed out or ended abnormally beside others ran again alone/, collision);
        assert.deepEqual(parallel.outcomes, serial.outcomes, collision);
        assert.ok(serial.outcomes.some(outcome => outcome.endsWith(" survived")) && serial.outcomes.some(outcome => outcome.endsWith(" killed")), serial.printed);
        if (collision.startsWith("process.kill")) assert.deepEqual((await run(root, scratch, "sampled-parallel", ["--jobs", "4", "--sample", "6"])).outcomes, (await run(root, scratch, "sampled-serial", ["--jobs", "1", "--sample", "6"])).outcomes, "an iteration run stops at the same first survivor either way");
    }

    // A scratch path under TMPDIR is each check's own, so two side by side never meet there.
    const shared = await project(`import { mkdirSync } from 'node:fs';\nimport { join } from 'node:path';\nimport { increment } from './inc.js';\ntry { mkdirSync(join(process.env.TMPDIR, 'fstar-cache')); } catch { process.exit(1); }\nawait new Promise(done => setTimeout(done, 300));\nprocess.exit(increment(2) === 3 ? 0 : 1);\n`);
    const alone = await run(shared.root, shared.scratch, "serial", ["--jobs", "1"]);
    assert.ok(alone.outcomes.some(outcome => outcome.endsWith(" survived")), alone.printed);
    assert.deepEqual((await run(shared.root, shared.scratch, "parallel", ["--jobs", "4"])).outcomes, alone.outcomes);

    // What a check leaves in its copy of the project never reaches the next check: every mutant gets a fresh copy.
    const stamping = await project("import { mkdirSync } from 'node:fs';\nmkdirSync('build_stamp');\n");
    const stamped = await run(stamping.root, stamping.scratch, "serial", ["--jobs", "1"]);
    assert.ok(stamped.outcomes.length > 0 && stamped.outcomes.every(outcome => outcome.endsWith(" survived")), stamped.printed);
    assert.deepEqual((await run(stamping.root, stamping.scratch, "parallel", ["--jobs", "4"])).outcomes, stamped.outcomes);
});

test("mutate writes mutants only to a regular file with one link, so a symbolic or hard link can never carry one into the project", posix, async () => {
    const { root, scratch } = await project(strongCheck);
    await mkdir(join(root, "real"));
    await writeFile(join(root, "real", "two.js"), increment);
    await symlink(join(root, "real", "two.js"), join(root, "linked.js"));
    await symlink(join(root, "real"), join(root, "folder"));
    await writeFile(join(root, "hard.js"), increment);
    await link(join(root, "hard.js"), join(root, "hard-twin.js"));
    const refused = async (file: string) => mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "work"), "--out", join(scratch, "r.json"), "--root", root, file], signal).then(
        printed => assert.fail(`mutate ran on ${file}: ${printed}`),
        (error: Error) => (assert.ok(error instanceof UsageError, error.message), error.message),
    );
    assert.match(await refused("linked.js"), /^linked\.js is a symbolic link: name the file it points to/);
    assert.match(await refused("folder/two.js"), /^folder\/two\.js is reached through a symbolic link to a folder: name its real path/);
    assert.match(await refused("hard.js"), /^hard\.js has 2 hard links: mutate writes mutants only to a file with one link/);
    await mkdir(join(root, "node_modules", "dep"), { recursive: true });
    await writeFile(join(root, "node_modules", "dep", "index.js"), increment);
    assert.match(await refused("node_modules/dep/index.js"), /^node_modules\/dep\/index\.js is in node_modules, which mutate links into its copies rather than copying/);
    // A name that starts with two dots is still inside its folder.
    await writeFile(join(root, "node_modules", "..dep.js"), increment);
    assert.match(await refused("node_modules/..dep.js"), /^node_modules\/\.\.dep\.js is in node_modules/);
    await assert.rejects(mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(root, "..work"), "--out", join(scratch, "r.json"), "--root", root, "inc.js"], signal), (error: Error) => error instanceof UsageError && /^--work \S+ is inside the project/.test(error.message));
    assert.equal(await readFile(join(root, "node_modules", "..dep.js"), "utf8"), increment);
});

test("mutate takes a file and an --input in a folder whose name starts with `..` as inside the project, and refuses a file that leaves it through `..`", posix, async () => {
    const { root, scratch } = await project(strongCheck);
    await mkdir(join(root, "..cache"));
    await writeFile(join(root, "..cache", "inc.js"), increment);
    await writeFile(join(root, "..cache", "held.txt"), "the held-out cases\n");
    const out = join(scratch, "dots.json");
    await mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "work"), "--out", out, "--root", root, "--input", "..cache/held.txt", "..cache/inc.js"], signal);
    const report = JSON.parse(await readFile(out, "utf8")) as MutationReport;
    assert.deepEqual(report.files.map(file => file.path), ["..cache/inc.js"]);
    assert.deepEqual(report.inputs.map(file => file.path), ["..cache/held.txt"], "an --input inside the project is named relative to it");
    const outside = join(root, "..", `${basename(root)}-x.js`);
    await writeFile(outside, increment);
    try {
        await assert.rejects(
            mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "work"), "--out", out, "--root", root, `../${basename(outside)}`], signal),
            (error: Error) => error instanceof UsageError && error.message.startsWith(`../${basename(outside)} is outside the project ${root}`),
        );
    } finally { await rm(outside, { force: true }); }
});

// A check holds its worker's folders from before it starts until it is known to have ended everything it started: an
// in-use-<worker>-<k> file in --work says so. A run that finds one left behind, by a check whose processes may still
// run or by a run that ended first, goes on in that worker's next folders.
test("a check runs while an in-use file in --work holds its worker's folders, removed once the check has ended all it started; a run that finds one left goes on in that worker's next folders", posix, async () => {
    const { root, scratch } = await project("");
    const work = join(scratch, "work");
    const log = join(scratch, "folders.log");
    await writeFile(join(root, "check.mjs"), `import { appendFileSync, existsSync } from "node:fs";\nimport { basename } from "node:path";\nappendFileSync(${JSON.stringify(log)}, basename(process.cwd()) + " " + existsSync(${JSON.stringify(join(work, "in-use-1-2"))}) + "\\n");\n`);
    await mkdir(work);
    await writeFile(join(work, "in-use-1-1"), "");
    await run(root, scratch, "work", ["--jobs", "1", "--max", "2"]);
    const lines = (await readFile(log, "utf8")).trim().split("\n");
    assert.ok(lines.length > 1 && lines.every(line => line === "tree-1-2 true"), lines.join("\n"));
    assert.deepEqual((await readdir(work)).filter(name => name.startsWith("in-use-")), ["in-use-1-1"]);
});

// A check that ends by itself is judged by its exit, but what it left running in its process group may still write in
// its worker's folders: the worker goes on in new ones, and the in-use file of the ones left stays for later runs.
test("a check that ends by itself leaving a process in its group keeps its outcome, and its worker goes on in new folders", posix, async t => {
    const { root, scratch } = await project("");
    const work = join(scratch, "work");
    const log = join(scratch, "folders.log");
    await writeFile(join(root, "check.mjs"), `import { spawn } from "node:child_process";\nimport { appendFileSync } from "node:fs";\nimport { basename } from "node:path";\nconst left = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });\nappendFileSync(${JSON.stringify(log)}, basename(process.cwd()) + " " + left.pid + "\\n");\nleft.unref();\n`);
    t.after(async () => {
        for (const line of (await readFile(log, "utf8").catch(() => "")).trim().split("\n")) {
            const pid = Number(line.split(" ")[1]);
            if (isValidPositivePid(pid)) try { process.kill(pid); } catch {}
        }
    });
    const { outcomes } = await run(root, scratch, "work", ["--jobs", "1", "--max", "2"]);
    const folders = (await readFile(log, "utf8")).trim().split("\n").map(line => line.split(" ")[0]);
    assert.deepEqual(folders, ["tree-1", "tree-1-1", "tree-1-2"]);
    assert.ok(outcomes.length === 2 && outcomes.every(outcome => outcome.endsWith(" survived")), outcomes.join("\n"));
    assert.deepEqual((await readdir(work)).filter(name => name.startsWith("in-use-")).sort(), ["in-use-1-0", "in-use-1-1", "in-use-1-2"]);
});

test("a mutated script keeps its mode, so a check that runs it directly can still run it", posix, async () => {
    const { root, scratch } = await project("");
    await writeFile(join(root, "prog.mjs"), `#!${process.execPath}\nconst x = 2;\nif (x < 0) process.exit(3);\nprocess.exit(x + 1 === 3 ? 0 : 1);\n`, { mode: 0o755 });
    const out = join(scratch, "prog.json");
    const printed = await mutate.run(["--kind", "code", "--check", "./prog.mjs", "--work", join(scratch, "work"), "--out", out, "--root", root, "prog.mjs"], signal);
    const report = JSON.parse(await readFile(out, "utf8")) as MutationReport;
    assert.ok(report.mutants.some(mutant => mutant.outcome === "survived"), printed);
    assert.ok(report.mutants.some(mutant => mutant.outcome === "killed"), printed);
});

/** Every file under `directory` with its text, links followed, by path. */
async function contents(directory: string): Promise<Record<string, string>> {
    const found: Record<string, string> = {};
    for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
        const path = join(entry.parentPath, entry.name);
        found[path] = await readFile(path, "utf8").catch(() => "(a folder)");
    }
    return found;
}

/** A check that, on a mutant, writes its process id to `scratch/pids` and then waits 15 s. */
const slowCheck = (root: string, scratch: string) =>
    writeFile(join(root, "check.mjs"), `import { appendFileSync } from 'node:fs';\nif (process.env.PDD_KIT_MUTANT) { appendFileSync(${JSON.stringify(join(scratch, "pids"))}, process.pid + '\\n'); await new Promise(done => setTimeout(done, 15000)); }\n`);

/** Starts `pdd-kit tool verus mutate` with the slow check as its own process, and waits until `count` checks have started. */
async function mutateProcess(root: string, scratch: string, jobs: string, count: number) {
    const pids = join(scratch, "pids");
    const child = spawn(process.execPath, [cli, "tool", "verus", "mutate", "--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "work"), "--out", join(scratch, "out.json"), "--root", root, "--jobs", jobs, "inc.js"], { stdio: "ignore" });
    const exited = new Promise<number | null>(done => child.once("exit", code => done(code)));
    let started: number[] = [];
    for (let attempt = 0; attempt < 600 && started.length < count; attempt++) {
        await new Promise(done => setTimeout(done, 50));
        started = (await readFile(pids, "utf8").catch(() => "")).split("\n").filter(Boolean).map(Number);
    }
    assert.ok(started.length >= count, `${started.length} checks started`);
    return { child, exited, started };
}

const alive = (pid: number) => {
    if (!isSafeProcessGroupId(pid)) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
};

/** Kills process `pid` if it still runs. One that ends between that look and the kill (ESRCH) is stopped already. */
const stopIfRunning = (pid: number) => {
    if (!alive(pid)) return;
    try {
        process.kill(pid, "SIGKILL");
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
    }
};

// A check whose mutant's time runs out is ended with all it started, wherever that runs: a tool's own commands run in
// process groups of their own, as pdd-kit's do, which the check's group doesn't hold, so a SIGKILL to the check's group
// alone would leave them running for as long as they take, reparented away from mutate.
test("a check that outlives its mutant's time limit leaves nothing it started running, even a process in a group of its own", posix, async t => {
    const { root, scratch } = await project("");
    const pids = join(scratch, "pids");
    await writeFile(join(root, "check.mjs"), [
        "import { spawn } from 'node:child_process';",
        "import { appendFileSync } from 'node:fs';",
        "if (process.env.PDD_KIT_MUTANT) {",
        "    const tool = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' });",
        `    appendFileSync(${JSON.stringify(pids)}, tool.pid + '\\n');`,
        "    setInterval(() => {}, 1000);",
        "}",
        "",
    ].join("\n"));
    const started = async () => (await readFile(pids, "utf8").catch(() => "")).split("\n").filter(Boolean).map(Number);
    t.after(async () => { for (const pid of await started()) stopIfRunning(pid); });
    const { outcomes } = await run(root, scratch, "work", ["--jobs", "2", "--max", "2", "--timeout", "1"]);
    assert.ok(outcomes.length === 2 && outcomes.every(outcome => outcome.endsWith(" timeout")), outcomes.join("\n"));
    const tools = await started();
    assert.ok(tools.length >= 2, `${tools.length} tool processes started`);
    // Killed, each is gone once its new parent has reaped it.
    assert.ok(await eventually(() => tools.every(pid => !alive(pid)), t), "each process a timed-out check started in a group of its own has ended");
});

test("killed outright mid-mutant, mutate leaves the project byte-identical, its symbolic and hard links too", posix, async () => {
    const { root, scratch } = await project(strongCheck);
    await slowCheck(root, scratch);
    const outside = join(scratch, "outside.txt");
    await writeFile(outside, "outside the project\n");
    await symlink(outside, join(root, "config.txt"));
    await writeFile(join(root, "data-a.txt"), "shared data\n");
    await link(join(root, "data-a.txt"), join(root, "data-b.txt"));
    const before = { ...await contents(root), [outside]: await readFile(outside, "utf8") };
    const { child, exited, started } = await mutateProcess(root, scratch, "2", 2);
    child.kill("SIGKILL");
    await exited;
    for (const pid of started) stopIfRunning(pid);
    assert.deepEqual({ ...await contents(root), [outside]: await readFile(outside, "utf8") }, before);
});

test("stopped by SIGTERM, mutate stops every check it started and exits as the signal says", posix, async () => {
    const { root, scratch } = await project(strongCheck);
    await slowCheck(root, scratch);
    const { child, exited, started } = await mutateProcess(root, scratch, "3", 3);
    child.kill("SIGTERM");
    assert.equal(await exited, 143);
    await new Promise(done => setTimeout(done, 200));
    const left = started.filter(alive);
    for (const pid of left) stopIfRunning(pid);
    assert.deepEqual(left, [], "no check outlives mutate");
    assert.equal(await readFile(join(root, "inc.js"), "utf8"), increment);
});

test("--work goes outside the project, and pdd-setup's vendored tools stay where a check finds them", posix, async () => {
    const { root, scratch } = await project(strongCheck);
    await assert.rejects(
        mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(root, ".mutate-work"), "--out", join(scratch, "r.json"), "--root", root, "inc.js"], signal),
        (error: Error) => error instanceof UsageError && /^--work \S+ is inside the project \S+: put it outside, since mutate copies the project into it\./.test(error.message),
    );
    const project2 = join(scratch, "snapshot");
    await mkdir(project2);
    await writeFile(join(project2, "inc.js"), increment);
    await assert.rejects(
        mutate.run(["--kind", "code", "--check", "true", "--work", scratch, "--out", join(scratch, "r.json"), "--root", project2, "inc.js"], signal),
        (error: Error) => error instanceof UsageError && /^The project \S+ is where mutate makes its copies in --work/.test(error.message),
    );

    const pal = join(root, ".pdd-kit", "vendor", "pal", "target", "debug");
    await mkdir(pal, { recursive: true });
    await writeFile(join(pal, "pal"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const vendored = await run(root, scratch, "vendored", [], mutate, ".pdd-kit/vendor/pal/target/debug/pal");
    assert.match(vendored.printed, /^MUTATION code: /, "the PAL a project vendors, target/ and all, is in every copy");
});

test("the unmutated check's peak memory is read from its processes, however briefly it holds it", { skip: process.platform === "linux" ? false : "the processes' memory is read from /proc" }, async () => {
    const { root, scratch } = await project("const held = Buffer.alloc(600 * 1024 * 1024, 1);\nawait new Promise(done => setTimeout(done, 300));\nif (held[0] !== 1) process.exit(1);\n");
    const measured = await run(root, scratch, "spike", ["--sample", "1"]);
    const took = Number(/took (\d+\.\d) GiB/.exec(measured.printed)?.[1]);
    assert.ok(took >= 0.5, measured.printed);
});

test("mutants run as many at a time as the idle cores take and the available memory holds with half as much again as the unmutated check took", () => {
    const gib = 1024 ** 3;
    assert.equal(mutantJobs({ cores: 4.8, memory: 2 * gib, idleCores: 14, freeMemory: 430 * gib }, 30, 80), 3, "two more beside the one running fill 14 idle cores");
    assert.equal(mutantJobs({ cores: 1, memory: 3 * gib, idleCores: 79, freeMemory: 16 * gib }, 30, 80), 3, "three take 13.5 of 16 GiB");
    assert.equal(mutantJobs({ cores: 1, memory: 669 * 1024 ** 2, idleCores: 3, freeMemory: 6 * gib }, 30, 4), 4, "a 4-core machine with 6 GiB runs four checks of 669 MiB");
    assert.equal(mutantJobs({ cores: 4.7, memory: 10 * gib, idleCores: 3, freeMemory: 6 * gib }, 30, 4), 1, "and one of 10 GiB, alone");
    assert.equal(mutantJobs({ cores: 1, memory: 0.25 * gib, idleCores: 79, freeMemory: 400 * gib }, 30, 8), 8, "never more than the cores");
    assert.equal(mutantJobs({ cores: 1, memory: 0.25 * gib, idleCores: 79, freeMemory: 400 * gib }, 5, 80), 5, "never more than the mutants");
});

test("every backend's mutate names --jobs, --sample and --budget in its help", async () => {
    for (const backend of registry) {
        let printed = "";
        assert.equal(await runTool(backend.id, "mutate", ["--help"], { out: text => { printed += text; }, err: text => { printed += text; } }, signal), 0);
        for (const option of ["--jobs", "--sample", "--budget"]) assert.match(printed, new RegExp(option), `${backend.id} ${option}`);
    }
});

test("mutate's refusals print a path that holds a control character quoted, each control escaped, as pdd-kit tool shows them", async t => {
    const scratch = temporary("pdd-kit-mutate-controls-");
    t.after(() => rm(scratch, { recursive: true, force: true }));
    const root = join(scratch, "project");
    await mkdir(root, { recursive: true });
    await writeFile(join(root, "inc.js"), increment);
    const run = async (args: readonly string[]) => {
        let printed = "";
        const code = await runTool("lemmascript", "mutate", args, { out: text => { printed += text; }, err: text => { printed += text; } }, signal);
        return { code, printed };
    };
    const common = ["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, "work"), "--out", join(scratch, "out.json")];
    // A --root that names no folder, with an ESC sequence that would clear the screen.
    const noRoot = await run([...common, "--root", join(scratch, "no\u001b[2Jroot"), "inc.js"]);
    assert.notEqual(noRoot.code, 0);
    assert.match(noRoot.printed, /--root "[^"\n]*no\\u001b\[2Jroot" isn't a folder\./);
    assert.doesNotMatch(noRoot.printed, /\u001b/);
    // A file outside the project whose name rings the bell.
    const outside = await run([...common, "--root", root, "../out\u0007side.js"]);
    assert.notEqual(outside.code, 0);
    assert.match(outside.printed, /"\.\.\/out\\u0007side\.js" is outside the project /);
    assert.doesNotMatch(outside.printed, /\u0007/);
});
