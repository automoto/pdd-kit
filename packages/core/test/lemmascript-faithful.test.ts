import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { Project, ts } from "ts-morph";

import { assumptionMessages, faithfulProgram, faithfulSubset } from "../src/backends/lemmascript/faithful.ts";
import { clauseEvidenceProblems, clauseProblems, conjunctCount, faithfulAssumptions, faithfulProblems, type FaithfulSubset } from "../src/backends/lemmascript/faithful.mjs";
import { lscPin } from "../src/backends/lemmascript/lsc.ts";
import { lscPackage } from "../src/backends/lemmascript/lsc-package.ts";
import { lscProgram, withSharedLscPrograms } from "../src/backends/lemmascript/mutations.ts";
import { clauseCases, entryCases, families, handWritten, lines, regressionRows } from "./support/faithful-cases.ts";
import { pinnedTools, temporary } from "./support/hermetic.ts";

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

// lsc writes a value declared optional as an Option whatever the project's strictNullChecks says, so the subset reads
// types with strictNullChecks on: in a project without it, an optional number is still no string slice's bound. That
// holds inside withSharedLscPrograms too, after the project's own program, read without the option, is loaded there.
test("in a project without strictNullChecks, a string's slice at an optional number or a Map's get is still refused", async () => {
    const folder = temporary("pdd-kit-faithful-loose-");
    writeFileSync(join(folder, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: false, strictNullChecks: false, target: "ESNext", module: "NodeNext", moduleResolution: "NodeNext" }, include: ["*.ts"] }));
    const unit = join(folder, "unit.ts");
    writeFileSync(unit, lines("export function f(s: string, a: number | undefined, m: Map<string, number>): string {", "  return s.slice(a, 2) + s.slice(m.get(\"k\"));", "}"));
    const refused = () => {
        const program = faithfulProgram({ ts, Project }, unit);
        const found = faithfulProblems(ts, program, program.getSourceFile(unit), faithfulSubset, faithfulSubset.lsc);
        return found.filter(problem => problem.construct === "property").map(problem => [problem.line, /slices a string at `([^`]*)`/.exec(problem.detail)?.[1]]);
    };
    const expected = [[2, "a"], [2, "m.get(\"k\")"]];
    assert.deepEqual(refused(), expected);
    await withSharedLscPrograms(async () => {
        lscProgram({ ts, Project }, unit);
        assert.deepEqual(refused(), expected, "with the project's own program loaded first");
    });
});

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
    assert.deepEqual(Object.keys(entryCases).sort(), faithfulSubset.entries.filter(entry => !entry.clause).map(entry => entry.id).sort());
    assert.deepEqual(Object.keys(clauseCases).sort(), faithfulSubset.entries.filter(entry => entry.clause).map(entry => entry.id).sort());
    for (const entry of faithfulSubset.entries) assert.ok(entry.clause ? entry.family === "clauses" : entry.family in families, `${entry.id}'s family ${entry.family} has no programs`);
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

/** What faithful.mjs admits in `source` only because a `//@` annotation holds. */
const found = (source: string) => {
    const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { strict: true, target: ts.ScriptTarget.ESNext, lib: ["lib.esnext.d.ts"], allowImportingTsExtensions: true, noEmit: true } });
    project.createSourceFile("/case.ts", source);
    const program = project.getProgram().compilerObject;
    return faithfulAssumptions(ts, program, program.getSourceFile("/case.ts"), faithfulSubset, faithfulSubset.lsc);
};

/** The same, as `line kind text`. */
const assumptions = (source: string) => {
    return found(source).map(assumption => `${assumption.line} ${assumption.annotations.map(annotation => `${annotation.kind} ${annotation.text}`).join(" & ")}`);
};

