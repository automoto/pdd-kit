import assert from "node:assert/strict";
import { test } from "node:test";
import { spotEmptyLayout, spotEmptyMap, spotFifthStationSlot, spotFourthStationWraps, spotHeight, spotLabelTones, spotLeftwardRowStartsRight, spotMarkTones, spotMarksAscii, spotMarksUnicode, spotNarrowColumn, spotLoneStationLayout, spotPlainLabel, spotRowCut, spotSecondMark, spotSecondMarkAscii, spotSecondMarkColumn, spotSelectedLabel, spotStoppedReached, spotMayStop, spotStoppedHasNoNotes, spotFinishedTriesTone, spotNarrowOneARow, spotOwnedCell, spotSameCellOverlaps, spotSelectedToneOnlyThere, spotNoControlCell, spotMapMark, spotMapSelection, spotOneRepair, spotTwoRepairs, spotRedoneSix, spotTriesUnicode, spotTriesAscii, spotTravelledTurnTone, spotTagWordsUnicode, spotTagWordsAscii, spotSelectedSideTrack, spotSelectedStub, spotMayStopThird, spotTenthTryUnicode, spotTenthTryAscii } from "./metro-map.ts";

// The proof tests are in metro-map.ts, beside the helpers their contracts name; these run them and refute their wrong twins.
test("spotFourthStationWraps", () => assert.equal(spotFourthStationWraps(), 1));
test("spotFifthStationSlot", () => assert.equal(spotFifthStationSlot(), 1));
test("spotLeftwardRowStartsRight", () => assert.equal(spotLeftwardRowStartsRight(), 26));
test("spotNarrowColumn", () => assert.equal(spotNarrowColumn(), 0));
test("spotSecondMarkColumn", () => assert.equal(spotSecondMarkColumn(), 14));
test("spotSecondMark", () => assert.equal(spotSecondMark(), "●"));
test("spotSecondMarkAscii", () => assert.equal(spotSecondMarkAscii(), "*"));
test("spotSelectedLabel", () => assert.equal(spotSelectedLabel(), 1));
test("spotPlainLabel", () => assert.equal(spotPlainLabel(), "      "));
test("spotRowCut", () => assert.equal(spotRowCut(), 3));
test("spotHeight", () => assert.equal(spotHeight(), 3));

test("spotMarksUnicode", () => assert.equal(spotMarksUnicode(), "✓●○✗"));
test("spotMarksAscii", () => assert.equal(spotMarksAscii(), "x*o!"));
test("spotMarkTones", () => assert.equal(spotMarkTones(), "dnts"));
test("spotLabelTones", () => assert.equal(spotLabelTones(), " gm "));
test("spotEmptyMap", () => assert.equal(spotEmptyMap(), 0));
test("spotLoneStationLayout", () => assert.equal(spotLoneStationLayout(), 1));
test("spotEmptyLayout", () => assert.equal(spotEmptyLayout(), 1));
test("spotStoppedReached", () => assert.equal(spotStoppedReached(), 1));
test("spotMayStop", () => assert.equal(spotMayStop(), "may stop"));
test("spotStoppedHasNoNotes", () => assert.equal(spotStoppedHasNoNotes(), 0));
test("spotFinishedTriesTone", () => assert.equal(spotFinishedTriesTone(), "m"));
test("spotNarrowOneARow", () => assert.equal(spotNarrowOneARow(), 1));
test("spotOwnedCell", () => assert.equal(spotOwnedCell(), 1));
test("spotSameCellOverlaps", () => assert.equal(spotSameCellOverlaps(), 1));
test("spotSelectedToneOnlyThere", () => assert.equal(spotSelectedToneOnlyThere(), 1));
test("spotNoControlCell", () => assert.equal(spotNoControlCell(), 1));
test("spotMapMark", () => assert.equal(spotMapMark(), 1));
test("spotMapSelection", () => assert.equal(spotMapSelection(), 1));
test("spotOneRepair", () => assert.equal(spotOneRepair(), "⇄ 1 repair"));
test("spotTwoRepairs", () => assert.equal(spotTwoRepairs(), "⇄ 2 repairs"));
test("spotRedoneSix", () => assert.equal(spotRedoneSix(), "redone ×6"));
test("spotTriesUnicode", () => assert.equal(spotTriesUnicode(), "⟲ 2 of 5"));
test("spotTriesAscii", () => assert.equal(spotTriesAscii(), "try 2 of 5"));
test("spotTravelledTurnTone", () => assert.equal(spotTravelledTurnTone(), 1));
test("spotTagWordsUnicode", () => assert.equal(spotTagWordsUnicode(), "✓ P…"));
test("spotTagWordsAscii", () => assert.equal(spotTagWordsAscii(), "[x] P."));
test("spotSelectedSideTrack", () => assert.equal(spotSelectedSideTrack(), " ↩ 14:02 "));
test("spotSelectedStub", () => assert.equal(spotSelectedStub(), "↩ to intent · 14:02"));
test("spotMayStopThird", () => assert.equal(spotMayStopThird(), "may stop"));
test("spotTenthTryUnicode", () => assert.equal(spotTenthTryUnicode(), "⟲ 10 of …"));
test("spotTenthTryAscii", () => assert.equal(spotTenthTryAscii(), "try 10 of ."));
// pdd_refute: fourth_station_stays_on_the_first_row
//@ skip
//@ ensures \result === 0
export function refuteFourthStationWraps(): number {
  return spotFourthStationWraps();
}

