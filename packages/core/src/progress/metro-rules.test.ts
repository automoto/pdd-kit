import assert from "node:assert/strict";
import { test } from "node:test";
import { clearOfLeg, column, cutKeep, fitsWidth, labelRoom, narrowMap, rowLength, runsLeft, sharedEnd, shownWidth, spotEightFit, spotFiveFit, spotFlagPastTheTable, spotFourFit, spotNothingFits, spotOneFits, spotPastTheTable, spotSevenSkipped, spotThreeFit, spotTwoFit, stubRoom, tagShowsCount, trackLabelGap, trackLabelStart, trackLabelWidth, turnAt, turnColumn } from "./metro-rules.ts";

// These rules' contracts name only their parameters, so these spots hold through the contracts alone.

// pdd_spot: The second station of a right-to-left row of four stands at column 26.
//@ ensures \result === 26
export function spotLeftwardColumn(): number {
  return column(1, 4, true);
}

// pdd_spot: The second station of a left-to-right row stands at column 14.
//@ ensures \result === 14
export function spotRightwardColumn(): number {
  return column(1, 4, false);
}

// pdd_spot: With three a row, the row starting at the seventh of eight stations holds the last two.
//@ ensures \result === 2
export function spotShortLastRow(): number {
  return rowLength(6, 8, 3);
}

// pdd_spot: The line turns one blank column past the widest text, even when another text ends a column before it.
//@ ensures \result === 47
export function spotTurnPastWidest(): number {
  const ends = [46, 45, 10];
  return turnColumn(ends);
}

// pdd_spot: With every text ending before column 2, the line turns at column 3, past the first station.
//@ ensures \result === 3
export function spotTurnPastFirstStation(): number {
  const ends = [1];
  return turnColumn(ends);
}

// pdd_spot: A stub whose ASCII form is a column wider than its Unicode form reserves the ASCII width in both styles.
//@ ensures \result === 37
export function spotSharedEndAscii(): number {
  return sharedEnd(14, 22, 23);
}

// pdd_spot: A note whose Unicode form is wider reserves the Unicode width.
//@ ensures \result === 36
export function spotSharedEndUnicode(): number {
  return sharedEnd(26, 10, 8);
}

// pdd_spot: A stub that would cover the line down column 26 starts three columns past it.
//@ ensures \result === 29
export function spotStubClearsLeg(): number {
  return clearOfLeg(14, 22, 26);
}

// pdd_spot: A stub that ends before the line down column 38 keeps its start.
//@ ensures \result === 14
export function spotStubBeforeLeg(): number {
  return clearOfLeg(14, 22, 38);
}

// pdd_spot: A stub that starts past the line down column 2 keeps its start.
//@ ensures \result === 14
export function spotStubAfterLeg(): number {
  return clearOfLeg(14, 22, 2);
}

// pdd_spot: The first row holds a full row of stations.
//@ ensures \result === 3
export function spotFullFirstRow(): number {
  return rowLength(0, 8, 3);
}

// pdd_spot: The first row runs left to right and the second right to left.
//@ ensures \result === true
export function spotSecondRowRunsLeft(): boolean {
  return !runsLeft(0) && runsLeft(1);
}

// pdd_spot: The first row runs left to right, so the line turns at the right edge after it.
//@ ensures \result === 47
export function spotTurnAtRight(): number {
  return turnAt(0, 47);
}

// pdd_spot: The second row runs right to left, so the line turns at the left edge after it.
//@ ensures \result === 0
export function spotTurnAtLeft(): number {
  return turnAt(1, 47);
}

// pdd_spot: A map 4 columns wide is narrow.
//@ ensures \result === true
export function spotNarrowMap(): boolean {
  return narrowMap(4);
}

// pdd_spot: A map 5 columns wide fits one station a row with its margin and turns.
//@ ensures \result === false
export function spotWideEnoughMap(): boolean {
  return narrowMap(5);
}

