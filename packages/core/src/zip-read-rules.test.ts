import assert from "node:assert/strict";
import { test } from "node:test";

import {
  spotCommentEndsFile,
  spotCommentPastFileRefused,
  spotCountTooLargeRefused,
  spotCountTooSmallRefused,
  spotDirectoryGapRefused,
  spotDirectoryRightBefore,
  spotEmptyArchive,
  spotEntriesBackToBack,
  spotEntriesOverlapRefused,
  spotEntryIntoDirectoryRefused,
  spotHeaderSignatureRefused,
  spotLastEndRecord,
  spotLocalSignatureRefused,
  spotLocatorSecondDiskRefused,
  spotNoEndRecord,
  spotOneHeader,
  spotSaturatedNeedsLocator,
  spotSaturatedStartRefused,
  spotSecondDiskRefused,
  spotUnsaturatedLocator,
  spotZip64AgreesWithEnd,
  spotZip64BlockByteShortRefused,
  spotZip64BlockInCommentRefused,
  spotZip64BlockMissingRefused,
  spotZip64BlockShortRefused,
  spotZip64DisagreesRefused,
  spotZip64End,
  spotZip64Header,
  spotZip64Locator,
  spotZip64NotAtLocatorRefused,
  spotZip64TooBigRefused,
  type Central,
  type Place,
  type Spans,
} from "./zip-read-rules.ts";

// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: empty_archive_has_an_entry
//@ skip
//@ ensures \result.count === 1
export function refuteEmptyArchiveHasAnEntry(): Place {
  return spotEmptyArchive();
}

// pdd_refute: directory_start_past_its_end
//@ skip
//@ ensures \result.start === 110
export function refuteDirectoryStartPastItsEnd(): Place {
  return spotDirectoryRightBefore();
}

// pdd_refute: directory_gap_read
//@ skip
//@ ensures \result.ok
export function refuteDirectoryGapRead(): Place {
  return spotDirectoryGapRefused();
}

// pdd_refute: comment_refused
//@ skip
//@ ensures !\result.ok
export function refuteCommentRefused(): Place {
  return spotCommentEndsFile();
}

// pdd_refute: comment_past_file_read
//@ skip
//@ ensures \result.ok
export function refuteCommentPastFileRead(): Place {
  return spotCommentPastFileRefused();
}

// pdd_refute: second_disk_read
//@ skip
//@ ensures \result.ok
export function refuteSecondDiskRead(): Place {
  return spotSecondDiskRefused();
}

// pdd_refute: saturated_without_locator_read
//@ skip
//@ ensures \result.ok
export function refuteSaturatedWithoutLocatorRead(): Place {
  return spotSaturatedNeedsLocator();
}

// pdd_refute: saturated_start_without_locator_read
//@ skip
//@ ensures \result.ok
export function refuteSaturatedStartWithoutLocatorRead(): Place {
  return spotSaturatedStartRefused();
}

// pdd_refute: locator_at_end_record
//@ skip
//@ ensures \result.locatorAt === 176
export function refuteLocatorAtEndRecord(): Place {
  return spotZip64Locator();
}

// pdd_refute: unsaturated_locator_ignored
//@ skip
//@ ensures !\result.zip64
export function refuteUnsaturatedLocatorIgnored(): Place {
  return spotUnsaturatedLocator();
}

// pdd_refute: locator_second_disk_read
//@ skip
//@ ensures \result.ok
export function refuteLocatorSecondDiskRead(): Place {
  return spotLocatorSecondDiskRefused();
}

// pdd_refute: zip64_start_and_size_swapped
//@ skip
//@ ensures \result.start === 60
export function refuteZip64StartAndSizeSwapped(): Place {
  return spotZip64End();
}

// pdd_refute: zip64_agreeing_refused
//@ skip
//@ ensures !\result.ok
export function refuteZip64AgreeingRefused(): Place {
  return spotZip64AgreesWithEnd();
}

// pdd_refute: zip64_disagreeing_read
//@ skip
//@ ensures \result.ok
export function refuteZip64DisagreeingRead(): Place {
  return spotZip64DisagreesRefused();
}

