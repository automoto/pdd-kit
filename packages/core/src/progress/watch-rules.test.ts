import assert from "node:assert/strict";
import { test } from "node:test";
import { currentSelection, missingTerminal, screenWindow, spotAltQ, spotInterrupt, type WatchAction } from "./watch-rules.ts";

test("spotAltQ", () => assert.equal(spotAltQ(), "other"));

// pdd_refute: alt_q_closes
//@ skip
//@ ensures \result === "close"
export function refuteAltQ(): WatchAction {
  return spotAltQ();
}

test("spotInterrupt", () => assert.equal(spotInterrupt(), "interrupt"));

// pdd_refute: ctrl_c_only_closes_the_preview
//@ skip
//@ ensures \result === "close"
export function refuteInterrupt(): WatchAction {
  return spotInterrupt();
}

// pdd_spot: two terminals admit watch.
//@ ensures \result === ""
export function spotBothTerminals(): string {
  return missingTerminal(true, true);
}
test("spotBothTerminals", () => assert.equal(spotBothTerminals(), ""));

// pdd_spot: a pipe for output refuses watch even when the keys come from a terminal.
//@ ensures \result === "output isn't one"
export function spotPipedOutput(): string {
  return missingTerminal(true, false);
}
test("spotPipedOutput", () => assert.equal(spotPipedOutput(), "output isn't one"));

// pdd_refute: accepts_piped_output
//@ skip
//@ ensures \result === ""
export function refutePipedOutput(): string {
  return missingTerminal(true, false);
}

// pdd_spot: an empty panel has no rows or edges to draw.
//@ ensures \result === true
export function spotEmptyPanel(): boolean {
  const noPointer = -1;
  const slice = screenWindow(0, 0, noPointer);
  return !slice.framed && slice.start === 0 && slice.end === 0;
}
test("spotEmptyPanel", () => assert.equal(spotEmptyPanel(), true));

// pdd_spot: a panel that exactly fits is one unbroken slice.
//@ ensures \result === true
export function spotExactFit(): boolean {
  const slice = screenWindow(5, 5, 2);
  return !slice.framed && slice.start === 0 && slice.end === 5;
}
test("spotExactFit", () => assert.equal(spotExactFit(), true));

// pdd_spot: a two-row terminal shows only the prefix even when the pointer is below it.
//@ ensures \result === true
export function spotTinyScreen(): boolean {
  const slice = screenWindow(5, 2, 2);
  return !slice.framed && slice.start === 0 && slice.end === 2;
}
test("spotTinyScreen", () => assert.equal(spotTinyScreen(), true));

// pdd_spot: without a pointer a clipped panel starts at its first body row.
//@ ensures \result === true
export function spotNoPointer(): boolean {
  const noPointer = -1;
  const slice = screenWindow(8, 4, noPointer);
  return slice.framed && slice.start === 1 && slice.end === 3;
}
test("spotNoPointer", () => assert.equal(spotNoPointer(), true));

// pdd_spot: one body row between the edges shows the last pointer, not the footer twice.
//@ ensures \result === true
export function spotLastPointer(): boolean {
  const slice = screenWindow(7, 3, 4);
  return slice.framed && slice.start === 5 && slice.end === 6;
}
test("spotLastPointer", () => assert.equal(spotLastPointer(), true));

// pdd_refute: last_pointer_hidden
//@ skip
//@ ensures \result === false
export function refuteLastPointer(): boolean {
  const slice = screenWindow(7, 3, 4);
  return slice.framed && slice.start === 5 && slice.end === 6;
}

// pdd_spot: without a picker a numbered open takes the current row.
//@ ensures \result === true
export function spotNoExpectation(): boolean {
  return currentSelection(false, "", "a12e");
}
test("spotNoExpectation", () => assert.equal(spotNoExpectation(), true));

// pdd_spot: a picker can open the same target it offered.
//@ ensures \result === true
export function spotSameSelection(): boolean {
  return currentSelection(true, "a12e", "a12e");
}
test("spotSameSelection", () => assert.equal(spotSameSelection(), true));

// pdd_spot: a number that now points to a different target cannot open it for the picker.
//@ ensures \result === false
export function spotChangedSelection(): boolean {
  return currentSelection(true, "a12f", "a12e");
}
test("spotChangedSelection", () => assert.equal(spotChangedSelection(), false));

// pdd_refute: opens_changed_target
//@ skip
//@ ensures \result === true
export function refuteChangedSelection(): boolean {
  return currentSelection(true, "a12f", "a12e");
}