// pdd_spot: A line that turns at column 47 fits 48 columns.
//@ ensures \result === true
export function spotTurnFits(): boolean {
  return fitsWidth(47, 48);
}

// pdd_spot: A line that turns at column 47 doesn't fit 47 columns.
//@ ensures \result === false
export function spotTurnTooWide(): boolean {
  return fitsWidth(47, 47);
}

// pdd_spot: A side track's label between columns 14 and 26, leaving 2 columns empty, starts at column 16.
//@ ensures \result === 16
export function spotTrackLabelCentred(): number {
  return trackLabelStart(14, 2);
}

// pdd_spot: A label that fills its gap starts right after the left corner.
//@ ensures \result === 15
export function spotTrackLabelFillsGap(): number {
  return trackLabelStart(14, 0);
}

// pdd_spot: A label that leaves one column of its gap empty puts that column on its right.
//@ ensures \result === 15
export function spotTrackLabelLeansLeft(): number {
  return trackLabelStart(14, 1);
}

// pdd_spot: A side track's 9-column label shows whole in one gap of 11 columns.
//@ ensures \result === 9
export function spotTrackLabelShown(): number {
  return trackLabelWidth(14, 26, 9);
}

// pdd_spot: A side track's label longer than its gap shows 11 columns.
//@ ensures \result === 11
export function spotTrackLabelCut(): number {
  return trackLabelWidth(14, 26, 15);
}

// pdd_spot: A side track one gap long holds its label in that gap.
//@ ensures \result === 0
export function spotTrackLabelOnlyGap(): number {
  return trackLabelGap(1);
}

// pdd_spot: A side track five gaps long holds its label in its third gap.
//@ ensures \result === 2
export function spotTrackLabelMiddleGap(): number {
  return trackLabelGap(5);
}

// pdd_spot: From 15 columns of width a label has the whole gap but one column, 11.
//@ ensures \result === 11
export function spotWideLabelRoom(): number {
  return labelRoom(15);
}

// pdd_spot: A label at 10 columns of width has 6 columns of room.
//@ ensures \result === 6
export function spotNarrowLabelRoom(): number {
  return labelRoom(10);
}

// pdd_spot: On a map 2 columns wide, a label keeps both columns.
//@ ensures \result === 2
export function spotNarrowMapLabelRoom(): number {
  return labelRoom(2);
}

// pdd_spot: A stub at 60 columns of width has 56 columns of room.
//@ ensures \result === 56
export function spotStubRoom(): number {
  return stubRoom(60);
}

// pdd_spot: On a map 4 columns wide, a stub keeps all 4 columns.
//@ ensures \result === 4
export function spotNarrowMapStubRoom(): number {
  return stubRoom(4);
}

// pdd_spot: A text 20 characters long, cut to 10 columns, keeps 9 characters and its ellipsis.
//@ ensures \result === 9
export function spotCutKeepsAllButOne(): number {
  return cutKeep(20, 10);
}

// pdd_spot: A text exactly as long as its room is kept whole.
//@ ensures \result === 10
export function spotCutKeepsWhole(): number {
  return cutKeep(10, 10);
}

// pdd_spot: A row 30 columns wide, shown at 12 columns, shows 12.
//@ ensures \result === 12
export function spotRowCut(): number {
  return shownWidth(30, 12);
}

// pdd_spot: A stage tag shows its count when the whole tag ends a column before the turn.
//@ ensures \result === true
export function spotTagShowsCount(): boolean {
  return tagShowsCount(26, 7, 13, 99, 47);
}

// pdd_spot: A stage tag drops its count when the count would reach the turn.
//@ ensures \result === false
export function spotTagDropsCount(): boolean {
  return tagShowsCount(26, 7, 13, 99, 46);
}

