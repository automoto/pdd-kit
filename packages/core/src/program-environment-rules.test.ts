import { test } from "node:test";
import assert from "node:assert/strict";

import {
  childKeeps, pathIndex, spotProgramDropsFunction, spotProgramDropsPath, spotProgramKeepsHome, spotShellStateBashOptions, spotShellStateEnv, spotShellStateFunction,
  spotShellStateHome, spotShellStateLineFeed, spotShellStateLonger, spotShellStateNoEnding, spotShellStateNoName, spotShellStateOlderFunction, spotShellStateReturn,
  spotShellStateShellOptions,
} from "./program-environment-rules.ts";

test("spotShellStateFunction", () => assert.equal(spotShellStateFunction(), true));
test("spotShellStateOlderFunction", () => assert.equal(spotShellStateOlderFunction(), true));
test("spotShellStateEnv", () => assert.equal(spotShellStateEnv(), true));
test("spotShellStateShellOptions", () => assert.equal(spotShellStateShellOptions(), true));
test("spotShellStateBashOptions", () => assert.equal(spotShellStateBashOptions(), true));
test("spotShellStateNoName", () => assert.equal(spotShellStateNoName(), false));
test("spotShellStateLineFeed", () => assert.equal(spotShellStateLineFeed(), false));
test("spotShellStateReturn", () => assert.equal(spotShellStateReturn(), false));
test("spotShellStateNoEnding", () => assert.equal(spotShellStateNoEnding(), false));
test("spotShellStateLonger", () => assert.equal(spotShellStateLonger(), false));
test("spotShellStateHome", () => assert.equal(spotShellStateHome(), false));
test("spotProgramKeepsHome", () => assert.equal(spotProgramKeepsHome(), true));
test("spotProgramDropsPath", () => assert.equal(spotProgramDropsPath(), false));
test("spotProgramDropsFunction", () => assert.equal(spotProgramDropsFunction(), false));

// pdd_refute: exported_function_kept
//@ skip
//@ ensures \result === false
export function refuteShellStateFunction(): boolean {
  return spotShellStateFunction();
}

// pdd_refute: older_exported_function_kept
//@ skip
//@ ensures \result === false
export function refuteShellStateOlderFunction(): boolean {
  return spotShellStateOlderFunction();
}

// pdd_refute: nameless_function_dropped
//@ skip
//@ ensures \result === true
export function refuteShellStateNoName(): boolean {
  return spotShellStateNoName();
}

// pdd_refute: line_feed_in_function_name_dropped
//@ skip
//@ ensures \result === true
export function refuteShellStateLineFeed(): boolean {
  return spotShellStateLineFeed();
}

// pdd_refute: path_kept_as_it_was
//@ skip
//@ ensures \result === true
export function refuteProgramDropsPath(): boolean {
  return spotProgramDropsPath();
}

// pdd_refute: exported_function_handed_on
//@ skip
//@ ensures \result === true
export function refuteProgramDropsFunction(): boolean {
  return spotProgramDropsFunction();
}

// pdd_spot: of PATH's spellings, the first in sort order is the one, wherever it is.
//@ ensures \result === 1
export function spotPathFirstInSortOrder(): number {
  return pathIndex(["Path", "PATH", "path"], ["PATH", "PATH", "PATH"]);
}
test("spotPathFirstInSortOrder", () => assert.equal(spotPathFirstInSortOrder(), 1));

// pdd_refute: first_listed_spelling_taken
//@ skip
//@ ensures \result === 0
export function refutePathFirstInSortOrder(): number {
  return pathIndex(["Path", "PATH", "path"], ["PATH", "PATH", "PATH"]);
}

// pdd_spot: of names spelled PATH that sort alike, the first place is the one.
//@ ensures \result === 0
export function spotPathFirstPlace(): number {
  return pathIndex(["PATH", "PATH"], ["PATH", "PATH"]);
}
test("spotPathFirstPlace", () => assert.equal(spotPathFirstPlace(), 0));

// pdd_refute: later_place_taken
//@ skip
//@ ensures \result === 1
export function refutePathFirstPlace(): number {
  return pathIndex(["PATH", "PATH"], ["PATH", "PATH"]);
}

// pdd_spot: an environment that spells no PATH gives none.
//@ ensures \result === -1
export function spotPathNone(): number {
  return pathIndex(["HOME", "Paths"], ["HOME", "PATHS"]);
}
test("spotPathNone", () => assert.equal(spotPathNone(), -1));

// pdd_refute: other_name_read_as_path
//@ skip
//@ ensures \result === 1
export function refutePathNone(): number {
  return pathIndex(["HOME", "Paths"], ["HOME", "PATHS"]);
}

// pdd_spot: an environment's one PATH is the one.
//@ ensures \result === 1
export function spotPathOnly(): number {
  return pathIndex(["HOME", "PATH"], ["HOME", "PATH"]);
}
test("spotPathOnly", () => assert.equal(spotPathOnly(), 1));

// pdd_spot: a child on Windows keeps HOME as it is.
//@ ensures \result === true
export function spotChildKeepsHome(): boolean {
  return childKeeps("HOME");
}
test("spotChildKeepsHome", () => assert.equal(spotChildKeepsHome(), true));

// pdd_spot: a child on Windows gets NoDefaultCurrentDirectoryInExePath and PATH anew, never as they were.
//@ ensures \result === false
export function spotChildDropsOwn(): boolean {
  return childKeeps("NODEFAULTCURRENTDIRECTORYINEXEPATH") || childKeeps("PATH");
}
test("spotChildDropsOwn", () => assert.equal(spotChildDropsOwn(), false));

// pdd_refute: inherited_no_default_kept
//@ skip
//@ ensures \result === true
export function refuteChildDropsOwn(): boolean {
  return childKeeps("NODEFAULTCURRENTDIRECTORYINEXEPATH");
}