test("an admission that rests on //@ requires or a callee's //@ ensures is an assumption naming annotations that are enough together; one a guard shows is none", () => {
    const viaRequires = "export function f(xs: number[], i: number): number {\n  //@ requires 0 <= i && i < xs.length\n  return xs[i]!;\n}\n";
    assert.deepEqual(problems(viaRequires), []);
    assert.deepEqual(assumptions(viaRequires), ["3 requires 0 <= i && i < xs.length"]);
    const viaEnsures = [
        "function last(xs: number[]): number {", "  //@ ensures \\result < xs.length", "  //@ ensures \\result >= 0", "  return xs.length > 0 ? xs.length - 1 : 0;", "}",
        "export function f(xs: number[]): number {", "  if (xs.length === 0) return 0;", "  const k = last(xs);", "  return xs[k]!;", "}", "",
    ].join("\n");
    assert.deepEqual(problems(viaEnsures), []);
    assert.deepEqual(assumptions(viaEnsures), ["9 ensures \\result < xs.length & ensures \\result >= 0"]);
    // Of two interchangeable bounds, one is named, beside the bound that is needed: together they are enough.
    const interchangeable = "export function f(xs: number[], i: number): number {\n  //@ requires 0 <= i\n  //@ requires i < xs.length\n  //@ requires xs.length > i\n  return xs[i]!;\n}\n";
    assert.deepEqual(problems(interchangeable), []);
    assert.deepEqual(assumptions(interchangeable), ["5 requires 0 <= i & requires xs.length > i"]);
    assert.deepEqual(problems("export function f(xs: number[], i: number): number {\n  //@ requires 0 <= i\n  //@ requires xs.length > i\n  return xs[i]!;\n}\n"), []);
    const viaGuard = "export function f(xs: number[], i: number): number {\n  //@ requires 0 <= i\n  if (i < xs.length) return xs[i]!;\n  return 0;\n}\n";
    assert.deepEqual(problems(viaGuard), []);
    assert.deepEqual(assumptions(viaGuard), ["3 requires 0 <= i"]);
    // Two nodes of one line that rest on the same annotation, a subtraction and the read it indexes, are one line of report.
    const oneLine = "export function f(xs: number[], i: number): number {\n  //@ type i nat\n  //@ requires 1 <= i && i <= xs.length\n  return xs[i - 1]!;\n}\n";
    assert.deepEqual(problems(oneLine), []);
    assert.deepEqual(assumptions(oneLine), ["4 requires 1 <= i && i <= xs.length", "4 requires 1 <= i && i <= xs.length"]);
    assert.deepEqual(assumptionMessages(found(oneLine)).map(line => line.line), [4]);
    // A loop's //@ invariant is an annotation too: an admission that rests only on one names it, and a guard that shows the
    // same bound leaves none.
    const viaInvariant = [
        "export function f(s: string): number {", "  //@ type depth nat", "  //@ type at nat", "  let depth = 1;", "  let at = 0;",
        "  while (at < s.length) {", "    //@ invariant depth >= 1", "    //@ decreases s.length - at", "    if (s.slice(at, at + 1) === \"(\") depth = depth + 1;",
        "    else depth = depth - 1;", "    at = at + 1;", "  }", "  return depth;", "}", "",
    ].join("\n");
    assert.deepEqual(problems(viaInvariant), []);
    // The assignment and the subtraction it holds each rest on it, and report prints one line for them.
    assert.deepEqual(assumptions(viaInvariant), ["10 invariant depth >= 1", "10 invariant depth >= 1"]);
    assert.deepEqual(assumptionMessages(found(viaInvariant)).map(line => line.line), [10]);
    const invariantAndGuard = viaInvariant.replace("    else depth = depth - 1;", "    else if (depth > 0) depth = depth - 1;");
    assert.deepEqual(problems(invariantAndGuard), []);
    assert.deepEqual(assumptions(invariantAndGuard), []);
    const guardOnly = "export function f(xs: number[], i: number): number {\n  if (0 <= i && i < xs.length) return xs[i]!;\n  return 0;\n}\n";
    assert.deepEqual(problems(guardOnly), []);
    assert.deepEqual(assumptions(guardOnly), []);
});

test("math-floor refuses Math.floor where a declaration file types its result as other than a number", () => {
    const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { strict: true, target: ts.ScriptTarget.ESNext, lib: ["lib.esnext.d.ts"], allowImportingTsExtensions: true, noEmit: true } });
    project.createSourceFile("/math.d.ts", "interface Math {\n  floor(x: number): string;\n}\n");
    project.createSourceFile("/case.ts", "export function f(n: number): string {\n  //@ type n nat\n  return Math.floor(n / 2);\n}\n");
    const program = project.getProgram().compilerObject;
    const found = faithfulProblems(ts, program, program.getSourceFile("/case.ts"), faithfulSubset, faithfulSubset.lsc);
    assert.ok(found.some(problem => problem.construct === "math-floor"), JSON.stringify(found));
});