test("spotEightFit", () => assert.equal(spotEightFit(), 8));
test("spotSevenSkipped", () => assert.equal(spotSevenSkipped(), 6));
test("spotFourFit", () => assert.equal(spotFourFit(), 4));
test("spotNothingFits", () => assert.equal(spotNothingFits(), 1));
test("spotFlagPastTheTable", () => assert.equal(spotFlagPastTheTable(), 1));
test("spotPastTheTable", () => assert.equal(spotPastTheTable(), 0));
test("spotFiveFit", () => assert.equal(spotFiveFit(), 5));
test("spotThreeFit", () => assert.equal(spotThreeFit(), 3));
test("spotTwoFit", () => assert.equal(spotTwoFit(), 2));
test("spotOneFits", () => assert.equal(spotOneFits(), 1));
test("spotSharedEndAscii", () => assert.equal(spotSharedEndAscii(), 37));
test("spotSharedEndUnicode", () => assert.equal(spotSharedEndUnicode(), 36));
test("spotStubClearsLeg", () => assert.equal(spotStubClearsLeg(), 29));
test("spotStubBeforeLeg", () => assert.equal(spotStubBeforeLeg(), 14));
test("spotStubAfterLeg", () => assert.equal(spotStubAfterLeg(), 14));
test("spotTurnPastWidest", () => assert.equal(spotTurnPastWidest(), 47));
test("spotTurnPastFirstStation", () => assert.equal(spotTurnPastFirstStation(), 3));
test("spotFullFirstRow", () => assert.equal(spotFullFirstRow(), 3));
test("spotSecondRowRunsLeft", () => assert.equal(spotSecondRowRunsLeft(), true));
test("spotTrackLabelFillsGap", () => assert.equal(spotTrackLabelFillsGap(), 15));
test("spotTrackLabelLeansLeft", () => assert.equal(spotTrackLabelLeansLeft(), 15));
test("spotTrackLabelShown", () => assert.equal(spotTrackLabelShown(), 9));
test("spotTrackLabelCut", () => assert.equal(spotTrackLabelCut(), 11));
test("spotTrackLabelOnlyGap", () => assert.equal(spotTrackLabelOnlyGap(), 0));
test("spotLeftwardColumn", () => assert.equal(spotLeftwardColumn(), 26));
test("spotRightwardColumn", () => assert.equal(spotRightwardColumn(), 14));
test("spotShortLastRow", () => assert.equal(spotShortLastRow(), 2));
test("spotTurnAtRight", () => assert.equal(spotTurnAtRight(), 47));
test("spotTurnAtLeft", () => assert.equal(spotTurnAtLeft(), 0));
test("spotNarrowMap", () => assert.equal(spotNarrowMap(), true));
test("spotWideEnoughMap", () => assert.equal(spotWideEnoughMap(), false));
test("spotTurnFits", () => assert.equal(spotTurnFits(), true));
test("spotTurnTooWide", () => assert.equal(spotTurnTooWide(), false));
test("spotWideLabelRoom", () => assert.equal(spotWideLabelRoom(), 11));
test("spotNarrowMapStubRoom", () => assert.equal(spotNarrowMapStubRoom(), 4));
test("spotTagShowsCount", () => assert.equal(spotTagShowsCount(), true));
test("spotTrackLabelCentred", () => assert.equal(spotTrackLabelCentred(), 16));
test("spotTrackLabelMiddleGap", () => assert.equal(spotTrackLabelMiddleGap(), 2));
test("spotNarrowLabelRoom", () => assert.equal(spotNarrowLabelRoom(), 6));
test("spotNarrowMapLabelRoom", () => assert.equal(spotNarrowMapLabelRoom(), 2));
test("spotStubRoom", () => assert.equal(spotStubRoom(), 56));
test("spotCutKeepsAllButOne", () => assert.equal(spotCutKeepsAllButOne(), 9));
test("spotCutKeepsWhole", () => assert.equal(spotCutKeepsWhole(), 10));
test("spotRowCut", () => assert.equal(spotRowCut(), 12));
test("spotTagDropsCount", () => assert.equal(spotTagDropsCount(), false));

