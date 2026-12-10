import assert from "node:assert/strict";
import { test } from "node:test";

import {
  spotAbsoluteRefused,
  spotBackslashRefused,
  spotBigCompressedStreams,
  spotBigEntryStreams,
  spotDirectoryOneHeader,
  spotDirectoryOver64MiB,
  spotDirectoryOverHeaders,
  spotDotDotRefused,
  spotDotsInNames,
  spotDroppedParts,
  spotLeadingDotDotRefused,
  spotLinkLongestFits,
  spotLinkReadWhole,
  spotLinkStoredTooBig,
  spotLinkTooLong,
  spotPlainName,
  spotSixteenMiBReadWhole,
  spotTrailingDotDotRefused,
  spotZip64AllThree,
  spotZip64CompressedOnly,
  spotZip64None,
  spotZip64Short,
  spotZip64SizeThenOffset,
  type EntryPath,
  type EntrySizes,
} from "./unpack-rules.ts";

// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: plain_name_one_part
//@ skip
//@ ensures \result.parts.length === 1
export function refutePlainNameOnePart(): EntryPath {
  return spotPlainName();
}

// pdd_refute: dropped_parts_kept
//@ skip
//@ ensures \result.parts[0] === "."
export function refuteDroppedPartsKept(): EntryPath {
  return spotDroppedParts();
}

// pdd_refute: dots_in_names_refused
//@ skip
//@ ensures !\result.ok
export function refuteDotsInNamesRefused(): EntryPath {
  return spotDotsInNames();
}

// pdd_refute: dot_dot_accepted
//@ skip
//@ ensures \result.ok
export function refuteDotDotAccepted(): EntryPath {
  return spotDotDotRefused();
}

// pdd_refute: trailing_dot_dot_accepted
//@ skip
//@ ensures \result.ok
export function refuteTrailingDotDotAccepted(): EntryPath {
  return spotTrailingDotDotRefused();
}

// pdd_refute: absolute_accepted
//@ skip
//@ ensures \result.ok
export function refuteAbsoluteAccepted(): EntryPath {
  return spotAbsoluteRefused();
}

// pdd_refute: backslash_accepted
//@ skip
//@ ensures \result.ok
export function refuteBackslashAccepted(): EntryPath {
  return spotBackslashRefused();
}

// pdd_refute: zip64_offset_first
//@ skip
//@ ensures \result.offset === 7
export function refuteZip64OffsetFirst(): EntrySizes {
  return spotZip64SizeThenOffset();
}

// pdd_refute: zip64_order_swapped
//@ skip
//@ ensures \result.compressedSize === 1
export function refuteZip64OrderSwapped(): EntrySizes {
  return spotZip64AllThree();
}

// pdd_refute: zip64_short_accepted
//@ skip
//@ ensures \result.ok
export function refuteZip64ShortAccepted(): EntrySizes {
  return spotZip64Short();
}

// pdd_refute: zip64_none_refused
//@ skip
//@ ensures !\result.ok
export function refuteZip64NoneRefused(): EntrySizes {
  return spotZip64None();
}

// pdd_refute: directory_one_header_refused
//@ skip
//@ ensures \result === false
export function refuteDirectoryOneHeaderRefused(): boolean {
  return spotDirectoryOneHeader();
}

// pdd_refute: directory_over_headers_read
//@ skip
//@ ensures \result === true
export function refuteDirectoryOverHeadersRead(): boolean {
  return spotDirectoryOverHeaders();
}

// pdd_refute: directory_over_64mib_read
//@ skip
//@ ensures \result === true
export function refuteDirectoryOver64mibRead(): boolean {
  return spotDirectoryOver64MiB();
}

// pdd_refute: big_entry_read_whole
//@ skip
//@ ensures \result === true
export function refuteBigEntryReadWhole(): boolean {
  return spotBigEntryStreams();
}

// pdd_refute: link_streamed
//@ skip
//@ ensures \result === false
export function refuteLinkStreamed(): boolean {
  return spotLinkReadWhole();
}

