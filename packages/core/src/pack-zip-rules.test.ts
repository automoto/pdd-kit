import assert from "node:assert/strict";
import { test } from "node:test";

import {
  directoryRecord,
  type DirectoryRecord,
  entryKind,
  entryMode,
  entryZip64,
  externalAttributes,
  keepsCompressed,
  knownPlatform,
  linksKept,
  nameFlags,
  nameKept,
  spotAbsoluteTargetNotRelative,
  spotBackslashTargetNotRelative,
  spotClimbingTargetRelative,
  spotDriveTargetNotRelative,
  spotEmptyTargetNotRelative,
  spotFileBeforeLink,
  spotLinkDotParts,
  spotLinkDotsName,
  spotLinkInside,
  spotLinkLeavesAndReturns,
  spotLinkLeavesRoot,
  spotLinkToRoot,
  spotLinkUpAndIn,
  spotPrefixFirst,
  spotSameNameNotBefore,
  spotUtf8Order,
  versionNeeded,
  zip64End,
} from "./pack-zip-rules.ts";

// The spots of the rules whose contracts name no helper. entryBefore's, relativeTarget's and linkKept's sit in
// pack-zip-rules.ts, beside the helpers their contracts name; this file runs them too.

// pdd_spot: `any`, a platform-independent archive, is one pack-zip packs.
//@ ensures \result === true
export function spotAnyIsPlatform(): boolean {
  return knownPlatform("any");
}

// pdd_spot: a system without its processor is no platform pdd-kit builds for.
//@ ensures \result === false
export function spotBarePlatformRefused(): boolean {
  return knownPlatform("linux");
}

// pdd_spot: a Linux archive keeps links.
//@ ensures \result === true
export function spotLinuxKeepsLinks(): boolean {
  return linksKept("linux-arm64");
}

// pdd_spot: a macOS archive keeps links.
//@ ensures \result === true
export function spotDarwinKeepsLinks(): boolean {
  return linksKept("darwin-x64");
}

// pdd_spot: a Windows archive refuses links.
//@ ensures \result === false
export function spotWindowsRefusesLinks(): boolean {
  return linksKept("win32-x64");
}

// pdd_spot: a platform-independent archive refuses links.
//@ ensures \result === false
export function spotAnyRefusesLinks(): boolean {
  return linksKept("any");
}

// pdd_spot: a socket, FIFO or device is neither a folder, a file nor a link.
//@ ensures \result === ""
export function spotOtherKindRefused(): string {
  return entryKind(false, false, false);
}

// pdd_spot: a symbolic link is packed as a link.
//@ ensures \result === "link"
export function spotLinkKind(): string {
  return entryKind(false, false, true);
}

// pdd_spot: a name with a backslash is refused.
//@ ensures \result === false
export function spotBackslashNameRefused(): boolean {
  return nameKept("bin\\tool");
}

// pdd_spot: a name that merely starts with two dots is kept.
//@ ensures \result === true
export function spotDotsNameKept(): boolean {
  return nameKept("..cache");
}

// pdd_spot: a folder's mode is 040755.
//@ ensures \result === 16877
export function spotFolderMode(): number {
  return entryMode("folder", false);
}

// pdd_spot: a file with an execute bit has mode 0100755.
//@ ensures \result === 33261
export function spotExecutableFileMode(): number {
  return entryMode("file", true);
}

// pdd_spot: a file without one has mode 0100644.
//@ ensures \result === 33188
export function spotPlainFileMode(): number {
  return entryMode("file", false);
}

// pdd_spot: a link's mode is 0120777.
//@ ensures \result === 41471
export function spotLinkMode(): number {
  return entryMode("link", false);
}

// pdd_spot: a folder's external attributes are 040755 in the upper 16 bits and the folder bit, 0x10.
//@ ensures \result === 1106051088
export function spotFolderAttributes(): number {
  return externalAttributes("folder", 16877);
}

// pdd_spot: a link's external attributes are its mode, 0120777, in the upper 16 bits, and no folder bit.
//@ ensures \result === 2717843456
export function spotLinkAttributes(): number {
  return externalAttributes("link", 41471);
}

