import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { Project, ts } from "ts-morph";

import { faithfulSubset } from "../src/backends/lemmascript/faithful.ts";
import { faithfulProblems, type FaithfulSubset } from "../src/backends/lemmascript/faithful.mjs";
import { lscPin } from "../src/backends/lemmascript/lsc.ts";
import { entryCases, families, handWritten, regressionRows } from "./support/faithful-cases.ts";

// ts-morph is this checkout's devDependency, the version the pinned lsc carries, so these read TypeScript as lsc's own
// compiler does. pdd-kit itself loads only the ts-morph of the lsc on PATH.

const repository = fileURLToPath(new URL("../../..", import.meta.url));
const helpers = {
    "/double.ts": "export function double(x: number): number {\n  return x * 2;\n}\n",
    "/helper.ts": "export function twice(x: number): number {\n  return x * 2;\n}\n",
    "/offset.ts": "//@ type nat\nexport type Offset = number;\n",
    "/setup.ts": "export {};\n",
};

/** The problems faithful.mjs finds in `source`, read as `file` beside the helpers, as `line construct`. */
const problems = (source: string, subset: FaithfulSubset = faithfulSubset, file = "/case.ts", pin = faithfulSubset.lsc) => {
    const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { strict: true, target: ts.ScriptTarget.ESNext, lib: ["lib.esnext.d.ts"], allowImportingTsExtensions: true, noEmit: true } });
    for (const [name, text] of Object.entries(helpers)) project.createSourceFile(name, text);
    project.createSourceFile(file, source);
    const program = project.getProgram().compilerObject;
    return faithfulProblems(ts, program, program.getSourceFile(file), subset, pin);
};

test("faithful-subset.json was checked against the pinned lsc, every entry at its commit", () => {
    assert.deepEqual(faithfulSubset.lsc, { version: lscPin.version, commit: lscPin.commit });
    for (const entry of faithfulSubset.entries) assert.equal(entry.checkedAt, lscPin.commit, `${entry.id} was checked at ${entry.checkedAt}`);
});

test("against another lsc version or commit, the subset admits nothing and says why, with no line", () => {
    for (const pin of [{ ...faithfulSubset.lsc, version: "0.0.1" }, { ...faithfulSubset.lsc, commit: "0".repeat(40) }]) {
        const found = problems("export function f(): number {\n  return 1;\n}\n", faithfulSubset, "/case.ts", pin);
        assert.equal(found.length, 1);
        assert.equal(found[0]!.line, undefined);
        assert.match(found[0]!.detail, new RegExp(`and the pinned lsc is ${pin.version} at ${pin.commit}`));
    }
});

test("an entry faithful.mjs has no rule for is an error, not an admission", () => {
    const subset = { ...faithfulSubset, entries: [...faithfulSubset.entries, { id: "anything", kinds: ["ClassDeclaration"], construct: "", family: "", checkedAt: "" }] };
    assert.throws(() => problems("export function f(): number {\n  return 1;\n}\n", subset), /names anything, which faithful\.mjs has no rule for/);
});

test("every entry of the subset has cases here, and every case names an entry", () => {
    assert.deepEqual(Object.keys(entryCases).sort(), faithfulSubset.entries.map(entry => entry.id).sort());
    for (const entry of faithfulSubset.entries) assert.ok(entry.family in families, `${entry.id}'s family ${entry.family} has no programs`);
});

for (const [id, cases] of Object.entries(entryCases)) {
    test(`faithful subset, ${id}: admits its forms and refuses the ones that differ from Node, naming the construct`, () => {
        // A node:test call is read as part of a SPOT file, `<name>.test.ts`.
        const file = id === "test-call" ? "/case.test.ts" : "/case.ts";
        for (const source of cases.admits) assert.deepEqual(problems(source, faithfulSubset, file), [], source);
        for (const [source, construct] of cases.refuses) {
            const found = problems(source, faithfulSubset, file);
            assert.ok(found.some(problem => problem.construct === construct), `${source}\nwas refused as ${JSON.stringify(found.map(problem => problem.construct))}, not ${construct}`);
        }
    });
}

