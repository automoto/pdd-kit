import { test } from "node:test";
import assert from "node:assert/strict";

import {
  argsAfterScript,
  scriptFromVariable,
  scriptViaVariable,
  spotKeptForAnotherProgram,
  spotKeptOffWindows,
  spotKeptWithoutScript,
  spotOwnScriptOnly,
  spotPathStaysParameter,
  spotScriptViaVariable,
} from "./launch-args-rules.ts";

// The spot functions sit in launch-args-rules.ts. Each refuted spot below claims a wrong answer from a spot function's
// proved contract, and must not prove.

// pdd_refute: path_read_as_script
//@ skip
//@ ensures \result === "cd \"$1\""
export function refutePathReadAsScript(): string {
  return spotPathStaysParameter();
}

// pdd_refute: handed_script_on_command_line
//@ skip
//@ ensures \result === "rm -rf \"$1\""
export function refuteHandedScriptOnCommandLine(): string {
  return spotOwnScriptOnly();
}

// pdd_refute: kept_on_windows
//@ skip
//@ ensures \result === false
export function refuteKeptOnWindows(): boolean {
  return spotScriptViaVariable();
}

test("the spots answer as their contracts say", () => {
  assert.equal(spotScriptViaVariable(), true);
  assert.equal(spotKeptOffWindows(), false);
  assert.equal(spotKeptForAnotherProgram(), false);
  assert.equal(spotKeptWithoutScript(), false);
  assert.equal(spotPathStaysParameter(), "C:\\Users\\x\\$(touch y);z");
  assert.equal(spotOwnScriptOnly(), scriptFromVariable);
});

test("argsAfterScript keeps every argument after the script, in order, and puts only pdd-kit's script before them", () => {
  for (const after of [[], ["a"], ["C:\\a b", "$(x)", "'q'", "\"", ""], ["-c", "--", "x"]]) {
    const args = argsAfterScript(["-c", "the script", ...after]);
    assert.deepEqual(args, ["-c", scriptFromVariable, ...after]);
  }
  assert.equal(scriptViaVariable(true, true, ["-c"]), false, "no script, nothing to move");
});
