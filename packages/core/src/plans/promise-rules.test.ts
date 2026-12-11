import { test } from "node:test";
import assert from "node:assert/strict";
import { bestIndex, commentCut, cutsOf, isSpaceIn, isWordChar, readFrom, type Cut } from "./promise-rules.ts";

// pdd_spot: two lines that read as one sentence together are read as that one sentence, though each reads as a sentence on its own.
//@ ensures \result === 0
export function spotWrappedSentenceFirst(): number {
  const start: number[] = [0, -1, -1];
  const reached = readFrom(readFrom(start, 0, [false, true, true]), 1, [false, false, true]);
  return reached.length > 2 ? reached[2]! : -1;
}

// pdd_refute: wrapped_sentence_split
//@ skip
//@ ensures \result === 1
export function refuteWrappedSentenceSplit(): number {
  const start: number[] = [0, -1, -1];
  const reached = readFrom(readFrom(start, 0, [false, true, true]), 1, [false, false, true]);
  return reached.length > 2 ? reached[2]! : -1;
}

// pdd_spot: two stacked sentences are read as two, the second starting at the second line.
//@ ensures \result === 1
export function spotStackedSentences(): number {
  const start: number[] = [0, -1, -1];
  return readFrom(readFrom(start, 0, [false, true, false]), 1, [false, false, true])[2]!;
}

// pdd_spot: a sentence wrapped over two lines reads only as a whole: its first line alone reaches nothing.
//@ ensures \result === -1
export function spotWrappedFirstLineAlone(): number {
  const start: number[] = [0, -1, -1];
  return readFrom(start, 0, [false, false, true])[1]!;
}

// pdd_spot: and the two lines together reach the end.
//@ ensures \result === 0
export function spotWrappedWhole(): number {
  const start: number[] = [0, -1, -1];
  const reached = readFrom(start, 0, [false, false, true]);
  return reached.length > 2 ? reached[2]! : -1;
}

// pdd_spot: a line no sentence covers leaves the end unreached.
//@ ensures \result === -1
export function spotUnreadLine(): number {
  const start: number[] = [0, -1, -1];
  return readFrom(readFrom(start, 0, [false, true, false]), 1, [false, false, false])[2]!;
}

// pdd_refute: unread_line_reached
//@ skip
//@ ensures \result !== -1
export function refuteUnreadLineReached(): number {
  const start: number[] = [0, -1, -1];
  const reached = readFrom(readFrom(start, 0, [false, true, false]), 1, [false, false, false]);
  return reached.length > 2 ? reached[2]! : -1;
}

// pdd_spot: an allowed run from a line no reading reaches leaves its end unreached.
//@ ensures \result === -1
export function spotUnreachedStart(): number {
  const start: number[] = [0, -1, -1];
  return readFrom(readFrom(start, 0, [false, false, false]), 1, [false, false, true])[2]!;
}

// pdd_refute: unreached_start_read
//@ skip
//@ ensures \result !== -1
export function refuteUnreachedStartRead(): number {
  const start: number[] = [0, -1, -1];
  const reached = readFrom(readFrom(start, 0, [false, false, false]), 1, [false, false, true]);
  return reached.length > 2 ? reached[2]! : -1;
}

// pdd_spot: two stacked sentences are cut at the end, at the second line and at the start.
//@ ensures \result.length === 3 && \result[0] === 2 && \result[1] === 1 && \result[2] === 0
export function spotStackedCuts(): number[] {
  return cutsOf([0, 0, 1], 2);
}

// pdd_refute: stacked_cuts_merged
//@ skip
//@ ensures \result.length === 2
export function refuteStackedCutsMerged(): number[] {
  return cutsOf([0, 0, 1], 2);
}

// pdd_spot: no lines are cut only at the start.
//@ ensures \result.length === 1 && \result[0] === 0
export function spotNoLinesCuts(): number[] {
  return cutsOf([0], 0);
}

// pdd_spot: of two candidates with the same share of words, the first is named.
//@ ensures \result === 0
export function spotTiedShareFirst(): number {
  return bestIndex([1, 2], [2, 4]);
}

// pdd_refute: tied_share_last
//@ skip
//@ ensures \result === 1
export function refuteTiedShareLast(): number {
  return bestIndex([1, 2], [2, 4]);
}