// pdd_refute: link_too_long_accepted
//@ skip
//@ ensures \result === true
export function refuteLinkTooLongAccepted(): boolean {
  return spotLinkTooLong();
}

// pdd_refute: leading_dot_dot_accepted
//@ skip
//@ ensures \result.ok
export function refuteLeadingDotDotAccepted(): EntryPath {
  return spotLeadingDotDotRefused();
}

// pdd_refute: zip64_compressed_kept
//@ skip
//@ ensures \result.compressedSize === 4294967295
export function refuteZip64CompressedKept(): EntrySizes {
  return spotZip64CompressedOnly();
}

// pdd_refute: big_compressed_read_whole
//@ skip
//@ ensures \result === true
export function refuteBigCompressedReadWhole(): boolean {
  return spotBigCompressedStreams();
}

// pdd_refute: sixteen_mib_streamed
//@ skip
//@ ensures \result === false
export function refuteSixteenMibStreamed(): boolean {
  return spotSixteenMiBReadWhole();
}

// pdd_refute: link_longest_refused
//@ skip
//@ ensures \result === false
export function refuteLinkLongestRefused(): boolean {
  return spotLinkLongestFits();
}

// pdd_refute: link_stored_too_big_accepted
//@ skip
//@ ensures \result === true
export function refuteLinkStoredTooBigAccepted(): boolean {
  return spotLinkStoredTooBig();
}

test("spotPlainName", () => assert.deepEqual(spotPlainName(), { ok: true, parts: ["lib", "krml.h"] }));
test("spotDroppedParts", () => assert.deepEqual(spotDroppedParts(), { ok: true, parts: ["a", "b"] }));
test("spotDotsInNames", () => assert.deepEqual(spotDotsInNames(), { ok: true, parts: ["a..b", "..c", "..."] }));
test("spotDotDotRefused", () => assert.deepEqual(spotDotDotRefused(), { ok: false, parts: [] }));
test("spotTrailingDotDotRefused", () => assert.equal(spotTrailingDotDotRefused().ok, false));
test("spotAbsoluteRefused", () => assert.equal(spotAbsoluteRefused().ok, false));
test("spotBackslashRefused", () => assert.equal(spotBackslashRefused().ok, false));
test("spotZip64SizeThenOffset", () => assert.deepEqual(spotZip64SizeThenOffset(), { ok: true, fileSize: 7, compressedSize: 10, offset: 9 }));
test("spotZip64AllThree", () => assert.deepEqual(spotZip64AllThree(), { ok: true, fileSize: 1, compressedSize: 2, offset: 3 }));
test("spotZip64Short", () => assert.equal(spotZip64Short().ok, false));
test("spotZip64None", () => assert.deepEqual(spotZip64None(), { ok: true, fileSize: 4, compressedSize: 3, offset: 0 }));
test("spotDirectoryOneHeader", () => assert.equal(spotDirectoryOneHeader(), true));
test("spotDirectoryOverHeaders", () => assert.equal(spotDirectoryOverHeaders(), false));
test("spotDirectoryOver64MiB", () => assert.equal(spotDirectoryOver64MiB(), false));
test("spotBigEntryStreams", () => assert.equal(spotBigEntryStreams(), false));
test("spotLinkReadWhole", () => assert.equal(spotLinkReadWhole(), true));
test("spotLinkTooLong", () => assert.equal(spotLinkTooLong(), false));
test("spotLeadingDotDotRefused", () => assert.equal(spotLeadingDotDotRefused().ok, false));
test("spotZip64CompressedOnly", () => assert.deepEqual(spotZip64CompressedOnly(), { ok: true, fileSize: 10, compressedSize: 7, offset: 20 }));
test("spotBigCompressedStreams", () => assert.equal(spotBigCompressedStreams(), false));
test("spotSixteenMiBReadWhole", () => assert.equal(spotSixteenMiBReadWhole(), true));
test("spotLinkLongestFits", () => assert.equal(spotLinkLongestFits(), true));
test("spotLinkStoredTooBig", () => assert.equal(spotLinkStoredTooBig(), false));
