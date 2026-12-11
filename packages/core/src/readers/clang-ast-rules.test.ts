import assert from "node:assert/strict";
import { test } from "node:test";

import {
  spotEarlierNoStart,
  spotFirstLine,
  spotSecondOffset,
  spotThirdOffset,
  spotBadEarlier,
  spotCarriedFile,
  spotCarriedLine,
  spotFirstDeclaration,
  spotFunctionRecord,
  spotImplicitLeftOut,
  spotNewFileKeepsLine,
  spotNoFileYet,
  spotNoName,
  spotNoStart,
  spotNodeChildrenNotListed,
  spotNodeNotObject,
  spotNodeRead,
  spotOwnOffset,
  spotRootCutShort,
  spotRootNotTranslationUnit,
  spotRootRead,
} from "./clang-ast-rules.ts";

// The spot functions sit in clang-ast-rules.ts, beside the helpers the contracts name: lsc writes an imported
// function's contract into this module without those helpers, so it can't build here. This module imports nothing else
// from it, so the only contracts lsc carries here are the spots', which take no parameters. Each refuted spot below
// claims a wrong answer from a spot function's proved contract, and must not prove. The Node test of the value domain is
// in test/clang-ast-rules-domain.test.ts.

// pdd_refute: carried_file_lost
//@ skip
//@ ensures \result === ""
export function refuteCarriedFileLost(): string {
  return spotCarriedFile();
}

// pdd_refute: new_file_resets_line
//@ skip
//@ ensures \result === 0
export function refuteNewFileResetsLine(): number {
  return spotNewFileKeepsLine();
}

// pdd_refute: place_before_any_file_known
//@ skip
//@ ensures \result === true
export function refuteNoFileKnown(): boolean {
  return spotNoFileYet();
}

// pdd_refute: cut_short_tree_read
//@ skip
//@ ensures \result === "read"
export function refuteCutShortRead(): string {
  return spotRootCutShort();
}

// pdd_refute: children_not_listed_read
//@ skip
//@ ensures \result === "read"
export function refuteChildrenNotListedRead(): string {
  return spotNodeChildrenNotListed();
}

// pdd_refute: implicit_recorded
//@ skip
//@ ensures \result === "record"
export function refuteImplicitRecorded(): string {
  return spotImplicitLeftOut();
}

// pdd_refute: bad_earlier_recorded
//@ skip
//@ ensures \result === "record"
export function refuteBadEarlierRecorded(): string {
  return spotBadEarlier();
}

// pdd_refute: no_start_recorded
//@ skip
//@ ensures \result === "record"
export function refuteNoStartRecorded(): string {
  return spotNoStart();
}

test("spotCarriedFile", () => assert.equal(spotCarriedFile(), "a.c"));
test("spotCarriedLine", () => assert.equal(spotCarriedLine(), 5));
test("spotNewFileKeepsLine", () => assert.equal(spotNewFileKeepsLine(), 5));
test("spotOwnOffset", () => assert.equal(spotOwnOffset(), 40));
test("spotNoFileYet", () => assert.equal(spotNoFileYet(), false));
test("spotRootRead", () => assert.equal(spotRootRead(), "read"));
test("spotRootNotTranslationUnit", () => assert.equal(spotRootNotTranslationUnit(), "not-a-translation-unit"));
test("spotRootCutShort", () => assert.equal(spotRootCutShort(), "no-declarations"));
test("spotNodeRead", () => assert.equal(spotNodeRead(), "read"));
test("spotNodeNotObject", () => assert.equal(spotNodeNotObject(), "not-a-node"));
test("spotNodeChildrenNotListed", () => assert.equal(spotNodeChildrenNotListed(), "children-not-listed"));
test("spotFunctionRecord", () => assert.equal(spotFunctionRecord(), "record"));
test("spotFirstDeclaration", () => assert.equal(spotFirstDeclaration(), "record"));
test("spotImplicitLeftOut", () => assert.equal(spotImplicitLeftOut(), "left-out"));
test("spotNoName", () => assert.equal(spotNoName(), "no-id-or-name"));
test("spotBadEarlier", () => assert.equal(spotBadEarlier(), "bad-earlier"));
test("spotNoStart", () => assert.equal(spotNoStart(), "no-start"));
test("spotFirstLine", () => assert.equal(spotFirstLine(), 3));
test("spotSecondOffset", () => assert.equal(spotSecondOffset(), 20));
test("spotThirdOffset", () => assert.equal(spotThirdOffset(), 30));
test("spotEarlierNoStart", () => assert.equal(spotEarlierNoStart(), "no-start"));