// pdd_spot: a candidate sharing more of its words is named over an earlier one.
//@ ensures \result === 1
export function spotLargerShare(): number {
  return bestIndex([1, 3], [4, 4]);
}

// pdd_spot: neighboring shares of words near 2^26 are ordered exactly: 67108862 of 67108863 beats 67108861 of 67108862.
//@ ensures \result === 1
export function spotNearBoundShare(): number {
  return bestIndex([67108861, 67108862], [67108862, 67108863]);
}

// pdd_spot: no candidates name none.
//@ ensures \result === -1
export function spotNoCandidates(): number {
  return bestIndex([], []);
}

// pdd_spot: a tab is white space when the caller's white space holds one.
//@ ensures \result === true
export function spotTabIsSpace(): boolean {
  return isSpaceIn(" \t", "\t");
}

// pdd_spot: an underscore is part of a word, so contract_ is not the word contract.
//@ ensures \result === true
export function spotUnderscoreInWord(): boolean {
  return isWordChar("_");
}

// pdd_spot: a line inside an open block comment runs to the block's closer, which closes the block, without the star that opens the line.
//@ ensures \result.comment && \result.start === 1 && \result.end === 18 && \result.closer === ""
export function spotOpenBlockCloses(): Cut {
  return commentCut("* the loan is due */", 1, "*/", " ");
}

// pdd_refute: open_block_left_open
//@ skip
//@ ensures \result.closer === "*/"
export function refuteOpenBlockLeftOpen(): Cut {
  return commentCut("* the loan is due */", 1, "*/", " ");
}

// pdd_spot: a line inside an open block comment without its closer runs to the line's end and leaves the block open.
//@ ensures \result.comment && \result.start === 0 && \result.end === 15 && \result.closer === "*/"
export function spotOpenBlockRunsOn(): Cut {
  return commentCut("the loan is due", 1, "*/", " ");
}

// pdd_spot: a //@ contract line is a comment whose text follows the word contract.
//@ ensures \result.comment && \result.start === 12 && \result.end === 28 && \result.closer === ""
export function spotContractLine(): Cut {
  return commentCut("//@ contract The loan is due", 1, "", " ");
}

// pdd_spot: a //@ ensures line is no comment.
//@ ensures !\result.comment && \result.closer === ""
export function spotEnsuresLine(): Cut {
  return commentCut("//@ ensures x", 1, "", " ");
}

// pdd_refute: ensures_line_read
//@ skip
//@ ensures \result.comment
export function refuteEnsuresLineRead(): Cut {
  return commentCut("//@ ensures x", 1, "", " ");
}

// pdd_spot: nor is a //@ line whose word only starts with contract.
//@ ensures !\result.comment
export function spotContractedLine(): Cut {
  return commentCut("//@ contracted", 1, "", " ");
}

// pdd_spot: a line comment's text follows its slashes and one exclamation mark.
//@ ensures \result.comment && \result.start === 3 && \result.end === 12 && \result.closer === ""
export function spotLineComment(): Cut {
  return commentCut("//! the loan", 1, "", " ");
}

// pdd_refute: exclamation_mark_kept
//@ skip
//@ ensures \result.start === 2
export function refuteExclamationMarkKept(): Cut {
  return commentCut("//! the loan", 1, "", " ");
}

// pdd_spot: a block comment on one line runs from its opening stars to its closer.
//@ ensures \result.comment && \result.start === 3 && \result.end === 8 && \result.closer === ""
export function spotBlockOneLine(): Cut {
  return commentCut("/** due */", 1, "", " ");
}

// pdd_spot: a block comment without its closer runs to the line's end and leaves the block open.
//@ ensures \result.comment && \result.start === 2 && \result.end === 6 && \result.closer === "*/"
export function spotBlockOpens(): Cut {
  return commentCut("/* due", 1, "", " ");
}

// pdd_refute: open_block_closed
//@ skip
//@ ensures \result.closer === ""
export function refuteOpenBlockClosed(): Cut {
  return commentCut("/* due", 1, "", " ");
}

