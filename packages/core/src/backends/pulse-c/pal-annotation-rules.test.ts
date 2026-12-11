import {
  spotAnchorNameWithoutWord,
  spotAssertStatementEnds,
  spotC23AttributeBeforeFunction,
  spotMixedAttributeStays,
  spotOtherAnnotation,
  spotUnclosedAttributeStays,
} from "./pal-annotation-rules.ts";

// Each refuted spot below claims a wrong answer from a spot function's proved contract in pal-annotation-rules.ts, and
// must not prove.

// pdd_refute: other_annotation_read_as_pal
//@ skip
//@ ensures \result === "hot"
export function refuteOtherAnnotationRead(): string {
  return spotOtherAnnotation();
}

// pdd_refute: anchor_without_word_accepted
//@ skip
//@ ensures \result === true
export function refuteAnchorWithoutWordAccepted(): boolean {
  return spotAnchorNameWithoutWord();
}

// pdd_refute: mixed_attribute_removed
//@ skip
//@ ensures \result === []
export function refuteMixedAttributeRemoved(): number[] {
  return spotMixedAttributeStays();
}

// pdd_refute: unclosed_attribute_removed
//@ skip
//@ ensures \result === []
export function refuteUnclosedAttributeRemoved(): number[] {
  return spotUnclosedAttributeStays();
}

// pdd_refute: function_after_attribute_removed
//@ skip
//@ ensures \result === []
export function refuteFunctionAfterAttributeRemoved(): number[] {
  return spotC23AttributeBeforeFunction();
}

// pdd_refute: assert_statement_missed
//@ skip
//@ ensures \result === [0, 0]
export function refuteAssertStatementMissed(): number[] {
  return spotAssertStatementEnds();
}