test("every entry is needed: without it, what it admits is refused", () => {
    for (const [id, cases] of Object.entries(entryCases)) {
        const without = { ...faithfulSubset, entries: faithfulSubset.entries.filter(entry => entry.id !== id) };
        assert.ok(cases.admits.some(source => problems(source, without, id === "test-call" ? "/case.test.ts" : "/case.ts").length > 0), `nothing ${id} admits is refused without it`);
    }
});

test("every regression row the subset owns is refused, on its line, by the entry or syntax kind it names", () => {
    for (const [name, row] of Object.entries(regressionRows)) {
        // A row another soundness check refuses, or the Lean build of what lsc writes, is that check's to test.
        if (row.refusedBy === "union-fields" || row.refusedBy === "lean-build") continue;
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

/** The folder of the LemmaScript units the subset doesn't admit yet, one file each: its README.md says what a file holds. */
const pendingFolder = fileURLToPath(new URL("faithful-pending/", import.meta.url));

/** What a unit's file under faithful-pending/ says: its refused nodes and the open rows they wait on, and its refused clause reads. */
type PendingUnit = { count?: number; rows?: readonly string[]; clauses?: number };

/**
 * Every unit's file under faithful-pending/, by the unit it names, and what's wrong with any file, which the test of the
 * folder reports. A file's unit is packages/ and its path below the folder, without `.json`.
 */
function readPending(): { units: Map<string, PendingUnit>; problems: string[] } {
    const units = new Map<string, PendingUnit>();
    const problems: string[] = [];
    const named = new Map<string, string>();
    const walk = (folder: string) => {
        for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
            const path = join(folder, entry.name);
            const where = relative(pendingFolder, path).split("\\").join("/");
            if (entry.isDirectory()) walk(path);
            else if (!entry.isFile() || !where.endsWith(".ts.json")) {
                if (where !== "README.md") problems.push(`${where} is no unit's file: each is a unit's path below packages/, plus .json`);
            } else {
                const unit = `packages/${where.slice(0, -".json".length)}`;
                const same = named.get(unit.toLowerCase());
                if (same !== undefined) problems.push(`${where} and ${same} are files of one unit`);
                named.set(unit.toLowerCase(), where);
                let read: unknown;
                try {
                    read = JSON.parse(readFileSync(path, "utf8"));
                } catch (error) {
                    problems.push(`${where} isn't JSON: ${(error as Error).message}`);
                    continue;
                }
                const counted = (value: unknown) => value === undefined || (typeof value === "number" && Number.isSafeInteger(value) && value > 0);
                const file = read as PendingUnit;
                if (typeof read !== "object" || read === null || Array.isArray(read) || Object.keys(read).some(key => !["count", "rows", "clauses"].includes(key))
                    || !counted(file.count) || !counted(file.clauses) || (file.count === undefined) !== (file.rows === undefined)
                    || (file.rows !== undefined && (!Array.isArray(file.rows) || !file.rows.every(row => typeof row === "string")))
                    || (file.count === undefined && file.clauses === undefined)) {
                    problems.push(`${where} isn't one object of a positive count with its rows, a positive clauses, or both: ${JSON.stringify(read)}`);
                    continue;
                }
                units.set(unit, file);
            }
        }
    };
    walk(pendingFolder);
    return { units, problems };
}

const pendingUnits = readPending();

/** Each pending unit with how many of its nodes the subset refuses, and the open subset rows those refusals wait on. */
const pending: Record<string, { count: number; rows: readonly string[] }> = Object.fromEntries(
    [...pendingUnits.units].filter(([, file]) => file.count !== undefined).map(([unit, file]) => [unit, { count: file.count!, rows: file.rows! }]));

test("faithful-pending holds one well-formed file for each unit it names, and each names a LemmaScript unit of this repository", () => {
    assert.deepEqual(pendingUnits.problems, []);
    const units = new Set(unitFiles().map(file => relative(repository, file).split("\\").join("/")));
    assert.deepEqual([...pendingUnits.units.keys()].filter(unit => !units.has(unit)), [], "files of paths that are no LemmaScript unit");
});

test("every pending unit names the open subset rows its refusals wait on", () => {
    for (const [unit, { rows }] of Object.entries(pending)) {
        assert.ok(rows.length > 0, `${unit} names no row`);
        for (const row of rows) assert.match(row, /^LF-C[1-8]$/, `${unit} names ${row}, which is no open code row`);
    }
});

/** This repository's LemmaScript units: each TypeScript file under a package's src with a `//@` contract. */
function unitFiles(): string[] {
    const files: string[] = [];
    const walk = (folder: string) => {
        for (const entry of readdirSync(folder, { withFileTypes: true })) {
            const path = join(folder, entry.name);
            if (entry.isDirectory() && entry.name !== "node_modules") walk(path);
            else if (entry.isFile() && path.endsWith(".ts") && /^\s*\/\/@ (?:requires|ensures|verify|contract)\b/m.test(readFileSync(path, "utf8"))) files.push(path);
        }
    };
    for (const pkg of readdirSync(join(repository, "packages"))) walk(join(repository, "packages", pkg, "src"));
    return files;
}

test("every LemmaScript unit of this repository is inside the faithful subset, or waits on a listed rewrite", () => {
    const files = unitFiles();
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
    assert.deepEqual(refused, Object.fromEntries(Object.entries(pending).map(([unit, { count }]) => [unit, count])));
});

/** The units whose `//@` clauses the subset doesn't admit yet, each with how many reads it refuses; the list only shrinks. */
const pendingClauses: Record<string, number> = Object.fromEntries(
    [...pendingUnits.units].filter(([, file]) => file.clauses !== undefined).map(([unit, file]) => [unit, file.clauses!]));

test("every LemmaScript unit's //@ clauses are inside the faithful subset, as the pinned lsc parses them, or wait on a listed rewrite", { skip: process.env.PDD_KIT_REAL_LEMMASCRIPT === "1" ? false : "set PDD_KIT_REAL_LEMMASCRIPT=1 to read the clauses with the pinned lsc" }, async () => {
    // The pinned lsc where pdd-kit's tools folder keeps it, as CI's lemmascript clause check installs it.
    const { entry } = lscPackage(lscPin.version, join(pinnedTools, "lemmascript", lscPin.version));
    const run = promisify(execFile);
    const all = unitFiles().sort();
    const relativeOf = (file: string) => relative(repository, file).split("\\").join("/");
    // A listed unit that is gone would wait on nothing: every entry is a unit.
    for (const unit of Object.keys(pendingClauses)) assert.ok(all.map(relativeOf).includes(unit), `pendingClauses lists ${unit}, which is no LemmaScript unit`);
    // A pull request's CI reads only the units its change reaches: PDD_KIT_CLAUSE_UNITS, a JSON list of their paths from
    // the repository's root. Unset, or set to nothing, reads every unit; a list must name at least one unit, and only
    // units, so a disagreement with CI's plan about what a unit is can't leave one unread.
    const listed = process.env.PDD_KIT_CLAUSE_UNITS?.trim() ? new Set(JSON.parse(process.env.PDD_KIT_CLAUSE_UNITS) as string[]) : undefined;
    if (listed !== undefined) {
        assert.ok(listed.size > 0, "PDD_KIT_CLAUSE_UNITS lists no unit: CI runs no clause check runner then");
        for (const unit of listed) assert.ok(all.map(relativeOf).includes(unit), `PDD_KIT_CLAUSE_UNITS lists ${unit}, which is no LemmaScript unit`);
    }
    const chosen = listed === undefined ? all : all.filter(file => listed.has(relativeOf(file)));
    // CI shares the units across runners: PDD_KIT_CLAUSE_SHARD=k/n reads every n-th unit from the k-th, in path order.
    const shard = /^(\d+)\/(\d+)$/.exec(process.env.PDD_KIT_CLAUSE_SHARD ?? "1/1");
    assert.ok(shard && Number(shard[1]) >= 1 && Number(shard[1]) <= Number(shard[2]), `PDD_KIT_CLAUSE_SHARD is ${process.env.PDD_KIT_CLAUSE_SHARD}, not k/n with 1 <= k <= n`);
    const files = chosen.filter((_, index) => index % Number(shard[2]) === Number(shard[1]) - 1);
    const mine = new Set(files.map(relativeOf));
    const refused: Record<string, number> = {};
    // Each `lsc info` loads the whole tsconfig project, about 3.5 s, and lsc gives no way to reuse that load across files
    // (midspiral/LemmaScript#485), so the files share the cores: the calls only read the tree.
    let next = 0;
    const worker = async () => {
        for (let at = next++; at < files.length; at = next++) {
            const file = files[at]!;
            const { stdout } = await run(process.execPath, [entry, "info", "--typed", "--bodies", file], { cwd: dirname(file), encoding: "utf8", timeout: 300_000, maxBuffer: 1 << 28 });
            const found = clauseProblems(JSON.parse(stdout), faithfulSubset, faithfulSubset.lsc);
            if (found.length) refused[relativeOf(file)] = found.length;
        }
    };
    await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, worker));
    assert.deepEqual(refused, Object.fromEntries(Object.entries(pendingClauses).filter(([unit]) => mine.has(unit))));
});

