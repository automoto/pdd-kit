import assert from "node:assert/strict";
import { test } from "node:test";

import { closingCount, driftOf, isErrorLine } from "../src/backends/verus/account-run-rules.ts";
import { cutShort, type CommandResult } from "../src/backends/verus/account.ts";
import { seeded } from "./support/seeded.ts";

// account-run-rules.ts reads a cargo run's output a line at a time with character loops, where account.ts's cutShort
// read the whole output with two regular expressions, and compares the digests of two VIR logs' forms with a loop,
// where logDrift compared them inline. This test runs each rule in Node, against the code it replaced: every closing
// line the grammar below can write, and outputs and logs drawn from a fixed seed, astral characters, lone surrogates
// and every line ending among them.

const closingRegex = /^error: could not compile `[^`]+` \([^)]*\) due to (\d+) previous errors?(?:; \d+ warnings? emitted)?$/gm;
const errorRegex = /^error(?:\[[A-Z0-9]+\])?: /gm;

/** cutShort before: the closing counts and the errors the regular expressions read from the whole output. */
const oldClosings = (output: string) => [...output.matchAll(closingRegex)].map(match => Number(match[1]));
const oldErrorLines = (output: string) => (output.match(errorRegex) ?? []).length;

/** The output's lines as account.ts splits them, where `^` and `$` split it with the m flag. */
const linesOf = (output: string) => output.split(/[\n\r\u2028\u2029]/);
const newClosings = (output: string) => linesOf(output).map(closingCount).filter(count => count >= 0);
const newErrorLines = (output: string) => linesOf(output).filter(isErrorLine).length;

/** cutShort before, whole. */
function oldCutShort(result: CommandResult): string | undefined {
  if (result.error !== undefined) return `it couldn't be run: ${result.error}`;
  if (result.timed_out || result.exit_code === null) return `it was stopped${result.timed_out ? " at its deadline" : " by a signal"} before it ran to its end`;
  if (result.stdout_truncated || result.stderr_truncated) return "the runner cut its output short, so the errors it printed can't all be counted";
  if (result.exit_code === 0) return undefined;
  const output = `${result.stdout}${result.stderr}`;
  const closings = oldClosings(output);
  const errors = oldErrorLines(output) - closings.length;
  return closings.length === 1 && closings[0] === errors ? undefined : `it exited ${result.exit_code} without the compiler's count of the errors it printed, so it may not have run to its end`;
}

/** Whether a closing line the whole-output expression matched runs across a line ending, which one line can't hold. */
const spansLines = (output: string) => [...output.matchAll(closingRegex)].some(match => /[\n\r\u2028\u2029]/.test(match[0]));

/**
 * Every line of the closing line's grammar, each part either as the compiler writes it or as one way it can go wrong:
 * the parts are joined in order, so every combination is one line.
 */
function closingGrammar(): string[] {
  const parts = [
    ["error: could not compile `", "error: could not compile ``", "error: could not compile ", "Error: could not compile `", "error:  could not compile `", " error: could not compile `"],
    ["demo", "my-crate_2", "a(b", "a)b", "😀", "\ud800", "x`y", ""],
    ["` (", "`(", "` ", "`  ("],
    ["lib", "bin \"demo\"", "lib test", "", "a`b", "a)b", "\udc00"],
    [") due to ", ")due to ", ") due to  ", ") Due to "],
    ["1", "12", "02", "0", "", "1a", "٣", "99999999999999999999"],
    [" previous error", " previous errors", " previous errorss", " previous", "previous error"],
    ["", "; 3 warnings emitted", "; 1 warning emitted", "; 1 warnings emitted", "; warning emitted", ";3 warnings emitted", "; 3 warnings emitted.", ".", " ", "; 3 warnings"],
  ];
  let lines = [""];
  for (const alternatives of parts) lines = lines.flatMap(line => alternatives.map(part => line + part));
  return lines;
}

/** Each line's count as the regular expression reads that line alone, or -1. */
const regexCount = (line: string) => {
  const match = new RegExp(closingRegex.source).exec(line);
  return match ? Number(match[1]) : -1;
};

test("closingCount reads every line of the closing line's grammar as the regular expression cutShort used did", () => {
  const lines = closingGrammar();
  let counted = 0;
  for (const line of lines) {
    const want = regexCount(line);
    const got = closingCount(line);
    // A count past 2^53 is rounded both ways; neither rounding equals a count of the output's lines.
    if (want >= 2 ** 53) assert.ok(got >= 2 ** 53, JSON.stringify(line));
    else assert.equal(got, want, JSON.stringify(line));
    if (want >= 0) counted++;
  }
  assert.ok(lines.length > 100_000, `only ${lines.length} lines`);
  assert.ok(counted >= 64, `only ${counted} closing lines`);
});

