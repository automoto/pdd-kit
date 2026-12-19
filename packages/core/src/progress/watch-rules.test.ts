import assert from "node:assert/strict";
import { test } from "node:test";
import { currentSelection, missingTerminal, screenWindow, watchAction, type WatchAction } from "./watch-rules.ts";

// The key spots call watchAction itself, so they hold only through its contract, which names nothing but its key.

// pdd_spot: the Up arrow moves up.
//@ ensures \result === "up"
export function spotUp(): WatchAction {
  return watchAction("\x1b[A");
}
test("spotUp", () => assert.equal(spotUp(), "up"));

// pdd_spot: g switches between the checklist and the graph.
//@ ensures \result === "switch-view"
export function spotSwitchView(): WatchAction {
  return watchAction("g");
}
test("spotSwitchView", () => assert.equal(spotSwitchView(), "switch-view"));

// pdd_spot: Tab moves to the next plan.
//@ ensures \result === "next-plan"
export function spotNextPlan(): WatchAction {
  return watchAction("\t");
}
test("spotNextPlan", () => assert.equal(spotNextPlan(), "next-plan"));

// pdd_spot: a capital G is ordinary text, not the switch-view key.
//@ ensures \result === "other"
export function spotCapitalG(): WatchAction {
  return watchAction("G");
}
test("spotCapitalG", () => assert.equal(spotCapitalG(), "other"));

// pdd_spot: Alt-g is a single token, not the switch-view key.
//@ ensures \result === "other"
export function spotAltG(): WatchAction {
  return watchAction("\x1bg");
}
test("spotAltG", () => assert.equal(spotAltG(), "other"));

// pdd_spot: Shift-Tab is not the next-plan key.
//@ ensures \result === "other"
export function spotShiftTab(): WatchAction {
  return watchAction("\x1b[Z");
}
test("spotShiftTab", () => assert.equal(spotShiftTab(), "other"));

// pdd_spot: Alt-q is a single token, not a request to close.
//@ ensures \result === "other"
export function spotAltQ(): WatchAction {
  return watchAction("\x1bq");
}
test("spotAltQ", () => assert.equal(spotAltQ(), "other"));

// pdd_spot: q closes.
//@ ensures \result === "close"
export function spotQ(): WatchAction {
  return watchAction("q");
}
test("spotQ", () => assert.equal(spotQ(), "close"));

// pdd_spot: Ctrl-C interrupts rather than going back from a preview.
//@ ensures \result === "interrupt"
export function spotInterrupt(): WatchAction {
  return watchAction("\x03");
}
test("spotInterrupt", () => assert.equal(spotInterrupt(), "interrupt"));

// pdd_spot: Esc on its own closes.
//@ ensures \result === "close"
export function spotEsc(): WatchAction {
  return watchAction("\x1b");
}
test("spotEsc", () => assert.equal(spotEsc(), "close"));

// pdd_spot: the Down arrow moves down.
//@ ensures \result === "down"
export function spotDown(): WatchAction {
  return watchAction("\x1b[B");
}
test("spotDown", () => assert.equal(spotDown(), "down"));

// pdd_spot: Enter opens the selected row.
//@ ensures \result === "open"
export function spotEnter(): WatchAction {
  return watchAction("\r");
}
test("spotEnter", () => assert.equal(spotEnter(), "open"));

// pdd_spot: Page Up moves up a page.
//@ ensures \result === "page-up"
export function spotPageUp(): WatchAction {
  return watchAction("\x1b[5~");
}
test("spotPageUp", () => assert.equal(spotPageUp(), "page-up"));

// pdd_spot: Page Down moves down a page.
//@ ensures \result === "page-down"
export function spotPageDown(): WatchAction {
  return watchAction("\x1b[6~");
}
test("spotPageDown", () => assert.equal(spotPageDown(), "page-down"));

// pdd_refute: esc_is_ordinary_text
//@ skip
//@ ensures \result === "other"
export function refuteEsc(): WatchAction {
  return watchAction("\x1b");
}

// pdd_spot: the Up arrow in application mode moves up too.
//@ ensures \result === "up"
export function spotUpApplication(): WatchAction {
  return watchAction("\x1bOA");
}
test("spotUpApplication", () => assert.equal(spotUpApplication(), "up"));

// pdd_spot: the Down arrow in application mode moves down too.
//@ ensures \result === "down"
export function spotDownApplication(): WatchAction {
  return watchAction("\x1bOB");
}
test("spotDownApplication", () => assert.equal(spotDownApplication(), "down"));

// pdd_spot: a newline opens, as Enter does.
//@ ensures \result === "open"
export function spotNewline(): WatchAction {
  return watchAction("\n");
}
test("spotNewline", () => assert.equal(spotNewline(), "open"));

// pdd_spot: the keypad's Enter opens, as Enter does.
//@ ensures \result === "open"
export function spotKeypadEnter(): WatchAction {
  return watchAction("\x1bOM");
}
test("spotKeypadEnter", () => assert.equal(spotKeypadEnter(), "open"));

// pdd_refute: keypad_enter_is_ordinary_text
//@ skip
//@ ensures \result === "other"
export function refuteKeypadEnter(): WatchAction {
  return watchAction("\x1bOM");
}

// pdd_refute: capital_g_switches_view
//@ skip
//@ ensures \result === "switch-view"
export function refuteCapitalG(): WatchAction {
  return watchAction("G");
}

// pdd_refute: alt_g_switches_view
//@ skip
//@ ensures \result === "switch-view"
export function refuteAltG(): WatchAction {
  return watchAction("\x1bg");
}

// pdd_refute: shift_tab_moves_to_the_next_plan
//@ skip
//@ ensures \result === "next-plan"
export function refuteShiftTab(): WatchAction {
  return watchAction("\x1b[Z");
}

// pdd_refute: alt_q_closes
//@ skip
//@ ensures \result === "close"
export function refuteAltQ(): WatchAction {
  return watchAction("\x1bq");
}

// pdd_refute: ctrl_c_only_closes_the_preview
//@ skip
//@ ensures \result === "close"
export function refuteInterrupt(): WatchAction {
  return watchAction("\x03");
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

// pdd_spot: keys from a pipe refuse watch even when the output is a terminal.
//@ ensures \result === "input isn't one"
export function spotPipedInput(): string {
  return missingTerminal(false, true);
}
test("spotPipedInput", () => assert.equal(spotPipedInput(), "input isn't one"));

// pdd_spot: with neither side a terminal, watch names both.
//@ ensures \result === "input and output aren't terminals"
export function spotNoTerminals(): string {
  return missingTerminal(false, false);
}
test("spotNoTerminals", () => assert.equal(spotNoTerminals(), "input and output aren't terminals"));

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
