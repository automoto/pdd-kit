import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { describeTlcOutcome, parseTlcOutput, type TlcOutcome } from "../src/backends/tla/output.ts";
import { tlaToolsPin } from "../src/backends/tla/pins.ts";
import { tlcOverConfigs } from "../src/backends/tla/tlc.ts";
import { tlaTools } from "../src/backends/tla/tools.ts";
import { realTlaTools } from "./support/tla-tools.ts";

/**
 * An evidence-ablation suite for the TLA+ backend's two readings of a TLC run: parseTlcOutput, whose outcome
 * `pdd-kit tool tla tlc` prints, and the strict TLC command (tlcOverConfigs) that the backend's prove command and CI step
 * run, whose exit status is the backend's verdict. The run is a real one: tla2tools.jar 1.7.4 (TLC 2.19, rev 5a47802) on
 * Temurin 21.0.13.1, checking the Counter spec below with this configuration, captured whole, with the machine's paths,
 * host, cores, heap and process id written as neutral values. Each piece of evidence it holds is taken away in turn,
 * and an error, a violation or a mode that checks less is added in turn. Each must leave neither reading a pass.
 *
 * The verdict is read from the command's exit status, never from `pdd-kit tool tla tlc`'s, which prints the outcome and
 * exits 0 whatever it is.
 */

const counter = "---- MODULE Counter ----\nEXTENDS Naturals, TLC\nCONSTANT Max\nVARIABLE x\nInit == x = 0\nNext == x < Max /\\ x' = x + 1\nSpec == Init /\\ [][Next]_x /\\ WF_x(Next)\nBounded == x <= Max\nReaches == <>(x = Max)\n====\n";
const config = "\\* Fairness the temporal properties rest on: WF_x(Next)\nCONSTANTS\n    Max = 3\nSPECIFICATION Spec\nINVARIANTS\n    Bounded\nPROPERTIES\n    Reaches\nCHECK_DEADLOCK FALSE\n";
const captured = await readFile(fileURLToPath(new URL("./fixtures/tla/outputs/real-pass.txt", import.meta.url)), "utf8");

const completion = "Model checking completed. No error has been found.\n";
const statistics = "4 states generated, 4 distinct states found, 0 states left on queue.\n";

/**
 * One variant: what TLC printed and how it exited, and the configuration it read, each as the captured run's unless the
 * variant changes it; the outcome parseTlcOutput must give; and the exit status and line the strict command must give.
 */
type Ablation = { name: string; output?: (text: string) => string; exit?: number; config?: (text: string) => string; outcome: TlcOutcome["kind"]; verdict: { exit: number; says?: RegExp } };

