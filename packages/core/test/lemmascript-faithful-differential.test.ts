import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { clauseProblems } from "../src/backends/lemmascript/faithful.mjs";
import { lscHome, lscPackage } from "../src/backends/lemmascript/lsc-package.ts";
import { lscPin } from "../src/backends/lemmascript/pins.ts";
import { temporary } from "./support/hermetic.ts";
import { clauseCases, clauseFamily, families, notBuilt, regressionRows, type Call, type Value } from "./support/faithful-cases.ts";

/**
 * Node against Lean: each differential family's programs, and each regression row, run through Node and through the
 * Lean the pinned lsc generates from them, on the same inputs. A family backs the faithful subset's entries that name
 * it: any call whose answers differ fails the test, and so does a family whose Lean doesn't build. A row records what
 * the pinned lsc does with its mistranslation (diverges, agrees, or fails to build), and fails when a pin changes it,
 * so the subset is looked at again; a row whose mistranslation a pin fixed stays refused until a pull request of its
 * own admits it.
 *
 * It needs the pinned lsc where pdd-kit installs it (the entry the CLI runs, checked the same way), lake on PATH, and a
 * LemmaScript checkout at the pinned commit whose library is built: PDD_KIT_REAL_LEMMASCRIPT=1, and
 * PDD_KIT_LEMMASCRIPT_CHECKOUT naming the checkout. The proofs-lemmascript CI job runs it after it builds the proofs.
 * A tool that can't start, is stopped or times out fails the test: that is the harness failing, never evidence.
 */

const subset = JSON.parse(await readFile(new URL("../src/backends/lemmascript/faithful-subset.json", import.meta.url), "utf8")) as { lsc: { version: string; commit: string }; entries: { id: string; family: string; clause?: boolean }[]; minimumCases: number };
const checkout = process.env.PDD_KIT_LEMMASCRIPT_CHECKOUT;
// Asked for and unable to run is a failure, never a skip: a CI job that sets the variable must run the evidence.
const skip = process.env.PDD_KIT_REAL_LEMMASCRIPT === "1" ? false : "set PDD_KIT_REAL_LEMMASCRIPT=1 to run Node against the pinned lsc's Lean";

