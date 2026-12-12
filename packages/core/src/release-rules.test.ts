import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotBothMarkersCount,
  spotBothMarkersFirst,
  spotBothMarkersSecond,
  spotBuildMetadata,
  spotBytesDiffer,
  spotCopiedModule,
  spotDashInPrerelease,
  spotEmptyIdentifier,
  spotExtraFile,
  spotGrammarLicenseShips,
  spotGrammarSourceLeftOut,
  spotLeadingZero,
  spotLicenseFolderLeftOut,
  spotLinkForFile,
  spotLinkedModule,
  spotModeDiffers,
  spotOneMarkerCount,
  spotOneMarkerName,
  spotOtherFileShips,
  spotOwnModulesEqual,
  spotPipeInBoth,
  spotPlaceholderTag,
  spotPrereleaseTag,
  spotPrereleaseFlag,
  spotPrereleaseTagOf,
  spotSameModule,
  spotStableFlag,
  spotStableTag,
  spotTagWithV,
  spotTwoModules,
  spotTwoParts,
} from "./release-rules.ts";

// The spot functions sit in release-rules.ts, beside the helpers the contracts name: lsc writes an imported function's
// contract into this module with those helpers unqualified and without their module, so it can't build here. Each
// refuted spot below claims the wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: own_native_modules_counted_as_a_difference
//@ skip
//@ ensures \result === false
export function refuteOwnModulesEqual(): boolean {
  return spotOwnModulesEqual();
}

// pdd_refute: differing_bytes_compare_equal
//@ skip
//@ ensures \result === true
export function refuteBytesDiffer(): boolean {
  return spotBytesDiffer();
}

// pdd_refute: lost_executable_bit_compares_equal
//@ skip
//@ ensures \result === true
export function refuteModeDiffers(): boolean {
  return spotModeDiffers();
}

// pdd_refute: link_read_as_the_file_it_names
//@ skip
//@ ensures \result === true
export function refuteLinkForFile(): boolean {
  return spotLinkForFile();
}

// pdd_refute: file_only_in_folder_compares_equal
//@ skip
//@ ensures \result === true
export function refuteExtraFile(): boolean {
  return spotExtraFile();
}

// pdd_refute: copied_native_module_compares_equal
//@ skip
//@ ensures \result === true
export function refuteCopiedModule(): boolean {
  return spotCopiedModule();
}

// pdd_refute: same_native_module_compares_equal
//@ skip
//@ ensures \result === true
export function refuteSameModule(): boolean {
  return spotSameModule();
}

// pdd_refute: two_native_modules_compare_equal
//@ skip
//@ ensures \result === true
export function refuteTwoModules(): boolean {
  return spotTwoModules();
}

// pdd_refute: link_counted_as_native_module
//@ skip
//@ ensures \result === true
export function refuteLinkedModule(): boolean {
  return spotLinkedModule();
}

// pdd_refute: pipe_in_both_compares_equal
//@ skip
//@ ensures \result === true
export function refutePipeInBoth(): boolean {
  return spotPipeInBoth();
}

// pdd_refute: grammar_source_ships
//@ skip
//@ ensures \result === true
export function refuteGrammarSourceLeftOut(): boolean {
  return spotGrammarSourceLeftOut();
}

// pdd_refute: grammar_license_left_out
//@ skip
//@ ensures \result === false
export function refuteGrammarLicenseShips(): boolean {
  return spotGrammarLicenseShips();
}

// pdd_refute: license_folder_ships_its_sources
//@ skip
//@ ensures \result === true
export function refuteLicenseFolderLeftOut(): boolean {
  return spotLicenseFolderLeftOut();
}

// pdd_refute: other_file_left_out
//@ skip
//@ ensures \result === false
export function refuteOtherFileShips(): boolean {
  return spotOtherFileShips();
}

// pdd_refute: stable_tag_refused
//@ skip
//@ ensures \result === false
export function refuteStableTag(): boolean {
  return spotStableTag();
}

// pdd_refute: prerelease_tag_refused
//@ skip
//@ ensures \result === false
export function refutePrereleaseTag(): boolean {
  return spotPrereleaseTag();
}

// pdd_refute: tag_with_v_taken
//@ skip
//@ ensures \result === true
export function refuteTagWithV(): boolean {
  return spotTagWithV();
}

// pdd_refute: placeholder_tag_taken
//@ skip
//@ ensures \result === true
export function refutePlaceholderTag(): boolean {
  return spotPlaceholderTag();
}

// pdd_refute: leading_zero_taken
//@ skip
//@ ensures \result === true
export function refuteLeadingZero(): boolean {
  return spotLeadingZero();
}

// pdd_refute: two_part_version_taken
//@ skip
//@ ensures \result === true
export function refuteTwoParts(): boolean {
  return spotTwoParts();
}

