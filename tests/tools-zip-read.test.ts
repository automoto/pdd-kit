import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { temporary } from "../packages/core/test/support/hermetic.ts";
import { collect } from "../scripts/tools/pack-zip.mjs";
import { readZipEntry, zipEntries } from "../scripts/tools/zip-read.mjs";

// zip-read.mjs reads the tool archives pack-zip.mjs writes (the manifest's pdd-kit-build.json) and the jars inside a
// tool folder (glibc-floor.mjs). It reads an archive only when every entry's bytes lie inside the file, one after
// another before the central directory, and the end records' counts and offsets agree; it refuses anything else.
const scratch = temporary("pdd-kit-zip-read-");

/** One entry of a hand-made archive: stored bytes, with its sizes and offset left to ZIP64 when `zip64` is set. */
interface Item {
  name: string;
  data: Buffer;
  zip64?: boolean;
  extraBefore?: Buffer;
}

const u16 = (value: number) => { const b = Buffer.alloc(2); b.writeUInt16LE(value); return b; };
const u32 = (value: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(value); return b; };
const u64 = (value: number) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(value)); return b; };

/**
 * A stored zip archive of `items`, laid out as the format says. `zip64End` writes a ZIP64 end record and locator, with
 * the end record's values saturated or left as they are; `comment` is the archive's comment; `local` moves an entry's
 * local header offset in its directory header.
 */
function zipOf(items: Item[], options: { zip64End?: "saturated" | "unsaturated"; comment?: Buffer; count?: number; local?: (k: number, offset: number) => number } = {}): Buffer {
  const parts: Buffer[] = [];
  const offsets: number[] = [];
  let at = 0;
  for (const item of items) {
    offsets.push(at);
    const name = Buffer.from(item.name);
    const header = Buffer.concat([u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0), u32(0), u32(item.data.length), u32(item.data.length), u16(name.length), u16(0), name]);
    parts.push(header, item.data);
    at += header.length + item.data.length;
  }
  const start = at;
  items.forEach((item, k) => {
    const name = Buffer.from(item.name);
    const offset = options.local ? options.local(k, offsets[k]!) : offsets[k]!;
    const block = item.zip64 ? Buffer.concat([u16(1), u16(24), u64(item.data.length), u64(item.data.length), u64(offset)]) : Buffer.alloc(0);
    const extra = Buffer.concat([item.extraBefore ?? Buffer.alloc(0), block]);
    const size = item.zip64 ? 0xffffffff : item.data.length;
    const header = Buffer.concat([u32(0x02014b50), u16(0x033f), u16(20), u16(0), u16(0), u16(0), u16(0), u32(0), u32(size), u32(size), u16(name.length), u16(extra.length), u16(0), u16(0), u16(0), u32(0), u32(item.zip64 ? 0xffffffff : offset), name, extra]);
    parts.push(header);
    at += header.length;
  });
  const size = at - start;
  const count = options.count ?? items.length;
  const saturated = options.zip64End === "saturated";
  if (options.zip64End) {
    parts.push(u32(0x06064b50), u64(44), u16(0x033f), u16(45), u32(0), u32(0), u64(count), u64(count), u64(size), u64(start));
    parts.push(u32(0x07064b50), u32(0), u64(at), u32(1));
  }
  const comment = options.comment ?? Buffer.alloc(0);
  parts.push(u32(0x06054b50), u16(0), u16(0), u16(saturated ? 0xffff : count), u16(saturated ? 0xffff : count), u32(saturated ? 0xffffffff : size), u32(saturated ? 0xffffffff : start), u16(comment.length), comment);
  return Buffer.concat(parts);
}

let made = 0;
/** `bytes` written to a file of their own. */
const fileOf = (bytes: Buffer) => {
  const path = join(scratch, `archive-${made++}.zip`);
  writeFileSync(path, bytes);
  return path;
};

/** Each entry's name and bytes, as zip-read reads them. */
const read = (path: string) => zipEntries(path).map(entry => [entry.name, readZipEntry(path, entry).toString("utf8")]);

const items: Item[] = [{ name: "a.txt", data: Buffer.from("first\n") }, { name: "b/c.txt", data: Buffer.from("second entry\n") }];

const packZip = fileURLToPath(new URL("../scripts/tools/pack-zip.mjs", import.meta.url));