// pdd_spot: an ASCII name, bin/lsc, sets no flag.
//@ ensures \result === 0
export function spotAsciiNameFlags(): number {
  return nameFlags([98, 105, 110, 47, 108, 115, 99]);
}

// pdd_spot: a byte of 127, DEL, is still ASCII.
//@ ensures \result === 0
export function spotDelIsAscii(): number {
  return nameFlags([97, 127]);
}

// pdd_spot: a byte of 128 is the first that isn't.
//@ ensures \result === 2048
export function spotByte128NotAscii(): number {
  return nameFlags([97, 128]);
}

// pdd_spot: a name with a byte of 128 or more, café, is marked UTF-8.
//@ ensures \result === 2048
export function spotUtf8NameFlags(): number {
  return nameFlags([99, 97, 102, 195, 169]);
}

// pdd_spot: a file that compresses to as many bytes is stored.
//@ ensures \result === false
export function spotStoredWhenNotSmaller(): boolean {
  return keepsCompressed(10, 10);
}

// pdd_spot: an entry of 0xffffffff bytes takes ZIP64 fields.
//@ ensures \result === true
export function spotZip64AtThreshold(): boolean {
  return entryZip64(4294967295);
}

// pdd_spot: one a byte smaller doesn't.
//@ ensures \result === false
export function spotNoZip64Below(): boolean {
  return entryZip64(4294967294);
}

// pdd_spot: a small entry's record holds its own values and no ZIP64 field.
//@ ensures \result.fileSize === 10
//@ ensures \result.compressedSize === 7
//@ ensures \result.offset === 20
//@ ensures \result.values === []
export function spotRecordSmall(): DirectoryRecord {
  return directoryRecord(10, 7, 20);
}

// pdd_spot: a file of 5 GB puts both sizes in the ZIP64 field, the size first.
//@ ensures \result.fileSize === 4294967295
//@ ensures \result.compressedSize === 4294967295
//@ ensures \result.offset === 20
//@ ensures \result.values === [5000000000, 300]
export function spotRecordBigFile(): DirectoryRecord {
  return directoryRecord(5000000000, 300, 20);
}

// pdd_spot: an entry past 4 GiB puts its offset alone in the ZIP64 field.
//@ ensures \result.fileSize === 10
//@ ensures \result.compressedSize === 7
//@ ensures \result.offset === 4294967295
//@ ensures \result.values === [6000000000]
export function spotRecordBigOffset(): DirectoryRecord {
  return directoryRecord(10, 7, 6000000000);
}

// pdd_spot: an archive of 65,535 entries ends with the ZIP64 records.
//@ ensures \result === true
export function spotZip64EndAtEntries(): boolean {
  return zip64End(false, 65535, 0, 0);
}

// pdd_spot: one with fewer entries, and a directory starting and running below 4 GiB - 1, doesn't.
//@ ensures \result === false
export function spotNoZip64EndBelow(): boolean {
  return zip64End(false, 65534, 4294967294, 4294967294);
}

// pdd_spot: a zstd entry needs zip 6.3, ZIP64 or not.
//@ ensures \result === 63
export function spotZstdVersion(): number {
  return versionNeeded(93, true);
}

// pdd_spot: a deflated entry with ZIP64 fields needs 4.5.
//@ ensures \result === 45
export function spotZip64Version(): number {
  return versionNeeded(8, true);
}

// pdd_spot: a stored entry without them needs 2.0.
//@ ensures \result === 20
export function spotPlainVersion(): number {
  return versionNeeded(0, false);
}

// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: any_is_platform
//@ skip
//@ ensures \result === false
export function refuteAnyIsPlatform(): boolean {
  return spotAnyIsPlatform();
}

// pdd_refute: bare_platform_refused
//@ skip
//@ ensures \result === true
export function refuteBarePlatformRefused(): boolean {
  return spotBarePlatformRefused();
}

// pdd_refute: linux_keeps_links
//@ skip
//@ ensures \result === false
export function refuteLinuxKeepsLinks(): boolean {
  return spotLinuxKeepsLinks();
}

