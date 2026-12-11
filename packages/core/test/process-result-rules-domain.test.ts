import assert from "node:assert/strict";
import { test } from "node:test";

import { processFailure, truncationNote, type ProcessResult } from "../src/workflows/lib/processes.ts";
import { processFailure as failureRule, stderrExcerpt, truncationNote as noteRule } from "../src/workflows/lib/process-result-rules.ts";

/**
 * truncationNote and processFailure decided their words inline before the process result rules decided them. These
 * tests run the inline decisions as they were beside the rules, on Node's strings, and expect the same words every time.
 */

const stderrKept = 8_000;

function earlierNote(result: ProcessResult): string | undefined {
  const cut = [
    ...(result.stdout_truncated ? ["its stdout was cut short"] : []),
    ...(result.stderr_truncated ? [`only the last ${stderrKept} characters of its stderr were kept`] : []),
  ];
  return cut.length ? cut.join(" and ") : undefined;
}

function earlierFailure(result: ProcessResult, timeoutMs?: number): string | undefined {
  if (result.error) return `could not start: ${result.error}`;
  if (result.timed_out) return `timed out after ${timeoutMs} ms${result.left_running ? `, and ${result.left_running}` : ""}`;
  if (result.exit_code !== 0) {
    const stderr = result.stderr.trim();
    const shown = stderr.length > 500 || result.stderr_truncated ? ` (stderr cut to its last ${Math.min(stderr.length, 500)} characters)` : "";
    return `exited ${result.exit_code ?? "by signal"}${stderr ? `${shown}: ${stderr.slice(-500)}` : ""}`;
  }
  if (result.stdout_truncated) return "printed more output than is kept, so its output was cut short";
  return undefined;
}

/** Each piece is one or two UTF-16 units: ASCII, a letter outside ASCII, an astral character, each lone surrogate, and spaces the trim drops. */
const pieces = ["x", "é", "😀", "\ud800", "\udc00", " ", "\n", "\t"];

test("the stderr rule reads Node's strings as the inline code did: 499 to 502 units, astral characters and lone surrogates", () => {
  for (const size of [0, 1, 250, 499, 500, 501, 502, 1000]) for (const piece of pieces) for (const cut of [false, true]) {
    const stderr = piece.repeat(size).trim();
    const shown = stderr.length > 500 || cut ? ` (stderr cut to its last ${Math.min(stderr.length, 500)} characters)` : "";
    assert.equal(stderrExcerpt(stderr, cut), stderr ? `${shown}: ${stderr.slice(-500)}` : "", JSON.stringify([size, piece, cut]));
  }
  // A cut that splits an astral character (U+1F600, \ud83d\ude00) keeps its low half, as the inline slice did.
  assert.equal(stderrExcerpt(`${"😀".repeat(250)}x`, false), ` (stderr cut to its last 500 characters): \ude00${"😀".repeat(249)}x`);
});

test("the cut-output rule spells the kept count as Node does, whole or not", () => {
  for (const kept of [0, 8000, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(noteRule(true, true, kept), `its stdout was cut short and only the last ${kept} characters of its stderr were kept`);
    assert.equal(noteRule(false, true, kept), `only the last ${kept} characters of its stderr were kept`);
  }
});

/** A small seeded generator, so a failure names the case that fails. */
function generator(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(choices: readonly T[]): T => choices[Math.floor(next() * choices.length)]!;
  const text = (sizes: readonly number[]) => {
    const size = pick(sizes);
    let out = "";
    while (out.length < size) out += pick(pieces);
    return out;
  };
  return { next, pick, text };
}

test("processFailure and truncationNote give the inline words on 120,000 generated results", () => {
  const { next, pick, text } = generator(76);
  for (let run = 0; run < 120_000; run++) {
    const result: ProcessResult = {
      exit_code: pick([0, 0, 1, 2, 127, -1, null]),
      stdout: "",
      stderr: text([0, 0, 1, 5, 499, 500, 501, 502, 520, 1200]),
      timed_out: next() < 0.2,
      ...(next() < 0.3 ? { stdout_truncated: true as const } : {}),
      ...(next() < 0.3 ? { stderr_truncated: true as const } : {}),
      ...(next() < 0.15 ? { error: pick(["", "spawn ENOENT", "spawn EACCES", "😀\ud800"]) } : {}),
      ...(next() < 0.2 ? { left_running: pick(["", "a process it started may still run", " "]) } : {}),
    };
    const timeoutMs = pick([undefined, 0, 1000, 1.5]);
    const at = JSON.stringify([run, result, timeoutMs]);
    assert.equal(processFailure(result, timeoutMs), earlierFailure(result, timeoutMs), at);
    assert.equal(truncationNote(result), earlierNote(result), at);
  }
});

test("each rule's contract, read by Node, gives what the rule gives on 120,000 generated values", () => {
  const { next, pick, text } = generator(7600);
  for (let run = 0; run < 120_000; run++) {
    const stdoutCut = next() < 0.5;
    const stderrCut = next() < 0.5;
    const kept = pick([0, 8000, 1.5, Number.NaN]);
    assert.equal(noteRule(stdoutCut, stderrCut, kept), stdoutCut && stderrCut ? "its stdout was cut short and only the last " + kept + " characters of its stderr were kept" : stdoutCut ? "its stdout was cut short" : stderrCut ? "only the last " + kept + " characters of its stderr were kept" : "");
    const stderr = text([0, 1, 499, 500, 501, 900]);
    assert.equal(stderrExcerpt(stderr, stderrCut), stderr === "" ? "" : stderr.length > 500 ? " (stderr cut to its last 500 characters): " + stderr.slice(stderr.length - 500, stderr.length) : stderrCut ? " (stderr cut to its last " + stderr.length + " characters): " + stderr : ": " + stderr);
    const [error, timeoutText, leftRunning, exitText, excerpt] = [pick(["", "spawn ENOENT"]), pick(["1000", "undefined"]), pick(["", "a process it started may still run"]), pick(["1", "by signal"]), pick(["", ": boom"])];
    const [timedOut, failed] = [next() < 0.5, next() < 0.5];
    assert.equal(failureRule(error, timedOut, timeoutText, leftRunning, failed, exitText, excerpt, stdoutCut), error !== "" ? "could not start: " + error : timedOut ? (leftRunning === "" ? "timed out after " + timeoutText + " ms" : "timed out after " + timeoutText + " ms, and " + leftRunning) : failed ? "exited " + exitText + excerpt : stdoutCut ? "printed more output than is kept, so its output was cut short" : "");
  }
});