test("lsc's typed IR splits a clause into the conjuncts of its && chain, through parentheses and never inside quotes, as lsc 0.6.19 does", () => {
    // Each count is what lsc info --typed --bodies gave for a //@ requires, ensures and invariant of that text at the pin.
    const counted: [string, number][] = [
        ["a > 0 && (b > 0 || c > 0)", 2], ["a > 0 ==> b > 0 && c > 0", 1], ["forall(k: nat, k < a && k < b) && c > 0", 2],
        ["a > 0 || b > 0 && c > 0", 1], ["a > 0 && b > 0 && c > 0", 3], ["(a > 0 && b > 0)", 2],
        ["a > 0 ? b > 0 && c > 0 : c > 0", 1], ["xs[a > 0 && b > 0 ? 0 : 1] === 1 && c > 0", 2],
        // lsc flattens a conjunction in parentheses into its chain, and quotes are text.
        ["a > 0 && (b > 0 && c > 0)", 3], ["((a > 0 && b > 0) && (c > 0 && a > 1))", 4], ["(s === \"a)\" && b > 0)", 2],
        ["!(a > 0 && b > 0) && c > 0", 2], ["(a > 0 && b > 0) || c > 0", 1], ["s === \"x && y\" && a > 0", 2],
        ["(a > 0) && ((b > 0))", 2], ["a > 0 && (b > 0 || c > 0 && a > 1)", 2],
    ];
    assert.deepEqual(counted.map(([text]) => [text, conjunctCount(text)]), counted);
});

