import "./support/setup.ts";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdtempSync, readFileSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { unzip } from "../scripts/image-unpack.mjs";
import { zip, type ZipEntry } from "./support/zip.ts";

const links = { skip: process.platform === "win32" ? "making a link needs a privilege on Windows" : false };

/** Unpacks an archive of `entries` into `box/folder`, a fresh folder; returns both. */
function unpack(t: TestContext, entries: ZipEntry[]) {
  const box = mkdtempSync(join(tmpdir(), "pdd-kit-unzip-"));
  t.after(() => rmSync(box, { recursive: true, force: true }));
  const archive = join(box, "archive.zip");
  writeFileSync(archive, zip(entries));
  const folder = join(box, "folder");
  return { box, folder, run: () => unzip(archive, folder) };
}

const link = (name: string, target: string): ZipEntry => ({ name, content: target, mode: 0o120777 });

test("a link the archive holds is kept when it leads to a file or folder the archive holds", links, t => {
  const { folder, run } = unpack(t, [
    { name: "lib/libz.so.1", content: "elf\n", mode: 0o100755 },
    link("lib/libz.so", "libz.so.1"),
    { name: "bin/", mode: 0o40755 },
    link("bin/lib", "../lib"),
  ]);
  run();
  assert.equal(readlinkSync(join(folder, "lib", "libz.so")), "libz.so.1");
  assert.equal(readFileSync(join(folder, "bin", "lib", "libz.so"), "utf8"), "elf\n");
});

// Each link's target read inside the folder on its own, but one led through another: `d/l` to the folder itself, then
// `d/l/l2` to its parent, so the file after it landed beside the folder.
test("nothing is unpacked through a link the archive made, and a link that leads outside the folder through another, or to nothing, is refused", links, t => {
  const through = unpack(t, [link("d/l", ".."), link("d/l/l2", ".."), { name: "d/l/l2/pwned", content: "x" }]);
  assert.throws(through.run, /the zip entry d\/l\/l2 would be unpacked through the link d\/l/);
  assert.equal(existsSync(join(through.box, "pwned")), false, "nothing landed beside the folder");
  assert.equal(existsSync(join(through.box, "l2")), false);

  const chained = unpack(t, [link("d/l", ".."), link("x", "d/l/..")]);
  assert.throws(chained.run, /the zip entry x links outside the folder/);

  // `b` leads back into the folder by the folder's own name, from outside it: once the folder moves into place, as every
  // unpacked tool's does, it would lead to whatever has that name there.
  const back = unpack(t, [{ name: "c", content: "x" }, link("a/b", ".."), link("b", "a/b/../folder/c")]);
  assert.throws(back.run, /the zip entry b links outside the folder/);

  const twice = unpack(t, [link("d/l", ".."), link("y", "d/l/../secret"), { name: "y", content: "x" }]);
  assert.throws(twice.run, /the zip entry y would be written over what the archive already unpacked there/);
  assert.equal(existsSync(join(twice.box, "secret")), false, "a file of the same name as a link is never written through it");

  // The system reads a part after a file as nothing: `f/..` is no folder, and neither is `f/`.
  for (const target of ["f/..", "f/", "f/."]) {
    const pastFile = unpack(t, [{ name: "f", content: "x" }, link("l", target)]);
    assert.throws(pastFile.run, /the zip entry l links to nothing in the folder/, target);
  }

  const dangling = unpack(t, [link("gone", "nothing-here")]);
  assert.throws(dangling.run, /the zip entry gone links to nothing in the folder/);

  // Each link doubles the links the next one is followed through: past 40 in all, it leads to nothing.
  const chain = (levels: number) => [{ name: "d0/", mode: 0o40755 }, link("l1", "d0/../d0"), ...Array.from({ length: levels - 1 }, (_, index) => link(`l${index + 2}`, `l${index + 1}/../l${index + 1}`))];
  unpack(t, chain(5)).run();
  assert.throws(unpack(t, chain(6)).run, /the zip entry l6 links to nothing in the folder/);

  // A folder entry where an earlier entry made a link would be made through the link.
  const overLink = unpack(t, [{ name: "real/", mode: 0o40755 }, link("a", "real"), { name: "a/", mode: 0o40755 }]);
  assert.throws(overLink.run, /the zip entry a\/ would be unpacked through the link a/);
  assert.ok(lstatSync(dangling.folder).isDirectory());
});

// Windows reads a backslash as a separator and `C:` as a drive, so `a\\..\\..` or `C:/` would leave the folder there:
// such a link is refused before it is made, on every platform.
test("a link spelled with a backslash, a drive or a leading slash is refused before it is made", t => {
  for (const target of ["a\\..\\..\\outside", "C:/outside", "C:outside", "/outside", ""]) {
    const spelled = unpack(t, [{ name: "a/", mode: 0o40755 }, link("l", target)]);
    assert.throws(spelled.run, /the zip entry l links outside the folder/, target);
    assert.equal(existsSync(join(spelled.folder, "l")), false, target);
  }
});
