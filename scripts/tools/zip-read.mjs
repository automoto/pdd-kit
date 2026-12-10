// Reads entries of a zip archive (or a jar): stored, deflated or zstd, through its central directory, ZIP64 included.
import { closeSync, openSync, readSync, statSync } from "node:fs";
import { inflateRawSync, zstdDecompressSync } from "node:zlib";

/** Each entry of the zip archive `file`: its name, compression method, compressed size and local header offset. */
export function zipEntries(file) {
  const fd = openSync(file, "r");
  try {
    const size = statSync(file).size;
    const tail = Buffer.alloc(Math.min(size, 65_557));
    readSync(fd, tail, 0, tail.length, size - tail.length);
    const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (end < 0) throw new Error(`${file} has no zip end-of-central-directory record`);
    let count = tail.readUInt16LE(end + 10);
    let directorySize = tail.readUInt32LE(end + 12);
    let directoryStart = tail.readUInt32LE(end + 16);
    if (count === 0xffff || directorySize === 0xffffffff || directoryStart === 0xffffffff) {
      // ZIP64: the locator just before the end record says where the ZIP64 end record is.
      const locator = end - 20;
      if (locator < 0 || tail.readUInt32LE(locator) !== 0x07064b50) throw new Error(`${file} has no ZIP64 locator`);
      const record = Buffer.alloc(56);
      readSync(fd, record, 0, 56, Number(tail.readBigUInt64LE(locator + 8)));
      if (record.readUInt32LE(0) !== 0x06064b50) throw new Error(`${file} has no ZIP64 end record`);
      count = Number(record.readBigUInt64LE(32));
      directorySize = Number(record.readBigUInt64LE(40));
      directoryStart = Number(record.readBigUInt64LE(48));
    }
    const directory = Buffer.alloc(directorySize);
    readSync(fd, directory, 0, directorySize, directoryStart);
    const entries = [];
    for (let at = 0, n = 0; n < count; n++) {
      const method = directory.readUInt16LE(at + 10);
      let compressed = directory.readUInt32LE(at + 20);
      const uncompressed = directory.readUInt32LE(at + 24);
      const nameLength = directory.readUInt16LE(at + 28);
      const extraLength = directory.readUInt16LE(at + 30);
      const commentLength = directory.readUInt16LE(at + 32);
      let local = directory.readUInt32LE(at + 42);
      const name = directory.toString("utf8", at + 46, at + 46 + nameLength);
      if (compressed === 0xffffffff || uncompressed === 0xffffffff || local === 0xffffffff) {
        // The ZIP64 extra field holds, in order, only the values its record left at 0xffffffff.
        const extra = directory.subarray(at + 46 + nameLength, at + 46 + nameLength + extraLength);
        for (let x = 0; x + 4 <= extra.length; x += 4 + extra.readUInt16LE(x + 2)) {
          if (extra.readUInt16LE(x) !== 1) continue;
          let field = x + 4;
          if (uncompressed === 0xffffffff) field += 8;
          if (compressed === 0xffffffff) { compressed = Number(extra.readBigUInt64LE(field)); field += 8; }
          if (local === 0xffffffff) local = Number(extra.readBigUInt64LE(field));
        }
      }
      entries.push({ name, method, compressed, local });
      at += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
  } finally {
    closeSync(fd);
  }
}

/** The bytes of `entry` (one of zipEntries(file)) in the zip archive `file`. */
export function readZipEntry(file, entry) {
  const fd = openSync(file, "r");
  try {
    const header = Buffer.alloc(30);
    readSync(fd, header, 0, 30, entry.local);
    const data = Buffer.alloc(entry.compressed);
    readSync(fd, data, 0, entry.compressed, entry.local + 30 + header.readUInt16LE(26) + header.readUInt16LE(28));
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
