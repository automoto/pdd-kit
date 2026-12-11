import assert from "node:assert/strict";
import { test } from "node:test";

import { readTlcConfig, tlcConfigGaps } from "../src/backends/tla/config.ts";
import { parseTlcOutput, type TlcOutcome, type TlcRunFacts } from "../src/backends/tla/output.ts";
import { isCompletionLine, isDepthFirstLine, isErrorLine, isSimulationLine, isSymmetryLivenessWarning, isTraceHeader } from "../src/backends/tla/tlc-outcome-rules.ts";

/**
 * parseTlcOutput decided its verdict inline before the TLC rule decided it. These tests run the inline decision as it
 * was beside the rule on generated runs, and expect the same verdict, violation, reasons and counts every time.
 */

const completed = "Model checking completed. No error has been found.";
const finalStatistics = /^(\d+) states generated, (\d+) distinct states found, (\d+) states left on queue\.$/;
const lastStatistics = (lines: readonly string[]) => lines.map(line => finalStatistics.exec(line)).filter(match => match !== null).at(-1);
const violations: readonly [RegExp, (match: RegExpExecArray) => string][] = [
  [/^Error: Invariant (.+) is violated by the initial state:$/, match => `invariant ${match[1]} is violated by an initial state`],
  [/^Error: Invariant (.+) is violated\.$/, match => `invariant ${match[1]} is violated`],
  [/^Error: Action property (.+) is violated\.$/, match => `action property ${match[1]} is violated`],
  [/^Error: Temporal properties were violated\.$/, () => "temporal properties are violated"],
  [/^Error: Deadlock reached\.$/, () => "a deadlock is reached"],
];
const traceHeaders = ["Error: The behavior up to this point is:", "Error: The following behavior constitutes a counter-example:"];
const symmetryLiveness = "the temporal properties were checked under symmetry, where TLC may miss a liveness violation: check them in a configuration without SYMMETRY";
const checksNothing = "the configuration names no invariant and no property and deadlock checking is off, so TLC checked nothing";

function earlierReasons(lines: readonly string[], facts: TlcRunFacts): string[] {
  const reasons: string[] = [];
  if (facts.timedOut) reasons.push("a timeout stopped TLC before it finished");
  if (lines.some(line => line.startsWith("Running Random Simulation"))) reasons.push("TLC ran in simulation mode, which samples behaviors up to a depth and never explores the whole state space");
  if (lines.some(line => line.startsWith("Running depth-first search"))) reasons.push("TLC ran an iterative-deepening search, which stops at its depth bound");
  if (!lines.includes(completed)) reasons.push(`TLC never printed "${completed}", so it stopped before it explored every reachable state`);
  const statistics = lastStatistics(lines);
  if (statistics === undefined) reasons.push("TLC printed no final count of the states it generated, found and left on its queue, so nothing shows it explored every reachable state");
  else if (Number(statistics[3]) > 0) reasons.push(`TLC stopped with ${statistics[3]} states left on its queue, so those states and every state after them were never explored`);
  const config = facts.config === undefined ? undefined : readTlcConfig(facts.config);
  const gaps = config === undefined ? [] : tlcConfigGaps({ ...config, checkDeadlock: config.checkDeadlock && !facts.options?.includes("-deadlock") });
  if (gaps.includes("liveness-under-symmetry") || lines.some(line => line.startsWith("Warning: Declaring symmetry during liveness checking is dangerous"))) reasons.push(symmetryLiveness);
  if (gaps.includes("checks-nothing")) reasons.push(checksNothing);
  if (facts.exitCode !== undefined && facts.exitCode !== 0 && reasons.length === 0) reasons.push(`TLC exited ${facts.exitCode ?? "by signal"} without naming a violation or an error`);
  return reasons;
}

/** The earlier inline verdict, with what it found: the violation's name, the reasons, or the counts. The trace and the error's message came from code the rule leaves as it was. */
function earlierVerdict(output: string, facts: TlcRunFacts): object {
  const lines = output.split(/\r?\n/).map(line => line.trimEnd());
  for (const [pattern, name] of violations) {
    const match = lines.map(line => pattern.exec(line)).find(found => found !== null);
    if (match) return { kind: "counterexample", violation: name(match) };
  }
  if (lines.some(line => line.startsWith("Error: ") && !traceHeaders.includes(line)) || lines.some(line => /^\*\*\* Errors: \d+$/.test(line))) return { kind: "error" };
  const reasons = earlierReasons(lines, facts);
  const statistics = lastStatistics(lines);
  if (reasons.length || statistics === undefined) return { kind: "unchecked", reasons };
  const depth = lines.map(line => /^The depth of the complete state graph search is (\d+)\.$/.exec(line)).filter(match => match !== null).at(-1);
  return { kind: "pass", generated: Number(statistics[1]), distinct: Number(statistics[2]), ...depth ? { depth: Number(depth[1]) } : {} };
}