const unchecked = (what: string) => new RegExp(`^UNCHECKED: ${what}`, "m");
const printedError = /^FAILED: TLC printed an error or a violation for models\/tla\/Counter\/Counter\.tla with models\/tla\/Counter\/Counter\.cfg, though it exited 0$/m;
const searchedLess = unchecked("TLC ran a simulation or a depth-first search for models/tla/Counter/Counter\\.tla with models/tla/Counter/Counter\\.cfg, which never explores every reachable state$");
const ablations: Ablation[] = [
  // What TLC prints when it has explored every reachable state, taken away.
  { name: "the completion line taken away", output: text => text.replace(completion, ""), outcome: "unchecked", verdict: { exit: 1, says: unchecked("TLC didn't finish exploring the states of models/tla/Counter/Counter\\.tla with models/tla/Counter/Counter\\.cfg$") } },
  { name: "the final count of states taken away", output: text => text.replace(`${statistics}The depth`, "The depth").replace(/^Progress\(4\).*\n/m, ""), outcome: "unchecked", verdict: { exit: 1, says: unchecked("TLC stopped with an unknown number of states left on its queue") } },
  { name: "states left on the queue", output: text => text.split("\n").map(line => line === statistics.trimEnd() ? line.replace("0 states left", "2 states left") : line).join("\n"), outcome: "unchecked", verdict: { exit: 1, says: unchecked("TLC stopped with 2 states left on its queue") } },
  // How TLC exited, against what it printed.
  { name: "an exit code of 12, TLC's code for a violation", exit: 12, outcome: "unchecked", verdict: { exit: 1 } },
  { name: "an exit code of 150, TLC's code for a spec it can't parse", exit: 150, outcome: "unchecked", verdict: { exit: 125 } },
  { name: "an exit code of 137, as when TLC is killed", exit: 137, outcome: "unchecked", verdict: { exit: 1 } },
  // What TLC says against a pass, added where it prints its result.
  { name: "an invariant's violation added", output: text => text.replace(completion, "Error: Invariant Bounded is violated.\n"), exit: 12, outcome: "counterexample", verdict: { exit: 1 } },
  { name: "an error added", output: text => text.replace(completion, "Error: TLC threw an unexpected exception.\n"), exit: 75, outcome: "error", verdict: { exit: 1 } },
  { name: "TLC's count of errors added", output: text => `${text}*** Errors: 1\n`, exit: 75, outcome: "error", verdict: { exit: 1 } },
  { name: "a liveness check under symmetry warned of", output: text => text.replace(completion, `Warning: Declaring symmetry during liveness checking is dangerous. Please check liveness without symmetry defined.\n${completion}`), outcome: "unchecked", verdict: { exit: 1, says: unchecked(".*checks temporal properties under SYMMETRY") } },
  // The same, from a TLC that exited 0: what it printed still says it found something, or checked less, so neither
  // reading takes its exit code over its own words.
  { name: "an invariant's violation added, with an exit code of 0", output: text => text.replace(completion, `Error: Invariant Bounded is violated.\n${completion}`), outcome: "counterexample", verdict: { exit: 1, says: printedError } },
  { name: "an error added, with an exit code of 0", output: text => text.replace(completion, `Error: TLC threw an unexpected exception.\n${completion}`), outcome: "error", verdict: { exit: 1, says: printedError } },
  { name: "TLC's count of errors added, with an exit code of 0", output: text => `${text}*** Errors: 1\n`, outcome: "error", verdict: { exit: 1, says: printedError } },
  { name: "a simulation run, with an exit code of 0", output: text => text.replace("Running breadth-first search Model-Checking", "Running Random Simulation"), outcome: "unchecked", verdict: { exit: 1, says: searchedLess } },
  { name: "a depth-first run, with an exit code of 0", output: text => text.replace("Running breadth-first search Model-Checking", "Running depth-first search"), outcome: "unchecked", verdict: { exit: 1, says: searchedLess } },
  // What the configuration checks, read from the configuration itself.
  { name: "a configuration that checks nothing", config: () => "CONSTANTS\n    Max = 3\nSPECIFICATION Spec\nCHECK_DEADLOCK FALSE\n", outcome: "unchecked", verdict: { exit: 1, says: unchecked(".*names no invariant and no property and turns deadlock checking off") } },
  { name: "a configuration that checks a property under SYMMETRY", config: text => `${text}SYMMETRY Perms\n`, outcome: "unchecked", verdict: { exit: 1, says: unchecked(".*checks temporal properties under SYMMETRY") } },
];

/**
 * A project holding the Counter spec, and a java first on PATH that prints what the variant says TLC printed, from
 * replay.txt, and exits with the code it says, after answering `java -version` as Temurin 21 does.
 */
