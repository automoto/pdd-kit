import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { pinnedToolHome, ToolInstallStop } from "../src/backends/install.ts";
import { missingSkills, registryProblems } from "../src/backends/registry-rules.ts";
import { registry } from "../src/backends/registry.ts";
import { readTlcConfig, tlcConfig, tlcConfigGaps, tlcConfigGapsAwk, tlcModelProblems, type TlcModel } from "../src/backends/tla/config.ts";
import { tla, tlaLayout } from "../src/backends/tla/index.ts";
import { describeTlcOutcome, parseTlcOutput, type TlcOutcome } from "../src/backends/tla/output.ts";
import { apalacheBinary, apalacheCommand, apalachePin, apalacheTool, javaRelease, tlaJar, tlaToolsPin, tlaToolsTool } from "../src/backends/tla/pins.ts";
import { runTlc } from "../src/backends/tla/tlc.ts";
import { tlaTools } from "../src/backends/tla/tools.ts";
import { tlaModuleName } from "../src/backends/tla/unit.ts";
import type { ProofBackend, Unit } from "../src/backends/types.ts";
import { realTlaTools } from "./support/tla-tools.ts";
import { skillsRoot } from "./support/repo.ts";

const signal = () => AbortSignal.timeout(600_000);
const backend: ProofBackend = tla;
const output = (name: string) => readFile(fileURLToPath(new URL(`./fixtures/tla/outputs/${name}.txt`, import.meta.url)), "utf8");
const unit = (overrides: Partial<Unit> = {}): Unit => ({ name: "Credential handshake", language: "javascript", source: "src/handshake.ts::respond", files: ["src/handshake.ts"], subject: "protocol", ...overrides });
const kind = (outcome: TlcOutcome) => outcome.kind;

test("TLA+ is registered, passes the registry's rules with its skill on disk, is the default for no language and keeps its files under models/tla", async () => {
    assert.ok(registry.includes(tla));
    assert.deepEqual(registryProblems(registry), []);
    assert.deepEqual(await missingSkills([tla], skillsRoot), []);
    assert.deepEqual(tla.languages, []);
    assert.equal(tla.skills[0], "tla");
    assert.equal(tlaLayout.root, "models/tla");
    assert.deepEqual(tla.terms.trustedBase, ["TLC", "Apalache", "tla2tools.jar"]);
});