// pdd_refute: darwin_keeps_links
//@ skip
//@ ensures \result === false
export function refuteDarwinKeepsLinks(): boolean {
  return spotDarwinKeepsLinks();
}

// pdd_refute: windows_refuses_links
//@ skip
//@ ensures \result === true
export function refuteWindowsRefusesLinks(): boolean {
  return spotWindowsRefusesLinks();
}

// pdd_refute: any_refuses_links
//@ skip
//@ ensures \result === true
export function refuteAnyRefusesLinks(): boolean {
  return spotAnyRefusesLinks();
}

// pdd_refute: other_kind_refused
//@ skip
//@ ensures \result === "file"
export function refuteOtherKindRefused(): string {
  return spotOtherKindRefused();
}

// pdd_refute: link_kind
//@ skip
//@ ensures \result === "file"
export function refuteLinkKind(): string {
  return spotLinkKind();
}

// pdd_refute: backslash_name_refused
//@ skip
//@ ensures \result === true
export function refuteBackslashNameRefused(): boolean {
  return spotBackslashNameRefused();
}

// pdd_refute: dots_name_kept
//@ skip
//@ ensures \result === false
export function refuteDotsNameKept(): boolean {
  return spotDotsNameKept();
}

// pdd_refute: folder_mode
//@ skip
//@ ensures \result === 16893
export function refuteFolderMode(): number {
  return spotFolderMode();
}

// pdd_refute: executable_file_mode
//@ skip
//@ ensures \result === 33188
export function refuteExecutableFileMode(): number {
  return spotExecutableFileMode();
}

// pdd_refute: plain_file_mode
//@ skip
//@ ensures \result === 33261
export function refutePlainFileMode(): number {
  return spotPlainFileMode();
}

// pdd_refute: link_mode
//@ skip
//@ ensures \result === 41453
export function refuteLinkMode(): number {
  return spotLinkMode();
}

// pdd_refute: folder_attributes
//@ skip
//@ ensures \result === 1106051072
export function refuteFolderAttributes(): number {
  return spotFolderAttributes();
}

// pdd_refute: link_attributes
//@ skip
//@ ensures \result === 2717843472
export function refuteLinkAttributes(): number {
  return spotLinkAttributes();
}

// pdd_refute: ascii_name_flags
//@ skip
//@ ensures \result === 2048
export function refuteAsciiNameFlags(): number {
  return spotAsciiNameFlags();
}

// pdd_refute: del_is_ascii
//@ skip
//@ ensures \result === 2048
export function refuteDelIsAscii(): number {
  return spotDelIsAscii();
}

// pdd_refute: byte128_not_ascii
//@ skip
//@ ensures \result === 0
export function refuteByte128NotAscii(): number {
  return spotByte128NotAscii();
}

// pdd_refute: utf8_name_flags
//@ skip
//@ ensures \result === 0
export function refuteUtf8NameFlags(): number {
  return spotUtf8NameFlags();
}

// pdd_refute: stored_when_not_smaller
//@ skip
//@ ensures \result === true
export function refuteStoredWhenNotSmaller(): boolean {
  return spotStoredWhenNotSmaller();
}

// pdd_refute: zip64_at_threshold
//@ skip
//@ ensures \result === false
export function refuteZip64AtThreshold(): boolean {
  return spotZip64AtThreshold();
}

// pdd_refute: no_zip64_below
//@ skip
//@ ensures \result === true
export function refuteNoZip64Below(): boolean {
  return spotNoZip64Below();
}

// pdd_refute: record_small
//@ skip
//@ ensures \result.values.length === 1
export function refuteRecordSmall(): DirectoryRecord {
  return spotRecordSmall();
}

// pdd_refute: record_big_file
//@ skip
//@ ensures \result.compressedSize === 300
export function refuteRecordBigFile(): DirectoryRecord {
  return spotRecordBigFile();
}

// pdd_refute: record_big_offset
//@ skip
//@ ensures \result.values.length === 3
export function refuteRecordBigOffset(): DirectoryRecord {
  return spotRecordBigOffset();
}

// pdd_refute: zip64_end_at_entries
//@ skip
//@ ensures \result === false
export function refuteZip64EndAtEntries(): boolean {
  return spotZip64EndAtEntries();
}

