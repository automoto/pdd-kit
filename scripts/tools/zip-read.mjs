// Reads entries of a zip archive (or a jar): stored, deflated or zstd, through its central directory, ZIP64 included.
// Which end record is the archive's, where its central directory lies, each entry's sizes and offsets, and where each
// entry's bytes lie are decided by packages/core/src/zip-read-rules.ts, proved with LemmaScript; this file reads the
// bytes those rules look at, decodes the names and inflates. An archive is read only when every entry's bytes lie
// inside the file, one after another before the central directory, and its counts and offsets agree.
import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import { inflateRawSync, zstdDecompressSync } from "node:zlib";

import { directoryFits } from "../../packages/core/src/unpack-rules.ts";
import { centralEntries, endRecordAt, entrySpans, lastEndAt, zip64End } from "../../packages/core/src/zip-read-rules.ts";

/** The longest end record (22 bytes and a 65,535-byte comment) and the 20-byte ZIP64 locator before it. */
const tailLength = 65_577;

/** The bytes of `fd` from `position`, `length` of them or as many as the file holds there. */
function bytesAt(fd, position, length) {
  const buffer = Buffer.alloc(length);
  let done = 0;
  while (done < length) {
    const read = readSync(fd, buffer, done, length - done, position + done);
    if (read === 0) break;
    done += read;
  }
  return buffer.subarray(0, done);
}

/**
 * Each entry of the zip archive `file`, in its central directory's order: its name, compression method, compressed
 * size, local header offset, and where its compressed bytes start.
 */
export function zipEntries(file) {
  const fd = openSync(file, "r");
  try {
    const size = fstatSync(fd).size;
    const tailStart = Math.max(0, size - tailLength);
    const tail = [...bytesAt(fd, tailStart, size - tailStart)];
    let place = endRecordAt(tail, lastEndAt(tail), tailStart);
    if (!place.ok) throw new Error(`${file} has no zip end record this reader takes: one that ends the file, for one disk, right after its central directory or a ZIP64 locator`);
    if (place.zip64) {
      place = zip64End([...bytesAt(fd, place.recordAt, 56)], place.recordAt, place.locatorAt, place.count, place.size, place.start);
      if (!place.ok) throw new Error(`${file} has no ZIP64 end record this reader takes: one for one disk that ends where its locator starts, right after its central directory, agreeing with the end record`);
    }
    if (!directoryFits(place.size, place.count)) throw new Error(`${file}'s central directory of ${place.size} bytes for ${place.count} entries is longer than this reader reads`);
    const directory = bytesAt(fd, place.start, place.size);
    const central = centralEntries([...directory], place.count);
    if (!central.ok) throw new Error(`${file}'s central directory doesn't hold exactly its ${place.count} entries, each for disk 0 with its ZIP64 values in place`);
    // The entries in the order their bytes stand in the file, each with its local header's 30 bytes.
    const order = central.locals.map((_, k) => k).sort((a, b) => central.locals[a] - central.locals[b]);
    const headers = order.flatMap(k => [...bytesAt(fd, central.locals[k], 30)]);
    const spans = entrySpans(order.map(k => central.locals[k]), order.map(k => central.compressed[k]), headers, place.start);
    if (!spans.ok) throw new Error(`${file}'s entries don't each lie whole before its central directory, one after another`);
    const data = [];
    order.forEach((k, at) => { data[k] = spans.data[at]; });
    return central.locals.map((local, k) => ({
      name: directory.toString("utf8", central.names[k], central.names[k] + central.nameLengths[k]),
      method: central.methods[k],
      compressed: central.compressed[k],
      local,
      data: data[k],
    }));
  } finally {
    closeSync(fd);
  }
}

/** The bytes of `entry` (one of zipEntries(file)) in the zip archive `file`. */
export function readZipEntry(file, entry) {
  const fd = openSync(file, "r");
  try {
    const data = bytesAt(fd, entry.data, entry.compressed);
    if (data.length !== entry.compressed) throw new Error(`${file} ends inside ${entry.name}`);
    if (entry.method === 0) return data;
    if (entry.method === 8) return inflateRawSync(data);
    if (entry.method === 93) return zstdDecompressSync(data);
    throw new Error(`${file}'s ${entry.name} uses compression method ${entry.method}`);
  } finally {
    closeSync(fd);
  }
}

/** The bytes of the entry named `name` in the zip archive `file`. */
export function zipEntry(file, name) {
  const entry = zipEntries(file).find(candidate => candidate.name === name);
  if (entry === undefined) throw new Error(`${file} holds no ${name}`);
  return readZipEntry(file, entry);
}