// pdd_refute: dash_in_prerelease_taken
//@ skip
//@ ensures \result === true
export function refuteDashInPrerelease(): boolean {
  return spotDashInPrerelease();
}

// pdd_refute: empty_identifier_taken
//@ skip
//@ ensures \result === true
export function refuteEmptyIdentifier(): boolean {
  return spotEmptyIdentifier();
}

// pdd_refute: build_metadata_taken
//@ skip
//@ ensures \result === true
export function refuteBuildMetadata(): boolean {
  return spotBuildMetadata();
}

// pdd_refute: marker_counted_twice
//@ skip
//@ ensures \result === 2
export function refuteOneMarkerCount(): number {
  return spotOneMarkerCount();
}

// pdd_refute: variable_found_in_text_without_it
//@ skip
//@ ensures \result === "PDD_KIT_RELEASE_" + "TEST"
export function refuteOneMarkerName(): string {
  return spotOneMarkerName();
}

// pdd_refute: repeated_marker_counted_twice
//@ skip
//@ ensures \result === 3
export function refuteBothMarkersCount(): number {
  return spotBothMarkersCount();
}

// pdd_refute: markers_in_text_order
//@ skip
//@ ensures \result === "PDD_KIT_RELEASE_" + "TEST"
export function refuteBothMarkersFirst(): string {
  return spotBothMarkersFirst();
}

// pdd_refute: variable_not_second
//@ skip
//@ ensures \result === "gh-release-" + "shim"
export function refuteBothMarkersSecond(): string {
  return spotBothMarkersSecond();
}

// pdd_refute: tag_with_v
//@ skip
//@ ensures \result === "v0.2.0-rc.1"
export function refutePrereleaseTagOf(): string {
  return spotPrereleaseTagOf();
}

// pdd_refute: prerelease_taken_as_stable
//@ skip
//@ ensures \result === false
export function refutePrereleaseFlag(): boolean {
  return spotPrereleaseFlag();
}

// pdd_refute: stable_taken_as_prerelease
//@ skip
//@ ensures \result === true
export function refuteStableFlag(): boolean {
  return spotStableFlag();
}

test("spotOwnModulesEqual", () => assert.equal(spotOwnModulesEqual(), true));
test("spotBytesDiffer", () => assert.equal(spotBytesDiffer(), false));
test("spotModeDiffers", () => assert.equal(spotModeDiffers(), false));
test("spotLinkForFile", () => assert.equal(spotLinkForFile(), false));
test("spotExtraFile", () => assert.equal(spotExtraFile(), false));
test("spotCopiedModule", () => assert.equal(spotCopiedModule(), false));
test("spotSameModule", () => assert.equal(spotSameModule(), false));
test("spotTwoModules", () => assert.equal(spotTwoModules(), false));
test("spotLinkedModule", () => assert.equal(spotLinkedModule(), false));
test("spotPipeInBoth", () => assert.equal(spotPipeInBoth(), false));
test("spotGrammarSourceLeftOut", () => assert.equal(spotGrammarSourceLeftOut(), false));
test("spotGrammarLicenseShips", () => assert.equal(spotGrammarLicenseShips(), true));
test("spotLicenseFolderLeftOut", () => assert.equal(spotLicenseFolderLeftOut(), false));
test("spotOtherFileShips", () => assert.equal(spotOtherFileShips(), true));
test("spotOneMarkerCount", () => assert.equal(spotOneMarkerCount(), 1));
test("spotOneMarkerName", () => assert.equal(spotOneMarkerName(), "gh-release-" + "shim"));
test("spotBothMarkersCount", () => assert.equal(spotBothMarkersCount(), 2));
test("spotBothMarkersFirst", () => assert.equal(spotBothMarkersFirst(), "gh-release-" + "shim"));
test("spotBothMarkersSecond", () => assert.equal(spotBothMarkersSecond(), "PDD_KIT_RELEASE_" + "TEST"));
test("spotStableTag", () => assert.equal(spotStableTag(), true));
test("spotPrereleaseTag", () => assert.equal(spotPrereleaseTag(), true));
test("spotTagWithV", () => assert.equal(spotTagWithV(), false));
test("spotPlaceholderTag", () => assert.equal(spotPlaceholderTag(), false));
test("spotLeadingZero", () => assert.equal(spotLeadingZero(), false));
test("spotTwoParts", () => assert.equal(spotTwoParts(), false));
test("spotDashInPrerelease", () => assert.equal(spotDashInPrerelease(), false));
test("spotEmptyIdentifier", () => assert.equal(spotEmptyIdentifier(), false));
test("spotBuildMetadata", () => assert.equal(spotBuildMetadata(), false));
test("spotPrereleaseTagOf", () => assert.equal(spotPrereleaseTagOf(), "0.2.0-rc.1"));
test("spotPrereleaseFlag", () => assert.equal(spotPrereleaseFlag(), true));
test("spotStableFlag", () => assert.equal(spotStableFlag(), false));
