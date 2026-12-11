#!/usr/bin/env node
import { once } from "node:events";
import { closeSync, createReadStream, ftruncateSync, lstatSync, openSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, writeSync } from "node:fs";
import { createHash } from "node:crypto";
import { isAbsolute, relative as relativePath, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { constants as zlibConstants, crc32, createDeflateRaw } from "node:zlib";
import * as zlib from "node:zlib";

import { directoryRecord, entryBefore, entryKind, entryMode, entryZip64, externalAttributes, keepsCompressed, knownPlatform, linkKept, linksKept, nameFlags, nameKept, relativeTarget, versionNeeded, zip64End } from "../../packages/core/src/pack-zip-rules.ts";

/**
 * Packs a folder into one zip archive in the form pdd-kit's installer reads (scripts/tools/README.md):
 *
 *   node pack-zip.mjs <folder> <out.zip> <platform>
 *
 * <platform> is a contract key (linux-x64, linux-arm64, darwin-arm64, darwin-x64, win32-x64, win32-arm64) or `any` for
 * a platform-independent archive. The folder's contents become the archive's root. Folders and files come first, sorted
 * bytewise by name, then symbolic links, sorted the same way, so every link's target is unpacked before the link. Every
 * timestamp is SOURCE_DATE_EPOCH (seconds, UTC; 1980-01-01 when unset), and every entry is made by Unix with its mode in
 * the external attributes: folders 0755, files 0755 when the file has an execute bit and 0644 otherwise, relative
 * symbolic links 0777. Symbolic links are kept only in linux-* and darwin-* archives and only when they point inside the
 * folder; a win32 or `any` archive with one is refused, as are absolute or escaping links, names with a backslash, and
 * anything that is not a folder, file or link. A link's target must be a relative POSIX path that, read from the link's
 * folder, never climbs above the folder packed, as image-unpack.mjs requires of the links it unpacks. Each file is deflated (or zstd-compressed, zip method 93, with
 * PACK_ZIP_METHOD=zstd), or stored when that doesn't make it smaller (an empty file is stored). PACK_ZIP_LEVEL sets the
 * level (deflate 6, zstd 19 by default). Files up to 8 MiB are read whole; larger ones are streamed, never held whole in
 * memory. ZIP64 fields are written only when the archive needs them: 65,535 entries or more, a file of 4 GiB or more,
 * or an offset or directory past 4 GiB; PACK_ZIP_ZIP64=refuse stops with an error instead and leaves no file. The same
 * folder packed with the same Node release gives the same bytes. Those decisions are packages/core/src/pack-zip-rules.ts's,
 * proved with LemmaScript; this file reads the folder and writes the archive.
 *
 * It prints one JSON line: { file, platform, sha256, size, entries, zip64 }.
 */

const MAX32 = 0xffffffff;
const MAX16 = 0xffff;
const methodName = process.env.PACK_ZIP_METHOD ?? "deflate";
const level = Number(process.env.PACK_ZIP_LEVEL ?? (methodName === "zstd" ? 19 : 6));
const refuseZip64 = process.env.PACK_ZIP_ZIP64 === "refuse";

/** Files up to this size are read whole and compressed in one call; larger ones are streamed. */
const wholeFileLimit = 8 * 1024 * 1024;

/** The bytes compressed in one call with this run's method, and its zip method number. */
function compressWhole(bytes) {
  if (methodName === "zstd") return { method: 93, bytes: zlib.zstdCompressSync(bytes, { params: { [zlibConstants.ZSTD_c_compressionLevel]: level, [zlibConstants.ZSTD_c_checksumFlag]: 0 } }) };
  return { method: 8, bytes: zlib.deflateRawSync(bytes, { level }) };
}

/** The compressing stream for this run's method, and its zip method number. */
function compressor() {
  if (methodName === "zstd") {
    if (typeof zlib.createZstdCompress !== "function") throw new Error(`this Node (${process.version}) has no zstd`);
    return { method: 93, stream: zlib.createZstdCompress({ params: { [zlibConstants.ZSTD_c_compressionLevel]: level, [zlibConstants.ZSTD_c_checksumFlag]: 0 } }) };
  }
  if (methodName !== "deflate") throw new Error(`PACK_ZIP_METHOD=${methodName} is neither deflate nor zstd`);
  return { method: 8, stream: createDeflateRaw({ level }) };
}

/** MS-DOS date and time fields for `seconds` since the epoch, in UTC, no earlier than 1980-01-01. */
export function dosTime(seconds) {
  const date = new Date(Math.max(seconds, 315532800) * 1000);
  const time = (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | Math.floor(date.getUTCSeconds() / 2);
  const day = ((date.getUTCFullYear() - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate();
  return { time, day };
}

/** Every entry under `root` as { name, kind, path, mode, size, target }, names relative with `/`, sorted bytewise. */
export function collect(root, platform) {
  const symlinksAllowed = linksKept(platform);
  const realRoot = realpathSync.native(root);
  const entries = [];
  const walk = (relative) => {
    const folder = relative === "" ? root : resolve(root, ...relative.split("/"));
    for (const name of readdirSync(folder)) {
      if (!nameKept(name)) throw new Error(`${relative}${name} has a backslash in its name`);
      const entryName = relative + name;
      const path = resolve(folder, name);
      const stat = lstatSync(path);
      const kind = entryKind(stat.isDirectory(), stat.isFile(), stat.isSymbolicLink());
      if (kind === "folder") {
        entries.push({ name: `${entryName}/`, kind, path, mode: entryMode(kind, false), size: 0 });
        walk(`${entryName}/`);
      } else if (kind === "file") {
        entries.push({ name: entryName, kind, path, mode: entryMode(kind, (stat.mode & 0o111) !== 0), size: stat.size });
      } else if (kind === "link") {
        const target = readlinkSync(path);
        if (!symlinksAllowed) throw new Error(`${entryName} is a symbolic link, which a ${platform} archive can't hold`);
        if (!relativeTarget(target)) throw new Error(`${entryName} links to ${target}, which is not a relative path`);
        // As the target reads, from the link's folder, `depth` folders below the root, it never climbs above the root.
        const depth = relative === "" ? 0 : relative.split("/").length - 1;
        if (!linkKept(depth, target)) throw new Error(`${entryName} links to ${target}, outside the folder`);
        // On disk, with every link on the way followed, it lands inside: path.relative needs no `..` to reach it. The
        // system's own realpath follows a link before a `..` after it (Node's JavaScript one reads the `..` first). A
        // dangling link lands nowhere that can be checked, so it is refused too.
        const outside = landing => landing === ".." || landing.startsWith(`..${sep}`) || isAbsolute(landing);
        let real;
        try { real = realpathSync.native(path); } catch { throw new Error(`${entryName} links to ${target}, which isn't there`); }
        if (outside(relativePath(realRoot, real))) throw new Error(`${entryName} links to ${target}, which lands outside the folder through another link`);
        entries.push({ name: entryName, kind, path, mode: entryMode(kind, false), size: Buffer.byteLength(target), target });
      } else {
        throw new Error(`${entryName} is neither a folder, a file nor a symbolic link`);
      }
    }
  };
  walk("");
  // Folders and files first, then links, each bytewise by their UTF-8 names (entryBefore).
  const keyed = entries.map(entry => ({ entry, link: entry.kind === "link", bytes: [...Buffer.from(entry.name)] }));
  keyed.sort((a, b) => entryBefore(a.link, a.bytes, b.link, b.bytes) ? -1 : entryBefore(b.link, b.bytes, a.link, a.bytes) ? 1 : 0);
  return keyed.map(({ entry }) => entry);
}

function localHeader(entry, stamp, zip64Sizes) {
  const name = Buffer.from(entry.name);
  const extra = zip64Sizes ? Buffer.alloc(20) : Buffer.alloc(0);
  if (zip64Sizes) {
    extra.writeUInt16LE(0x0001, 0);
    extra.writeUInt16LE(16, 2);
  }
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(zip64Sizes ? 45 : 20, 4);
  header.writeUInt16LE(nameFlags([...name]), 6);
  header.writeUInt16LE(0, 8);
  header.writeUInt16LE(stamp.time, 10);
  header.writeUInt16LE(stamp.day, 12);
  header.writeUInt16LE(name.length, 26);
  header.writeUInt16LE(extra.length, 28);
  return { bytes: Buffer.concat([header, name, extra]), extraOffset: 30 + name.length };
}

/** Writes `buffer` at `position` of `fd`, all of it. */
function writeAt(fd, buffer, position) {
  let done = 0;
  while (done < buffer.length) done += writeSync(fd, buffer, done, buffer.length - done, position + done);
}

/** Streams the file's bytes through `deflater` (or as they are) to `fd` from `position`; returns { crc, size, written }. */
async function streamFile(path, fd, position, deflater) {
  let crc = 0;
  let size = 0;
  let written = 0;
  if (!deflater) {
    for await (const chunk of createReadStream(path)) {
      crc = crc32(chunk, crc);
      size += chunk.length;
      writeAt(fd, chunk, position + written);
      written += chunk.length;
    }
    return { crc, size, written };
  }
  const feeding = (async () => {
    for await (const chunk of createReadStream(path)) {
      crc = crc32(chunk, crc);
      size += chunk.length;
      if (!deflater.write(chunk)) await once(deflater, "drain");
    }
    deflater.end();
  })();
  feeding.catch(error => deflater.destroy(error));
  for await (const chunk of deflater) {
    writeAt(fd, chunk, position + written);
    written += chunk.length;
  }
  await feeding;
  return { crc, size, written };
}

/** Packs `folder` into `out` for `platform`; returns what it printed. */
export async function pack(folder, out, platform) {
  if (!knownPlatform(platform)) throw new Error(`${platform} is not a platform pdd-kit builds for, or "any"`);
  const root = resolve(folder);
  const epoch = process.env.SOURCE_DATE_EPOCH === undefined ? 315532800 : Number(process.env.SOURCE_DATE_EPOCH);
  if (!Number.isInteger(epoch) || epoch < 0) throw new Error(`SOURCE_DATE_EPOCH=${process.env.SOURCE_DATE_EPOCH} is not a whole number of seconds`);
  const stamp = dosTime(epoch);
  const entries = collect(root, platform);
  if (refuseZip64) {
    const big = entries.find(entry => entryZip64(entry.size));
    if (big !== undefined) throw new Error(`${big.name} is ${big.size} bytes, which needs ZIP64, and PACK_ZIP_ZIP64=refuse`);
    if (zip64End(false, entries.length, 0, 0)) throw new Error(`${entries.length} entries need ZIP64, and PACK_ZIP_ZIP64=refuse`);
  }
  const fd = openSync(out, "w");
  let position = 0;
  const central = [];
  let finished = false;
  try {
    for (const entry of entries) {
      const zip64Sizes = entryZip64(entry.size);
      const offset = position;
      const header = localHeader(entry, stamp, zip64Sizes);
      writeAt(fd, header.bytes, position);
      const dataStart = position + header.bytes.length;
      let result;
      let method = 0;
      if (entry.kind === "file" && entry.size > 0 && entry.size <= wholeFileLimit) {
        const bytes = readFileSync(entry.path);
        if (bytes.length !== entry.size) throw new Error(`${entry.name} changed size while it was packed`);
        const compressed = compressWhole(bytes);
        const smaller = keepsCompressed(compressed.bytes.length, bytes.length);
        const data = smaller ? compressed.bytes : bytes;
        writeAt(fd, data, dataStart);
        method = smaller ? compressed.method : 0;
        result = { crc: crc32(bytes), size: bytes.length, written: data.length };
      } else if (entry.kind === "file" && entry.size > 0) {
        const compressing = compressor();
        result = await streamFile(entry.path, fd, dataStart, compressing.stream);
        method = compressing.method;
        if (!keepsCompressed(result.written, result.size)) {
          ftruncateSync(fd, dataStart);
          result = await streamFile(entry.path, fd, dataStart, undefined);
          method = 0;
        }
        if (result.size !== entry.size) throw new Error(`${entry.name} changed size while it was packed`);
      } else {
        const content = entry.kind === "link" ? Buffer.from(entry.target) : Buffer.alloc(0);
        writeAt(fd, content, dataStart);
        result = { crc: content.length ? crc32(content) : 0, size: content.length, written: content.length };
      }
      const needed = Buffer.alloc(2);
      needed.writeUInt16LE(versionNeeded(method, zip64Sizes), 0);
      writeAt(fd, needed, offset + 4);
      const fields = Buffer.alloc(14);
      fields.writeUInt16LE(method, 0);
      fields.writeUInt32LE(result.crc >>> 0, 6);
      fields.writeUInt32LE(zip64Sizes ? MAX32 : result.written, 10);
      writeAt(fd, fields.subarray(0, 2), offset + 8);
      writeAt(fd, fields.subarray(6, 14), offset + 14);
      const sizes = Buffer.alloc(4);
      sizes.writeUInt32LE(zip64Sizes ? MAX32 : result.size, 0);
      writeAt(fd, sizes, offset + 22);
      if (zip64Sizes) {
        const extra = Buffer.alloc(16);
        extra.writeBigUInt64LE(BigInt(result.size), 0);
        extra.writeBigUInt64LE(BigInt(result.written), 8);
        writeAt(fd, extra, offset + header.extraOffset + 4);
      }
      position = dataStart + result.written;
      central.push({ entry, offset, method, crc: result.crc >>> 0, size: result.size, compressed: result.written });
    }
    const directoryStart = position;
    let anyZip64 = false;
    for (const record of central) {
      const name = Buffer.from(record.entry.name);
      // The record's fields, 0xffffffff for each too big for its own, and the ZIP64 field's values for those, in order.
      const fields = directoryRecord(record.size, record.compressed, record.offset);
      const big = fields.values;
      const extra = big.length ? Buffer.alloc(4 + 8 * big.length) : Buffer.alloc(0);
      if (big.length) {
        anyZip64 = true;
        extra.writeUInt16LE(0x0001, 0);
        extra.writeUInt16LE(8 * big.length, 2);
        big.forEach((value, index) => extra.writeBigUInt64LE(BigInt(value), 4 + 8 * index));
      }
      const header = Buffer.alloc(46);
      header.writeUInt32LE(0x02014b50, 0);
      header.writeUInt16LE((3 << 8) | 63, 4);
      header.writeUInt16LE(versionNeeded(record.method, big.length > 0), 6);
      header.writeUInt16LE(nameFlags([...name]), 8);
      header.writeUInt16LE(record.method, 10);
      header.writeUInt16LE(stamp.time, 12);
      header.writeUInt16LE(stamp.day, 14);
      header.writeUInt32LE(record.crc, 16);
      header.writeUInt32LE(fields.compressedSize, 20);
      header.writeUInt32LE(fields.fileSize, 24);
      header.writeUInt16LE(name.length, 28);
      header.writeUInt16LE(extra.length, 30);
      header.writeUInt32LE(externalAttributes(record.entry.kind, record.entry.mode), 38);
      header.writeUInt32LE(fields.offset, 42);
      const bytes = Buffer.concat([header, name, extra]);
      writeAt(fd, bytes, position);
      position += bytes.length;
    }
    const directorySize = position - directoryStart;
    const zip64Ending = zip64End(anyZip64, central.length, directoryStart, directorySize);
    if (zip64Ending && refuseZip64) throw new Error(`${out} would need ZIP64 (${central.length} entries, directory at ${directoryStart}, ${directorySize} bytes long, or a file or offset of 4 GiB or more), and PACK_ZIP_ZIP64=refuse`);
    if (zip64Ending) {
      const record = Buffer.alloc(56);
      record.writeUInt32LE(0x06064b50, 0);
      record.writeBigUInt64LE(44n, 4);
      record.writeUInt16LE((3 << 8) | 63, 12);
      record.writeUInt16LE(45, 14);
      record.writeBigUInt64LE(BigInt(central.length), 24);
      record.writeBigUInt64LE(BigInt(central.length), 32);
      record.writeBigUInt64LE(BigInt(directorySize), 40);
      record.writeBigUInt64LE(BigInt(directoryStart), 48);
      const locator = Buffer.alloc(20);
      locator.writeUInt32LE(0x07064b50, 0);
      locator.writeBigUInt64LE(BigInt(position), 8);
      locator.writeUInt32LE(1, 16);
      writeAt(fd, Buffer.concat([record, locator]), position);
      position += 76;
    }
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(Math.min(central.length, MAX16), 8);
    end.writeUInt16LE(Math.min(central.length, MAX16), 10);
    end.writeUInt32LE(Math.min(directorySize, MAX32), 12);
    end.writeUInt32LE(Math.min(directoryStart, MAX32), 16);
    writeAt(fd, end, position);
    position += 22;
    ftruncateSync(fd, position);
    finished = true;
    closeSync(fd);
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(out)) hash.update(chunk);
    return { file: out, platform, sha256: hash.digest("hex"), size: position, entries: central.length, zip64: zip64Ending };
  } finally {
    if (!finished) {
      closeSync(fd);
      rmSync(out, { force: true });
    }
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [folder, out, platform] = process.argv.slice(2);
  if (!folder || !out || !platform) {
    process.stderr.write("usage: node pack-zip.mjs <folder> <out.zip> <platform key or any>\n");
    process.exit(2);
  }
  try {
    process.stdout.write(`${JSON.stringify(await pack(folder, out, platform))}\n`);
  } catch (error) {
    process.stderr.write(`pack-zip: ${error.message}\n`);
    process.exit(1);
  }
}
