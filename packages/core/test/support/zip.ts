import { crc32, deflateRawSync, zstdCompressSync } from "node:zlib";

export type ZipEntry = { name: string; content?: string | Buffer; mode?: number; deflate?: boolean; zstd?: boolean; crc?: number; compressedSize?: number };

/** The ZIP64 extra field (id 1) of an entry: its size, its compressed size and where its local header is, 8 bytes each. */
function zip64Extra(size: number, compressed: number, offset?: number): Buffer {
  const values = offset === undefined ? [size, compressed] : [size, compressed, offset];
  const extra = Buffer.alloc(4 + 8 * values.length);
  extra.writeUInt16LE(1, 0);
  extra.writeUInt16LE(8 * values.length, 2);
  values.forEach((value, index) => extra.writeBigUInt64LE(BigInt(value), 4 + 8 * index));
  return extra;
}

/**
 * A zip archive of `entries`, written the way zip tools on Unix write one: each entry's Unix mode in its attributes.
 * With `zip64`, every size, offset and count is written the ZIP64 way, in each entry's extra field and the ZIP64 end
 * records, as a zip tool writes an archive too big for the first format.
 */
export function zip(entries: ZipEntry[], options: { zip64?: boolean } = {}): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  const most = 0xffffffff;
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name);
    const content = Buffer.from(entry.content ?? "");
    const method = entry.zstd ? 93 : entry.deflate ? 8 : 0;
    const data = entry.zstd ? zstdCompressSync(content) : entry.deflate ? deflateRawSync(content) : content;
    const localExtra = options.zip64 ? zip64Extra(content.length, data.length) : Buffer.alloc(0);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(entry.crc ?? crc32(content), 14);
    local.writeUInt32LE(options.zip64 ? most : entry.compressedSize ?? data.length, 18);
    local.writeUInt32LE(options.zip64 ? most : content.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(localExtra.length, 28);
    locals.push(local, name, localExtra, data);
    const centralExtra = options.zip64 ? zip64Extra(content.length, data.length, offset) : Buffer.alloc(0);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE((3 << 8) | 45, 4);
    header.writeUInt16LE(method, 10);
    header.writeUInt32LE(entry.crc ?? crc32(content), 16);
    header.writeUInt32LE(options.zip64 ? most : entry.compressedSize ?? data.length, 20);
    header.writeUInt32LE(options.zip64 ? most : content.length, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt16LE(centralExtra.length, 30);
    header.writeUInt32LE(((entry.mode ?? (entry.name.endsWith("/") ? 0o40755 : 0o100644)) << 16) >>> 0, 38);
    header.writeUInt32LE(options.zip64 ? most : offset, 42);
    central.push(header, name, centralExtra);
    offset += local.length + name.length + localExtra.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(options.zip64 ? 0xffff : entries.length, 8);
  end.writeUInt16LE(options.zip64 ? 0xffff : entries.length, 10);
  end.writeUInt32LE(options.zip64 ? most : directory.length, 12);
  end.writeUInt32LE(options.zip64 ? most : offset, 16);
  if (!options.zip64) return Buffer.concat([...locals, directory, end]);
  const record = Buffer.alloc(56);
  record.writeUInt32LE(0x06064b50, 0);
  record.writeBigUInt64LE(44n, 4);
  record.writeUInt16LE(45, 12);
  record.writeUInt16LE(45, 14);
  record.writeBigUInt64LE(BigInt(entries.length), 24);
  record.writeBigUInt64LE(BigInt(entries.length), 32);
  record.writeBigUInt64LE(BigInt(directory.length), 40);
  record.writeBigUInt64LE(BigInt(offset), 48);
  const locator = Buffer.alloc(20);
  locator.writeUInt32LE(0x07064b50, 0);
  locator.writeBigUInt64LE(BigInt(offset + directory.length), 8);
  locator.writeUInt32LE(1, 16);
  return Buffer.concat([...locals, directory, record, locator, end]);
}