// pdd_refute: seven_a_row_when_eight_do_not_fit
//@ skip
//@ ensures \result === 7
export function refuteSevenSkipped(): number {
  return spotSevenSkipped();
}

// pdd_refute: fewest_stations_that_fit
//@ skip
//@ ensures \result === 1
export function refuteFourFit(): number {
  return spotFourFit();
}

// pdd_refute: turn_touches_the_widest_text
//@ skip
//@ ensures \result === 46
export function refuteTurnPastWidest(): number {
  return spotTurnPastWidest();
}

// pdd_refute: leftward_row_counts_from_the_left
//@ skip
//@ ensures \result === 14
export function refuteLeftwardColumn(): number {
  return column(1, 4, true);
}

// pdd_refute: track_label_starts_at_the_corner
//@ skip
//@ ensures \result === 15
export function refuteTrackLabelCentred(): number {
  return trackLabelStart(14, 2);
}

// pdd_refute: narrow_map_label_has_no_room
//@ skip
//@ ensures \result === 0
export function refuteNarrowMapLabelRoom(): number {
  return labelRoom(2);
}

// pdd_refute: stub_room_is_the_label_room
//@ skip
//@ ensures \result === 11
export function refuteStubRoom(): number {
  return stubRoom(60);
}

// pdd_refute: cut_text_keeps_nothing
//@ skip
//@ ensures \result === 0
export function refuteCutKeepsAllButOne(): number {
  return cutKeep(20, 10);
}

// pdd_refute: cut_row_shows_nothing
//@ skip
//@ ensures \result === 0
export function refuteRowCut(): number {
  return shownWidth(30, 12);
}

// pdd_refute: two_a_row_falls_back_to_one
//@ skip
//@ ensures \result === 1
export function refuteTwoFit(): number {
  return spotTwoFit();
}

// pdd_refute: ascii_width_ignored
//@ skip
//@ ensures \result === 36
export function refuteSharedEndAscii(): number {
  return sharedEnd(14, 22, 23);
}

// pdd_refute: stub_covers_the_leg
//@ skip
//@ ensures \result === 14
export function refuteStubClearsLeg(): number {
  return clearOfLeg(14, 22, 26);
}

// pdd_refute: first_row_turns_at_the_left
//@ skip
//@ ensures \result === 0
export function refuteTurnAtRight(): number {
  return turnAt(0, 47);
}

// pdd_refute: second_row_turns_at_the_right
//@ skip
//@ ensures \result === 47
export function refuteTurnAtLeft(): number {
  return turnAt(1, 47);
}

// pdd_refute: four_columns_are_not_narrow
//@ skip
//@ ensures \result === false
export function refuteNarrowMap(): boolean {
  return narrowMap(4);
}

// pdd_refute: turn_on_the_last_column_does_not_fit
//@ skip
//@ ensures \result === false
export function refuteTurnFits(): boolean {
  return fitsWidth(47, 48);
}

// pdd_refute: wide_label_room_is_ten
//@ skip
//@ ensures \result === 10
export function refuteWideLabelRoom(): number {
  return labelRoom(15);
}

// pdd_refute: narrow_map_stub_has_no_room
//@ skip
//@ ensures \result === 0
export function refuteNarrowMapStubRoom(): number {
  return stubRoom(4);
}

// pdd_refute: tag_count_never_shows
//@ skip
//@ ensures \result === false
export function refuteTagShowsCount(): boolean {
  return tagShowsCount(26, 7, 13, 99, 47);
}

// pdd_refute: a_flag_past_the_table_picks_no_station
//@ skip
//@ ensures \result === 0
export function refuteFlagPastTheTable(): number {
  return spotFlagPastTheTable();
}

// pdd_refute: past_the_table_is_one_station
//@ skip
//@ ensures \result === 1
export function refutePastTheTable(): number {
  return spotPastTheTable();
}