// pdd_refute: fifth_station_starts_its_row
//@ skip
//@ ensures \result === 0
export function refuteFifthStationSlot(): number {
  return spotFifthStationSlot();
}

// pdd_refute: leftward_row_starts_at_the_left
//@ skip
//@ ensures \result === 2
export function refuteLeftwardRowStartsRight(): number {
  return spotLeftwardRowStartsRight();
}

// pdd_refute: narrow_map_keeps_the_columns
//@ skip
//@ ensures \result === 14
export function refuteNarrowColumn(): number {
  return spotNarrowColumn();
}

// pdd_refute: mark_at_the_first_station_column
//@ skip
//@ ensures \result === 2
export function refuteSecondMarkColumn(): number {
  return spotSecondMarkColumn();
}

// pdd_refute: now_marked_done
//@ skip
//@ ensures \result === "✓"
export function refuteSecondMark(): string {
  return spotSecondMark();
}

// pdd_refute: ascii_keeps_the_unicode_mark
//@ skip
//@ ensures \result === "●"
export function refuteSecondMarkAscii(): string {
  return spotSecondMarkAscii();
}

// pdd_refute: selected_label_not_drawn_selected
//@ skip
//@ ensures \result === 0
export function refuteSelectedLabel(): number {
  return spotSelectedLabel();
}

// pdd_refute: done_label_muted
//@ skip
//@ ensures \result === "mmmmmm"
export function refutePlainLabel(): string {
  return spotPlainLabel();
}

// pdd_refute: row_wider_than_the_width
//@ skip
//@ ensures \result === 6
export function refuteRowCut(): number {
  return spotRowCut();
}

// pdd_refute: blank_lines_dropped
//@ skip
//@ ensures \result === 0
export function refuteHeight(): number {
  return spotHeight();
}

// pdd_refute: to_do_marked_stopped
//@ skip
//@ ensures \result === "✓●✗○"
export function refuteMarksUnicode(): string {
  return spotMarksUnicode();
}

// pdd_refute: ascii_keeps_the_unicode_marks
//@ skip
//@ ensures \result === "✓●○✗"
export function refuteMarksAscii(): string {
  return spotMarksAscii();
}

// pdd_refute: marks_in_one_tone
//@ skip
//@ ensures \result === "dddd"
export function refuteMarkTones(): string {
  return spotMarkTones();
}

// pdd_refute: labels_all_plain
//@ skip
//@ ensures \result === "    "
export function refuteLabelTones(): string {
  return spotLabelTones();
}

// pdd_refute: empty_plan_draws_a_line
//@ skip
//@ ensures \result === 1
export function refuteEmptyMap(): number {
  return spotEmptyMap();
}

// pdd_refute: one_station_misplaced
//@ skip
//@ ensures \result === 0
export function refuteLoneStationLayout(): number {
  return spotLoneStationLayout();
}

// pdd_refute: no_station_a_row
//@ skip
//@ ensures \result === 0
export function refuteEmptyLayout(): number {
  return spotEmptyLayout();
}

// pdd_refute: stopped_station_unreached
//@ skip
//@ ensures \result === 0
export function refuteStoppedReached(): number {
  return spotStoppedReached();
}

