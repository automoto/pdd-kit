import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs, { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import fsPromises from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { unzip } from "../scripts/image-unpack.mjs";
import { needsLinks } from "./support/links.ts";
import { zip, type ZipEntry } from "./support/zip.ts";

const links = { skip: needsLinks };
/**
 * On Windows Node writes a link's `/` as `\`, so a link whose target has more than one part reads back as another path
 * and is refused there (no tool archive for Windows holds links): what these tests keep or tell apart is Linux and macOS's.
 */
const posixLinks = { skip: needsLinks || (process.platform === "win32" ? "on Windows a link's target of more than one part reads back with a backslash and is refused, as the test of Windows' links shows" : false) };

/** Unpacks an archive of `entries` into `box/folder`, a fresh folder; returns both. */
function unpack(t: TestContext, entries: ZipEntry[], options: { zip64?: boolean } = {}) {
  // By its real path, so the only links followed are those the archive makes, however many links lead to the temporary
  // folder: the chain below counts them against the system's limit.
  const box = realpathSync(temporary("pdd-kit-unzip-"));
  t.after(() => rmSync(box, { recursive: true, force: true }));
  const archive = join(box, "archive.zip");
  writeFileSync(archive, zip(entries, options));
  const folder = join(box, "folder");
  return { box, folder, run: () => unzip(archive, folder) };
}

const link = (name: string, target: string): ZipEntry => ({ name, content: target, mode: 0o120777 });

test("a link the archive holds is kept when it leads to a file or folder the archive holds", posixLinks, async t => {
  const { folder, run } = unpack(t, [
    { name: "lib/libz.so.1", content: "elf\n", mode: 0o100755 },
    link("lib/libz.so", "libz.so.1"),
    { name: "bin/", mode: 0o40755 },
    link("bin/lib", "../lib"),
  ]);
  await run();
  assert.equal(readlinkSync(join(folder, "lib", "libz.so")), "libz.so.1");
  assert.equal(readFileSync(join(folder, "bin", "lib", "libz.so"), "utf8"), "elf\n");
});

// Each link's target read inside the folder on its own, but one led through another: `d/l` to the folder itself, then
// `d/l/l2` to its parent, so the file after it landed beside the folder.
test("nothing is unpacked through a link the archive made, and a link that leads outside the folder through another, or to nothing, is refused", posixLinks, async t => {
  const through = unpack(t, [link("d/l", ".."), link("d/l/l2", ".."), { name: "d/l/l2/pwned", content: "x" }]);
  await assert.rejects(through.run, /the zip entry d\/l\/l2 would be unpacked through the link d\/l/);
  assert.equal(existsSync(join(through.box, "pwned")), false, "nothing landed beside the folder");
  assert.equal(existsSync(join(through.box, "l2")), false);

  const chained = unpack(t, [link("d/l", ".."), link("x", "d/l/..")]);
  await assert.rejects(chained.run, /the zip entry x links outside the folder/);

  // `b` leads back into the folder by the folder's own name, from outside it: once the folder moves into place, as every
  // unpacked tool's does, it would lead to whatever has that name there.
  const back = unpack(t, [{ name: "c", content: "x" }, link("a/b", ".."), link("b", "a/b/../folder/c")]);
  await assert.rejects(back.run, /the zip entry b links outside the folder/);

  const twice = unpack(t, [link("d/l", ".."), link("y", "d/l/../secret"), { name: "y", content: "x" }]);
  await assert.rejects(twice.run, /the zip entry y would be written over what the archive already unpacked there/);
  assert.equal(existsSync(join(twice.box, "secret")), false, "a file of the same name as a link is never written through it");

  // The system reads a part after a file as nothing: `f/..` is no folder, and neither is `f/`.
  for (const target of ["f/..", "f/", "f/."]) {
    const pastFile = unpack(t, [{ name: "f", content: "x" }, link("l", target)]);
    await assert.rejects(pastFile.run, /the zip entry l links to nothing in the folder/, target);
  }

  const dangling = unpack(t, [link("gone", "nothing-here")]);
  await assert.rejects(dangling.run, /the zip entry gone links to nothing in the folder/);

  // Each link doubles the links the next one is followed through: past the system's limit, 40 on Linux and 32 on macOS,
  // it leads to nothing.
  const chain = (levels: number) => [{ name: "d0/", mode: 0o40755 }, link("l1", "d0/../d0"), ...Array.from({ length: levels - 1 }, (_, index) => link(`l${index + 2}`, `l${index + 1}/../l${index + 1}`))];
  await unpack(t, chain(5)).run();
  await assert.rejects(unpack(t, chain(6)).run, /the zip entry l6 links to nothing in the folder/);

  // A folder entry where an earlier entry made a link would be made through the link.
  const overLink = unpack(t, [{ name: "real/", mode: 0o40755 }, link("a", "real"), { name: "a/", mode: 0o40755 }]);
  await assert.rejects(overLink.run, /the zip entry a\/ would be unpacked through the link a/);
  assert.ok(lstatSync(dangling.folder).isDirectory());
});

// Windows reads a backslash as a separator and `C:` as a drive, so `a\\..\\..` or `C:/` would leave the folder there:
// such a link is refused before it is made, on every platform.
test("a link spelled with a backslash, a drive or a leading slash is refused before it is made", async t => {
  for (const target of ["a\\..\\..\\outside", "C:/outside", "C:outside", "/outside", ""]) {
    const spelled = unpack(t, [{ name: "a/", mode: 0o40755 }, link("l", target)]);
    await assert.rejects(spelled.run, /the zip entry l links outside the folder/, target);
    assert.equal(existsSync(join(spelled.folder, "l")), false, target);
  }
});

// A part that merely starts with two dots names a file like any other: only a `..` part climbs. pack-zip packs such a
// link (src/pack-zip-rules.ts's linkKept), so the unpacker unpacks it.
test("a link to a name that merely starts with two dots is kept", links, async t => {
  const { folder, run } = unpack(t, [{ name: "..cache", content: "kept\n", mode: 0o100644 }, link("l", "..cache")]);
  await run();
  assert.equal(readlinkSync(join(folder, "l")), "..cache");
  assert.equal(readFileSync(join(folder, "l"), "utf8"), "kept\n");
});

// Lean's archive holds tens of thousands of files in gigabytes, past what the first zip format counts: a zip tool
// writes it the ZIP64 way, and each entry may be zstd's, which packs it smaller than deflate.
test("an archive written the ZIP64 way unpacks, its counts, sizes and offsets read from its ZIP64 records, and each entry may be stored, deflated or zstd's", async t => {
  const big = "lean ".repeat(10_000);
  const entries: ZipEntry[] = [
    { name: "bin/", mode: 0o40755 },
    { name: "bin/lean", content: "#!/bin/sh\necho lean\n", mode: 0o100755, zstd: true },
    { name: "lib/olean", content: big, deflate: true },
    { name: "LICENSE", content: "Apache-2.0\n" },
  ];
  for (const zip64 of [false, true]) {
    const { folder, run } = unpack(t, entries, { zip64 });
    await run();
    assert.equal(readFileSync(join(folder, "bin", "lean"), "utf8"), "#!/bin/sh\necho lean\n", `zip64: ${zip64}`);
    assert.equal(readFileSync(join(folder, "lib", "olean"), "utf8"), big);
    assert.equal(readFileSync(join(folder, "LICENSE"), "utf8"), "Apache-2.0\n");
    if (process.platform !== "win32") assert.equal(statSync(join(folder, "bin", "lean")).mode & 0o777, 0o755, "an executable keeps its mode");
  }
});

test("an entry that doesn't unpack to the size and CRC-32 its archive records is refused", async t => {
  const { run } = unpack(t, [{ name: "tool", content: "the real bytes", zstd: true, crc: 1 }]);
  await assert.rejects(run, /the zip entry tool doesn't unpack to what the archive says/);
});

// A damaged or crafted archive could name a size or an offset past its own end, and the bytes read there would be
// allocated first.
test("an archive that names bytes past its own end is refused before they are read", async t => {
  const { box, folder } = unpack(t, [{ name: "tool", content: "x" }]);
  const archive = join(box, "archive.zip");
  const bytes = readFileSync(archive);
  bytes.writeUInt32LE(bytes.length + 1000, bytes.length - 6);
  writeFileSync(archive, bytes);
  await assert.rejects(unzip(archive, folder), /archive\.zip names bytes past its end/);
});

// A link's target is short, so a link entry is always read whole and its target checked: never streamed to a file.
test("on Windows, an archive's link to a target of more than one part is refused, and nothing is unpacked through a link, beside the folder or over a link", { skip: needsLinks || (process.platform === "win32" ? false : "Windows' own reading of a link") }, async t => {
  const kept = unpack(t, [{ name: "lib/libz.so.1", content: "elf\n" }, { name: "bin/", mode: 0o40755 }, link("bin/lib", "../lib")]);
  await assert.rejects(kept.run, /the zip entry bin\/lib links outside the folder/);
  const through = unpack(t, [link("d/l", ".."), link("d/l/l2", ".."), { name: "d/l/l2/pwned", content: "x" }]);
  await assert.rejects(through.run, /the zip entry d\/l\/l2 /);
  const twice = unpack(t, [link("d/l", ".."), link("y", "d/l/../secret"), { name: "y", content: "x" }]);
  await assert.rejects(twice.run, /the zip entry y would be written over what the archive already unpacked there/, "Windows follows a link even when a file is made exclusively, so the unpacker looks first");
  for (const box of [kept.box, through.box, twice.box]) {
    assert.deepEqual(readdirSync(box).sort(), ["archive.zip", "folder"], `nothing landed beside the folder in ${box}`);
    assert.equal(existsSync(join(dirname(box), "secret")), false, "nothing landed above the box");
  }
  assert.equal(existsSync(join(twice.folder, "secret")), false, "nothing was written through the link y");
  assert.equal(existsSync(join(twice.folder, "d", "secret")), false, "nor where Windows would read y's target");
});

// Windows makes a dangling link's target when a file of the link's name is made exclusively, where Linux and macOS refuse.
test("a file entry over a link an earlier entry made, or a link over a file, is refused on every system, and nothing is written where the link leads", links, async t => {
  const over = unpack(t, [link("y", "secret"), { name: "y", content: "x" }]);
  await assert.rejects(over.run, /the zip entry y would be written over what the archive already unpacked there/);
  assert.equal(existsSync(join(over.folder, "secret")), false, "nothing was written where y leads");
  assert.deepEqual(readdirSync(over.folder), ["y"], "only the link, and nothing of the unpacker's own");
  const under = unpack(t, [{ name: "z", content: "x" }, link("z", "x")]);
  await assert.rejects(under.run, /the zip entry z would be written over what the archive already unpacked there/);
  assert.equal(readFileSync(join(under.folder, "z"), "utf8"), "x");
});

test("an archive unpacks byte for byte, its modes kept, with nothing in the folder but its own entries", async t => {
  const bytes = Buffer.from(Array.from({ length: 70_000 }, (_, at) => (at * 7919) % 251));
  const { folder, run } = unpack(t, [
    { name: "bin/", mode: 0o40755 },
    { name: "bin/tool", content: "#!/bin/sh\necho tool\n", mode: 0o100755 },
    { name: "lib/data.bin", content: bytes, deflate: true },
    { name: "empty", content: "" },
  ]);
  await run();
  const listing = (at: string): string[] => readdirSync(join(folder, at), { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? [`${at}${entry.name}/`, ...listing(`${at}${entry.name}/`)] : [`${at}${entry.name}`]);
  assert.deepEqual(listing("").sort(), ["bin/", "bin/tool", "empty", "lib/", "lib/data.bin"]);
  assert.equal(readFileSync(join(folder, "bin", "tool"), "utf8"), "#!/bin/sh\necho tool\n");
  assert.deepEqual(readFileSync(join(folder, "lib", "data.bin")), bytes);
  assert.equal(statSync(join(folder, "empty")).size, 0);
  if (process.platform !== "win32") assert.equal(statSync(join(folder, "bin", "tool")).mode & 0o777, 0o755);
});

// Each file is made by a hard link from the unpacker's own folder, which never follows or replaces what is in its place.
test("on a volume that can't make a hard link, the unpacker stops and says the folder's volume must support them, and leaves nothing in the folder", async t => {
  const { folder, run } = unpack(t, [{ name: "a.txt", content: "a\n" }]);
  const linkSync = fs.linkSync;
  fs.linkSync = () => { throw Object.assign(new Error("EPERM: operation not permitted, link"), { code: "EPERM" }); };
  syncBuiltinESMExports();
  try {
    await assert.rejects(run, (error: Error) => error.message.includes(folder) && /its volume must support hard links/.test(error.message));
  } finally {
    fs.linkSync = linkSync;
    syncBuiltinESMExports();
  }
  assert.deepEqual(readdirSync(folder), [], "nothing was written in place, and the unpacker's own folder is gone");
});

test("the unpacker's own folder is only one it made: when its name is taken, the unpacker stops and removes nothing there", async t => {
  const { folder, run } = unpack(t, [{ name: "a.txt", content: "a\n" }]);
  const fixed = Buffer.alloc(16, 0xab);
  const taken = join(folder, `.unzip-${fixed.toString("hex")}`);
  mkdirSync(taken, { recursive: true });
  writeFileSync(join(taken, "kept"), "x");
  const randomBytes = crypto.randomBytes;
  crypto.randomBytes = (() => Buffer.from(fixed)) as unknown as typeof crypto.randomBytes;
  syncBuiltinESMExports();
  try {
    await assert.rejects(run, (error: NodeJS.ErrnoException) => error.code === "EEXIST");
  } finally {
    crypto.randomBytes = randomBytes;
    syncBuiltinESMExports();
  }
  assert.equal(readFileSync(join(taken, "kept"), "utf8"), "x");
});

test("the archive is closed even when removing the unpacker's own folder fails", async t => {
  const { run } = unpack(t, [{ name: "a.txt", content: "a\n" }]);
  let closed = false;
  const open = fsPromises.open;
  const rm = fs.rmSync;
  fsPromises.open = (async (...args: Parameters<typeof open>) => {
    const handle = await open(...args);
    const close = handle.close.bind(handle);
    handle.close = async () => {
      closed = true;
      return close();
    };
    return handle;
  }) as typeof open;
  fs.rmSync = ((path: fs.PathLike, options?: fs.RmOptions) => {
    if (String(path).includes(".unzip-")) throw Object.assign(new Error("EBUSY: resource busy or locked, rm"), { code: "EBUSY" });
    return rm(path, options);
  }) as typeof rm;
  syncBuiltinESMExports();
  try {
    await assert.rejects(run, /EBUSY/);
  } finally {
    fsPromises.open = open;
    fs.rmSync = rm;
    syncBuiltinESMExports();
  }
  assert.equal(closed, true);
});

test("a link whose entry is bigger than a link's target can be is refused, and nothing is written for it", links, async t => {
  const { folder, run } = unpack(t, [{ name: "l", content: "a", mode: 0o120777, compressedSize: 17 * 1024 * 1024 }]);
  await assert.rejects(run, /the zip entry l is a link to a target longer than any path/);
  assert.equal(existsSync(join(folder, "l")), false);
});

test("an entry bigger than is read whole streams to its file, its size and CRC-32 checked as it goes", async t => {
  const big = Buffer.alloc(17 * 1024 * 1024, 7);
  const right = unpack(t, [{ name: "big.bin", content: big, deflate: true }]);
  await right.run();
  assert.equal(statSync(join(right.folder, "big.bin")).size, big.length);
  const wrong = unpack(t, [{ name: "big.bin", content: big, deflate: true, crc: 1 }]);
  await assert.rejects(wrong.run, /the zip entry big\.bin doesn't unpack to what the archive says/);
});

// The central directory is read whole: a ZIP64 record can declare one far bigger than the file it is in, or than any
// tool set needs, and it would be allocated first.
test("a central directory over the size pdd-kit reads is refused before anything is allocated for it", async t => {
  const { box, folder } = unpack(t, [{ name: "tool", content: "x" }], { zip64: true });
  const archive = join(box, "archive.zip");
  const bytes = readFileSync(archive);
  // The ZIP64 end record is the 56 bytes before the 20-byte locator and the 22-byte end record: its directory size is at
  // offset 40 in it.
  const record = bytes.length - 22 - 20 - 56;
  assert.equal(bytes.readUInt32LE(record), 0x06064b50);
  bytes.writeBigUInt64LE(100n * 1024n * 1024n, record + 40);
  writeFileSync(archive, bytes);
  await assert.rejects(unzip(archive, folder), /the central directory of \S+archive\.zip is 104857600 bytes, over the 196651 bytes pdd-kit reads/);
  bytes.writeBigUInt64LE(2n ** 60n, record + 40);
  writeFileSync(archive, bytes);
  await assert.rejects(unzip(archive, folder), /the central directory of \S+archive\.zip is \d+ bytes, over the 196651 bytes pdd-kit reads/);
});
