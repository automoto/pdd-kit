import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { installOutcome, traceVerdict } from "../packages/core/src/backends/InstallLock.model/crosscheck/verdict.mjs";

const agreed = "COUNTEREXAMPLE: invariant TraceUnfinished is violated, by this trace:\n1. Initial predicate\n";
const passed = "PASS: TLC explored all 12 distinct reachable states (20 generated, depth 5) and found no violation. This holds for the configuration's constants and constraints only.\n";

describe("the InstallLock replay's verdict on a trace", () => {
  test("agrees only when TLC's wrapper exited 0 and its first line is a counterexample to TraceUnfinished", () => {
    assert.equal(traceVerdict({ code: 0, signal: null, stdout: agreed, stderr: "" }), "agrees");
    assert.equal(traceVerdict({ code: 0, signal: null, stdout: "COUNTEREXAMPLE: invariant TraceUnfinished is violated by an initial state, by this trace:\n", stderr: "" }), "agrees", "an empty log");
    assert.equal(traceVerdict({ code: 0, signal: null, stdout: passed, stderr: "" }), "disagrees");
  });

  test("gives no verdict for a counterexample to another invariant, even one whose trace names TraceUnfinished", () => {
    const verdict = traceVerdict({ code: 0, signal: null, stdout: "COUNTEREXAMPLE: invariant TypeOK is violated, by this trace:\n1. TraceUnfinished = TRUE\n", stderr: "" });
    assert.match(verdict, /^error: COUNTEREXAMPLE: invariant TypeOK is violated/);
    assert.match(traceVerdict({ code: 0, signal: null, stdout: "COUNTEREXAMPLE: invariant TraceUnfinishedSoon is violated, by this trace:\n", stderr: "" }), /^error: /);
    assert.match(traceVerdict({ code: 0, signal: null, stdout: "UNCHECKED: TLC stopped before exploring every state\n", stderr: "" }), /^error: UNCHECKED/);
  });

  test("judges a run that exited 0 or 1 by its first line, and gives no verdict when the wrapper exited otherwise or by a signal, whatever it printed", () => {
    // tla tlc exits 1 for a counterexample.
    assert.equal(traceVerdict({ code: 1, signal: null, stdout: agreed, stderr: "" }), "agrees");
    assert.match(traceVerdict({ code: 1, signal: null, stdout: "", stderr: "java: not found\n" }), /^error: pdd-kit tool tla tlc printed no outcome first: .*java: not found/);
    assert.match(traceVerdict({ code: 2, signal: null, stdout: agreed, stderr: "java: not found\n" }), /^error: pdd-kit tool tla tlc exited 2: .*java: not found/);
    assert.match(traceVerdict({ code: 125, signal: null, stdout: agreed, stderr: "" }), /^error: pdd-kit tool tla tlc exited 125/);
    assert.match(traceVerdict({ code: null, signal: "SIGTERM", stdout: passed, stderr: "" }), /^error: pdd-kit tool tla tlc was stopped by SIGTERM/);
  });

  test("never reads a verdict from stderr", () => {
    assert.match(traceVerdict({ code: 0, signal: null, stdout: "ERROR: TLC couldn't parse MCTrace.tla\n", stderr: agreed }), /^error: ERROR/);
    assert.match(traceVerdict({ code: 0, signal: null, stdout: "", stderr: passed }), /^error: pdd-kit tool tla tlc printed no outcome first: PASS/);
  });
});

describe("how the replay reads an install's end", () => {
  test("an install the replay killed is killed only when SIGKILL ended it", () => {
    assert.equal(installOutcome({ sentKill: true, timed: false, code: null, signal: "SIGKILL", out: "" }), "killed");
    assert.equal(installOutcome({ sentKill: false, timed: false, code: null, signal: "SIGKILL", out: "" }), undefined, "a SIGKILL the replay didn't send");
    assert.equal(installOutcome({ sentKill: true, timed: false, code: null, signal: "SIGTERM", out: "" }), undefined);
    assert.equal(installOutcome({ sentKill: true, timed: false, code: 0, signal: null, out: "returned" }), "returned", "one that returned before the kill came");
  });

  test("an install returned or stopped only when it exited 0 and said so, and stopped only with a time limit", () => {
    assert.equal(installOutcome({ sentKill: false, timed: false, code: 0, signal: null, out: "returned" }), "returned");
    assert.equal(installOutcome({ sentKill: false, timed: false, code: 1, signal: null, out: "returned" }), undefined, "said it returned, then exited 1");
    assert.equal(installOutcome({ sentKill: false, timed: true, code: 0, signal: null, out: "stopped" }), "stopped");
    assert.equal(installOutcome({ sentKill: false, timed: false, code: 0, signal: null, out: "stopped" }), undefined, "stopped without a time limit");
    assert.equal(installOutcome({ sentKill: false, timed: false, code: 0, signal: null, out: "FAILED widget 1.2.3 isn't installed" }), undefined);
  });
});
