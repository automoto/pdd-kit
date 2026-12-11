import assert from "node:assert/strict";
import { test } from "node:test";

import {
  spotExternalBody, spotExternalWithoutComment, spotFnBody, spotFnWithoutBody, spotGlobalFact, spotGlobalFactElsewhere, spotLetDeclarationOnly,
  spotLetValue, spotLiteralFact, spotLiteralOtherType, spotMaxAlign, spotMaxAlignNoNumber, spotNameAsWritten, spotPureDeclaration,
  spotPureOtherName, spotTargetFact, spotTargetFactLonger, spotUnknownSource,
} from "./pal-output-rules.ts";

// Each spot's proved answer, run on Node.
test("pal-output-rules' spots give their proved answers on Node", () => {
  assert.deepEqual(
    [spotTargetFact(), spotGlobalFact(), spotGlobalFactElsewhere(), spotLiteralFact(), spotLiteralOtherType(), spotPureDeclaration(),
      spotPureOtherName(), spotNameAsWritten(), spotExternalBody(), spotExternalWithoutComment(), spotUnknownSource()],
    ["pal", "pal", "", "pal", "", "pure", "", "", "external", "", ""],
  );
  assert.deepEqual(
    [spotMaxAlign(), spotMaxAlignNoNumber(), spotTargetFactLonger(), spotFnBody(), spotFnWithoutBody(), spotLetValue(), spotLetDeclarationOnly()],
    [true, false, false, true, false, true, false],
  );
});

// Each refuted spot below claims a wrong answer from a spot function's proved contract in pal-output-rules.ts, and must
// not prove.

// pdd_refute: global_fact_in_function_module
//@ skip
//@ ensures \result === "pal"
export function refuteGlobalFactInFunction(): string {
  return spotGlobalFactElsewhere();
}

// pdd_refute: max_align_without_number
//@ skip
//@ ensures \result === true
export function refuteMaxAlignWithoutNumber(): boolean {
  return spotMaxAlignNoNumber();
}

// pdd_refute: name_read_as_pattern
//@ skip
//@ ensures \result === "pure"
export function refuteNameReadAsPattern(): string {
  return spotNameAsWritten();
}

// pdd_refute: external_without_comment
//@ skip
//@ ensures \result === "external"
export function refuteExternalWithoutComment(): string {
  return spotExternalWithoutComment();
}

// pdd_refute: unknown_source_trusted
//@ skip
//@ ensures \result === "pure"
export function refuteUnknownSourceTrusted(): string {
  return spotUnknownSource();
}

// pdd_refute: fn_without_body_defines
//@ skip
//@ ensures \result === true
export function refuteFnWithoutBody(): boolean {
  return spotFnWithoutBody();
}
