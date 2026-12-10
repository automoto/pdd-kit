import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotChannelWithoutDash,
  spotLinkSteps,
  spotLinksStatted,
  spotNoPackageUnjudged,
  spotNoRefutedTestPasses,
  spotNoRustFiles,
  spotOtherEntries,
  spotOutcomes,
  spotPinnedChannel,
  spotRustFilesInOrder,
  spotSkipped,
  spotTrustLines,
  spotUnreadableFails,
  spotWalkedAndRead,
} from "./backend-rules.ts";
import type { EntryStep, LinkStep, StepVerdict } from "./backend-rules.ts";

// The spot functions sit in backend-rules.ts, beside the pure functions their contracts name. Each runs here, and each
// refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

test("spotChannelWithoutDash", () => assert.deepEqual(spotChannelWithoutDash(), "nightly"));
test("spotLinkSteps", () => assert.deepEqual(spotLinkSteps(), ["refuseLink", "refuseLink", "pass"]));
test("spotLinksStatted", () => assert.deepEqual(spotLinksStatted(), ["statLink", "statLink"]));
test("spotNoPackageUnjudged", () => assert.deepEqual(spotNoPackageUnjudged(), "unjudged"));
test("spotNoRefutedTestPasses", () => assert.deepEqual(spotNoRefutedTestPasses(), "pass"));
test("spotNoRustFiles", () => assert.deepEqual(spotNoRustFiles(), []));
test("spotOtherEntries", () => assert.deepEqual(spotOtherEntries(), ["refuseOther", "pass"]));
test("spotOutcomes", () => assert.deepEqual(spotOutcomes(), ["pass", "fail", "unjudged", "interrupted"]));
test("spotPinnedChannel", () => assert.deepEqual(spotPinnedChannel(), "1.100.0"));
test("spotRustFilesInOrder", () => assert.deepEqual(spotRustFilesInOrder(), ["src/lib.rs", ".rs", "src/b.rs"]));
test("spotSkipped", () => assert.deepEqual(spotSkipped(), ["skip", "skip", "skip", "skip"]));
test("spotTrustLines", () => assert.deepEqual(spotTrustLines(), [
  "if [ -s trusted.txt ]; then pdd-kit tool verus trust --crate . --expect trusted.txt; else pdd-kit tool verus trust --crate . --files \"$files\"; fi",
  "if [ -s trusted.txt ]; then pdd-kit tool verus trust --crate . --expect trusted.txt; else pdd-kit tool verus trust --crate .; fi",
]));
test("spotUnreadableFails", () => assert.deepEqual(spotUnreadableFails(), "fail"));
test("spotWalkedAndRead", () => assert.deepEqual(spotWalkedAndRead(), ["walk", "read", "pass"]));

// pdd_refute: channel_keeps_the_target
//@ skip
//@ ensures \result === "1.100.0-x86_64"
export function refuteChannelKeepsTheTarget(): string {
  return spotPinnedChannel();
}

// pdd_refute: non_rust_file_reaches_the_gate
//@ skip
//@ ensures \result[1] === "src/a.rsx"
export function refuteNonRustFileReachesTheGate(): string[] {
  return spotRustFilesInOrder();
}

// pdd_refute: target_walked
//@ skip
//@ ensures \result[0] === "walk"
export function refuteTargetWalked(): EntryStep[] {
  return spotSkipped();
}

// pdd_refute: skipped_link_statted
//@ skip
//@ ensures \result[2] === "statLink"
export function refuteSkippedLinkStatted(): EntryStep[] {
  return spotSkipped();
}

// pdd_refute: link_to_a_folder_passed
//@ skip
//@ ensures \result[1] === "pass"
export function refuteLinkToAFolderPassed(): LinkStep[] {
  return spotLinkSteps();
}

// pdd_refute: unreadable_test_passes
//@ skip
//@ ensures \result === "pass"
export function refuteUnreadableTestPasses(): StepVerdict {
  return spotUnreadableFails();
}

// pdd_refute: no_package_passes
//@ skip
//@ ensures \result === "pass"
export function refuteNoPackagePasses(): StepVerdict {
  return spotNoPackageUnjudged();
}

// pdd_refute: verified_refute_passes
//@ skip
//@ ensures \result[1] === "pass"
export function refuteVerifiedRefutePasses(): StepVerdict[] {
  return spotOutcomes();
}

// pdd_refute: files_named_without_files
//@ skip
//@ ensures \result[1] === "if [ -s trusted.txt ]; then pdd-kit tool verus trust --crate . --expect trusted.txt; else pdd-kit tool verus trust --crate . --files \"$files\"; fi"
export function refuteFilesNamedWithoutFiles(): string[] {
  return spotTrustLines();
}