// pdd_spot: a TLA+ line comment's text follows its backslash and stars.
//@ ensures \result.comment && \result.start === 2 && \result.end === 11 && \result.closer === ""
export function spotTlaLineComment(): Cut {
  return commentCut("\\* the loan", 2, "", " ");
}

// pdd_spot: a TLA+ block comment on one line runs from its opening stars to its closer.
//@ ensures \result.comment && \result.start === 2 && \result.end === 7 && \result.closer === ""
export function spotTlaBlockOneLine(): Cut {
  return commentCut("(* due *)", 2, "", " ");
}

// pdd_spot: a line of code is no comment, though it ends with one.
//@ ensures !\result.comment && \result.closer === ""
export function spotCodeLine(): Cut {
  return commentCut("let x = 1; // due", 1, "", " ");
}

// pdd_refute: code_line_read
//@ skip
//@ ensures \result.comment
export function refuteCodeLineRead(): Cut {
  return commentCut("let x = 1; // due", 1, "", " ");
}

// pdd_spot: a TLA+ comment mark opens no comment in Rust.
//@ ensures !\result.comment
export function spotTlaMarkInRust(): Cut {
  return commentCut("\\* due", 1, "", " ");
}

test("spotWrappedSentenceFirst", () => assert.equal(spotWrappedSentenceFirst(), 0));
test("spotStackedSentences", () => assert.equal(spotStackedSentences(), 1));
test("spotWrappedFirstLineAlone", () => assert.equal(spotWrappedFirstLineAlone(), -1));
test("spotWrappedWhole", () => assert.equal(spotWrappedWhole(), 0));
test("spotUnreadLine", () => assert.equal(spotUnreadLine(), -1));
test("spotUnreachedStart", () => assert.equal(spotUnreachedStart(), -1));
test("spotStackedCuts", () => assert.deepEqual(spotStackedCuts(), [2, 1, 0]));
test("spotNoLinesCuts", () => assert.deepEqual(spotNoLinesCuts(), [0]));
test("spotTabIsSpace", () => assert.equal(spotTabIsSpace(), true));
test("spotUnderscoreInWord", () => assert.equal(spotUnderscoreInWord(), true));
test("spotOpenBlockCloses", () => assert.deepEqual(spotOpenBlockCloses(), { comment: true, start: 1, end: 18, closer: "" }));
test("spotOpenBlockRunsOn", () => assert.deepEqual(spotOpenBlockRunsOn(), { comment: true, start: 0, end: 15, closer: "*/" }));
test("spotContractLine", () => assert.deepEqual(spotContractLine(), { comment: true, start: 12, end: 28, closer: "" }));
test("spotEnsuresLine", () => assert.deepEqual(spotEnsuresLine(), { comment: false, start: 0, end: 0, closer: "" }));
test("spotContractedLine", () => assert.deepEqual(spotContractedLine(), { comment: false, start: 0, end: 0, closer: "" }));
test("spotLineComment", () => assert.deepEqual(spotLineComment(), { comment: true, start: 3, end: 12, closer: "" }));
test("spotBlockOneLine", () => assert.deepEqual(spotBlockOneLine(), { comment: true, start: 3, end: 8, closer: "" }));
test("spotBlockOpens", () => assert.deepEqual(spotBlockOpens(), { comment: true, start: 2, end: 6, closer: "*/" }));
test("spotTlaLineComment", () => assert.deepEqual(spotTlaLineComment(), { comment: true, start: 2, end: 11, closer: "" }));
test("spotTlaBlockOneLine", () => assert.deepEqual(spotTlaBlockOneLine(), { comment: true, start: 2, end: 7, closer: "" }));
test("spotCodeLine", () => assert.deepEqual(spotCodeLine(), { comment: false, start: 0, end: 0, closer: "" }));
test("spotTlaMarkInRust", () => assert.deepEqual(spotTlaMarkInRust(), { comment: false, start: 0, end: 0, closer: "" }));
test("spotTiedShareFirst", () => assert.equal(spotTiedShareFirst(), 0));
test("spotLargerShare", () => assert.equal(spotLargerShare(), 1));
test("spotNearBoundShare", () => assert.equal(spotNearBoundShare(), 1));
test("spotNoCandidates", () => assert.equal(spotNoCandidates(), -1));