test("every clause lsc extract reads is in lsc's typed IR: a function, its requires and ensures, each loop's invariants and the asserts", () => {
    const extracted = [{ name: "f", requires: ["0 <= i && i < xs.length"], ensures: ["\\result >= 0"], body: [{ kind: "while", invariants: ["s <= 3 && s >= 0"], body: [{ kind: "assert", expr: "s === 3" }] }] }];
    const clause = { kind: "bool", value: true, ty: { kind: "bool" } };
    const typed = (change: Record<string, unknown> = {}, loop: Record<string, unknown> = {}) => ({ functions: [{ name: "f", requires: [clause, clause], ensures: [clause], body: [{ kind: "while", cond: clause, invariants: [clause, clause], decreases: null, doneWith: null, body: [{ kind: "assert", expr: clause }], ...loop }], ...change }] });
    assert.deepEqual(clauseEvidenceProblems(typed(), extracted), []);
    for (const info of [typed({ ensures: [] }), typed({ requires: [clause] }), typed({}, { invariants: [clause] }), typed({}, { body: [] }), typed({ name: "g" })]) {
        const found = clauseEvidenceProblems(info, extracted);
        assert.equal(found.length, 1, JSON.stringify(info));
        assert.equal(found[0]!.construct, "lsc info");
    }
});

