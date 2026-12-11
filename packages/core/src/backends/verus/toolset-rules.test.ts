import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotArchives,
  spotBundles,
  spotFirstMissing,
  spotLookups,
  spotRenames,
  spotTriples,
  spotUnpinnedManifest,
} from "./toolset-rules.ts";
import type { Archive, Found, Toolchain } from "./toolset-rules.ts";

// The spot functions sit in toolset-rules.ts, beside the pure functions their contracts name. Each runs here, and each
// refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

test("spotArchives", () => assert.deepEqual(spotArchives(), [{"status": "listed", "url": "u.xz", "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}, {"status": "unavailable", "url": "", "sha256": ""}, {"status": "unlisted", "url": "", "sha256": ""}]));
test("spotBundles", () => assert.deepEqual(spotBundles(), ["x86-linux", "arm64-linux", "arm64-macos", "x86-macos", "x86-win", "arm64-win", ""]));
test("spotFirstMissing", () => assert.deepEqual(spotFirstMissing(), {"status": "unavailable", "failed": 0, "failedName": "rustc", "names": [], "urls": [], "hashes": []}));
test("spotLookups", () => assert.deepEqual(spotLookups(), [{"found": true, "value": "third"}, {"found": false, "value": ""}, {"found": false, "value": ""}, {"found": true, "value": "true"}]));
test("spotRenames", () => assert.deepEqual(spotRenames(), ["rustfmt-preview", "clippy"]));
test("spotTriples", () => assert.deepEqual(spotTriples(), ["x86_64-unknown-linux-gnu", "aarch64-unknown-linux-gnu", "aarch64-apple-darwin", "x86_64-apple-darwin", "x86_64-pc-windows-msvc", "aarch64-pc-windows-msvc", ""]));
test("spotUnpinnedManifest", () => assert.deepEqual(spotUnpinnedManifest(), {"status": "hash", "failed": 0, "failedName": "", "names": [], "urls": [], "hashes": []}));

// pdd_refute: musl_has_a_triple
//@ skip
//@ ensures \result[6] === "x86_64-unknown-linux-musl"
export function refuteMuslHasATriple(): string[] {
  return spotTriples();
}

// pdd_refute: windows_arm_takes_x64
//@ skip
//@ ensures \result[5] === "x86_64-pc-windows-msvc"
export function refuteWindowsArmTakesX64(): string[] {
  return spotTriples();
}

// pdd_refute: bundle_named_for_triple
//@ skip
//@ ensures \result[2] === "aarch64-apple-darwin"
export function refuteBundleNamedForTriple(): string[] {
  return spotBundles();
}

// pdd_refute: first_section_wins
//@ skip
//@ ensures \result[0].value === "first"
export function refuteFirstSectionWins(): Found[] {
  return spotLookups();
}

// pdd_refute: key_from_another_section
//@ skip
//@ ensures \result[1].found === true
export function refuteKeyFromAnotherSection(): Found[] {
  return spotLookups();
}

// pdd_refute: rename_ignored
//@ skip
//@ ensures \result[0] === "rustfmt"
export function refuteRenameIgnored(): string[] {
  return spotRenames();
}

// pdd_refute: rename_from_another_section
//@ skip
//@ ensures \result[1] === "x"
export function refuteRenameFromAnotherSection(): string[] {
  return spotRenames();
}

// pdd_refute: plain_archive_over_xz
//@ skip
//@ ensures \result[0].url === "u"
export function refutePlainArchiveOverXz(): Archive[] {
  return spotArchives();
}

// pdd_refute: unavailable_archive_listed
//@ skip
//@ ensures \result[1].status === "listed"
export function refuteUnavailableArchiveListed(): Archive[] {
  return spotArchives();
}

// pdd_refute: bad_hash_listed
//@ skip
//@ ensures \result[2].status === "listed"
export function refuteBadHashListed(): Archive[] {
  return spotArchives();
}

// pdd_refute: unpinned_manifest_read
//@ skip
//@ ensures \result.status === "unavailable"
export function refuteUnpinnedManifestRead(): Toolchain {
  return spotUnpinnedManifest();
}

// pdd_refute: missing_component_skipped
//@ skip
//@ ensures \result.failed === 1
export function refuteMissingComponentSkipped(): Toolchain {
  return spotFirstMissing();
}