test("zip-read reads back every entry pack-zip packs, in pack's order, with the bytes packed", () => {
  const root = join(scratch, "packed");
  mkdirSync(join(root, "b", "c"), { recursive: true });
  writeFileSync(join(root, "b", "file"), "hello\n");
  writeFileSync(join(root, "b", "c", "text.txt"), "abc\n".repeat(20000));
  writeFileSync(join(root, "empty"), "");
  writeFileSync(join(root, "..cache"), "dots\n");
  if (process.platform !== "win32") symlinkSync("b/file", join(root, "link"));
  const platform = process.platform === "win32" ? "any" : "linux-x64";
  const out = join(scratch, "packed.zip");
  execFileSync(process.execPath, [packZip, root, out, platform], { stdio: "ignore" });
  const entries = zipEntries(out);
  assert.deepEqual(entries.map(entry => entry.name), collect(root, platform).map(entry => entry.name));
  for (const entry of entries) {
    const bytes = readZipEntry(out, entry);
    if (entry.name.endsWith("/")) assert.equal(bytes.length, 0, entry.name);
    else if (entry.name === "link") assert.equal(bytes.toString("utf8"), "b/file");
    else assert.deepEqual(bytes, readFileSync(join(root, ...entry.name.split("/"))), entry.name);
  }
});

test("zip-read reads an archive with a comment, and the ZIP64 records and fields the format allows", () => {
  const expected = [["a.txt", "first\n"], ["b/c.txt", "second entry\n"]];
  assert.deepEqual(read(fileOf(zipOf(items))), expected);
  assert.deepEqual(read(fileOf(zipOf(items, { comment: Buffer.from("a comment, PK\x05\x06 inside it") }))), expected);
  assert.deepEqual(read(fileOf(zipOf(items, { zip64End: "saturated" }))), expected);
  // pack-zip writes the ZIP64 end record when an entry needs ZIP64, even when the end record's own values fit.
  assert.deepEqual(read(fileOf(zipOf(items, { zip64End: "unsaturated" }))), expected);
  const zip64Items = items.map(item => ({ ...item, zip64: true, extraBefore: Buffer.concat([u16(0xcafe), u16(0)]) }));
  assert.deepEqual(read(fileOf(zipOf(zip64Items, { zip64End: "unsaturated" }))), expected);
});

test("zip-read refuses an archive whose end record, counts or entries' bytes don't agree", () => {
  const whole = zipOf(items);
  const refusals: [string, Buffer, RegExp][] = [
    ["cut short", whole.subarray(0, whole.length - 1), /no zip end record/],
    ["with bytes after its end record", Buffer.concat([whole, Buffer.from("x")]), /no zip end record/],
    ["with a comment longer than the file", zipOf(items, { comment: Buffer.from("ab") }).subarray(0, whole.length + 1), /no zip end record/],
    ["counting one entry more", zipOf(items, { count: 3 }), /doesn't hold exactly its 3 entries/],
    ["counting one entry less", zipOf(items, { count: 1 }), /doesn't hold exactly its 1 entries/],
    ["with an entry starting inside the one before it", zipOf(items, { local: (k, offset) => (k === 1 ? offset - 1 : offset) }), /don't each lie whole/],
    ["with an entry running into the directory", zipOf(items, { local: (k, offset) => (k === 1 ? offset + 1 : offset) }), /don't each lie whole/],
    ["with both entries at one offset", zipOf(items, { local: () => 0 }), /don't each lie whole/],
    ["with saturated values and no ZIP64 locator", Buffer.concat([whole.subarray(0, whole.length - 22), u32(0x06054b50), u16(0), u16(0), u16(0xffff), u16(0xffff), whole.subarray(whole.length - 12)]), /no zip end record/],
  ];
  for (const [what, bytes, message] of refusals) assert.throws(() => zipEntries(fileOf(bytes)), message, what);
  const shortBlock = items.map(item => ({ ...item, zip64: true }));
  const broken = zipOf(shortBlock, { zip64End: "unsaturated" });
  // Each entry's ZIP64 block says 24 bytes; one that says 16 holds no room for the offset it is left.
  const at = broken.indexOf(Buffer.concat([u16(1), u16(24)]));
  broken.writeUInt16LE(16, at + 2);
  assert.throws(() => zipEntries(fileOf(broken)), /doesn't hold exactly its 2 entries/);
});