test("an optional chain's index step in a clause is an element read of the value before it, refused unless shown in range, and its steps are never read as expressions of their own", () => {
    const int = { kind: "int" };
    const bool = { kind: "bool" };
    const maybe = (inner: object) => ({ kind: "nullish", inner });
    const xs = { kind: "var", name: "xs", ty: maybe({ kind: "array", elem: int }) };
    const chain = (...steps: object[]) => ({ kind: "optChain", obj: xs, chain: steps, ty: maybe(int) });
    const clause = (read: object) => ({ functions: [{ name: "f", requires: [], ensures: [{ kind: "binop", op: "===", left: read, right: { kind: "num", value: 3, ty: int }, ty: bool }], body: [] }] });
    const zero = { kind: "num", value: 0, ty: int };
    const indexed = clauseProblems(clause(chain({ kind: "index", idx: zero, ty: maybe(int) })), faithfulSubset, faithfulSubset.lsc);
    assert.deepEqual(indexed.map(problem => [problem.construct, problem.read]), [["clause-element-read", "?.[0]"]]);
    // A step's own expressions are read as any other: here a subtraction of natural numbers inside the index.
    const nat = { kind: "nat" };
    const less = { kind: "binop", op: "-", left: { kind: "var", name: "n", ty: nat }, right: { kind: "num", value: 1, ty: nat }, ty: nat };
    assert.ok(clauseProblems(clause(chain({ kind: "index", idx: less, ty: maybe(int) })), faithfulSubset, faithfulSubset.lsc).some(problem => problem.construct === "clause-subtraction"));
    // An optional receiver, as lsc keeps one with `fromNullish`, is unwrapped as a nullish one is: an array's element and a
    // string's character read on it are refused too.
    const optional = (inner: object, extra: object = {}) => ({ kind: "optional", inner, ...extra });
    for (const [ty, construct] of [[optional({ kind: "array", elem: int }, { fromNullish: true }), "clause-element-read"], [optional({ kind: "string" }), "clause-element-read"]] as const) {
        const read = { kind: "optChain", obj: { kind: "var", name: "xs", ty }, chain: [{ kind: "index", idx: zero, ty: maybe(int) }], ty: maybe(int) };
        assert.deepEqual(clauseProblems(clause(read), faithfulSubset, faithfulSubset.lsc).map(problem => problem.construct), [construct], JSON.stringify(ty));
    }
    // A field's or a call's step reads no element.
    assert.deepEqual(clauseProblems(clause(chain({ kind: "field", name: "length", ty: int })), faithfulSubset, faithfulSubset.lsc), []);
    assert.deepEqual(clauseProblems(clause(chain({ kind: "call", args: [zero], ty: int, callKind: "method" })), faithfulSubset, faithfulSubset.lsc), []);
});

test("a biconditional's facts are about the names it reads: a quantifier that binds one of them again hides them, and one that doesn't keeps them", () => {
    // lsc names a quantifier's name that shadows another p', so this IR binds p again by hand.
    const bool = { kind: "bool" };
    const nat = { kind: "nat" };
    const str = { kind: "string" };
    const v = (name: string, ty: object) => ({ kind: "var", name, ty });
    const xs = v("xs", { kind: "array", elem: str });
    const plusOne = (e: object) => ({ kind: "binop", op: "+", left: e, right: { kind: "num", value: 1, ty: nat }, ty: nat });
    const iff = { kind: "binop", op: "<==>", left: v("b", bool), right: { kind: "binop", op: "<", left: plusOne(v("p", nat)), right: { kind: "field", obj: xs, field: "length", ty: nat, isDiscriminant: false }, ty: bool }, ty: bool };
    const read = { kind: "binop", op: "===", left: { kind: "index", obj: xs, idx: plusOne(v("p", nat)), ty: str }, right: v("y", str), ty: bool };
    const under = (binder: string) => ({ kind: "forall", var: binder, varTy: nat, body: { kind: "binop", op: "==>", left: { kind: "binop", op: "<", left: v(binder, nat), right: { kind: "num", value: 3, ty: nat }, ty: bool }, right: { kind: "binop", op: "==>", left: v("b", bool), right: read, ty: bool }, ty: bool }, ty: bool });
    const ensures = (clauses: object[]) => ({ functions: [{ name: "f", requires: [], ensures: clauses, body: [] }] });
    // (b <==> p + 1 < xs.length) && forall(q, q < 3 ==> (b ==> xs[p + 1] === y)): the parameter p's fact holds inside.
    assert.deepEqual(clauseProblems(ensures([iff, under("q")]), faithfulSubset, faithfulSubset.lsc), []);
    // ... and forall(p, ...) reads a new p, which the biconditional says nothing of.
    assert.deepEqual(clauseProblems(ensures([iff, under("p")]), faithfulSubset, faithfulSubset.lsc).map(problem => [problem.construct, problem.read]), [["clause-element-read", "xs[p + 1]"]]);
    // Without the biconditional, the read is refused either way.
    assert.deepEqual(clauseProblems(ensures([under("q")]), faithfulSubset, faithfulSubset.lsc).map(problem => [problem.construct, problem.read]), [["clause-element-read", "xs[p + 1]"]]);
});