test("every entry is needed: without it, what it admits is refused", () => {
    for (const [id, cases] of Object.entries(entryCases)) {
        const without = { ...faithfulSubset, entries: faithfulSubset.entries.filter(entry => entry.id !== id) };
        assert.ok(cases.admits.some(source => problems(source, without, id === "test-call" ? "/case.test.ts" : "/case.ts").length > 0), `nothing ${id} admits is refused without it`);
    }
});

test("every regression row the subset owns is refused, on its line, by the entry or syntax kind it names", () => {
    for (const [name, row] of Object.entries(regressionRows)) {
        // A row another soundness check refuses is that check's to test.
        if (row.refusedBy === "union-fields") continue;
        const found = problems(row.source);
        assert.ok(found.some(problem => problem.construct === row.refusedBy && problem.line !== undefined), `${name}: refused as ${JSON.stringify(found)}`);
    }
});

test("every differential family is inside the subset, and runs enough calls for each entry it backs", () => {
    for (const [name, family] of Object.entries(families)) {
        assert.deepEqual(problems(family.source, faithfulSubset, `/${family.file ?? "case.ts"}`), [], `${name}:\n${family.source}`);
        assert.ok(family.calls.length >= faithfulSubset.minimumCases, `${name} runs ${family.calls.length} calls, fewer than ${faithfulSubset.minimumCases}`);
    }
    assert.ok(handWritten.every(name => name in families));
});

/**
 * The LemmaScript units of this repository the subset doesn't admit yet, each with how many of its nodes it refuses.
 * supports() refuses with the subset once this is empty; until then the list only shrinks: a unit with more problems
 * than it lists, or one it doesn't list, fails, and so does a count higher than the unit has now.
 *
 * A unit already here only goes down, with one exception: when a change removes a refusal of a whole function (LF-C5's
 * rename of a name bound twice, say), the check reads a body it skipped before, and the unit's count may rise by the
 * refusals that body shows, each covered by an open row its pendingRows entry names. A new unit enters with the
 * checker's exact count only when an open subset row (LF-C1 to LF-C9, each a construct family the subset will admit
 * with evidence) covers every refusal, and the pull request names those rows. pendingRows names each entry's rows and
 * the count they were checked against, which a test holds equal to this one's: any change of a count, a rise above
 * all, changes pendingRows in the same commit, so none goes unseen.
 */
const pending: Record<string, number> = {
    "packages/core/src/backends/install-lock-rules.ts": 1,
    "packages/core/src/backends/lean-kit/marker-rules.ts": 14,
    "packages/core/src/backends/lean-kit/toolchain-rules.ts": 23,
    "packages/core/src/backends/lemmascript/drift-rules.ts": 2,
    "packages/core/src/backends/lemmascript/import-rules.ts": 4,
    "packages/core/src/backends/lemmascript/ts-marker-rules.ts": 42,
    "packages/core/src/backends/option-rules.test.ts": 9,
    "packages/core/src/backends/option-rules.ts": 4,
    "packages/core/src/backends/path-folders.ts": 8,
    "packages/core/src/backends/tla/tla-backend-rules.ts": 4,
    "packages/core/src/backends/tla/tlc-config-rules.ts": 17,
    "packages/core/src/backends/trust-kit/gate-file-rules.ts": 14,
    "packages/core/src/backends/trust-kit/site-rules.ts": 4,
    "packages/core/src/backends/unit-rules.ts": 13,
    "packages/core/src/backends/verus/ascii-rules.ts": 19,
    "packages/core/src/backends/verus/attribute-rules.ts": 16,
    "packages/core/src/backends/verus/derive-rules.ts": 19,
    "packages/core/src/backends/verus/expand-rules.ts": 31,
    "packages/core/src/backends/verus/rust-text-rules.test.ts": 3,
    "packages/core/src/backends/verus/rust-text-rules.ts": 19,
    "packages/core/src/backends/verus/scaffold-rules.ts": 24,
    "packages/core/src/backends/verus/verus-result-rules.ts": 2,
    "packages/core/src/backends/verus/vir-rules.ts": 3,
    "packages/core/src/plans/commit-link-rules.ts": 11,
    "packages/core/src/plans/contract-name-rules.ts": 21,
    "packages/core/src/plans/outline-rules.ts": 44,
    "packages/core/src/plans/plan-verdict-rules.test.ts": 4,
    "packages/core/src/plans/promise-rules.test.ts": 9,
    "packages/core/src/plans/promise-rules.ts": 7,
    "packages/core/src/plans/scenario-rules.ts": 4,
    "packages/core/src/readers/nm-line.ts": 1,
    "packages/core/src/release-rules.ts": 5,
    "packages/core/src/tools/byte-rules.test.ts": 168,
    "packages/core/src/tools/byte-rules.ts": 12,
    "packages/core/src/workflows/lib/c-lex-rules.ts": 27,
    "packages/core/src/workflows/lib/mask-rules.ts": 75,
    "packages/core/src/workflows/lib/mutant-rules.test.ts": 14,
    "packages/core/src/workflows/lib/mutant-rules.ts": 7,
    "packages/core/src/workflows/lib/rust-lex-rules.ts": 6,
};