test("TLA+ takes a protocol or state-machine unit in any language as a model checked by trace replay, and refuses any other unit with no fallback", async () => {
    for (const language of ["javascript", "rust", "python"]) {
        const support = await backend.supports(unit({ language }), signal());
        assert.equal(support.ok, true, language);
        if (!support.ok) continue;
        assert.equal(support.relation.kind, "model");
        assert.match(support.relation.kind === "model" ? support.relation.differential.argv[2]! : "", /^d='models\/tla\/CredentialHandshake\/crosscheck'; \[ -d "\$d" \] \|\| \[ ! -d 'crosscheck\/CredentialHandshake' \] \|\| d='crosscheck\/CredentialHandshake'\ncd "\$d"\nexec node -e '.*replay/, "the trace replay harness in the module's own folder, or the earlier layout's crosscheck/<Module>");
        assert.match(support.why ?? "", /TLC checks its model in models\/tla\/CredentialHandshake/);
    }
    const machine = await backend.supports(unit({ subject: "state-machine" }), signal());
    assert.equal(machine.ok, true, "a state machine its language's backend refused is modelled too");
    for (const subject of ["pure-function", "stateful-or-async", undefined] as const) {
        const { subject: _, ...rest } = unit();
        const support = await backend.supports(subject === undefined ? rest : { ...rest, subject }, signal());
        assert.equal(support.ok, false, String(subject));
        if (support.ok) continue;
        assert.equal(support.fallback, undefined);
        assert.match(support.reasons[0]!, /TLA\+ models a protocol between several actors or one program's state machine, never a single function/);
    }
});

test("a unit's name becomes its TLA+ module and folder name", () => {
    assert.equal(tlaModuleName("send a Chat message"), "SendAChatMessage");
    assert.equal(tlaModuleName("Credential handshake"), "CredentialHandshake");
    assert.equal(tlaModuleName("2pc commit"), "U2pcCommit");
    assert.equal(tlaModuleName("--"), "Unit");
});

test("TLC's output reads as pass only when it explored every state: a counterexample comes with its trace as steps", async () => {
    const pass = parseTlcOutput(await output("pass"));
    assert.deepEqual(pass, { kind: "pass", generated: 4, distinct: 4, depth: 4 });

    const invariant = parseTlcOutput(await output("invariant"));
    assert.ok(invariant.kind === "counterexample");
    assert.equal(invariant.violation, "invariant Small is violated");
    assert.deepEqual(invariant.steps.map(step => [step.index, step.action, step.variables]), [[1, "Initial predicate", { x: "0" }], [2, "Next", { x: "1" }], [3, "Next", { x: "2" }]]);
    assert.equal(invariant.steps[1]!.location, "line 6, col 9 to line 6, col 29 of module Counter");
    assert.equal(invariant.loop, undefined);

    const initial = parseTlcOutput(await output("initial-state"));
    assert.ok(initial.kind === "counterexample");
    assert.equal(initial.violation, "invariant NeverInc is violated by an initial state");
    assert.deepEqual(initial.steps, [{ index: 1, action: "Initial predicate", variables: { x: "0" } }]);

    const deadlock = parseTlcOutput(await output("deadlock"));
    assert.ok(deadlock.kind === "counterexample");
    assert.equal(deadlock.violation, "a deadlock is reached");
    assert.equal(deadlock.steps.length, 4);

    const action = parseTlcOutput(await output("action-property"));
    assert.ok(action.kind === "counterexample");
    assert.equal(action.violation, "action property BadAct is violated");
    assert.deepEqual(action.steps[2]!.variables, { n: "1", pc: "(p1 :> \"idle\" @@ p2 :> \"idle\")" });
});

test("a liveness counterexample keeps how it ends: stuttering forever, or a loop back to an earlier state", async () => {
    const stuttering = parseTlcOutput(await output("liveness-stuttering"));
    assert.ok(stuttering.kind === "counterexample");
    assert.equal(stuttering.violation, "temporal properties are violated");
    assert.equal(stuttering.steps.length, 13);
    assert.deepEqual(stuttering.loop, { kind: "stuttering" });
    assert.match(describeTlcOutcome(stuttering), /^COUNTEREXAMPLE: temporal properties are violated, by this trace:\n {2}1\. Initial predicate: n = 0, pc = \(p1 :> "idle" @@ p2 :> "idle"\)\n[\s\S]*\n {2}then it stutters forever$/);

    const loop = parseTlcOutput(await output("liveness-loop"));
    assert.ok(loop.kind === "counterexample");
    assert.deepEqual(loop.loop, { kind: "back-to", state: 1, action: "Next", location: "line 5, col 9 to line 5, col 24 of module Loop" });
    assert.match(describeTlcOutcome(loop), /then Next goes back to state 1, forever$/);
});

test("a run that hit a bound or may have missed a violation is unchecked, never a pass, whatever TLC's exit code was", async () => {
    const reasons = async (name: string, facts = {}) => {
        const outcome = parseTlcOutput(await output(name), facts);
        assert.equal(outcome.kind, "unchecked", name);
        return outcome.kind === "unchecked" ? outcome.reasons.join("\n") : "";
    };
    assert.match(await reasons("states-left-on-queue", { exitCode: 0 }), /TLC stopped with 1 states left on its queue/);
    assert.ok((await output("states-left-on-queue")).includes("Model checking completed. No error has been found."), "TLC says it completed, and it didn't");
    assert.match(await reasons("simulation", { exitCode: 0 }), /simulation mode/);
    assert.match(await reasons("depth-bound", { exitCode: 0 }), /iterative-deepening search/);
    assert.match(await reasons("symmetry-liveness", { exitCode: 0 }), /under symmetry, where TLC may miss a liveness violation/);
    assert.match(await reasons("killed", { exitCode: null }), /never printed "Model checking completed/);
    assert.match(await reasons("pass", { timedOut: true }), /a timeout stopped TLC/);
    assert.match(await reasons("pass", { config: "SPECIFICATION Spec\nCHECK_DEADLOCK FALSE\n" }), /names no invariant and no property and deadlock checking is off, so TLC checked nothing/);
    assert.match(await reasons("pass", { config: "SPECIFICATION Spec\n(* INVARIANT\n  Bounded *)\nCHECK_DEADLOCK\n  FALSE\n" }), /TLC checked nothing/, "a commented-out invariant checks nothing, and CHECK_DEADLOCK's value may sit on the next line");
    assert.match(await reasons("pass", { config: "INIT Init NEXT Next\n", options: ["-deadlock"] }), /TLC checked nothing/, "TLC's -deadlock turns deadlock checking off whatever the configuration says");
    assert.match(await reasons("pass", { config: "SPECIFICATION Spec\nPROPERTY Live\nSYMMETRY Perms\nCHECK_DEADLOCK FALSE\n" }), /under symmetry, where TLC may miss a liveness violation/, "the configuration says so even when -nowarning silenced TLC's warning");
    const truncated = (await output("pass")).split("\n").filter(line => !line.includes("states left on queue")).join("\n");
    assert.match(describeTlcOutcome(parseTlcOutput(truncated, { exitCode: 0 })), /^UNCHECKED[\s\S]*printed no final count of the states/, "a completion line without TLC's final count of states is no pass");
    assert.equal(kind(parseTlcOutput(await output("pass"), { config: "SPECIFICATION Spec\nINVARIANT Bounded\nCHECK_DEADLOCK FALSE\n" })), "pass");
    assert.match(describeTlcOutcome(parseTlcOutput(await output("simulation"))), /^UNCHECKED, never proved:\n {2}- /);
});

test("a spec TLC can't parse or evaluate is an error with TLC's own message", async () => {
    const error = parseTlcOutput(await output("parse-error"));
    assert.ok(error.kind === "error");
    assert.match(error.message, /Unknown operator: `Permutations'\./);
    assert.match(error.message, /Parsing or semantic analysis failed\./);
});

test("a TLC configuration states every decision: constants, behavior, constraints, symmetry, deadlock checking and the fairness a liveness property rests on", () => {
    const model: TlcModel = { specification: "Spec", constants: { Procs: "{p1, p2}", Max: "3" }, invariants: ["TypeOK", "Safe"], properties: ["Settles"], constraints: ["Bound"], checkDeadlock: false, fairness: "WF_vars(Next)" };
    assert.equal(tlcConfig(model), [
        "\\* Fairness the temporal properties rest on: WF_vars(Next)",
        "CONSTANTS", "    Procs = {p1, p2}", "    Max = 3",
        "SPECIFICATION Spec",
        "CONSTRAINTS", "    Bound",
        "INVARIANTS", "    TypeOK", "    Safe",
        "PROPERTIES", "    Settles",
        "CHECK_DEADLOCK FALSE", "",
    ].join("\n"));
    assert.equal(tlcConfig({ init: "Init", next: "Next", invariants: ["Safe"], symmetry: "Perms", checkDeadlock: true }), "INIT Init\nNEXT Next\nSYMMETRY Perms\nINVARIANTS\n    Safe\nCHECK_DEADLOCK TRUE\n");
    assert.deepEqual(tlcModelProblems({ init: "Init", next: "Next", properties: ["Live"], symmetry: "Perms", checkDeadlock: true }), [
        "a temporal property needs specification: its formula carries the fairness the property rests on, which init and next can't",
        "state the fairness the temporal properties rest on (\"WF_vars(Next)\", or \"none\"): a liveness property is only as good as its fairness",
        "check the temporal properties in a configuration without symmetry: TLC may miss a liveness violation under SYMMETRY",
    ]);
    assert.deepEqual(tlcModelProblems({ specification: "Spec", init: "Init", next: "Next", constants: { "bad name": "1", N: " " }, checkDeadlock: false }), [
        "name the behavior once: either specification, or init and next",
        "the constant \"bad name\" isn't a TLA+ name",
        "the constant N has no value",
        "the model names no invariant and no property and doesn't check deadlock, so TLC would check nothing",
    ]);
    assert.throws(() => tlcConfig({ specification: "Spec", checkDeadlock: false }), /TLC would check nothing/);
    const read = readTlcConfig(tlcConfig(model));
    assert.deepEqual(read, { constraints: ["Bound"], symmetry: undefined, invariants: ["TypeOK", "Safe"], properties: ["Settles"], checkDeadlock: false });
    assert.equal(readTlcConfig("(* CHECK_DEADLOCK FALSE *)\nINVARIANT Safe \\* PROPERTY Hidden\n").checkDeadlock, true, "TLC checks deadlock unless told not to, and comments say nothing");
    assert.deepEqual(readTlcConfig("INVARIANT Safe \\* PROPERTY Hidden\n").properties, []);
});

test("a TLC configuration names each formula as an operator of the module, as TLC's configuration reads only names", () => {
    assert.deepEqual(tlcModelProblems({ init: "Init", next: "Next", invariants: ["Safe", "x > 0"], symmetry: "Permutations(Procs)", checkDeadlock: true }), [
        "symmetry takes the name of an operator the module defines, not \"Permutations(Procs)\": TLC's configuration reads names only, so define the formula in the module (Perms == Permutations(Procs)) and name it here",
        "invariants takes the name of an operator the module defines, not \"x > 0\": TLC's configuration reads names only, so define the formula in the module and name it here",
    ]);
    assert.throws(() => tlcConfig({ init: "Init", next: "Next", invariants: ["Safe"], symmetry: "Permutations(Procs)", checkDeadlock: true }), /symmetry takes the name of an operator/);
});

const configReadings: readonly [string, string][] = [
    ["a property under symmetry", "SPECIFICATION Spec\nPROPERTY Live\nSYMMETRY Perms\nCHECK_DEADLOCK FALSE\n"],
    ["an invariant only inside a block comment", "INIT Init\nNEXT Next\n(* INVARIANT\n   Safe *)\nCHECK_DEADLOCK FALSE\n"],
    ["CHECK_DEADLOCK and its value on two lines", "INIT Init\nNEXT Next\nCHECK_DEADLOCK\n    FALSE\n"],
    ["every keyword on one line", "INIT Init NEXT Next INVARIANT Safe CHECK_DEADLOCK FALSE"],
    ["a nested block comment around a property", "SPECIFICATION Spec (* PROPERTY (* nested *) Live *) SYMMETRY Perms INVARIANT Safe CHECK_DEADLOCK FALSE"],
    ["a line comment ending the keyword's line", "SPECIFICATION Spec\nINVARIANTS \\* the safety invariants\n    Safe\nCHECK_DEADLOCK FALSE\n"],
    ["a keyword inside a string constant", "CONSTANT Name = \"INVARIANT Safe\"\nINIT Init\nNEXT Next\nCHECK_DEADLOCK FALSE\n"],
    ["deadlock checked by default", "INIT Init\nNEXT Next\n"],
    ["deadlock checked, stated", "INIT Init\r\nNEXT Next\r\nCHECK_DEADLOCK TRUE\r\n"],
    ["a property commented out beside symmetry", "SPECIFICATION Spec\nSYMMETRY Perms\nINVARIANT Safe\n\\* PROPERTY Live\nCHECK_DEADLOCK FALSE\n"],
];

test("a configuration reads as TLC reads it, token by token: comments hide what they hold, and a line break means nothing", () => {
    const gaps = (text: string) => tlcConfigGaps(readTlcConfig(text));
    assert.deepEqual(configReadings.map(([name, text]) => [name, gaps(text)]), [
        ["a property under symmetry", ["liveness-under-symmetry"]],
        ["an invariant only inside a block comment", ["checks-nothing"]],
        ["CHECK_DEADLOCK and its value on two lines", ["checks-nothing"]],
        ["every keyword on one line", []],
        ["a nested block comment around a property", []],
        ["a line comment ending the keyword's line", []],
        ["a keyword inside a string constant", ["checks-nothing"]],
        ["deadlock checked by default", []],
        ["deadlock checked, stated", []],
        ["a property commented out beside symmetry", []],
    ]);
    assert.deepEqual(readTlcConfig("INIT Init NEXT Next INVARIANTS Safe TypeOK PROPERTY Live SYMMETRY Perms CHECK_DEADLOCK FALSE"), { constraints: [], symmetry: "Perms", invariants: ["Safe", "TypeOK"], properties: ["Live"], checkDeadlock: false });
});

test("the prove command's awk reads every configuration the way readTlcConfig does", { skip: process.platform === "win32" ? "the prove command is a POSIX shell script" : false }, async t => {
    const dir = await mkdtemp(join(tmpdir(), "pdd-kit-tla-awk-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    for (const [name, text] of configReadings) {
        const file = join(dir, "config.cfg");
        await writeFile(file, text);
        const awk = spawnSync("awk", [tlcConfigGapsAwk, file], { encoding: "utf8" });
        assert.equal(awk.status, 0, awk.stderr);
        assert.deepEqual(awk.stdout.split("\n").filter(Boolean), tlcConfigGaps(readTlcConfig(text)), name);
    }
});

test("the check and prove commands run TLC from the pinned jar on every configuration of the unit's folder, and prove also fails on an unchecked result", () => {
    const check = tla.commands.check(unit()).argv.join(" ");
    const prove = tla.commands.prove(unit()).argv.join(" ");
    for (const script of [check, prove]) {
        assert.ok(script.includes(`"\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/tla2tools/${tlaToolsPin.version}/tla2tools.jar"`), "the jar the install puts in pdd-kit's tools folder");
        assert.ok(script.includes("for cfg in models/tla/CredentialHandshake/*.cfg verified/tla/CredentialHandshake/*.cfg; do"), "its folder under models/tla, or under verified/tla of the earlier layout");
        assert.ok(script.includes("tlc2.TLC -workers auto -cleanup"));
        assert.ok(script.includes("TLC checked nothing"), "a folder with no configuration fails");
    }
    for (const refusal of ["UNCHECKED: TLC didn't finish exploring", "states left on its queue", "under SYMMETRY", "names no invariant and no property"]) {
        assert.ok(prove.includes(refusal), refusal);
        assert.ok(!check.includes(refusal), refusal);
    }
    assert.ok(tla.ci.steps[0]!.run.argv.join(" ").includes("for cfg in models/tla/*/*.cfg verified/tla/*/*.cfg; do"));
    assert.ok(tla.ci.steps[0]!.run.argv.join(" ").includes("UNCHECKED"), "CI fails on an unchecked result too");
});

test("the jar and Apalache are pinned to released versions with their SHA-256, and each install checks it before keeping the download", () => {
    assert.match(tlaToolsPin.url, new RegExp(`/releases/download/v${tlaToolsPin.version.replaceAll(".", "\\.")}/tla2tools\\.jar$`));
    assert.match(tlaToolsPin.sha256, /^[0-9a-f]{64}$/);
    assert.match(apalachePin.url, new RegExp(`/releases/download/v${apalachePin.version.replaceAll(".", "\\.")}/apalache-${apalachePin.version.replaceAll(".", "\\.")}\\.tgz$`));
    assert.match(apalachePin.sha256, /^[0-9a-f]{64}$/);
    assert.deepEqual(tla.setup.pins.map(pin => [pin.tool, pin.version, pin.sha256]), [["tla2tools.jar", tlaToolsPin.version, tlaToolsPin.sha256], ["apalache", apalachePin.version, apalachePin.sha256], ["java", "8 or later for TLC, 21 or later for Apalache", undefined]]);
    for (const install of [tlaToolsTool().install("x")[0]!, apalacheTool().install("x")[0]!, tla.setup.install[0]!, tla.ci.install[0]!.run]) {
        const script = install.argv.join(" ");
        assert.ok(script.includes(tlaToolsPin.sha256) || script.includes(apalachePin.sha256), "checks the pinned hash");
        assert.ok(script.includes("not the pinned"), "and says so when the download isn't the release");
    }
    assert.equal(tlaJar("/tools"), join("/tools", "tla2tools", tlaToolsPin.version, "tla2tools.jar"));
});

/** An online session with a fresh tools folder, both restored after the test. */
async function online(t: TestContext): Promise<string> {
    const tools = await mkdtemp(join(tmpdir(), "pdd-kit-tla-install-"));
    const saved = { PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME, ATOMIC_OFFLINE: process.env.ATOMIC_OFFLINE };
    process.env.PDD_KIT_TOOLS_HOME = tools;
    delete process.env.ATOMIC_OFFLINE;
    t.after(async () => {
        for (const [name, value] of Object.entries(saved)) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
        await rm(tools, { recursive: true, force: true });
    });
    return tools;
}

test("a download whose SHA-256 isn't the pinned one is never installed: the install stops naming both hashes", { skip: process.platform === "win32" ? "the install is a POSIX shell script" : false }, async t => {
    const tools = await online(t);
    const impostor = join(tools, "impostor.jar");
    await writeFile(impostor, "not the TLA+ tools\n");
    await assert.rejects(pinnedToolHome(tlaToolsTool(`file://${impostor}`), signal()), (error: unknown) => {
        assert.ok(error instanceof ToolInstallStop);
        assert.deepEqual([error.tool, error.version], ["tla2tools", tlaToolsPin.version]);
        assert.match(error.message, new RegExp(`has sha256 [0-9a-f]{64}, not the pinned ${tlaToolsPin.sha256}`));
        return true;
    });
    await assert.rejects(readFile(join(tools, "tla2tools", tlaToolsPin.version, "tla2tools.jar")), { code: "ENOENT" });
});

test("Java's version is read from what java -version prints, old and new numbering alike", () => {
    assert.equal(javaRelease('openjdk version "21.0.13.0.3" 2026-10-24'), 21);
    assert.equal(javaRelease('java version "1.8.0_402"'), 8);
    assert.equal(javaRelease('openjdk version "17" 2021-09-14'), 17);
    assert.equal(javaRelease("command not found"), undefined);
});

const counter = "---- MODULE Counter ----\nEXTENDS Naturals, TLC\nCONSTANT Max\nVARIABLE x\nInit == x = 0\nNext == x < Max /\\ x' = x + 1\nSpec == Init /\\ [][Next]_x /\\ WF_x(Next)\nBounded == x <= Max\nSmall == x < 2\nReaches == <>(x = Max)\n====\n";

test("real TLC: a tiny spec passes, a violated invariant gives its trace, and a simulation or a depth bound is unchecked", { timeout: 900_000 }, async t => {
    const tools = await realTlaTools(t);
    if (tools === undefined) return;
    const dir = await mkdtemp(join(tmpdir(), "pdd-kit-tlc-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    await writeFile(join(dir, "Counter.tla"), counter);
    const configs = {
        pass: { specification: "Spec", constants: { Max: "3" }, invariants: ["Bounded"], properties: ["Reaches"], checkDeadlock: false, fairness: "WF_x(Next)" },
        violated: { specification: "Spec", constants: { Max: "3" }, invariants: ["Small"], checkDeadlock: false, fairness: "none" },
        safety: { specification: "Spec", constants: { Max: "3" }, invariants: ["Bounded"], checkDeadlock: false, fairness: "none" },
    } satisfies Record<string, TlcModel>;
    for (const [name, model] of Object.entries(configs)) await writeFile(join(dir, `${name}.cfg`), tlcConfig(model));
    const jar = tlaJar(tools);
    const run = async (config: string, args: readonly string[] = []) => {
        const result = await runTlc("Counter.tla", { cwd: dir, signal: signal(), jar, config, args });
        return parseTlcOutput(result.output, { exitCode: result.exitCode, timedOut: result.timedOut, config: await readFile(join(dir, config), "utf8") });
    };
    assert.deepEqual(await run("pass.cfg"), { kind: "pass", generated: 4, distinct: 4, depth: 4 });
    const violated = await run("violated.cfg");
    assert.ok(violated.kind === "counterexample", JSON.stringify(violated));
    assert.equal(violated.violation, "invariant Small is violated");
    assert.deepEqual(violated.steps.map(step => step.variables.x), ["0", "1", "2"]);
    assert.equal(kind(await run("pass.cfg", ["-simulate", "num=5", "-depth", "3"])), "unchecked");
    assert.equal(kind(await run("safety.cfg", ["-dfid", "2"])), "unchecked");
    assert.equal(kind(await run("pass.cfg", ["-dfid", "2"])), "error", "TLC refuses to check liveness in a depth-bounded search, and that is no pass either");
});

// A real TLC run on the layout scaffolds write (models/tla); the next test runs on the earlier verified/tla, which is still checked.
test("real TLC: the prove command fails on a run that stopped with states left on its queue, which check and TLC's exit code both pass", { timeout: 900_000 }, async t => {
    const tools = await realTlaTools(t);
    if (tools === undefined) return;
    const project = await mkdtemp(join(tmpdir(), "pdd-kit-tla-project-"));
    t.after(() => rm(project, { recursive: true, force: true }));
    const folder = join(project, "models", "tla", "CredentialHandshake");
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, "MCCredentialHandshake.tla"), "---- MODULE MCCredentialHandshake ----\nEXTENDS Naturals, TLC\nVARIABLE x\nInit == x = 0\nNext == x' = x + 1 /\\ (x = 5 => TLCSet(\"exit\", TRUE))\nTypeOK == x \\in Nat\n====\n");
    await writeFile(join(folder, "MCCredentialHandshake.cfg"), tlcConfig({ init: "Init", next: "Next", invariants: ["TypeOK"], checkDeadlock: true }));
    const run = (strict: boolean) => {
        const command = strict ? tla.commands.prove(unit()) : tla.commands.check(unit());
        return spawnSync(command.argv[0]!, command.argv.slice(1), { cwd: project, encoding: "utf8", env: { ...process.env, PDD_KIT_TOOLS_HOME: tools }, timeout: 600_000 });
    };
    const checked = run(false);
    assert.equal(checked.status, 0, checked.stdout + checked.stderr);
    assert.match(checked.stdout, /Model checking completed\. No error has been found\./);
    const proved = run(true);
    assert.equal(proved.status, 1, proved.stdout + proved.stderr);
    assert.match(proved.stderr, /UNCHECKED: TLC stopped with 1 states left on its queue/);
    const ready = spawnSync(tla.setup.ready.argv[0]!, tla.setup.ready.argv.slice(1), { cwd: project, encoding: "utf8", env: { ...process.env, PDD_KIT_TOOLS_HOME: tools }, timeout: 600_000 });
    assert.equal(ready.status, 0, ready.stdout + ready.stderr);
});

const tokens = (module: string) => `---- MODULE ${module} ----\nEXTENDS TLC\nCONSTANT Procs\nVARIABLE holder\nInit == holder \\in Procs\nNext == holder' \\in Procs \\ {holder}\nSpec == Init /\\ [][Next]_holder /\\ WF_holder(Next)\nPerms == Permutations(Procs)\nSafe == holder \\in Procs\nLive == []<>(holder \\in Procs)\n====\n`;
const procs = "CONSTANT Procs = {p1, p2, p3}\n";

/** Runs a unit's prove command in `project` with the real jar. */
const prove = (project: string, tools: string, name: string) => {
    const command = tla.commands.prove(unit({ name }));
    return spawnSync(command.argv[0]!, command.argv.slice(1), { cwd: project, encoding: "utf8", env: { ...process.env, PDD_KIT_TOOLS_HOME: tools }, timeout: 600_000 });
};

test("real TLC: the prove command reads the configuration as TLC does, so a commented-out invariant or a CHECK_DEADLOCK FALSE over two lines still checks nothing, and a symmetry it names passes", { timeout: 900_000 }, async t => {
    const tools = await realTlaTools(t);
    if (tools === undefined) return;
    const project = await mkdtemp(join(tmpdir(), "pdd-kit-tla-project-"));
    t.after(() => rm(project, { recursive: true, force: true }));
    const empty = join(project, "verified", "tla", "TokenRing");
    const named = join(project, "verified", "tla", "TokenSymmetry");
    await mkdir(empty, { recursive: true });
    await mkdir(named, { recursive: true });
    const configs = {
        BlockCommented: `${procs}INIT Init\nNEXT Next\n(* INVARIANT\n    Safe *)\nCHECK_DEADLOCK FALSE\n`,
        SplitDeadlock: `${procs}INIT Init\nNEXT Next\nCHECK_DEADLOCK\n    FALSE\n`,
    };
    for (const [module, config] of Object.entries(configs)) {
        await writeFile(join(empty, `${module}.tla`), tokens(module));
        await writeFile(join(empty, `${module}.cfg`), config);
    }
    const proved = prove(project, tools, "Token ring");
    assert.equal(proved.status, 1, proved.stdout + proved.stderr);
    assert.equal(proved.stdout.match(/Model checking completed\. No error has been found\./g)?.length, 2, "TLC completed both runs and found nothing, having checked nothing");
    for (const module of Object.keys(configs)) assert.match(proved.stderr, new RegExp(`UNCHECKED: verified/tla/TokenRing/${module}\\.cfg names no invariant and no property and turns deadlock checking off`));

    await writeFile(join(named, "MCTokens.tla"), tokens("MCTokens"));
    await writeFile(join(named, "MCTokens.cfg"), tlcConfig({ specification: "Spec", constants: { Procs: "{p1, p2, p3}" }, invariants: ["Safe"], symmetry: "Perms", checkDeadlock: true }));
    const symmetric = prove(project, tools, "Token symmetry");
    assert.equal(symmetric.status, 0, symmetric.stdout + symmetric.stderr);
    assert.match(symmetric.stdout, /Model checking completed\. No error has been found\./);
});

test("real TLC: the tlc tool reads liveness under symmetry and a check of nothing from the configuration and TLC's options, not from TLC's warnings", { timeout: 900_000 }, async t => {
    const tools = await realTlaTools(t);
    if (tools === undefined) return;
    const dir = await mkdtemp(join(tmpdir(), "pdd-kit-tlc-"));
    const saved = process.env.PDD_KIT_TOOLS_HOME;
    process.env.PDD_KIT_TOOLS_HOME = tools;
    t.after(async () => {
        if (saved === undefined) delete process.env.PDD_KIT_TOOLS_HOME;
        else process.env.PDD_KIT_TOOLS_HOME = saved;
        await rm(dir, { recursive: true, force: true });
    });
    const spec = join(dir, "Tokens.tla");
    await writeFile(spec, tokens("Tokens"));
    await writeFile(join(dir, "live.cfg"), `${procs}SPECIFICATION Spec\nPROPERTY Live\nSYMMETRY Perms\nCHECK_DEADLOCK FALSE\n`);
    await writeFile(join(dir, "deadlock.cfg"), `${procs}INIT Init\nNEXT Next\n`);
    await writeFile(join(dir, "named.cfg"), tlcConfig({ specification: "Spec", constants: { Procs: "{p1, p2, p3}" }, invariants: ["Safe"], symmetry: "Perms", checkDeadlock: true }));
    const tlc = (config: string, options: readonly string[] = []) => tlaTools.tlc.run([spec, "--config", join(dir, config), ...options], signal());

    const silenced = await tlc("live.cfg", ["-nowarning"]);
    assert.ok(!silenced.includes("Declaring symmetry during liveness checking is dangerous"), "-nowarning silenced TLC's own warning");
    assert.match(silenced, /Model checking completed\. No error has been found\./);
    assert.match(silenced, /^UNCHECKED, never proved:\n {2}- the temporal properties were checked under symmetry/);
    assert.match(await tlc("live.cfg"), /^UNCHECKED, never proved:\n {2}- the temporal properties were checked under symmetry/);

    assert.match(await tlc("deadlock.cfg"), /^PASS: /, "INIT and NEXT alone check for deadlock");
    assert.match(await tlc("deadlock.cfg", ["-deadlock"]), /^UNCHECKED, never proved:\n {2}- the configuration names no invariant and no property and deadlock checking is off/);

    assert.match(await tlc("named.cfg"), /^PASS: TLC explored all \d+ distinct reachable states/, "SYMMETRY naming an operator of the module is a configuration TLC runs");
});

test("on Windows the pinned Apalache is the release's apalache-mc.bat, run through cmd.exe with a command line it reads as given, each word quoted, so spaces and cmd's operators stay in their word", () => {
  assert.equal(apalacheBinary("/tools/apalache/0.63.0", "linux"), join("/tools/apalache/0.63.0", "apalache-0.63.0", "bin", "apalache-mc"));
  assert.match(apalacheBinary("C:/tools/apalache/0.63.0", "win32"), /apalache-0\.63\.0[\\/]bin[\\/]apalache-mc\.bat$/);
  assert.deepEqual(apalacheCommand("/a/apalache-mc", ["check", "Spec.tla"], "linux"), { argv: ["/a/apalache-mc", "check", "Spec.tla"], verbatim: false });
  assert.deepEqual(apalacheCommand("C:\\Users\\Ada Lovelace\\apalache-mc.bat", ["check", "--inv=Safe", "C:\\my specs\\A&B.tla"], "win32", { ComSpec: "C:\\Windows\\system32\\cmd.exe" }), {
    argv: ["C:\\Windows\\system32\\cmd.exe", "/d", "/s", "/c", '""C:\\Users\\Ada Lovelace\\apalache-mc.bat" "check" "--inv=Safe" "C:\\my specs\\A&B.tla""'],
    verbatim: true,
  });
  assert.equal(apalacheCommand("x.bat", [], "win32", {}).argv[0], "C:\\Windows\\System32\\cmd.exe", "without ComSpec, Windows' own cmd.exe by its path, never a cmd.exe the folder holds");
  assert.equal(apalacheCommand("x.bat", [], "win32", { SystemRoot: "D:\\Win" }).argv[0], "D:\\Win\\System32\\cmd.exe");
  for (const word of ['say "hi"', "%PATH%.tla", "a\r\nb", "--out-dir=C:\\tmp\\"]) {
    assert.throws(() => apalacheCommand("x.bat", [word], "win32", {}), /it has a quote, a %, a line break or a trailing backslash in it/, JSON.stringify(word));
  }
});