test("isErrorLine reads every line of a grammar of error lines as the regular expression cutShort used did", () => {
  const heads = ["error", "Error", "errors", " error", "warning", "error[E0308]", "error[]", "error[e0308]", "error[E0308", "error[A]", "error[😀]", "error[E0308]]", "error[\ud800]"];
  const tails = [": x", ":x", ": ", ":", "", " : x", "]: x"];
  for (const head of heads) for (const tail of tails) {
    const line = head + tail;
    assert.equal(isErrorLine(line), new RegExp(errorRegex.source).test(line), JSON.stringify(line));
  }
});

const pieces = [
  "error: could not compile `demo` (lib) due to 2 previous errors",
  "error: could not compile `demo` (lib) due to 1 previous error; 1 warning emitted",
  "error: could not compile `demo` (bin \"demo\") due to 3 previous errors",
  "error: could not compile `demo` (lib) due to 0 previous errors",
  "error[E0308]: mismatched types",
  "error: aborting due to 2 previous errors",
  "error: cannot find value",
  "warning: unused variable",
  "   --> src/lib.rs:1:5",
  "😀 \ud800",
  "error: could not compile `demo",
  "` (lib) due to 2 previous errors",
  "",
];
const endings = ["\n", "\r\n", "\r", "\u2028", "\u2029"];

test("account.ts's cutShort, built on the rules, says what it said before, on runs drawn from a fixed seed", () => {
  const draw = seeded(20261211);
  let compared = 0;
  let spanning = 0;
  for (let k = 0; k < 100_000; k++) {
    const lines = Array.from({ length: draw(8) }, () => pieces[draw(pieces.length)]!);
    let output = "";
    for (const line of lines) output += line + endings[draw(endings.length)]!;
    const cut = draw(2) === 0 ? output.length : draw(output.length + 1);
    const result: CommandResult = {
      exit_code: [0, 1, 101, 101, 101, null][draw(6)]!,
      stdout: output.slice(0, cut),
      stderr: output.slice(cut),
      timed_out: draw(20) === 0,
      ...draw(30) === 0 ? { error: "spawn cargo ENOENT" } : {},
      ...draw(30) === 0 ? { stdout_truncated: true as const } : {},
    };
    assert.equal(newErrorLines(output), oldErrorLines(output), JSON.stringify(output));
    if (spansLines(output)) {
      // A closing line the whole-output expression read across a line ending, as `[^`]+` or `[^)]*` match one, isn't
      // one line, so the line reading doesn't count it.
      spanning++;
      continue;
    }
    assert.deepEqual(newClosings(output), oldClosings(output), JSON.stringify(output));
    assert.equal(cutShort(result), oldCutShort(result), JSON.stringify(result));
    compared++;
  }
  assert.ok(compared > 90_000, `only ${compared} runs compared`);
  assert.ok(spanning > 0, "the draw holds a closing line the whole-output expression reads across a line ending");
});

test("a closing count of 0 is a count: a run whose only error line is that closing line ran to its end, as before", () => {
  const run: CommandResult = { exit_code: 101, stdout: "", stderr: "error: could not compile `demo` (lib) due to 0 previous errors\n", timed_out: false };
  assert.equal(oldCutShort(run), undefined);
  assert.equal(cutShort(run), undefined);
});

test("a closing line the whole-output expression read across a line ending isn't one line, and isn't counted", () => {
  const across = "error: could not compile `de\nmo` (lib) due to 1 previous error\n";
  assert.deepEqual(oldClosings(across), [1]);
  assert.deepEqual(newClosings(across), []);
  const run: CommandResult = { exit_code: 101, stdout: "", stderr: `error: x\n${across}`, timed_out: false };
  assert.equal(oldCutShort(run), undefined);
  assert.match(cutShort(run)!, /^it exited 101 without the compiler's count/);
});

test("driftOf names what logDrift's loop named before, on logs drawn from a fixed seed", () => {
  const draw = seeded(1211);
  const digests = ["a", "b", "c", ""];
  const oldDrift = (before: string[], after: string[]) => {
    const drift: number[] = [];
    if (before.length !== after.length) drift.push(-1);
    for (let at = 0; at < Math.min(before.length, after.length) && drift.length < 4; at++) if (before[at] !== after[at]) drift.push(at);
    return drift;
  };
  for (let k = 0; k < 100_000; k++) {
    const before = Array.from({ length: draw(9) }, () => digests[draw(digests.length)]!);
    const after = draw(3) === 0 ? [...before] : Array.from({ length: draw(9) }, () => digests[draw(digests.length)]!);
    assert.deepEqual(driftOf(before, after), oldDrift(before, after), JSON.stringify([before, after]));
  }
});