const verdictOf = (outcome: TlcOutcome): object => {
  switch (outcome.kind) {
    case "counterexample": return { kind: outcome.kind, violation: outcome.violation };
    case "error": return { kind: outcome.kind };
    case "unchecked": return { kind: outcome.kind, reasons: outcome.reasons };
    case "pass": return outcome;
  }
};

/** Lines TLC prints and near misses of each, an astral character and lone surrogates among them. */
const outputLines = [
  completed, `${completed} `, "Model checking completed.", "Model checking completed. No error has been found",
  "12 states generated, 7 distinct states found, 0 states left on queue.", "40 states generated, 20 distinct states found, 3 states left on queue.",
  "5 states generated, 5 distinct states found, 0 states left on queue", "The depth of the complete state graph search is 4.",
  "Running breadth-first search Model-Checking with fp 1 and seed 2 with 1 worker on 8 cores",
  "Running Random Simulation with seed 1 with 1 worker", "Running depth-first search Model-Checking with seed 1", "Running Random", " Running depth-first search",
  "Warning: Declaring symmetry during liveness checking is dangerous. Please check the TLC manual.", "Warning: Declaring symmetry",
  "Error: Invariant Bounded is violated.", "Error: Invariant Bounded is violated by the initial state:", "Error: Action property Step is violated.",
  "Error: Temporal properties were violated.", "Error: Deadlock reached.", "Error: The behavior up to this point is:",
  "Error: The following behavior constitutes a counter-example:", "Error: TLC threw an unexpected exception.", "Error:", "Error:😀", "Error: \uD800",
  "*** Errors: 1", "*** Errors: x", "State 1: <Initial predicate>", "/\\ x = 0", "", "😀", "\uDC00", "Starting...",
];
const configs = [undefined, "SPECIFICATION Spec\nINVARIANT Safe\nCHECK_DEADLOCK FALSE\n", "SPECIFICATION Spec\nPROPERTY Live\nSYMMETRY Perms\n", "INIT Init\nNEXT Next\nCHECK_DEADLOCK FALSE\n", "INIT Init\nNEXT Next\n"];

/** Runs from a fixed seed, so every run asks the same: lines in any order, and every kind of ending. */
function* runs(count: number) {
  let seed = 0x7c1c;
  const next = (bound: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 16) % bound;
  };
  for (let n = 0; n < count; n++) {
    const complete = next(2) === 0;
    const length = complete ? next(3) : next(8);
    const lines: string[] = complete ? [outputLines[8]!, completed, outputLines[4]!, outputLines[7]!] : [];
    for (let i = 0; i < length; i++) lines.splice(next(lines.length + 1), 0, outputLines[next(outputLines.length)]!);
    const exitCode = [undefined, 0, 0, 12, null][next(5)];
    const facts: TlcRunFacts = { ...exitCode === undefined ? {} : { exitCode }, ...next(8) === 0 ? { timedOut: true } : {}, config: configs[next(configs.length)], ...next(4) === 0 ? { options: ["-deadlock"] } : {} };
    yield { output: lines.join(next(2) === 0 ? "\n" : "\r\n"), facts };
  }
}

test("the TLC rule gives every run the verdict, violation, reasons and counts the inline decision gave", () => {
  const kinds = new Map<string, number>();
  for (const { output, facts } of runs(30_000)) {
    const outcome = parseTlcOutput(output, facts);
    assert.deepEqual(verdictOf(outcome), earlierVerdict(output, facts), JSON.stringify({ output, facts }));
    kinds.set(outcome.kind, (kinds.get(outcome.kind) ?? 0) + 1);
  }
  for (const kind of ["pass", "counterexample", "error", "unchecked"]) assert.ok((kinds.get(kind) ?? 0) > 200, `${kind}: ${kinds.get(kind) ?? 0} runs`);
});

test("node agrees with the line tests' contracts on every line, astral characters and lone surrogates among them", () => {
  const starts = (line: string, head: string) => line.length >= head.length && line.slice(0, head.length) === head;
  for (const line of outputLines) {
    for (const tail of ["", "😀", "\uD800", "\uDC00", " x"]) {
      const text = line + tail;
      assert.equal(isCompletionLine(text), text === completed, text);
      assert.equal(isTraceHeader(text), traceHeaders.includes(text), text);
      assert.equal(isErrorLine(text), starts(text, "Error: ") && !traceHeaders.includes(text), text);
      assert.equal(isSimulationLine(text), starts(text, "Running Random Simulation"), text);
      assert.equal(isDepthFirstLine(text), starts(text, "Running depth-first search"), text);
      assert.equal(isSymmetryLivenessWarning(text), starts(text, "Warning: Declaring symmetry during liveness checking is dangerous"), text);
    }
  }
});