// pdd_refute: running_security_never_may_stop
//@ skip
//@ ensures \result === ""
export function refuteMayStop(): string {
  return spotMayStop();
}

// pdd_refute: stopped_security_still_may_stop
//@ skip
//@ ensures \result === 1
export function refuteStoppedHasNoNotes(): number {
  return spotStoppedHasNoNotes();
}

// pdd_refute: finished_tries_in_the_now_tone
//@ skip
//@ ensures \result === "n"
export function refuteFinishedTriesTone(): string {
  return spotFinishedTriesTone();
}

// pdd_refute: narrow_map_fits_eight_a_row
//@ skip
//@ ensures \result === 8
export function refuteNarrowOneARow(): number {
  return spotNarrowOneARow();
}

// pdd_refute: text_misses_its_cell
//@ skip
//@ ensures \result === 0
export function refuteOwnedCell(): number {
  return spotOwnedCell();
}

// pdd_refute: same_glyphs_share_a_cell
//@ skip
//@ ensures \result === 0
export function refuteSameCellOverlaps(): number {
  return spotSameCellOverlaps();
}

// pdd_refute: selected_tone_spills_beside
//@ skip
//@ ensures \result === 0
export function refuteSelectedToneOnlyThere(): number {
  return spotSelectedToneOnlyThere();
}

// pdd_refute: control_character_reaches_a_cell
//@ skip
//@ ensures \result === 0
export function refuteNoControlCell(): number {
  return spotNoControlCell();
}

// pdd_refute: map_drops_a_mark
//@ skip
//@ ensures \result === 0
export function refuteMapMark(): number {
  return spotMapMark();
}

// pdd_refute: map_draws_no_selection
//@ skip
//@ ensures \result === 0
export function refuteMapSelection(): number {
  return spotMapSelection();
}

// pdd_refute: one_repair_in_the_plural
//@ skip
//@ ensures \result === "⇄ 1 repairs"
export function refuteOneRepair(): string {
  return spotOneRepair();
}

// pdd_refute: two_repairs_in_the_singular
//@ skip
//@ ensures \result === "⇄ 2 repair"
export function refuteTwoRepairs(): string {
  return spotTwoRepairs();
}

// pdd_refute: redone_count_off_by_one
//@ skip
//@ ensures \result === "redone ×7"
export function refuteRedoneSix(): string {
  return spotRedoneSix();
}

// pdd_refute: unicode_tries_keep_the_word_try
//@ skip
//@ ensures \result === "⟲ try 2 of 5"
export function refuteTriesUnicode(): string {
  return spotTriesUnicode();
}

// pdd_refute: ascii_tries_drop_the_word_try
//@ skip
//@ ensures \result === "2 of 5"
export function refuteTriesAscii(): string {
  return spotTriesAscii();
}

// pdd_refute: travelled_turn_muted
//@ skip
//@ ensures \result === 0
export function refuteTravelledTurnTone(): number {
  return spotTravelledTurnTone();
}

// pdd_refute: unicode_tag_keeps_more_words
//@ skip
//@ ensures \result === "✓ Plan"
export function refuteTagWordsUnicode(): string {
  return spotTagWordsUnicode();
}

// pdd_refute: ascii_tag_drops_the_name
//@ skip
//@ ensures \result === "[x]"
export function refuteTagWordsAscii(): string {
  return spotTagWordsAscii();
}

// pdd_refute: selected_side_track_drawn_as_any_text
//@ skip
//@ ensures \result === "XXXX"
export function refuteSelectedSideTrack(): string {
  return spotSelectedSideTrack();
}

// pdd_refute: selected_stub_names_no_target
//@ skip
//@ ensures \result === "↩ to  · 14:02"
export function refuteSelectedStub(): string {
  return spotSelectedStub();
}

// pdd_refute: may_stop_left_out_after_two_notes
//@ skip
//@ ensures \result === ""
export function refuteMayStopThird(): string {
  return spotMayStopThird();
}

// pdd_refute: unicode_keeps_the_words_ascii_cuts
//@ skip
//@ ensures \result === "⟲ 10 of 10"
export function refuteTenthTryUnicode(): string {
  return spotTenthTryUnicode();
}

// pdd_refute: ascii_drops_the_try_cap
//@ skip
//@ ensures \result === "try 10 of"
export function refuteTenthTryAscii(): string {
  return spotTenthTryAscii();
}