// pdd_refute: zip64_away_from_locator_read
//@ skip
//@ ensures \result.ok
export function refuteZip64AwayFromLocatorRead(): Place {
  return spotZip64NotAtLocatorRefused();
}

// pdd_refute: zip64_too_big_read
//@ skip
//@ ensures \result.ok
export function refuteZip64TooBigRead(): Place {
  return spotZip64TooBigRefused();
}

// pdd_refute: first_end_record_read
//@ skip
//@ ensures \result === 0
export function refuteFirstEndRecordRead(): number {
  return spotLastEndRecord();
}

// pdd_refute: no_end_record_found_at_0
//@ skip
//@ ensures \result === 0
export function refuteNoEndRecordFoundAt0(): number {
  return spotNoEndRecord();
}

// pdd_refute: size_read_as_compressed_size
//@ skip
//@ ensures \result.compressed.length === 1 && \result.compressed[0] === 9
export function refuteSizeReadAsCompressedSize(): Central {
  return spotOneHeader();
}

// pdd_refute: count_too_small_read
//@ skip
//@ ensures \result.ok
export function refuteCountTooSmallRead(): Central {
  return spotCountTooSmallRefused();
}

// pdd_refute: count_too_large_read
//@ skip
//@ ensures \result.ok
export function refuteCountTooLargeRead(): Central {
  return spotCountTooLargeRefused();
}

// pdd_refute: header_signature_ignored
//@ skip
//@ ensures \result.ok
export function refuteHeaderSignatureIgnored(): Central {
  return spotHeaderSignatureRefused();
}

// pdd_refute: zip64_compressed_size_read_as_offset
//@ skip
//@ ensures \result.locals.length === 1 && \result.locals[0] === 7
export function refuteZip64CompressedSizeReadAsOffset(): Central {
  return spotZip64Header();
}

// pdd_refute: zip64_short_block_read
//@ skip
//@ ensures \result.ok
export function refuteZip64ShortBlockRead(): Central {
  return spotZip64BlockShortRefused();
}

// pdd_refute: zip64_byte_short_block_read
//@ skip
//@ ensures \result.ok
export function refuteZip64ByteShortBlockRead(): Central {
  return spotZip64BlockByteShortRefused();
}

// pdd_refute: zip64_block_in_comment_read
//@ skip
//@ ensures \result.ok
export function refuteZip64BlockInCommentRead(): Central {
  return spotZip64BlockInCommentRefused();
}

// pdd_refute: zip64_missing_block_read
//@ skip
//@ ensures \result.ok
export function refuteZip64MissingBlockRead(): Central {
  return spotZip64BlockMissingRefused();
}

// pdd_refute: extra_field_skipped
//@ skip
//@ ensures \result.data.length === 2 && \result.data[1] === 72
export function refuteExtraFieldSkipped(): Spans {
  return spotEntriesBackToBack();
}

// pdd_refute: overlap_read
//@ skip
//@ ensures \result.ok
export function refuteOverlapRead(): Spans {
  return spotEntriesOverlapRefused();
}

// pdd_refute: into_directory_read
//@ skip
//@ ensures \result.ok
export function refuteIntoDirectoryRead(): Spans {
  return spotEntryIntoDirectoryRefused();
}

// pdd_refute: local_signature_ignored
//@ skip
//@ ensures \result.ok
export function refuteLocalSignatureIgnored(): Spans {
  return spotLocalSignatureRefused();
}