// pdd_refute: no_zip64_end_below
//@ skip
//@ ensures \result === true
export function refuteNoZip64EndBelow(): boolean {
  return spotNoZip64EndBelow();
}

// pdd_refute: zstd_version
//@ skip
//@ ensures \result === 45
export function refuteZstdVersion(): number {
  return spotZstdVersion();
}

// pdd_refute: zip64_version
//@ skip
//@ ensures \result === 20
export function refuteZip64Version(): number {
  return spotZip64Version();
}

// pdd_refute: plain_version
//@ skip
//@ ensures \result === 45
export function refutePlainVersion(): number {
  return spotPlainVersion();
}

// pdd_refute: file_before_link
//@ skip
//@ ensures \result === false
export function refuteFileBeforeLink(): boolean {
  return spotFileBeforeLink();
}

// pdd_refute: prefix_first
//@ skip
//@ ensures \result === false
export function refutePrefixFirst(): boolean {
  return spotPrefixFirst();
}

// pdd_refute: utf8_order
//@ skip
//@ ensures \result === false
export function refuteUtf8Order(): boolean {
  return spotUtf8Order();
}

// pdd_refute: same_name_not_before
//@ skip
//@ ensures \result === true
export function refuteSameNameNotBefore(): boolean {
  return spotSameNameNotBefore();
}

// pdd_refute: link_inside
//@ skip
//@ ensures \result === false
export function refuteLinkInside(): boolean {
  return spotLinkInside();
}

// pdd_refute: link_up_and_in
//@ skip
//@ ensures \result === false
export function refuteLinkUpAndIn(): boolean {
  return spotLinkUpAndIn();
}

// pdd_refute: link_to_root
//@ skip
//@ ensures \result === false
export function refuteLinkToRoot(): boolean {
  return spotLinkToRoot();
}

// pdd_refute: link_leaves_root
//@ skip
//@ ensures \result === true
export function refuteLinkLeavesRoot(): boolean {
  return spotLinkLeavesRoot();
}

// pdd_refute: link_leaves_and_returns
//@ skip
//@ ensures \result === true
export function refuteLinkLeavesAndReturns(): boolean {
  return spotLinkLeavesAndReturns();
}

// pdd_refute: link_dots_name
//@ skip
//@ ensures \result === false
export function refuteLinkDotsName(): boolean {
  return spotLinkDotsName();
}

// pdd_refute: link_dot_parts
//@ skip
//@ ensures \result === false
export function refuteLinkDotParts(): boolean {
  return spotLinkDotParts();
}

// pdd_refute: absolute_target_not_relative
//@ skip
//@ ensures \result === true
export function refuteAbsoluteTargetNotRelative(): boolean {
  return spotAbsoluteTargetNotRelative();
}

// pdd_refute: backslash_target_not_relative
//@ skip
//@ ensures \result === true
export function refuteBackslashTargetNotRelative(): boolean {
  return spotBackslashTargetNotRelative();
}

// pdd_refute: climbing_target_relative
//@ skip
//@ ensures \result === false
export function refuteClimbingTargetRelative(): boolean {
  return spotClimbingTargetRelative();
}

// pdd_refute: drive_target_not_relative
//@ skip
//@ ensures \result === true
export function refuteDriveTargetNotRelative(): boolean {
  return spotDriveTargetNotRelative();
}

// pdd_refute: empty_target_not_relative
//@ skip
//@ ensures \result === true
export function refuteEmptyTargetNotRelative(): boolean {
  return spotEmptyTargetNotRelative();
}

