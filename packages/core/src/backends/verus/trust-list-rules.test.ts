import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotAccountOrder,
  spotAssumeTermination,
  spotAssumptionNoPiece,
  spotBenignTrue,
  spotBodylessSpec,
  spotCommentEndsAtCarriageReturn,
  spotDeclaredExternal,
  spotExternalBody,
  spotFirstReportKeys,
  spotFlagFalse,
  spotKindWholeWord,
  spotLineBlank,
  spotLineCarriageReturn,
  spotLineComment,
  spotLineOnlyComment,
  spotLinePlain,
  spotLineSpacing,
  spotOnePiecePerIdentity,
  spotOtherCrateExternal,
  spotOtherCrateFunction,
  spotOtherCrateType,
  spotOwnExternal,
  spotOwnFunction,
  spotOwnType,
  spotStdType,
  spotStructuralTrue,
  spotStructuralValue,
  spotToolchainExternal,
  spotTrustedFirst,
  spotUnknownFlag,
  spotUnknownValue,
  spotUnnamedCrate,
  spotUnnamedCrateExternal,
  spotUnnamedCrateType,
  spotVstdFunction,
  type Piece,
} from "./trust-list-rules.ts";

// The spot functions sit in trust-list-rules.ts, beside the reader their contracts name: lsc 0.6.6 writes an imported
// function's contract into this module with that reader unqualified and without its module, so it can't build here.
// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: comment_counted_in_the_key
//@ skip
//@ ensures \result === "external_body app::io::read_input # stated in the plan"
export function refuteLineComment(): string {
  return spotLineComment();
}

// pdd_refute: spacing_kept_in_the_key
//@ skip
//@ ensures \result === "  external_body \t  app::io::read_input  "
export function refuteLineSpacing(): string {
  return spotLineSpacing();
}

// pdd_refute: comment_line_names_a_piece
//@ skip
//@ ensures \result !== ""
export function refuteLineOnlyComment(): string {
  return spotLineOnlyComment();
}

// pdd_refute: unknown_flag_passed_over
//@ skip
//@ ensures \result === ""
export function refuteUnknownFlag(): string {
  return spotUnknownFlag();
}

// pdd_refute: unknown_value_passed_over
//@ skip
//@ ensures \result === ""
export function refuteUnknownValue(): string {
  return spotUnknownValue();
}

// pdd_refute: other_crate_audited
//@ skip
//@ ensures \result === true
export function refuteOtherCrateFunction(): boolean {
  return spotOtherCrateFunction();
}

// pdd_refute: ignored_code_first
//@ skip
//@ ensures \result[0].ignored
export function refuteTrustedFirst(): Piece[] {
  return spotTrustedFirst();
}

// pdd_refute: assumption_offered_as_a_piece
//@ skip
//@ ensures \result.length === 1
export function refuteAssumptionNoPiece(): Piece[] {
  return spotAssumptionNoPiece();
}

// pdd_refute: one_item_two_pieces
//@ skip
//@ ensures \result.length === 2
export function refuteOnePiecePerIdentity(): Piece[] {
  return spotOnePiecePerIdentity();
}

// pdd_refute: account_order_swapped
//@ skip
//@ ensures \result[0].identity === "external_body app::m%1::read"
export function refuteAccountOrder(): Piece[] {
  return spotAccountOrder();
}

// pdd_refute: later_report_keys_the_piece
//@ skip
//@ ensures \result[0].key === "external_body app::second"
export function refuteFirstReportKeys(): Piece[] {
  return spotFirstReportKeys();
}

test("spotLinePlain", () => assert.equal(spotLinePlain(), "external_body app::io::read_input"));
test("spotLineSpacing", () => assert.equal(spotLineSpacing(), "external_body app::io::read_input"));
test("spotLineComment", () => assert.equal(spotLineComment(), "external_body app::io::read_input"));
test("spotLineCarriageReturn", () => assert.equal(spotLineCarriageReturn(), "external_body app::io::read_input"));
test("spotLineOnlyComment", () => assert.equal(spotLineOnlyComment(), ""));
test("spotLineBlank", () => assert.equal(spotLineBlank(), ""));
test("spotCommentEndsAtCarriageReturn", () => assert.equal(spotCommentEndsAtCarriageReturn(), "x #z"));
test("spotExternalBody", () => assert.equal(spotExternalBody(), "external_body"));
test("spotAssumeTermination", () => assert.equal(spotAssumeTermination(), "assume_termination"));
test("spotBodylessSpec", () => assert.equal(spotBodylessSpec(), ""));
test("spotUnknownFlag", () => assert.equal(spotUnknownFlag(), "unknown-attribute"));
test("spotUnknownValue", () => assert.equal(spotUnknownValue(), "unknown-attribute"));
test("spotStructuralTrue", () => assert.equal(spotStructuralTrue(), "unknown-attribute"));
test("spotBenignTrue", () => assert.equal(spotBenignTrue(), ""));
test("spotFlagFalse", () => assert.equal(spotFlagFalse(), ""));
test("spotStructuralValue", () => assert.equal(spotStructuralValue(), ""));
test("spotKindWholeWord", () => assert.equal(spotKindWholeWord(), false));
test("spotVstdFunction", () => assert.equal(spotVstdFunction(), false));
test("spotOtherCrateFunction", () => assert.equal(spotOtherCrateFunction(), false));
test("spotOwnFunction", () => assert.equal(spotOwnFunction(), true));
test("spotUnnamedCrate", () => assert.equal(spotUnnamedCrate(), true));
test("spotStdType", () => assert.equal(spotStdType(), false));
test("spotOwnType", () => assert.equal(spotOwnType(), true));
test("spotOtherCrateType", () => assert.equal(spotOtherCrateType(), false));
test("spotUnnamedCrateType", () => assert.equal(spotUnnamedCrateType(), true));
test("spotDeclaredExternal", () => assert.equal(spotDeclaredExternal(), false));
test("spotOwnExternal", () => assert.equal(spotOwnExternal(), true));
test("spotToolchainExternal", () => assert.equal(spotToolchainExternal(), false));
test("spotOtherCrateExternal", () => assert.equal(spotOtherCrateExternal(), false));
test("spotUnnamedCrateExternal", () => assert.equal(spotUnnamedCrateExternal(), true));
test("spotTrustedFirst", () => assert.deepEqual(spotTrustedFirst(), [
  { key: "external_body app::io::read_input", identity: "external_body app::io::read_input", ignored: false },
  { key: "external app::io::helper", identity: "external app::io::helper", ignored: true },
]));
test("spotAssumptionNoPiece", () => assert.deepEqual(spotAssumptionNoPiece(), []));
test("spotOnePiecePerIdentity", () => assert.equal(spotOnePiecePerIdentity().length, 1));
test("spotAccountOrder", () => assert.deepEqual(spotAccountOrder().map(piece => piece.identity), ["external_body app::m%0::read", "external_body app::m%1::read"]));
test("spotFirstReportKeys", () => assert.deepEqual(spotFirstReportKeys(), [{ key: "external_body app::first", identity: "external_body app::f", ignored: false }]));