test("spotEmptyArchive", () => { const place = spotEmptyArchive(); assert.deepEqual({ ok: place.ok, zip64: place.zip64, count: place.count, start: place.start, size: place.size }, { ok: true, zip64: false, count: 0, start: 0, size: 0 }); });
test("spotDirectoryRightBefore", () => { const place = spotDirectoryRightBefore(); assert.deepEqual({ ok: place.ok, zip64: place.zip64, count: place.count, start: place.start, size: place.size }, { ok: true, zip64: false, count: 1, start: 100, size: 10 }); });
test("spotDirectoryGapRefused", () => assert.equal(spotDirectoryGapRefused().ok, false));
test("spotCommentEndsFile", () => { const place = spotCommentEndsFile(); assert.deepEqual({ ok: place.ok, zip64: place.zip64, count: place.count, start: place.start, size: place.size }, { ok: true, zip64: false, count: 0, start: 0, size: 0 }); });
test("spotCommentPastFileRefused", () => assert.equal(spotCommentPastFileRefused().ok, false));
test("spotSecondDiskRefused", () => assert.equal(spotSecondDiskRefused().ok, false));
test("spotSaturatedNeedsLocator", () => assert.equal(spotSaturatedNeedsLocator().ok, false));
test("spotSaturatedStartRefused", () => assert.equal(spotSaturatedStartRefused().ok, false));
test("spotZip64Locator", () => { const place = spotZip64Locator(); assert.deepEqual({ ok: place.ok, zip64: place.zip64, recordAt: place.recordAt, locatorAt: place.locatorAt }, { ok: true, zip64: true, recordAt: 100, locatorAt: 156 }); });
test("spotUnsaturatedLocator", () => { const place = spotUnsaturatedLocator(); assert.deepEqual({ ok: place.ok, zip64: place.zip64, count: place.count, recordAt: place.recordAt }, { ok: true, zip64: true, count: 2, recordAt: 100 }); });
test("spotLocatorSecondDiskRefused", () => assert.equal(spotLocatorSecondDiskRefused().ok, false));
test("spotZip64End", () => { const place = spotZip64End(); assert.deepEqual({ ok: place.ok, count: place.count, start: place.start, size: place.size }, { ok: true, count: 2, start: 40, size: 60 }); });
test("spotZip64AgreesWithEnd", () => { const place = spotZip64AgreesWithEnd(); assert.deepEqual({ ok: place.ok, count: place.count, start: place.start, size: place.size }, { ok: true, count: 2, start: 40, size: 60 }); });
test("spotZip64DisagreesRefused", () => assert.equal(spotZip64DisagreesRefused().ok, false));
test("spotZip64NotAtLocatorRefused", () => assert.equal(spotZip64NotAtLocatorRefused().ok, false));
test("spotZip64TooBigRefused", () => assert.equal(spotZip64TooBigRefused().ok, false));
test("spotLastEndRecord", () => assert.equal(spotLastEndRecord(), 22));
test("spotNoEndRecord", () => assert.equal(spotNoEndRecord(), 21));
test("spotOneHeader", () => assert.deepEqual(spotOneHeader(), { ok: true, methods: [8], compressed: [5], locals: [0], names: [46], nameLengths: [1] } satisfies Central));
test("spotCountTooSmallRefused", () => assert.equal(spotCountTooSmallRefused().ok, false));
test("spotCountTooLargeRefused", () => assert.equal(spotCountTooLargeRefused().ok, false));
test("spotHeaderSignatureRefused", () => assert.equal(spotHeaderSignatureRefused().ok, false));
test("spotZip64Header", () => assert.deepEqual(spotZip64Header(), { ok: true, methods: [8], compressed: [7], locals: [9], names: [46], nameLengths: [1] } satisfies Central));
test("spotZip64BlockShortRefused", () => assert.equal(spotZip64BlockShortRefused().ok, false));
test("spotZip64BlockByteShortRefused", () => assert.equal(spotZip64BlockByteShortRefused().ok, false));
test("spotZip64BlockInCommentRefused", () => assert.equal(spotZip64BlockInCommentRefused().ok, false));
test("spotZip64BlockMissingRefused", () => assert.equal(spotZip64BlockMissingRefused().ok, false));
test("spotEntriesBackToBack", () => assert.deepEqual(spotEntriesBackToBack(), { ok: true, data: [35, 74] } satisfies Spans));
test("spotEntriesOverlapRefused", () => assert.deepEqual(spotEntriesOverlapRefused(), { ok: false, data: [] } satisfies Spans));
test("spotEntryIntoDirectoryRefused", () => assert.deepEqual(spotEntryIntoDirectoryRefused(), { ok: false, data: [] } satisfies Spans));
test("spotLocalSignatureRefused", () => assert.deepEqual(spotLocalSignatureRefused(), { ok: false, data: [] } satisfies Spans));