/**
 * The open subset rows each pending unit's refusals wait on, and the count they were checked against: LF-C1 slices at computed bounds, LF-C2 element reads whose
 * bound the check can't read, LF-C3 natural-number names, LF-C4 break and continue, LF-C5 names bound twice, LF-C6
 * bigints, LF-C7 filter, map and library calls, LF-C8 one-off rewrites. (Every refusal pendingClauses counts waits on
 * LF-C9, clause reads.)
 */
const pendingRows: Record<string, { count: number; rows: readonly string[] }> = {
    "packages/core/src/backends/install-lock-rules.ts": { count: 1, rows: ["LF-C3"] },
    "packages/core/src/backends/lean-kit/marker-rules.ts": { count: 14, rows: ["LF-C1"] },
    "packages/core/src/backends/lean-kit/toolchain-rules.ts": { count: 23, rows: ["LF-C1", "LF-C2", "LF-C4"] },
    "packages/core/src/backends/lemmascript/drift-rules.ts": { count: 2, rows: ["LF-C1", "LF-C3"] },
    "packages/core/src/backends/lemmascript/import-rules.ts": { count: 4, rows: ["LF-C1", "LF-C3"] },
    "packages/core/src/backends/lemmascript/ts-marker-rules.ts": { count: 42, rows: ["LF-C1", "LF-C3"] },
    "packages/core/src/backends/option-rules.test.ts": { count: 9, rows: ["LF-C2"] },
    "packages/core/src/backends/option-rules.ts": { count: 4, rows: ["LF-C1", "LF-C2", "LF-C3"] },
    "packages/core/src/backends/path-folders.ts": { count: 8, rows: ["LF-C1", "LF-C4", "LF-C7"] },
    "packages/core/src/backends/tla/tla-backend-rules.ts": { count: 4, rows: ["LF-C1", "LF-C2"] },
    "packages/core/src/backends/tla/tlc-config-rules.ts": { count: 17, rows: ["LF-C1", "LF-C2", "LF-C3", "LF-C4"] },
    "packages/core/src/backends/trust-kit/gate-file-rules.ts": { count: 14, rows: ["LF-C1", "LF-C3", "LF-C4"] },
    "packages/core/src/backends/trust-kit/site-rules.ts": { count: 4, rows: ["LF-C1", "LF-C3"] },
    "packages/core/src/backends/unit-rules.ts": { count: 13, rows: ["LF-C1", "LF-C2", "LF-C3"] },
    "packages/core/src/backends/verus/ascii-rules.ts": { count: 19, rows: ["LF-C2", "LF-C3", "LF-C7"] },
    "packages/core/src/backends/verus/attribute-rules.ts": { count: 16, rows: ["LF-C1", "LF-C3"] },
    "packages/core/src/backends/verus/derive-rules.ts": { count: 19, rows: ["LF-C1", "LF-C2", "LF-C3"] },
    "packages/core/src/backends/verus/expand-rules.ts": { count: 31, rows: ["LF-C1", "LF-C2", "LF-C3", "LF-C5", "LF-C8"] },
    "packages/core/src/backends/verus/rust-text-rules.test.ts": { count: 3, rows: ["LF-C2"] },
    "packages/core/src/backends/verus/rust-text-rules.ts": { count: 19, rows: ["LF-C1", "LF-C2", "LF-C3"] },
    "packages/core/src/backends/verus/scaffold-rules.ts": { count: 24, rows: ["LF-C1", "LF-C2", "LF-C3"] },
    "packages/core/src/backends/verus/verus-result-rules.ts": { count: 2, rows: ["LF-C3", "LF-C4"] },
    "packages/core/src/backends/verus/vir-rules.ts": { count: 3, rows: ["LF-C3"] },
    "packages/core/src/plans/commit-link-rules.ts": { count: 11, rows: ["LF-C1", "LF-C3"] },
    "packages/core/src/plans/contract-name-rules.ts": { count: 21, rows: ["LF-C1", "LF-C3", "LF-C7"] },
    "packages/core/src/plans/outline-rules.ts": { count: 44, rows: ["LF-C1", "LF-C3", "LF-C7"] },
    "packages/core/src/plans/plan-verdict-rules.test.ts": { count: 4, rows: ["LF-C2"] },
    "packages/core/src/plans/promise-rules.test.ts": { count: 9, rows: ["LF-C2"] },
    "packages/core/src/plans/promise-rules.ts": { count: 7, rows: ["LF-C1", "LF-C2"] },
    "packages/core/src/plans/scenario-rules.ts": { count: 4, rows: ["LF-C1"] },
    "packages/core/src/readers/nm-line.ts": { count: 1, rows: ["LF-C3"] },
    "packages/core/src/release-rules.ts": { count: 5, rows: ["LF-C1", "LF-C2"] },
    "packages/core/src/tools/byte-rules.test.ts": { count: 168, rows: ["LF-C6"] },
    "packages/core/src/tools/byte-rules.ts": { count: 12, rows: ["LF-C6"] },
    "packages/core/src/workflows/lib/c-lex-rules.ts": { count: 27, rows: ["LF-C1", "LF-C2", "LF-C3"] },
    "packages/core/src/workflows/lib/mask-rules.ts": { count: 75, rows: ["LF-C1", "LF-C2", "LF-C3", "LF-C5", "LF-C7"] },
    "packages/core/src/workflows/lib/mutant-rules.test.ts": { count: 14, rows: ["LF-C2"] },
    "packages/core/src/workflows/lib/mutant-rules.ts": { count: 7, rows: ["LF-C2", "LF-C7"] },
    "packages/core/src/workflows/lib/rust-lex-rules.ts": { count: 6, rows: ["LF-C1", "LF-C3"] },
};