/** Runs a tool to its end. One that can't start, is stopped by a signal or times out throws: the harness failed. */
function tool(command: string, args: readonly string[], options: SpawnSyncOptions & { timeout: number }): { status: number; stdout: string; stderr: string } {
    const result = spawnSync(command, args, { maxBuffer: 1 << 28, ...options, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const shown = `${basename(command)} ${args.join(" ")}`;
    if (result.error !== undefined) throw new Error(`${shown} didn't run to its end, so the harness failed: ${result.error.message}`);
    if (result.status === null) throw new Error(`${shown} was stopped by ${result.signal ?? "a signal"}, so the harness failed`);
    return { status: result.status, stdout: result.stdout as string, stderr: result.stderr as string };
}

/** The pinned lsc's entry, as the CLI runs it: the lemmascript package pdd-kit installs, checked by lscPackage. */
const lscEntry = () => lscPackage(lscPin.version, lscHome()).entry;

/** Runs the pinned lsc with `args` in `cwd`. */
const lsc = (args: readonly string[], cwd: string, timeout = 300_000) => tool(process.execPath, [lscEntry(), ...args], { cwd, timeout, env: { ...process.env, LSC_RUN_LOG: "false" } });

/**
 * Fails unless the evidence is made by the translator the subset was checked against: the pinned lsc's entry, at the
 * version and commit faithful-subset.json records, and a LemmaScript checkout at that commit whose tracked files are
 * its own (setup writes lakefile.lean).
 */
function needTools() {
    assert.deepEqual({ version: subset.lsc.version, commit: subset.lsc.commit }, { version: lscPin.version, commit: lscPin.commit }, "faithful-subset.json was checked against another lsc than the pinned one");
    assert.ok(checkout && existsSync(join(checkout, "LemmaScript")), "PDD_KIT_LEMMASCRIPT_CHECKOUT names no LemmaScript checkout");
    const version = lsc(["version"], checkout, 60_000);
    assert.equal(version.status, 0, `the pinned lsc's version didn't print: ${version.stderr}`);
    assert.equal(version.stdout.trim(), lscPin.version, `the pinned lsc's entry prints version ${version.stdout.trim()}, not ${lscPin.version}`);
    const git = (...args: string[]) => {
        const ran = tool("git", ["-c", "submodule.recurse=false", "-C", checkout, ...args], { timeout: 60_000 });
        assert.equal(ran.status, 0, `git ${args.join(" ")} in the LemmaScript checkout failed: ${ran.stderr}`);
        return ran.stdout.trim();
    };
    assert.equal(git("rev-parse", "HEAD"), lscPin.commit, `the LemmaScript checkout isn't at ${lscPin.commit}, the commit of lsc ${lscPin.version}'s tag`);
    assert.equal(git("diff", "--ignore-submodules=all", "--name-only", "HEAD", "--", ":(exclude)lakefile.lean"), "", `the LemmaScript checkout's tracked files differ from ${lscPin.commit}`);
}

// ── Values: as Lean writes them, and as Lean prints them ─────────────────────────────────────────────────────────────

/** `value` as a Lean term. */
function leanTerm(value: Value): string {
    if (value === undefined) return "none";
    if (typeof value === "number" || typeof value === "bigint") return value < 0 ? `(${value})` : String(value);
    if (typeof value === "boolean") return String(value);
    if (typeof value === "string") return leanString(value);
    if (Array.isArray(value)) return `#[${value.map(leanTerm).join(", ")}]`;
    if ("some" in value) return `(some ${leanTerm(value.some as Value)})`;
    if ("variant" in value && "of" in value && typeof value.variant === "string") return `${value.of as string}.${value.variant}`;
    return `{ ${Object.entries(value).map(([field, item]) => `${field} := ${leanTerm(item)}`).join(", ")} }`;
}

const leanString = (text: string) => `"${[...text].map(char => char === "\\" ? "\\\\" : char === "\"" ? "\\\"" : char === "\n" ? "\\n" : char === "\t" ? "\\t" : char).join("")}"`;

/** `value` as Node gets it: an optional's value or nothing, a union member's string. */
function nodeValue(value: Value): unknown {
    if (value === undefined || typeof value !== "object") return value;
    if (Array.isArray(value)) return value.map(nodeValue);
    if ("some" in value) return nodeValue(value.some as Value);
    if ("variant" in value && "of" in value && typeof value.variant === "string") return value.variant;
    return Object.fromEntries(Object.entries(value).map(([field, item]) => [field, nodeValue(item)]));
}

/** What Lean's `repr` prints, read back: numbers, strings, booleans, arrays, options, structures and constructors. */
export function readRepr(text: string): unknown {
    let at = 0;
    const space = () => { while (/\s/.test(text[at] ?? "")) at++; };
    const expect = (token: string) => {
        space();
        if (!text.startsWith(token, at)) throw new Error(`expected ${token} at ${at} in ${text}`);
        at += token.length;
    };
    const value = (): unknown => {
        space();
        const rest = text.slice(at);
        if (rest.startsWith("(")) { at++; const inner = value(); expect(")"); return inner; }
        if (rest.startsWith("#[")) {
            at += 2;
            const items: unknown[] = [];
            space();
            if (text[at] === "]") { at++; return items; }
            for (;;) { items.push(value()); space(); if (text[at] === ",") { at++; continue; } expect("]"); return items; }
        }
        if (rest.startsWith("{")) {
            at++;
            const record: Record<string, unknown> = {};
            for (;;) {
                space();
                const name = /^[A-Za-z_][\w']*/.exec(text.slice(at))?.[0];
                if (!name) throw new Error(`expected a field at ${at} in ${text}`);
                at += name.length;
                expect(":=");
                record[name] = value();
                space();
                if (text[at] === ",") { at++; continue; }
                expect("}");
                return record;
            }
        }
        if (rest.startsWith("\"")) {
            let out = "";
            at++;
            while (text[at] !== "\"") {
                if (at >= text.length) throw new Error(`an unclosed string in ${text}`);
                if (text[at] === "\\") {
                    const escape = text[at + 1]!;
                    const simple: Record<string, string> = { "\\": "\\", "\"": "\"", "n": "\n", "t": "\t", "r": "\r", "'": "'" };
                    if (escape in simple) { out += simple[escape]; at += 2; continue; }
                    if (escape === "x") { out += String.fromCharCode(parseInt(text.slice(at + 2, at + 4), 16)); at += 4; continue; }
                    if (escape === "u") { const close = text.indexOf("}", at); out += String.fromCodePoint(parseInt(text.slice(at + 3, close), 16)); at = close + 1; continue; }
                    throw new Error(`an escape \\${escape} in ${text}`);
                }
                const char = String.fromCodePoint(text.codePointAt(at)!);
                out += char;
                at += char.length;
            }
            at++;
            return out;
        }
        const number = /^-?\d+/.exec(rest)?.[0];
        // Lean prints every integer alike: one past JavaScript's safe integers is a bigint's, read whole.
        if (number !== undefined) { at += number.length; return Number.isSafeInteger(Number(number)) ? Number(number) : BigInt(number); }
        const name = /^[A-Za-z_«][\w'.«»-]*/.exec(rest)?.[0];
        if (name === undefined) throw new Error(`can't read ${rest} in ${text}`);
        at += name.length;
        if (name === "true" || name === "false") return name === "true";
        if (name === "none") return undefined;
        if (name === "some") return value();
        // A string-literal union's member, as `Type.member`: the member's string.
        return name.slice(name.lastIndexOf(".") + 1).replace(/[«»]/g, "");
    };
    const out = value();
    space();
    if (at !== text.length) throw new Error(`left over ${text.slice(at)} in ${text}`);
    return out;
}

// ── Running both ─────────────────────────────────────────────────────────────────────────────────────────────────────

type Program = { name: string; source: string; files?: Record<string, string>; file?: string; calls: readonly Call[]; leanArgs?: string };
type Answer = { node: unknown; lean?: unknown; leanError?: string };

/** What Lean prints when it won't run an `#eval` because a definition it uses didn't build. */
const sorryAbort = "Aborting evaluation since the expression depends on the 'sorry' axiom";

/**
 * Reads Lean's run of the generated file `text` (at `file`), which printed each call's answer after its
 * `@@<program>:<call>` marker: each call's answer, or, for a call Lean wouldn't run, its program's build errors, one a
 * line. Every error must be accounted for, or this throws, as the harness failing:
 * - an error outside the generated file or outside every program;
 * - an error at a call's line other than Lean aborting it for a definition that didn't build;
 * - a call with an answer and an error, or with neither;
 * - a call aborted in a program with no build error, or a build error in a program whose calls all answered;
 * - a failed run with no error, or a run that answered no call at all.
 */
export function readLean(text: string, output: string, failed: boolean, file: string): Map<string, { printed?: string; leanError?: string }> {
    const lines = text.split("\n");
    const ranges = new Map<number, [number, number]>();
    const callAt = new Map<number, string>();
    lines.forEach((line, number) => {
        const open = /^namespace P(\d+)$/.exec(line);
        const close = /^end P(\d+)$/.exec(line);
        const call = /^#eval IO\.println \("@@(\d+:\d+) /.exec(line);
        if (open) ranges.set(Number(open[1]), [number + 1, Infinity]);
        if (close) ranges.get(Number(close[1]))![1] = number + 1;
        if (call) callAt.set(number + 1, call[1]!);
    });
    const printed = new Map<string, string>();
    for (const line of output.split("\n")) {
        const match = /^@@(\d+:\d+) (.*)$/.exec(line);
        if (match) printed.set(match[1]!, match[2]!);
    }
    if (printed.size === 0) throw new Error(`Lean answered no call, so the harness failed:\n${output.slice(-2000)}`);
    const aborted = new Set<string>();
    const builds = new Map<number, string[]>();
    for (const line of output.split("\n").filter(found => /: error\b/.test(found))) {
        const match = /^(.*):(\d+):\d+: error(?:\([\w.]+\))?:?(.*)$/.exec(line);
        if (match === null || match[1] !== file) throw new Error(`Lean reported an error outside the generated file, so the harness failed: ${line}`);
        const [at, message] = [Number(match[2]), match[3]!.trim()];
        const call = callAt.get(at);
        if (call !== undefined) {
            if (!message.startsWith(sorryAbort)) throw new Error(`Lean reported an error at call ${call} other than aborting it for a definition that didn't build, so the harness failed: ${message}`);
            aborted.add(call);
            continue;
        }
        const program = [...ranges].find(([, [from, to]]) => at >= from && at <= to)?.[0];
        if (program === undefined) throw new Error(`Lean reported an error outside every program, so the harness failed: line ${at}: ${message}`);
        builds.set(program, [...builds.get(program) ?? [], message]);
    }
    if (failed && aborted.size === 0 && builds.size === 0) throw new Error(`Lean failed with no error in the generated file, so the harness failed:\n${output.slice(-2000)}`);
    const read = new Map<string, { printed?: string; leanError?: string }>();
    for (const call of callAt.values()) {
        const program = Number(call.split(":")[0]);
        const answer = printed.get(call);
        if (answer !== undefined && aborted.has(call)) throw new Error(`Lean both answered call ${call} and aborted it, so the harness failed`);
        if (answer !== undefined) read.set(call, { printed: answer });
        else if (!aborted.has(call)) throw new Error(`Lean gave call ${call} no answer and no error at its line, so the harness failed`);
        else if (!builds.get(program)?.length) throw new Error(`Lean aborted call ${call} with no build error in its program, so the harness failed`);
        else read.set(call, { leanError: [...new Set(builds.get(program))].join("\n") });
    }
    for (const program of builds.keys()) {
        if (![...aborted].some(call => Number(call.split(":")[0]) === program)) throw new Error(`Lean reported build errors in program ${program}, whose calls all answered, so the harness failed: ${builds.get(program)!.join("; ")}`);
    }
    return read;
}

/**
 * Runs `programs` through Node and through the Lean the pinned lsc generates: each in a folder of its own for `lsc gen`,
 * then all of them in one Lean file, each in a namespace of its own, with one `#eval` per call printing its method's
 * answer after a marker. Returns each call's two answers, by program and call, and what failed to generate.
 */
async function run(programs: readonly Program[]): Promise<{ answers: Map<string, Answer[]>; generation: Map<string, string> }> {
    const root = temporary("pdd-kit-faithful-");
    try {
        const imports = new Set<string>(["import LemmaScript"]);
        const bodies: string[] = [];
        const generation = new Map<string, string>();
        const answers = new Map<string, Answer[]>();
        for (const [index, program] of programs.entries()) {
            const folder = join(root, `p${index}`);
            const file = program.file ?? "case.ts";
            await mkdir(folder, { recursive: true });
            for (const [name, text] of Object.entries(program.files ?? {})) await writeFile(join(folder, name), text);
            await writeFile(join(folder, file), program.source);
            const module = await import(pathToFileURL(join(folder, file)).href) as Record<string, (...args: unknown[]) => unknown>;
            answers.set(program.name, program.calls.map(([name, args]) => {
                try {
                    return { node: module[name]!(...args.map(nodeValue)) };
                } catch (error) {
                    return { node: `throws ${error instanceof Error ? error.constructor.name : "a value"}` };
                }
            }));
            const generated = lsc(["gen", "--backend=lean", file], folder);
            if (generated.status !== 0) {
                // A refusal is lsc's own ERROR line; a crash, or a failure with nothing said, is the harness failing.
                const said = `${generated.stderr}\n${generated.stdout}`.trim();
                if (!/^ERROR: /m.test(said) || /^\s+at /m.test(said)) throw new Error(`lsc gen failed on ${program.name} with no ERROR line of its own, so the harness failed:\n${said.slice(-2000)}`);
                generation.set(program.name, said);
                continue;
            }
            const stem = basename(file, ".ts");
            const written = [`${stem}.types.lean`, `${stem}.def.lean`].filter(name => existsSync(join(folder, name)));
            const text = (await Promise.all(written.map(name => readFile(join(folder, name), "utf8")))).join("\n");
            const kept: string[] = [];
            for (const line of text.split("\n")) {
                if (/^import /.test(line)) { if (!line.includes(`«${stem}.`)) imports.add(line.trim()); }
                else kept.push(line);
            }
            const evals = program.calls.map(([name, args], call) => `#eval IO.println ("@@${index}:${call} " ++ (match (${name} ${program.leanArgs ?? args.map(leanTerm).join(" ")}) with | some v => Std.Format.pretty (repr v) 100000 | none => "<none>"))`);
            bodies.push(`namespace P${index}`, ...kept, ...evals, `end P${index}`, "");
        }
        const lean = join(root, "Faithful.lean");
        const text = [...imports, "", ...bodies].join("\n");
        await writeFile(lean, text);
        const ran = tool("lake", ["env", "lean", lean], { cwd: checkout!, timeout: 1_800_000 });
        const read = readLean(text, `${ran.stdout}\n${ran.stderr}`, ran.status !== 0, lean);
        for (const [index, program] of programs.entries()) {
            // lsc refused it, so it has no Lean to answer: the caller reads the refusal.
            if (generation.has(program.name)) continue;
            for (const [call, answer] of answers.get(program.name)!.entries()) {
                const got = read.get(`${index}:${call}`);
                if (got === undefined) throw new Error(`Lean said nothing of ${program.name}'s call ${call}, so the harness failed`);
                if (got.leanError !== undefined) answer.leanError = got.leanError;
                else if (got.printed === "<none>") answer.leanError = "<none>";
                else answer.lean = readRepr(got.printed!);
            }
        }
        return { answers, generation };
    } finally {
        if (process.env.PDD_KIT_FAITHFUL_KEEP === undefined) await rm(root, { recursive: true, force: true });
        else process.stderr.write(`kept ${root}\n`);
    }
}

/** `value` as JSON, a bigint written as its digits and `n`. */
const json = (value: unknown) => JSON.stringify(value, (_key, item: unknown) => typeof item === "bigint" ? `${item}n` : item);

/** A call as the list of unbuilt calls names it: the function and its arguments as JSON. */
const callKey = ([name, args]: Call) => `${name}(${args.map(arg => json(arg) ?? "undefined").join(", ")})`;

/**
 * Node's answer as Lean's reads back: JavaScript's -0, which Lean's integers don't have and `===` doesn't tell from 0,
 * as 0, and a bigint as the integer Lean prints, a number when it is a safe integer.
 */
const noNegativeZero = (value: unknown): unknown => Object.is(value, -0) ? 0 : typeof value === "bigint" ? (Number.isSafeInteger(Number(value)) ? Number(value) : value) : Array.isArray(value) ? value.map(noNegativeZero) : value !== null && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([field, item]) => [field, noNegativeZero(item)])) : value;

/**
 * The calls whose answers differ, each as one line. A call whose Lean doesn't build gave no answer and is no difference:
 * Lean that doesn't build proves nothing. A method that returns `none` is one, since Node returned.
 */
function differences(program: Program, answers: readonly Answer[]): string[] {
    const out: string[] = [];
    for (const [call, answer] of answers.entries()) {
        const [name, args] = program.calls[call]!;
        const shown = `${name}(${args.map(arg => json(nodeValue(arg))).join(", ")})`;
        if (answer.leanError === "<none>") out.push(`${shown}: Lean's method gave none, Node ${json(answer.node)}`);
        else if (answer.leanError !== undefined) continue;
        else {
            try {
                assert.deepStrictEqual(answer.lean, noNegativeZero(answer.node));
            } catch {
                out.push(`${shown}: Lean ${json(answer.lean)}, Node ${json(answer.node)}`);
            }
        }
    }
    return out;
}

/** Builds the checkout's LemmaScript library, every module of it, which generated Lean imports. */
function buildLibrary() {
    needTools();
    const modules = readdirSync(join(checkout!, "LemmaScript")).filter(name => name.endsWith(".lean")).map(name => `LemmaScript.${basename(name, ".lean")}`);
    const built = tool("lake", ["build", "LemmaScript", ...modules], { cwd: checkout!, timeout: 3_600_000 });
    assert.equal(built.status, 0, `the LemmaScript checkout's library didn't build:\n${`${built.stdout}\n${built.stderr}`.slice(-2000)}`);
}

test("every Lean error is accounted for by its own place and kind: a build error of a program whose calls Lean aborted, or the abort at each call", () => {
    const file = "/f/Faithful.lean";
    const text = [
        "import LemmaScript", "",
        "namespace P0", "def g (x : Int) : Int := x", "def h (x : Int) : Int := x",
        "#eval IO.println (\"@@0:0 \" ++ toString (g 1))", "#eval IO.println (\"@@0:1 \" ++ toString (h 1))", "end P0",
        "namespace P1", "def k (x : Int) : Int := x", "#eval IO.println (\"@@1:0 \" ++ toString (k 1))", "end P1",
    ].join("\n");
    const at = (line: number, message: string) => `${file}:${line}:2: error: ${message}`;
    const abort = (line: number) => `${file}:${line}:0: error: Aborting evaluation since the expression depends on the 'sorry' axiom, which can lead to runtime instability`;
    const base = ["@@1:0 1", at(4, "Type mismatch"), abort(6), abort(7)];
    // Program 0 didn't build, and Lean aborted both its calls; program 1 answered.
    assert.deepEqual([...readLean(text, base.join("\n"), true, file)], [["0:0", { leanError: "Type mismatch" }], ["0:1", { leanError: "Type mismatch" }], ["1:0", { printed: "1" }]]);
    // A second error in the same program is its own, never excused by the first: the family's check sees both.
    assert.deepEqual(readLean(text, [...base, at(5, "Unknown identifier `y`")].join("\n"), true, file).get("0:0"), { leanError: "Type mismatch\nUnknown identifier `y`" });
    // An error at a call's line that isn't the abort, one outside every program, a program whose calls all answered
    // with a build error, and an aborted call with no build error in its program each fail as the harness.
    assert.throws(() => readLean(text, [...base, at(6, "Unknown identifier `g`")].join("\n"), true, file), /other than aborting it/);
    assert.throws(() => readLean(text, [...base, at(1, "unknown module")].join("\n"), true, file), /outside every program/);
    assert.throws(() => readLean(text, [...base, at(10, "Type mismatch")].join("\n"), true, file), /whose calls all answered/);
    assert.throws(() => readLean(text, ["@@1:0 1", abort(6), abort(7)].join("\n"), true, file), /no build error in its program/);
    assert.throws(() => readLean(text, ["@@1:0 1"].join("\n"), false, file), /no answer and no error/);
    assert.throws(() => readLean(text, ["@@1:0 1"].join("\n"), true, file), /failed with no error/);
});

test("Node and the pinned lsc's Lean answer every call of every differential family the same", { skip, timeout: 3_600_000 }, async t => {
    buildLibrary();
    const programs = Object.entries(families).map(([name, family]) => ({ name, ...family }));
    const { answers, generation } = await run(programs);
    assert.deepEqual([...generation], [], "lsc gen refused a family");
    const found: string[] = [];
    for (const program of programs) for (const line of differences(program, answers.get(program.name)!)) found.push(`${program.name}: ${line}`);
    assert.deepEqual(found, []);
    // Every entry of the subset stands on a family whose Lean answered enough calls, all the same as Node. The programs
    // whose Lean doesn't build (lsc's translation of them is refused at build, so they prove nothing) are exactly the ones
    // listed, so a family's evidence never shrinks unseen.
    const answered = (family: string) => (answers.get(family) ?? []).filter(answer => answer.leanError === undefined).length;
    for (const [name] of Object.entries(families)) t.diagnostic(`${name}: ${answered(name)} of ${answers.get(name)!.length} calls answered by Lean`);
    const unbuilt: Record<string, { error: string; calls: string[] }> = {};
    for (const [name, family] of Object.entries(families)) {
        const failed = family.calls.flatMap((call, index) => {
            const error = answers.get(name)![index]!.leanError;
            return error === undefined ? [] : [{ call: callKey(call), error }];
        });
        if (!failed.length) continue;
        // Each error of an unbuilt call's program is the one listed for its family, so a failure of another kind shows.
        const expected = notBuilt[name]?.error ?? "";
        const errors = [...new Set(failed.flatMap(({ error }) => error.split("\n")))];
        unbuilt[name] = { error: errors.every(error => expected !== "" && error.includes(expected)) ? expected : errors.join("; "), calls: failed.map(({ call }) => call) };
    }
    assert.deepEqual(unbuilt, notBuilt);
    // A clause entry stands on the clause family, which the clause test runs.
    for (const entry of subset.entries.filter(entry => !entry.clause)) assert.ok(answered(entry.family) >= subset.minimumCases, `${entry.id}'s family ${entry.family} had only ${answered(entry.family)} calls answered by Lean`);
});

test("each regression row's mistranslation is what it records at the pinned lsc", { skip, timeout: 3_600_000 }, async () => {
    buildLibrary();
    const rows = Object.entries(regressionRows).filter(([, row]) => row.call !== undefined);
    const programs = rows.map(([name, row]) => ({ name, source: row.source, calls: [row.call!], ...row.leanArgs === undefined ? {} : { leanArgs: row.leanArgs } }));
    const { answers, generation } = await run(programs);
    // A row that fails records the error lsc or Lean reports, so a failure of another kind shows.
    const observed = Object.fromEntries(programs.map(program => {
        const row = regressionRows[program.name]!;
        const failsWith = (error: string) => row.failsWith !== undefined && error.split("\n").every(line => line.includes(row.failsWith!)) ? row.failsWith : error;
        if (generation.has(program.name)) {
            const said = generation.get(program.name)!;
            return [program.name, { atPin: "fails", failsWith: row.failsWith !== undefined && said.includes(row.failsWith) ? row.failsWith : said }];
        }
        const [answer] = answers.get(program.name)!;
        if (answer!.leanError !== undefined && answer!.leanError !== "<none>") return [program.name, { atPin: "fails", failsWith: failsWith(answer!.leanError) }];
        return [program.name, { atPin: differences(program, [answer!]).length ? "diverges" : "agrees" }];
    }));
    assert.deepEqual(observed, Object.fromEntries(rows.map(([name, row]) => [name, row.failsWith === undefined ? { atPin: row.atPin } : { atPin: row.atPin, failsWith: row.failsWith }])));
});

// ── Clauses ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** lsc's typed IR of `source`, as `lsc info --typed --bodies` prints it. */
async function typedIr(source: string): Promise<unknown> {
    const root = temporary("pdd-kit-faithful-ir-");
    try {
        await writeFile(join(root, "case.ts"), source);
        const read = lsc(["info", "--typed", "--bodies", "case.ts"], root);
        assert.equal(read.status, 0, `lsc info failed on\n${source}\n${read.stderr}`);
        return JSON.parse(read.stdout);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
}

test("each clause entry admits its clauses and refuses the ones Lean reads otherwise, from lsc's own parse", { skip, timeout: 1_800_000 }, async () => {
    needTools();
    const full = JSON.parse(await readFile(new URL("../src/backends/lemmascript/faithful-subset.json", import.meta.url), "utf8"));
    for (const [id, cases] of Object.entries(clauseCases)) {
        for (const source of cases.admits) assert.deepEqual(clauseProblems(await typedIr(source), full, full.lsc), [], source);
        for (const source of cases.refuses) {
            const found = clauseProblems(await typedIr(source), full, full.lsc);
            assert.ok(found.some(problem => problem.construct === id), `${source}\nwas refused as ${JSON.stringify(found)}`);
        }
        // Without its entry, what it refuses is no longer refused by it: the entry is what checks it.
        const without = { ...full, entries: full.entries.filter((entry: { id: string }) => entry.id !== id) };
        for (const source of cases.refuses) assert.ok(!clauseProblems(await typedIr(source), without, full.lsc).some(problem => problem.construct === id));
    }
});

test("Node's reading and Lean's of every clause the subset admits agree on each input, and the refused one's don't", { skip, timeout: 1_800_000 }, async () => {
    buildLibrary();
    const root = temporary("pdd-kit-faithful-clauses-");
    try {
        await writeFile(join(root, "case.ts"), clauseFamily.source);
        const generation = lsc(["gen", "--backend=lean", "case.ts"], root);
        assert.equal(generation.status, 0, `lsc gen failed on the clause family: ${generation.stderr}`);
        // The family is evidence for the subset only where the subset admits it: every clause but the last function's.
        const full = JSON.parse(await readFile(new URL("../src/backends/lemmascript/faithful-subset.json", import.meta.url), "utf8"));
        const refused = clauseProblems(await typedIr(clauseFamily.source), full, full.lsc);
        assert.deepEqual([...new Set(refused.map(problem => problem.function))], [clauseFamily.divergent.fn], JSON.stringify(refused));
        const generated = `${await readFile(join(root, "case.types.lean"), "utf8")}\n${await readFile(join(root, "case.def.lean"), "utf8")}`;
        // Each method's parameters and its result, and each ensures clause's Prop, as lsc wrote them.
        const methods = new Map<string, { params: string; result: string; ensures: string[] }>();
        let current: { params: string; result: string; ensures: string[] } | undefined;
        for (const line of generated.split("\n")) {
            const header = /^method (\w+) (.*?) returns \((\w+ : .*)\)\s*$/.exec(line);
            if (header) { current = { params: header[2]!, result: header[3]!, ensures: [] }; methods.set(header[1]!, current); continue; }
            const clause = /^\s+ensures ensures_\d+: \((.*) : Prop\)\s*$/.exec(line);
            if (clause && current) current.ensures.push(clause[1]!);
        }
        const checks = [...clauseFamily.checks, clauseFamily.divergent];
        const lines: string[] = [];
        for (const [name, method] of methods) method.ensures.forEach((prop, k) => lines.push(`def check_${name}_${k + 1} ${method.params} (${method.result}) : Bool := decide (${prop})`));
        checks.forEach((check, index) => {
            const args = check.args.map(leanTerm).join(" ");
            lines.push(`#eval IO.println ("@@${index} " ++ (match ${check.fn} ${args} with | some r => toString (check_${check.fn}_${check.ensures} ${args} r) | none => "none"))`);
        });
        const kept = generated.split("\n").filter(line => !/^import «/.test(line));
        const imports = kept.filter(line => /^import /.test(line));
        const body = kept.filter(line => !/^import /.test(line));
        await writeFile(join(root, "Clauses.lean"), [...new Set(imports), "", ...body, "", ...lines].join("\n"));
        const ran = tool("lake", ["env", "lean", join(root, "Clauses.lean")], { cwd: checkout!, timeout: 1_800_000 });
        // Every check must answer, so Lean must build the whole file.
        assert.equal(ran.status, 0, `Lean didn't build the clause family's checks:\n${`${ran.stdout}\n${ran.stderr}`.slice(-2000)}`);
        const output = ran.stdout;
        const printed = new Map<number, boolean | undefined>();
        for (const line of output.split("\n")) {
            const match = /^@@(\d+) (true|false|none)$/.exec(line);
            // A method that gave none ran no check: that is no answer, never a false clause.
            if (match) printed.set(Number(match[1]), match[2] === "none" ? undefined : match[2] === "true");
        }
        const module = await import(pathToFileURL(join(root, "case.ts")).href) as Record<string, (...args: unknown[]) => unknown>;
        const differ: string[] = [];
        let answered = 0;
        clauseFamily.checks.forEach((check, index) => {
            const lean = printed.get(index);
            // Every admitted clause must have a Lean answer: one with none is a failure here, not missing evidence.
            if (lean === undefined) { differ.push(`${check.fn}(${JSON.stringify(check.args)}) ensures ${check.ensures}: Lean gave ${printed.has(index) ? "none, so ran no check" : "no answer"}`); return; }
            answered++;
            const node = check.node(module[check.fn]!(...check.args.map(nodeValue)));
            if (lean !== node) differ.push(`${check.fn}(${JSON.stringify(check.args)}) ensures ${check.ensures}: Lean ${lean}, Node ${node}`);
        });
        assert.deepEqual(differ, []);
        assert.equal(answered, clauseFamily.checks.length);
        assert.ok(answered >= subset.minimumCases, `only ${answered} clause checks were answered by Lean`);
        // The clause outside the subset: Lean reads xs[0] of an empty array as 0, and Node's reading is undefined.
        const divergent = clauseFamily.divergent;
        const node = divergent.node(module[divergent.fn]!(...divergent.args.map(nodeValue)));
        assert.deepEqual([printed.get(checks.length - 1), node], [true, false]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("the pinned lsc writes a function with an //@ extern line of its own name as an opaque, translating none of its body", { skip, timeout: 600_000 }, async () => {
    needTools();
    const root = temporary("pdd-kit-faithful-extern-");
    try {
        const generate = async (name: string, source: string) => {
            const folder = join(root, name);
            await mkdir(folder, { recursive: true });
            await writeFile(join(folder, "case.ts"), source);
            const generated = lsc(["gen", "--backend=lean", "case.ts"], folder);
            assert.equal(generated.status, 0, `lsc gen refused ${name}: ${generated.stderr}`);
            return readFile(join(folder, "case.types.lean"), "utf8");
        };
        const body = ["export function hexCharacter(digits: string): string {", "  return String.fromCodePoint(parseInt(digits, 16));", "}", "export function first(text: string): string {", "  return hexCharacter(text);", "}"];
        // Its own name, above it or past its body's first statement: an opaque of its signature, and no def of its body.
        for (const [name, lines] of Object.entries({
            above: ["// TRUSTED: the digits as a character.", "//@ extern hexCharacter", ...body],
            inside: ["// TRUSTED: the digits as a character.", "export function hexCharacter(digits: string): string {", "  const code = parseInt(digits, 16);", "  //@ extern hexCharacter", "  return String.fromCodePoint(code);", "}", ...body.slice(3)],
        })) {
            const lean = await generate(name, `${lines.join("\n")}\n`);
            assert.match(lean, /^opaque hexCharacter \(digits : String\) : String$/m, `${name}:\n${lean}`);
            assert.doesNotMatch(lean, /^def hexCharacter\b/m, `${name}:\n${lean}`);
        }
        // A line lsc's grammar doesn't read, with two spaces before extern: the body is translated, a def and no opaque.
        const spaced = await generate("spaced", `${["// TRUSTED: the digits as a character.", "//@  extern hexCharacter", "export function hexCharacter(digits: string): string {", "  return digits + \"!\";", "}", ...body.slice(3)].join("\n")}\n`);
        assert.match(spaced, /^def hexCharacter\b/m, spaced);
        assert.doesNotMatch(spaced, /^opaque hexCharacter\b/m, spaced);
        // Another function's name: an opaque of that name, and nothing at all of this one, which the subset refuses.
        const other = await generate("other", `${["// TRUSTED: the digits as a character.", "//@ extern other", ...body].join("\n")}\n`);
        assert.match(other, /^opaque other \(digits : String\) : String$/m, other);
        assert.doesNotMatch(other, /^(?:def|opaque) hexCharacter\b/m, other);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