async function replayProject(t: TestContext) {
  const root = temporary("pdd-kit-tlc-ablation-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const model = join(root, "models", "tla", "Counter");
  await mkdir(model, { recursive: true });
  await writeFile(join(model, "Counter.tla"), counter);
  const bin = join(root, "bin");
  await mkdir(bin);
  const replay = join(root, "replay.txt");
  await writeFile(join(bin, "java"), [
    "#!/bin/sh",
    `case " $* " in *" -version "*) echo 'openjdk version "21.0.13.1" 2026-11-17 LTS' >&2; exit 0;; esac`,
    `cat ${JSON.stringify(replay)}`,
    'exit "$PDD_KIT_TEST_TLC_EXIT"',
    "",
  ].join("\n"), { mode: 0o755 });
  /** Writes the variant's output and configuration where the stand-in java and the commands read them. */
  const variant = async (output: string, cfg: string) => {
    await writeFile(replay, output);
    await writeFile(join(model, "Counter.cfg"), cfg);
  };
  return { root, model, bin, variant };
}

/** Each variant's output, exit code and configuration, as the captured run's unless the variant changes them. */
const each = (ablation: Ablation) => ({ output: ablation.output?.(captured) ?? captured, exit: ablation.exit ?? 0, cfg: ablation.config?.(config) ?? config });

const posixOnly = { skip: process.platform === "win32" && "the strict TLC command and the stand-in java are POSIX shell scripts" };

test("TLC output ablation: the captured run passes both readings, and each piece of evidence taken away, or a violation, an error or a mode that checks less added, leaves parseTlcOutput's outcome and the strict TLC command's verdict short of a pass", posixOnly, async t => {
  const { root, bin, variant } = await replayProject(t);
  // The pinned jar the command checks is there before it runs; the stand-in java never opens it.
  const tools = join(root, "tools");
  await mkdir(join(tools, tlaToolsPin.tool, tlaToolsPin.version), { recursive: true });
  await writeFile(join(tools, tlaToolsPin.tool, tlaToolsPin.version, "tla2tools.jar"), "");
  const command = tlcOverConfigs("models/tla/*/*.cfg", true);

  /** Both readings of a run that printed `output`, exited `exit` and read `cfg`. */
  const read = async (output: string, exit: number, cfg: string) => {
    await variant(output, cfg);
    const outcome = parseTlcOutput(output, { exitCode: exit, config: cfg });
    const ran = spawnSync(command.argv[0]!, command.argv.slice(1), {
      cwd: root, encoding: "utf8",
      env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`, PDD_KIT_TOOLS_HOME: tools, PDD_KIT_TEST_TLC_EXIT: String(exit) },
    });
    return { outcome, verdict: { exit: ran.status, says: `${ran.stdout}${ran.stderr}` } };
  };

  const whole = await read(captured, 0, config);
  assert.deepEqual(whole.outcome, { kind: "pass", generated: 4, distinct: 4, depth: 4 });
  assert.match(describeTlcOutcome(whole.outcome), /^PASS: /);
  assert.equal(whole.verdict.exit, 0, whole.verdict.says);

  /** Each variant either reading took for a pass, or read otherwise than it must. */
  const held: string[] = [];
  for (const ablation of ablations) {
    const { output, exit, cfg } = each(ablation);
    assert.ok(output !== captured || exit !== 0 || cfg !== config, `${ablation.name}: the variant changes the run`);
    const { outcome, verdict } = await read(output, exit, cfg);
    if (outcome.kind !== ablation.outcome || /^PASS: /.test(describeTlcOutcome(outcome))) held.push(`${ablation.name}: parseTlcOutput gives ${JSON.stringify(outcome)}`);
    if (verdict.exit !== ablation.verdict.exit || (ablation.verdict.says !== undefined && !ablation.verdict.says.test(verdict.says))) held.push(`${ablation.name}: the strict TLC command exits ${verdict.exit}:\n${verdict.says}`);
  }
  assert.deepEqual(held, []);
});

/** How `pdd-kit tool tla tlc` starts what it prints for each outcome. */
const printed: Record<TlcOutcome["kind"], RegExp> = { pass: /^PASS: /, unchecked: /^UNCHECKED, never proved:\n/, counterexample: /^COUNTEREXAMPLE: /, error: /^ERROR: / };

test("TLC output ablation: pdd-kit tool tla tlc prints the captured run as a pass, and each variant as the outcome parseTlcOutput reads, from what TLC printed, how it exited and the configuration beside the spec", posixOnly, async t => {
  // The tool checks the pinned jar's SHA-256 before it runs, so this needs the real jar; the stand-in java never opens it.
  const tools = await realTlaTools(t);
  if (tools === undefined) return;
  const { model, bin, variant } = await replayProject(t);
  const saved = { PATH: process.env.PATH, PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME, PDD_KIT_TEST_TLC_EXIT: process.env.PDD_KIT_TEST_TLC_EXIT };
  t.after(() => { for (const [name, value] of Object.entries(saved)) if (value === undefined) delete process.env[name]; else process.env[name] = value; });
  process.env.PATH = `${bin}${delimiter}${saved.PATH ?? ""}`;
  process.env.PDD_KIT_TOOLS_HOME = tools;
  /** What the tool prints for a run that printed `output`, exited `exit` and read `cfg`. */
  const tool = async (output: string, exit: number, cfg: string) => {
    await variant(output, cfg);
    process.env.PDD_KIT_TEST_TLC_EXIT = String(exit);
    return await tlaTools.tlc.run([join(model, "Counter.tla")], AbortSignal.timeout(120_000));
  };
  const pass = await tool(captured, 0, config);
  assert.match(pass.text, printed.pass);
  assert.equal(pass.exitCode, 0);
  const held: string[] = [];
  for (const ablation of ablations) {
    const { output, exit, cfg } = each(ablation);
    const said = await tool(output, exit, cfg);
    // The tool exits 0 only on a pass, its verdict as its exit code.
    if (!printed[ablation.outcome].test(said.text) || (said.exitCode === 0) !== (ablation.outcome === "pass")) held.push(`${ablation.name} (exit ${said.exitCode}):\n${said.text.split("\n").slice(0, 3).join("\n")}`);
  }
  assert.deepEqual(held, []);
});