test("every pending unit names the open subset rows its refusals wait on, at the count they were checked against, so none joins or rises unseen", () => {
    assert.deepEqual(Object.keys(pendingRows).sort(), Object.keys(pending).sort());
    for (const [unit, { count, rows }] of Object.entries(pendingRows)) {
        assert.equal(count, pending[unit], `${unit}'s count changed without its pendingRows entry`);
        assert.ok(rows.length > 0, `${unit} names no row`);
        for (const row of rows) assert.match(row, /^LF-C[1-8]$/, `${unit} names ${row}, which is no open code row`);
    }
});

test("every LemmaScript unit of this repository is inside the faithful subset, or waits on a listed rewrite", () => {
    const files: string[] = [];
    const walk = (folder: string) => {
        for (const entry of readdirSync(folder, { withFileTypes: true })) {
            const path = join(folder, entry.name);
            if (entry.isDirectory() && entry.name !== "node_modules") walk(path);
            else if (entry.isFile() && path.endsWith(".ts") && /^\s*\/\/@ (?:requires|ensures|verify|contract)\b/m.test(readFileSync(path, "utf8"))) files.push(path);
        }
    };
    for (const pkg of readdirSync(join(repository, "packages"))) walk(join(repository, "packages", pkg, "src"));
    assert.ok(files.length >= 10, `found only ${files.length} units`);
    const project = new Project({ tsConfigFilePath: join(repository, "tsconfig.json"), skipAddingFilesFromTsConfig: true });
    for (const file of files) project.addSourceFileAtPath(file);
    project.resolveSourceFileDependencies();
    const program = project.getProgram().compilerObject;
    const refused: Record<string, number> = {};
    for (const file of files) {
        const found = faithfulProblems(ts, program, program.getSourceFile(file), faithfulSubset, faithfulSubset.lsc);
        if (found.length) refused[relative(repository, file).split("\\").join("/")] = found.length;
    }
    assert.deepEqual(refused, pending);
});
