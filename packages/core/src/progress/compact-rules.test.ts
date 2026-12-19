import assert from "node:assert/strict";
import { test } from "node:test";
import { hookRows, lineFits, panelDrawing, pitchFor, runStation, stagesShown, type StagesShown } from "./compact-rules.ts";

// The contracts of compact-rules.ts name only their parameters, so these spots hold through them alone.

// pdd_spot: At 20 columns the gap between marks is 2, the narrowest.
//@ ensures \result === 2
export function spotNarrowestPitch(): number {
  return pitchFor(20);
}

// pdd_spot: At 28 columns the gap is 3: security's name fits from its column there, and not one column narrower.
//@ ensures \result === 3
export function spotPitchThree(): number {
  return pitchFor(28);
}

// pdd_spot: At 56 columns, a 60-column panel, the gap is 7.
//@ ensures \result === 7
export function spotPitchSeven(): number {
  return pitchFor(56);
}

// pdd_spot: However wide the room, the gap is at most 12, the metro map's.
//@ ensures \result === 12
export function spotWidestPitch(): number {
  return pitchFor(500);
}

// pdd_spot: Below 20 columns the line doesn't fit.
//@ ensures \result === false
export function spotLineTooNarrow(): boolean {
  return lineFits(19);
}

// pdd_spot: The station the run is at is the one now, after the ones done.
//@ ensures \result === 1
export function spotRunAtNow(): number {
  return runStation(["done", "now", "to-do"]);
}

// pdd_spot: A finished run is at its last station done.
//@ ensures \result === 2
export function spotRunFinished(): number {
  return runStation(["done", "done", "done"]);
}

// pdd_spot: A run not started is at its first station.
//@ ensures \result === 0
export function spotRunNotStarted(): number {
  return runStation(["to-do", "to-do"]);
}

// pdd_spot: Two hooks a gap of 2 apart would touch, so the second goes one row up.
//@ ensures \result.length === 2 && \result[0] === 0 && \result[1] === 1
export function spotHooksStack(): number[] {
  return hookRows([1, 1], ["1", "1"], 2, 20);
}

// pdd_spot: A station no move went back to has no hook.
//@ ensures \result.length === 2 && \result[0] === -1 && \result[1] === 0
export function spotNoHook(): number[] {
  return hookRows([0, 2], ["0", "2"], 4, 40);
}

// pdd_spot: At the narrowest gap, a run in Prove keeps Prove's name, and Ship's is left out.
//@ ensures \result.plan && \result.prove && !\result.ship
export function spotStagesProve(): StagesShown {
  return stagesShown(2, 20, 1);
}

// pdd_spot: At the narrowest gap, a run in Ship keeps Ship's name, and Prove's is left out.
//@ ensures \result.plan && !\result.prove && \result.ship
export function spotStagesShip(): StagesShown {
  return stagesShown(2, 20, 2);
}

// pdd_spot: The chosen drawing shows when its box fits the rows and cuts nothing.
//@ ensures \result === "flow"
export function spotChosenFits(): string {
  return panelDrawing("flow", 40, 60, false, 30, false);
}

// pdd_spot: A metro map taller than the rows gives way to the compact line.
//@ ensures \result === "compact"
export function spotTooTall(): string {
  return panelDrawing("metro", 48, 24, false, 40, false);
}

// pdd_spot: A metro map that cuts its text gives way to the compact line, whatever the rows.
//@ ensures \result === "compact"
export function spotCutsText(): string {
  return panelDrawing("metro", 52, 60, true, 24, false);
}

// pdd_spot: Below 24 columns, a drawing that doesn't fit gives way to the checklist.
//@ ensures \result === "checklist"
export function spotTooNarrow(): string {
  return panelDrawing("metro", 54, 60, true, 23, false);
}

// pdd_spot: --drawing compact forces the compact line, even when the metro map fits.
//@ ensures \result === "compact"
export function spotForced(): string {
  return panelDrawing("metro", 19, 60, false, 120, true);
}

test("spotNarrowestPitch", () => assert.equal(spotNarrowestPitch(), 2));
test("spotPitchThree", () => assert.equal(spotPitchThree(), 3));
test("spotPitchSeven", () => assert.equal(spotPitchSeven(), 7));
test("spotWidestPitch", () => assert.equal(spotWidestPitch(), 12));
test("spotLineTooNarrow", () => assert.equal(spotLineTooNarrow(), false));
test("spotRunAtNow", () => assert.equal(spotRunAtNow(), 1));
test("spotRunFinished", () => assert.equal(spotRunFinished(), 2));
test("spotRunNotStarted", () => assert.equal(spotRunNotStarted(), 0));
test("spotHooksStack", () => assert.deepEqual(spotHooksStack(), [0, 1]));
test("spotNoHook", () => assert.deepEqual(spotNoHook(), [-1, 0]));
test("spotStagesProve", () => assert.deepEqual(spotStagesProve(), { plan: true, prove: true, ship: false }));
test("spotStagesShip", () => assert.deepEqual(spotStagesShip(), { plan: true, prove: false, ship: true }));
test("spotChosenFits", () => assert.equal(spotChosenFits(), "flow"));
test("spotTooTall", () => assert.equal(spotTooTall(), "compact"));
test("spotCutsText", () => assert.equal(spotCutsText(), "compact"));
test("spotTooNarrow", () => assert.equal(spotTooNarrow(), "checklist"));
test("spotForced", () => assert.equal(spotForced(), "compact"));

// pdd_refute: pitch_stays_narrow
//@ skip
//@ ensures \result === 2
export function refutePitchThree(): number {
  return pitchFor(28);
}

// pdd_refute: pitch_passes_the_metro_gap
//@ skip
//@ ensures \result === 13
export function refuteWidestPitch(): number {
  return pitchFor(500);
}

// pdd_refute: run_at_first_done
//@ skip
//@ ensures \result === 0
export function refuteRunAtNow(): number {
  return runStation(["done", "now", "to-do"]);
}

// pdd_refute: touching_hooks_share_a_row
//@ skip
//@ ensures \result.length === 2 && \result[0] === 0 && \result[1] === 0
export function refuteHooksStack(): number[] {
  return hookRows([1, 1], ["1", "1"], 2, 20);
}

// pdd_refute: hook_without_a_move_back
//@ skip
//@ ensures \result.length === 2 && \result[0] === 0
export function refuteNoHook(): number[] {
  return hookRows([0, 2], ["0", "2"], 4, 40);
}

// pdd_refute: ship_name_touches_prove
//@ skip
//@ ensures \result.ship
export function refuteStagesProve(): StagesShown {
  return stagesShown(2, 20, 1);
}

// pdd_refute: tall_metro_shown_anyway
//@ skip
//@ ensures \result === "metro"
export function refuteTooTall(): string {
  return panelDrawing("metro", 48, 24, false, 40, false);
}

// pdd_refute: narrow_terminal_gets_compact
//@ skip
//@ ensures \result === "compact"
export function refuteTooNarrow(): string {
  return panelDrawing("metro", 54, 60, true, 23, false);
}