test("a typed IR with no function list, or a function with no clause lists or body, or a loop with no invariant list or an assert with no clause, or a clause that isn't an expression, is refused, not read as no clauses", () => {
    const loop = (stmt: object) => ({ functions: [{ name: "f", requires: [], ensures: [], body: [stmt] }] });
    const clauses = (lists: object) => ({ functions: [{ name: "f", requires: [], ensures: [], body: [], ...lists }] });
    const extracted = [{ name: "f", requires: [], ensures: [], body: [] }];
    const bool = { kind: "bool" };
    const int = { kind: "int" };
    const truth = { kind: "bool", value: true, ty: bool };
    const name = (named: string) => ({ kind: "var", name: named, ty: int });
    const forall = (body: object) => ({ kind: "forall", var: "k", varTy: { kind: "nat" }, body, ty: bool });
    for (const info of [{}, { functions: "none" }, { functions: [{ name: "f" }] }, { functions: [{ name: "f", requires: [], ensures: [] }] }, null, loop({ kind: "while", body: [] }), loop({ kind: "assert" }),
        clauses({ requires: [null] }), clauses({ ensures: [{ value: true }] }), loop({ kind: "while", invariants: [3], body: [] }), loop({ kind: "assert", expr: {} }),
        // A kind that isn't one of the pinned lsc's expressions, even a type's or a statement's, is no clause it reads.
        clauses({ requires: [{ kind: "bogus" }] }), clauses({ ensures: [{ kind: "nat" }] }), loop({ kind: "while", invariants: [{ kind: "let" }], body: [] }), loop({ kind: "assert", expr: { kind: "result" } }),
        // A node of a kind lsc's typed IR defines but without the fields that kind has, at a clause's top or anywhere inside one.
        clauses({ requires: [{ kind: "bool", ty: bool }] }), clauses({ requires: [{ kind: "binop", op: "&&", left: truth, ty: bool }] }),
        clauses({ ensures: [{ kind: "call", fn: name("g"), args: "x", ty: bool, callKind: "pure" }] }),
        clauses({ requires: [forall({ kind: "binop", op: "<", left: name("k"), right: { kind: "num", ty: int }, ty: bool })] }),
        clauses({ requires: [forall({ kind: "binop", op: "<", left: { kind: "var", name: "k", ty: { kind: "bogus" } }, right: name("n"), ty: bool })] }),
        loop({ kind: "if", cond: truth, then: [{ kind: "assert", expr: truth }], else: "none" }),
        // Nor with a field its kind doesn't have, which a check that reads that field of any node would read unchecked.
        loop({ kind: "while", cond: truth, invariants: [], decreases: null, doneWith: null, body: [], cases: "none" }), clauses({ requires: [{ ...truth, body: truth }] }),
        // A field named as the shape spells an optional one, with its `?`, is no field of the node either.
        clauses({ requires: [{ kind: "var", name: "x", ty: int, "freshClone?": { kind: "binop", op: "&&" } }] })]) {
        const found = clauseProblems(info, faithfulSubset, faithfulSubset.lsc);
        assert.equal(found.length, 1, JSON.stringify(info));
        assert.equal(found[0]!.construct, "lsc info");
        // The check that lsc's typed IR holds every clause lsc extract reads runs first, and refuses it alike.
        assert.deepEqual(clauseEvidenceProblems(info, extracted), found, JSON.stringify(info));
    }
    assert.deepEqual(clauseProblems({ functions: [{ name: "f", requires: [], ensures: [], body: [] }] }, faithfulSubset, faithfulSubset.lsc), []);
    // Whole, the same clause is read.
    const whole = clauses({ requires: [forall({ kind: "binop", op: "<", left: name("k"), right: { kind: "num", value: 0, ty: int }, ty: bool })] });
    assert.deepEqual(clauseEvidenceProblems(whole, [{ name: "f", requires: ["forall(k: nat, k < 0)"], ensures: [], body: [] }]), []);
});
