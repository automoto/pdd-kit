import { setVariables, temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { pinnedToolHome, ToolInstallStop } from "../src/backends/install.ts";
import { checkCommand, proveCommand } from "../src/backends/knowledge.ts";
import { missingSkills, registryProblems } from "../src/backends/registry-rules.ts";
import { registry } from "../src/backends/registry.ts";
import { readTlcConfig, tlcConfig, tlcConfigGaps, tlcConfigGapsAwk, tlcModelProblems, type TlcModel } from "../src/backends/tla/config.ts";
import { tla, tlaLayout } from "../src/backends/tla/index.ts";
import { describeTlcOutcome, parseTlcOutput, type TlcOutcome } from "../src/backends/tla/output.ts";
import { apalacheBinary, apalachePin, apalacheTool, javaRelease, javaRuntimePin, tlaJar, tlaToolsPin, tlaToolsTool } from "../src/backends/tla/pins.ts";
import { invocation, programAt } from "../src/program-launch.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { runTlc, tlcOverConfigs } from "../src/backends/tla/tlc.ts";
import { tlaTools } from "../src/backends/tla/tools.ts";
import type { ProofBackend, Unit } from "../src/backends/types.ts";
import { verifierRelease } from "../src/backends/verifier-pins.ts";
import { runProcess } from "../src/workflows/lib/processes.ts";
import { realTlaTools } from "./support/tla-tools.ts";
import { skillsRoot } from "./support/repo.ts";

const signal = () => AbortSignal.timeout(600_000);
const backend: ProofBackend = tla;
const output = (name: string) => readFile(fileURLToPath(new URL(`./fixtures/tla/outputs/${name}.txt`, import.meta.url)), "utf8");
const unit = (overrides: Partial<Unit> = {}): Unit => ({ name: "Credential handshake", language: "javascript", source: "src/handshake.ts::respond", files: ["src/handshake.ts"], subject: "protocol", ...overrides });
const kind = (outcome: TlcOutcome) => outcome.kind;

test("TLA+ is registered, passes the registry's rules with its skill on disk, is the default for no language and keeps models beside their source", async () => {
    assert.ok(registry.includes(tla));
    assert.deepEqual(registryProblems(registry), []);
    assert.deepEqual(await missingSkills([tla], skillsRoot), []);
    assert.deepEqual(tla.languages, []);
    assert.equal(tla.skills[0], "tla");
    assert.equal(tlaLayout.model, "<owner>/<Unit>.model/<Unit>.tla");
    assert.deepEqual(tla.terms.trustedBase, ["TLC", "Apalache", "tla2tools.jar"]);
});

test("TLA+ takes a protocol or state-machine unit in any language as a model checked by trace replay, and refuses any other unit with no fallback", async () => {
    for (const language of ["javascript", "rust", "python"]) {
        const support = await backend.supports(unit({ language }), signal());
        assert.equal(support.ok, true, language);
        if (!support.ok) continue;
        assert.equal(support.relation.kind, "model");
        assert.ok(support.relation.kind === "model");
        assert.match(support.relation.differential.argv[2]!, /^for d in 'src\/CredentialHandshake\.model\/crosscheck'/);
        assert.match(support.why ?? "", /TLC checks its model in src\/CredentialHandshake\.model/);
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

test("an explicit model path selects the same unit for checks and replay, even from its crosscheck folder", { skip: process.platform === "win32" }, async () => {
    const project = temporary("pdd-kit-tla-owner-");
    const model = "packages/a b/src/Queue.model";
    const planned = unit({ files: ["src/handler.ts", `${model}/QueueSpec.tla`, `${model}/crosscheck/Trace.tla`] });
    const script = tla.commands.check(planned).argv.join(" ");
    assert.ok(script.includes(`for cfg in '${model}'/*.cfg; do`), script);
    const support = await backend.supports(planned, signal());
    assert.ok(support.ok && support.relation.kind === "model");
    const inferred = await backend.supports(unit(), signal());
    assert.ok(inferred.ok && inferred.relation.kind === "model");
    for (const [folder, command] of [
        ["crosscheck/CredentialHandshake", inferred.relation.differential],
        ["models/tla/CredentialHandshake/crosscheck", inferred.relation.differential],
        [`${model}/crosscheck`, support.relation.differential],
    ] as const) {
        const path = join(project, folder);
        await mkdir(path, { recursive: true });
        await writeFile(join(path, "manifest.json"), JSON.stringify({ replay: [process.execPath, "-e", `console.log(${JSON.stringify(folder)})`] }));
        const ran = await runProcess(command.argv, { cwd: project, signal: signal() });
        assert.equal(ran.exit_code, 0, ran.stderr);
        assert.equal(ran.stdout.trim(), folder);
    }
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
    assert.match(describeTlcOutcome(parseTlcOutput(await output("simulation"))), /^UNCHECKED, never proven:\n {2}- /);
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
    const dir = temporary("pdd-kit-tla-awk-");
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
        assert.ok(script.includes("for cfg in 'src/CredentialHandshake.model'/*.cfg 'models/tla/CredentialHandshake'/*.cfg 'verified/tla/CredentialHandshake'/*.cfg; do"), "source-local and earlier layouts");
        assert.ok(script.includes("tlc2.TLC -workers auto -cleanup"));
        assert.ok(script.includes("TLC checked nothing"), "a folder with no configuration fails");
    }
    for (const refusal of ["UNCHECKED: TLC didn't finish exploring", "states left on its queue", "under SYMMETRY", "names no invariant and no property"]) {
        assert.ok(prove.includes(refusal), refusal);
        assert.ok(!check.includes(refusal), refusal);
    }
    assert.ok(tla.ci.steps[0]!.run.argv.join(" ").includes("UNCHECKED"), "CI fails on an unchecked result too");
});

test("TLA+ setup and CI use the same install command and pinned releases", () => {
    assert.match(tlaToolsPin.url, new RegExp(`/releases/download/v${tlaToolsPin.version.replaceAll(".", "\\.")}/tla2tools\\.jar$`));
    assert.match(tlaToolsPin.sha256, /^[0-9a-f]{64}$/);
    assert.match(apalachePin.url, new RegExp(`/releases/download/v${apalachePin.version.replaceAll(".", "\\.")}/apalache-${apalachePin.version.replaceAll(".", "\\.")}\\.tgz$`));
    assert.match(apalachePin.sha256, /^[0-9a-f]{64}$/);
    assert.deepEqual(tla.setup.pins.map(pin => [pin.tool, pin.version, pin.sha256]), [["tla2tools.jar", tlaToolsPin.version, tlaToolsPin.sha256], ["apalache", apalachePin.version, apalachePin.sha256], ["temurin-jre", javaRuntimePin.version, undefined]]);
    const install = { argv: ["pdd-kit", "tool", "tla", "install"] };
    assert.deepEqual(tla.setup.install, [install]);
    assert.deepEqual(tla.ci.install.map(step => step.run), [install]);
    assert.equal(tlaJar("/tools"), join("/tools", "tla2tools", tlaToolsPin.version, "tla2tools.jar"));
});

test("TLC and Apalache install only pinned public verifier archives, never upstream downloads", () => {
    for (const tool of [tlaToolsTool(), apalacheTool()]) {
        const archive = tool.artifacts?.();
        assert.ok(archive);
        assert.equal(archive.source, "github");
        assert.equal(archive.base, `https://github.com/githubnext/pdd-kit/releases/download/${verifierRelease.tag}/`);
        const linux = archive.files["linux-x64"];
        assert.ok(linux && "file" in linux);
        assert.equal(linux.file, `${tool.tool}-${tool.version}.zip`);
        assert.deepEqual(tool.install("x"), []);
    }
});

test("an existing jar whose SHA-256 is not the pin cannot satisfy an offline install", async t => {
    const tools = temporary("pdd-kit-tla-install-");
    setVariables(t, { PDD_KIT_TOOLS_HOME: tools, ATOMIC_OFFLINE: "1" });
    await mkdir(join(tools, tlaToolsPin.tool, tlaToolsPin.version), { recursive: true });
    await writeFile(tlaJar(tools), "not the TLA+ tools\n");
    await assert.rejects(pinnedToolHome(tlaToolsTool(), signal()), (error: unknown) => {
        assert.ok(error instanceof ToolInstallStop);
        assert.deepEqual([error.tool, error.version], ["tla2tools", tlaToolsPin.version]);
        return true;
    });
});

test("a fresh TLA+ install needs pinned Temurin even if Java is on PATH", { skip: process.platform === "win32" }, async t => {
    const tools = temporary("pdd-kit-tla-fresh-");
    await writeFile(join(tools, "java"), `#!/bin/sh\necho 'openjdk version "21"' >&2\n`, { mode: 0o755 });
    setVariables(t, { PDD_KIT_TOOLS_HOME: tools, ATOMIC_OFFLINE: "1", PATH: tools });
    const missing = { name: "ToolInstallStop", tool: javaRuntimePin.tool, version: javaRuntimePin.version };
    await assert.rejects(tla.ensureTool(tools, signal()), missing);
    await assert.rejects(tla.tools.install.run([], signal()), missing);
    await assert.rejects(tlaTools.apalache.run(["version"], signal()), missing);
});

test("a cached Apalache still runs offline with compatible Java and no TLC, but not with Java 17", { skip: process.platform === "win32" }, async t => {
    const tools = temporary("pdd-kit-apalache-");
    const dir = join(tools, apalachePin.tool, apalachePin.version);
    const folder = join(dir, `apalache-${apalachePin.version}`);
    await mkdir(join(folder, "bin"), { recursive: true });
    await mkdir(join(folder, "lib"));
    await writeFile(join(folder, "lib", "apalache.jar"), "jar");
    await writeFile(apalacheBinary(dir), "#!/bin/sh\njava -version\n", { mode: 0o755 });
    const java = join(tools, "java");
    await writeFile(java, `#!/bin/sh\necho 'openjdk version "21"' >&2\n`, { mode: 0o755 });
    setVariables(t, { PDD_KIT_TOOLS_HOME: tools, ATOMIC_OFFLINE: "1", PATH: tools });
    assert.match(await tlaTools.apalache.run(["version"], signal()), /exit 0\s+openjdk version "21"/);
    await writeFile(java, `#!/bin/sh\necho 'openjdk version "17"' >&2\n`);
    await assert.rejects(tlaTools.apalache.run(["version"], signal()), { name: "ToolInstallStop", tool: javaRuntimePin.tool });
    await symlink("missing", join(dir, "pdd-kit-build.json"));
    await assert.rejects(pinnedToolHome(apalacheTool(), signal()), ToolInstallStop, "broken archive metadata is not a legacy install");
});

test("TLA+ readiness and proofs find the installed Temurin in a new shell ahead of PATH", { skip: process.platform === "win32" }, async () => {
    const root = temporary("pdd-kit-tla-commands-");
    const tools = join(root, "tools folder");
    const runtime = join(tools, javaRuntimePin.tool, javaRuntimePin.version);
    const folder = join(root, "src", "CredentialHandshake.model");
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, "Smoke.tla"), "");
    await writeFile(join(folder, "Smoke.cfg"), "INIT Init NEXT Next\n");
    await mkdir(join(tools, tlaToolsPin.tool, tlaToolsPin.version), { recursive: true });
    await writeFile(tlaJar(tools), "");
    await mkdir(join(runtime, "bin"), { recursive: true });
    await writeFile(join(runtime, "bin", "java"), `#!/bin/sh\ncat <<'TLC'\n${await output("pass")}\nTLC\n`, { mode: 0o755 });
    await writeFile(join(root, "java"), "#!/bin/sh\nexit 42\n", { mode: 0o755 });
    const env = { ...process.env, PDD_KIT_TOOLS_HOME: tools, PATH: `${root}${delimiter}${process.env.PATH}` };
    for (const { argv } of [tla.setup.ready, tla.commands.check(unit()), tla.commands.prove(unit()), tla.ci.steps[0]!.run]) {
        const ran = await runProcess(argv, { cwd: root, env, signal: signal() });
        assert.equal(ran.exit_code, 0, ran.stdout + ran.stderr);
        assert.match(ran.stdout, /Model checking completed/);
    }
    const bare = await runProcess(tlcOverConfigs("*.cfg", true).argv, { cwd: folder, env, signal: signal() });
    assert.equal(bare.exit_code, 0, bare.stdout + bare.stderr);
    assert.match(bare.stdout, /^== TLC on Smoke\.tla with Smoke\.cfg$/m);
});

test("a POSIX backslash and a directory separator select different models for checks and replay", { skip: process.platform === "win32" }, async () => {
    const root = temporary("pdd-kit-tla-paths-");
    const tools = join(root, "tools");
    await mkdir(dirname(tlaJar(tools)), { recursive: true });
    await writeFile(tlaJar(tools), "");
    await writeFile(join(root, "java"), `#!/bin/sh\ncat owner\ncat <<'TLC'\n${await output("pass")}\nTLC\n`, { mode: 0o755 });
    const env = { ...process.env, PDD_KIT_TOOLS_HOME: tools, PATH: `${root}${delimiter}${process.env.PATH}` };
    const owners = ["src/a\\b", "src/a/b"];
    for (const owner of owners) {
        const model = join(root, owner, "Lock.model");
        await mkdir(join(model, "crosscheck"), { recursive: true });
        await writeFile(join(model, "owner"), `${owner}\n`);
        await writeFile(join(model, "Check.cfg"), "INIT Init NEXT Next\n");
        await writeFile(join(model, "Check.tla"), "");
        await writeFile(join(model, "crosscheck", "manifest.json"), JSON.stringify({ replay: ["cat", "../owner"] }));
    }
    for (const owner of owners) {
        const source = `${owner}/lock.ts`;
        const selected = unit({ name: "Lock", source, files: [source] });
        const support = await backend.supports(selected, signal());
        assert.ok(support.ok && support.relation.kind === "model");
        const files = [`${owner}/Lock.model/Check.tla`];
        for (const command of [tla.commands.check(selected), checkCommand(tla, files), proveCommand(tla, files), support.relation.differential]) {
            const ran = await runProcess(command.argv, { cwd: root, env, signal: signal() });
            assert.equal(ran.exit_code, 0, ran.stdout + ran.stderr);
            assert.ok(ran.stdout.split("\n").includes(owner), ran.stdout);
        }
    }
});

test("Windows source and model paths select the same unit as repository paths", { skip: process.platform !== "win32" }, () => {
    const file = "src/a/b/Lock.model/Check.tla";
    assert.deepEqual(checkCommand(tla, ["src\\a\\b\\Lock.model\\Check.tla"]), checkCommand(tla, [file]));
    const selected = (source: string) => tla.commands.prove(unit({ name: "Lock", source, files: [source] }));
    assert.deepEqual(selected("src\\a\\b\\lock.ts"), selected("src/a/b/lock.ts"));
});

test("CI checks every direct configuration in source-local and older units, but not replay, negative or unrelated inputs", { skip: process.platform === "win32" }, async () => {
    const root = temporary("pdd-kit-tla-ci-");
    const tools = join(root, "tools");
    await mkdir(join(tools, tlaToolsPin.tool, tlaToolsPin.version), { recursive: true });
    await writeFile(tlaJar(tools), "");
    await writeFile(join(root, "java"), `#!/bin/sh\ncat <<'TLC'\n${await output("pass")}\nTLC\n`, { mode: 0o755 });
    const env = { ...process.env, PDD_KIT_TOOLS_HOME: tools, PATH: `${root}${delimiter}${process.env.PATH}` };
    const run = () => runProcess(tla.ci.steps[0]!.run.argv, { cwd: root, env, signal: signal() });
    const folder = "apps/mail queue/src/Retry.model";
    for (const dir of ["src", `${folder}/crosscheck`, `${folder}/negative`, "node_modules/lib/Stray.model"]) {
        await mkdir(join(root, dir), { recursive: true });
        await writeFile(join(root, dir, "Ignore.cfg"), "");
    }
    assert.equal((await run()).exit_code, 1, "no published checks");
    const targets = [`${folder}/Retry`, `${folder}/RetrySpots`, "src/Retry.model/Retry", "models/tla/B/B", "verified/tla/C/C"];
    for (const target of targets) {
        await mkdir(dirname(join(root, target)), { recursive: true });
        await writeFile(join(root, `${target}.cfg`), "INIT Init NEXT Next\n");
        await writeFile(join(root, `${target}.tla`), "");
    }
    const ran = await run();
    assert.equal(ran.exit_code, 0, ran.stderr);
    assert.equal(ran.stdout.match(/^== TLC on /gm)?.length, targets.length);
    for (const target of targets) assert.ok(ran.stdout.includes(`${target}.tla with `), target);
    await writeFile(join(root, folder, "Unpaired.cfg"), "");
    const broken = await run();
    assert.equal(broken.exit_code, 1);
    assert.match(broken.stderr, /Unpaired\.cfg has no/);
});

test("Java's version is read from what java -version prints, old and new numbering alike", () => {
    assert.equal(javaRelease('openjdk version "21.0.13.0.3" 2026-10-24'), 21);
    assert.equal(javaRelease('java version "1.8.0_402"'), 8);
    assert.equal(javaRelease('openjdk version "17" 2021-09-14'), 17);
    assert.equal(javaRelease("command not found"), undefined);
});

// TLC copies each standard module a spec extends into java.io.tmpdir, over whatever is there, and deletes it when it
// exits. A run that shares the folder, as with mutate's TLC runs beside this file's, can read a module another run is
// rewriting or has deleted: a parse error, which reads as an error whatever the spec says.
test("runTlc gives each TLC run, even two side by side, an empty java.io.tmpdir of its own, and removes it after", { skip: process.platform === "win32" && "the stand-in java is a POSIX shell script" }, async t => {
    const dir = temporary("pdd-kit-tlc-tmpdir-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    const bin = join(dir, "bin");
    await mkdir(bin);
    const log = join(dir, "tmpdirs.log");
    // A java that logs the java.io.tmpdir it was given, fails as TLC does unless that folder is there and empty, and then
    // copies a module into it, as TLC does.
    await writeFile(join(bin, "java"), [
        "#!/bin/sh",
        'd=""; for a; do case "$a" in -Djava.io.tmpdir=*) d="${a#-Djava.io.tmpdir=}";; esac; done',
        `echo "$d" >> ${JSON.stringify(log)}`,
        '[ -n "$d" ] && [ -d "$d" ] && [ -z "$(ls -A "$d")" ] || { echo "Error: Parsing or semantic analysis failed."; exit 150; }',
        'echo x > "$d/Naturals.tla"',
        "",
    ].join("\n"), { mode: 0o755 });
    const path = process.env.PATH;
    process.env.PATH = `${bin}${delimiter}${path ?? ""}`;
    t.after(() => { process.env.PATH = path; });
    const runs = await Promise.all([1, 2].map(() => runTlc("Spec.tla", { cwd: dir, signal: signal(), jar: join(dir, "tla2tools.jar") })));
    assert.deepEqual(runs.map(run => run.exitCode), [0, 0], runs.map(run => run.output).join("\n"));
    const folders = (await readFile(log, "utf8")).trim().split("\n");
    assert.equal(new Set(folders).size, 2, `each run's folder is its own: ${folders.join(", ")}`);
    assert.deepEqual(folders.filter(folder => existsSync(folder)), [], "and each is gone after its run");
});

const counter = "---- MODULE Counter ----\nEXTENDS Naturals, TLC\nCONSTANT Max\nVARIABLE x\nInit == x = 0\nNext == x < Max /\\ x' = x + 1\nSpec == Init /\\ [][Next]_x /\\ WF_x(Next)\nBounded == x <= Max\nSmall == x < 2\nReaches == <>(x = Max)\n====\n";

test("real TLC: a tiny spec passes, a violated invariant gives its trace, and a simulation or a depth bound is unchecked", { timeout: 900_000 }, async t => {
    const tools = await realTlaTools(t);
    if (tools === undefined) return;
    const dir = temporary("pdd-kit-tlc-");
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

test("real TLC: pdd-kit tool tla tlc exits 0 only on a pass, and 1 on a violated invariant or a run TLC left unchecked", { timeout: 900_000 }, async t => {
    const tools = await realTlaTools(t);
    if (tools === undefined) return;
    const dir = temporary("pdd-kit-tlc-exit-");
    const saved = process.env.PDD_KIT_TOOLS_HOME;
    process.env.PDD_KIT_TOOLS_HOME = tools;
    t.after(async () => {
        if (saved === undefined) delete process.env.PDD_KIT_TOOLS_HOME;
        else process.env.PDD_KIT_TOOLS_HOME = saved;
        await rm(dir, { recursive: true, force: true });
    });
    await writeFile(join(dir, "Counter.tla"), counter);
    await writeFile(join(dir, "pass.cfg"), tlcConfig({ specification: "Spec", constants: { Max: "3" }, invariants: ["Bounded"], properties: ["Reaches"], checkDeadlock: false, fairness: "WF_x(Next)" }));
    await writeFile(join(dir, "violated.cfg"), tlcConfig({ specification: "Spec", constants: { Max: "3" }, invariants: ["Small"], checkDeadlock: false, fairness: "none" }));
    const tlc = async (config: string, options: readonly string[] = []) => {
        const out: string[] = [];
        const code = await runTool("tla", "tlc", [join(dir, "Counter.tla"), "--config", join(dir, config), ...options], { out: text => void out.push(text), err: text => void out.push(text) }, signal(), registry);
        return { code, text: out.join("") };
    };
    const pass = await tlc("pass.cfg");
    assert.equal(pass.code, 0, pass.text);
    assert.match(pass.text, /^PASS: /);
    const violated = await tlc("violated.cfg");
    assert.equal(violated.code, 1, violated.text);
    assert.match(violated.text, /^COUNTEREXAMPLE: invariant Small is violated/);
    const unchecked = await tlc("pass.cfg", ["-simulate", "num=5", "-depth", "3"]);
    assert.equal(unchecked.code, 1, unchecked.text);
    assert.match(unchecked.text, /^UNCHECKED, never proven:/);
    // A spec TLC can't parse checks nothing: TLC exits 150, and the tool 125.
    await writeFile(join(dir, "Broken.tla"), "---- MODULE Broken ----\nVARIABLE x\nInit == x = \n====\n");
    await writeFile(join(dir, "Broken.cfg"), "INIT Init\nNEXT Init\n");
    const out: string[] = [];
    const broken = await runTool("tla", "tlc", [join(dir, "Broken.tla")], { out: text => void out.push(text), err: text => void out.push(text) }, signal(), registry);
    assert.equal(broken, 125, out.join(""));
});

test("real TLC: the prove command fails on a run that stopped with states left on its queue, which check and TLC's exit code both pass", { timeout: 900_000 }, async t => {
    const tools = await realTlaTools(t);
    if (tools === undefined) return;
    const project = temporary("pdd-kit-tla-project-");
    t.after(() => rm(project, { recursive: true, force: true }));
    const folder = join(project, "src", "CredentialHandshake.model");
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
    const project = temporary("pdd-kit-tla-project-");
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
    const dir = temporary("pdd-kit-tlc-");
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
    const tlc = async (config: string, options: readonly string[] = []) => (await tlaTools.tlc.run([spec, "--config", join(dir, config), ...options], signal())).text;

    const silenced = await tlc("live.cfg", ["-nowarning"]);
    assert.ok(!silenced.includes("Declaring symmetry during liveness checking is dangerous"), "-nowarning silenced TLC's own warning");
    assert.match(silenced, /Model checking completed\. No error has been found\./);
    assert.match(silenced, /^UNCHECKED, never proven:\n {2}- the temporal properties were checked under symmetry/);
    assert.match(await tlc("live.cfg"), /^UNCHECKED, never proven:\n {2}- the temporal properties were checked under symmetry/);

    assert.match(await tlc("deadlock.cfg"), /^PASS: /, "INIT and NEXT alone check for deadlock");
    assert.match(await tlc("deadlock.cfg", ["-deadlock"]), /^UNCHECKED, never proven:\n {2}- the configuration names no invariant and no property and deadlock checking is off/);

    assert.match(await tlc("named.cfg"), /^PASS: TLC explored all \d+ distinct reachable states/, "SYMMETRY naming an operator of the module is a configuration TLC runs");
});

test("on Windows the pinned Apalache is the release's apalache-mc.bat, which starts through cmd.exe, and a word cmd could read as more than one is refused before it runs", () => {
  assert.equal(apalacheBinary("/tools/apalache/0.63.0", "linux"), join("/tools/apalache/0.63.0", "apalache-0.63.0", "bin", "apalache-mc"));
  const bat = apalacheBinary("C:/tools/apalache/0.63.0", "win32");
  assert.match(bat, /apalache-0\.63\.0[\\/]bin[\\/]apalache-mc\.bat$/);
  const started = invocation(programAt("C:\\tools\\apalache\\apalache-mc.bat", "win32"), ["check", "--inv=Safe", "C:\\my specs\\Spec.tla"], { ComSpec: "C:\\Windows\\system32\\cmd.exe" }, "win32");
  assert.deepEqual([started.file, started.args.slice(0, 4), started.verbatim], ["C:\\Windows\\system32\\cmd.exe", ["/d", "/v:off", "/s", "/c"], true]);
  assert.throws(() => invocation(programAt("C:\\tools\\apalache\\apalache-mc.bat", "win32"), ["check", "C:\\my specs\\A&B.tla"], {}, "win32"), /could read "C:\\\\my specs\\\\A&B.tla" as more than one word/);
});
