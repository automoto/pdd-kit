import assert from "node:assert/strict";
import { test } from "node:test";

import { checkOutcome, reportedLength, rerunsAlone, stoppedReason, takesNext, workerCount, type Outcome } from "../src/backends/mutate-job-rules.ts";

// The proofs read numbers as integers. mutate hands these rules exit codes, which are whole numbers (Windows ones up to
// 2^32 - 1); a --jobs of at least 1; counts and positions, which are whole numbers from 0; and an iteration run's first
// survivor's position, which is Infinity until it has one, when takesNext's `stopping` is false and it reads no stopAt.
// Each rule is checked here against the inline code it replaced in spec-quality-tools.ts, over every small case and the
// edges of those numbers, Infinity included.

const outcomes: Outcome[] = ["killed", "survived", "unviable", "timeout", "error"];
const exits = [0, 1, 2, 124, 125, 126, 127, 128, 137, 143, 255, 256, 3221225477, 2 ** 32 - 1, Number.MAX_SAFE_INTEGER];

test("checkOutcome gives the outcome the old reading of a check's end gave", () => {
  for (const leftRunning of [false, true]) for (const timedOut of [false, true]) for (const errored of [false, true]) for (const exit of [...exits, null]) {
    const old = leftRunning ? "error" : timedOut ? "timeout" : errored || exit === null || exit >= 128 ? "error" : exit === 0 ? "survived" : exit === 125 ? "unviable" : "killed";
    assert.equal(checkOutcome(leftRunning, timedOut, errored || exit === null, exit ?? 0), old, JSON.stringify([leftRunning, timedOut, errored, exit]));
  }
});

test("workerCount and rerunsAlone give what the old expressions gave", () => {
  for (let jobs = 1; jobs <= 20; jobs++) for (let tried = 0; tried <= 20; tried++) for (let reused = 0; reused <= tried; reused++) {
    assert.equal(workerCount(jobs, tried, reused), Math.max(1, Math.min(jobs, tried - reused)));
  }
  for (const workers of [1, 2, 8]) for (const outcome of outcomes) {
    const settled = outcome === "killed" || outcome === "survived" || outcome === "unviable";
    assert.equal(rerunsAlone(workers, outcome), workers > 1 && !settled);
  }
});

test("takesNext keeps the old loop's test, and takes nothing once the caller cancels", () => {
  for (let position = 0; position <= 6; position++) for (let tried = 0; tried <= 5; tried++) for (const stopAt of [Number.POSITIVE_INFINITY, 0, 1, 2, 3, 5])
    for (const timeUp of [false, true]) {
      const old = position < tried && position < stopAt && !timeUp;
      assert.equal(takesNext(position, tried, stopAt !== Number.POSITIVE_INFINITY, stopAt, timeUp, false), old);
      assert.equal(takesNext(position, tried, stopAt !== Number.POSITIVE_INFINITY, stopAt, timeUp, true), false);
    }
});

/** Every list of `n` values from `values`. */
const lists = <T>(values: readonly T[], n: number): T[][] => (n === 0 ? [[]] : lists(values, n - 1).flatMap(prefix => values.map(value => [...prefix, value])));

test("reportedLength lists what the old loop listed, on every run of up to four mutants", () => {
  for (let n = 0; n <= 4; n++) for (const has of lists([false, true], n)) for (const kinds of lists(outcomes, n)) for (const iterating of [false, true]) {
    const positions: number[] = [];
    for (let position = 0; position < n && has[position]; position++) {
      positions.push(position);
      if (iterating && kinds[position] === "survived") break;
    }
    assert.equal(reportedLength(kinds, has, iterating), positions.length, JSON.stringify([has, kinds, iterating]));
  }
});

test("stoppedReason names what the old expression named", () => {
  for (let reported = 0; reported <= 4; reported++) for (let planned = 0; planned <= 4; planned++) for (const survivors of [0, 1, 2]) for (const budgetOut of [false, true]) {
    const partial = reported < planned;
    const old = !partial ? undefined : survivors ? "survivor" : budgetOut ? "budget" : "sample";
    const reason = stoppedReason(reported, planned, survivors, budgetOut);
    assert.equal(reason === "none" ? undefined : reason, old);
  }
});