test("spotAnyIsPlatform", () => assert.equal(spotAnyIsPlatform(), true));
test("spotBarePlatformRefused", () => assert.equal(spotBarePlatformRefused(), false));
test("spotLinuxKeepsLinks", () => assert.equal(spotLinuxKeepsLinks(), true));
test("spotDarwinKeepsLinks", () => assert.equal(spotDarwinKeepsLinks(), true));
test("spotWindowsRefusesLinks", () => assert.equal(spotWindowsRefusesLinks(), false));
test("spotAnyRefusesLinks", () => assert.equal(spotAnyRefusesLinks(), false));
test("spotOtherKindRefused", () => assert.equal(spotOtherKindRefused(), ""));
test("spotLinkKind", () => assert.equal(spotLinkKind(), "link"));
test("spotBackslashNameRefused", () => assert.equal(spotBackslashNameRefused(), false));
test("spotDotsNameKept", () => assert.equal(spotDotsNameKept(), true));
test("spotFolderMode", () => assert.equal(spotFolderMode(), 16877));
test("spotExecutableFileMode", () => assert.equal(spotExecutableFileMode(), 33261));
test("spotPlainFileMode", () => assert.equal(spotPlainFileMode(), 33188));
test("spotLinkMode", () => assert.equal(spotLinkMode(), 41471));
test("spotFolderAttributes", () => assert.equal(spotFolderAttributes(), 1106051088));
test("spotLinkAttributes", () => assert.equal(spotLinkAttributes(), 2717843456));
test("spotAsciiNameFlags", () => assert.equal(spotAsciiNameFlags(), 0));
test("spotDelIsAscii", () => assert.equal(spotDelIsAscii(), 0));
test("spotByte128NotAscii", () => assert.equal(spotByte128NotAscii(), 2048));
test("spotUtf8NameFlags", () => assert.equal(spotUtf8NameFlags(), 2048));
test("spotStoredWhenNotSmaller", () => assert.equal(spotStoredWhenNotSmaller(), false));
test("spotZip64AtThreshold", () => assert.equal(spotZip64AtThreshold(), true));
test("spotNoZip64Below", () => assert.equal(spotNoZip64Below(), false));
test("spotRecordSmall", () => assert.deepEqual(spotRecordSmall(), { fileSize: 10, compressedSize: 7, offset: 20, values: [] }));
test("spotRecordBigFile", () => assert.deepEqual(spotRecordBigFile(), { fileSize: 4294967295, compressedSize: 4294967295, offset: 20, values: [5000000000, 300] }));
test("spotRecordBigOffset", () => assert.deepEqual(spotRecordBigOffset(), { fileSize: 10, compressedSize: 7, offset: 4294967295, values: [6000000000] }));
test("spotZip64EndAtEntries", () => assert.equal(spotZip64EndAtEntries(), true));
test("spotNoZip64EndBelow", () => assert.equal(spotNoZip64EndBelow(), false));
test("spotZstdVersion", () => assert.equal(spotZstdVersion(), 63));
test("spotZip64Version", () => assert.equal(spotZip64Version(), 45));
test("spotPlainVersion", () => assert.equal(spotPlainVersion(), 20));
test("spotFileBeforeLink", () => assert.equal(spotFileBeforeLink(), true));
test("spotPrefixFirst", () => assert.equal(spotPrefixFirst(), true));
test("spotUtf8Order", () => assert.equal(spotUtf8Order(), true));
test("spotSameNameNotBefore", () => assert.equal(spotSameNameNotBefore(), false));
test("spotLinkInside", () => assert.equal(spotLinkInside(), true));
test("spotLinkUpAndIn", () => assert.equal(spotLinkUpAndIn(), true));
test("spotLinkToRoot", () => assert.equal(spotLinkToRoot(), true));
test("spotLinkLeavesRoot", () => assert.equal(spotLinkLeavesRoot(), false));
test("spotLinkLeavesAndReturns", () => assert.equal(spotLinkLeavesAndReturns(), false));
test("spotLinkDotsName", () => assert.equal(spotLinkDotsName(), true));
test("spotLinkDotParts", () => assert.equal(spotLinkDotParts(), true));
test("spotAbsoluteTargetNotRelative", () => assert.equal(spotAbsoluteTargetNotRelative(), false));
test("spotBackslashTargetNotRelative", () => assert.equal(spotBackslashTargetNotRelative(), false));
test("spotClimbingTargetRelative", () => assert.equal(spotClimbingTargetRelative(), true));
test("spotDriveTargetNotRelative", () => assert.equal(spotDriveTargetNotRelative(), false));
test("spotEmptyTargetNotRelative", () => assert.equal(spotEmptyTargetNotRelative(), false));
