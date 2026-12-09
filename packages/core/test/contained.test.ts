import "./support/setup.ts";
import assert from "node:assert/strict";
import { chmod, lstat, mkdir, mkdtemp, readFile, readlink, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { editContained, writeNewContained } from "../src/backends/contained.ts";

const posix = { skip: process.platform === "win32" ? "making symbolic links needs privileges on Windows" : false };

async function folder(t: TestContext): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "pdd-kit-contained-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test("a new file is written only where nothing is: a file already there keeps its text", async t => {
  const root = await folder(t);
  const path = join(root, "crate", "src", "verus_specs.rs");
  assert.equal(await writeNewContained(root, path, "first\n"), true);
  assert.equal(await readFile(path, "utf8"), "first\n");
  assert.equal(await writeNewContained(root, path, "second\n"), false);
  assert.equal(await readFile(path, "utf8"), "first\n");
});

test("a new file is never written through a link, even one whose target is gone", posix, async t => {
  const root = await folder(t);
  const target = join(root, "elsewhere.rs");
  const path = join(root, "lib.rs");
  await symlink(target, path);
  assert.equal(await writeNewContained(root, path, "text\n"), false);
  assert.equal(await readlink(path), target);
  assert.equal(await lstat(target).catch(() => undefined), undefined);
});

test("an edit changes the file in place, and leaves it as it is when the edit returns nothing", async t => {
  const root = await folder(t);
  const path = join(root, "Cargo.toml");
  await writeFile(path, "[package]\nname = \"shop\"\nversion = \"0.1.0\"\n");
  assert.equal(await editContained(root, path, text => text.replace("0.1.0", "0.2")), "[package]\nname = \"shop\"\nversion = \"0.2\"\n");
  assert.equal(await readFile(path, "utf8"), "[package]\nname = \"shop\"\nversion = \"0.2\"\n", "a shorter text leaves nothing of the old one behind");
  assert.equal(await editContained(root, path, () => undefined), undefined);
  assert.equal(await readFile(path, "utf8"), "[package]\nname = \"shop\"\nversion = \"0.2\"\n");
});

test("an edit refuses a file reached through a linked folder, and a file that is a link, and writes nothing", posix, async t => {
  const root = await folder(t);
  const outside = join(root, "outside");
  await mkdir(join(outside, "src"), { recursive: true });
  await writeFile(join(outside, "src", "lib.rs"), "fn outside() {}\n");
  const crate = join(root, "crate");
  await mkdir(crate);
  await symlink(join(outside, "src"), join(crate, "src"));
  await assert.rejects(editContained(crate, join(crate, "src", "lib.rs"), text => `${text}// edited\n`), /is reached through the symbolic link .*crate\/src, so nothing was written to it/);
  await symlink(join(outside, "src", "lib.rs"), join(crate, "main.rs"));
  await assert.rejects(editContained(crate, join(crate, "main.rs"), text => `${text}// edited\n`));
  assert.equal(await readFile(join(outside, "src", "lib.rs"), "utf8"), "fn outside() {}\n");
});

test("an edit of a file that can't be written still reads it, and fails only when it would change it", { skip: process.getuid?.() === 0 ? "root writes any file" : false }, async t => {
  const root = await folder(t);
  const path = join(root, "Cargo.toml");
  await writeFile(path, "[package]\nname = \"shop\"\n");
  await chmod(path, 0o444);
  try {
    assert.equal(await editContained(root, path, () => undefined), undefined);
    await assert.rejects(editContained(root, path, text => `${text}version = "0.1.0"\n`), (error: NodeJS.ErrnoException) => ["EACCES", "EPERM"].includes(error.code ?? ""));
    assert.equal(await readFile(path, "utf8"), "[package]\nname = \"shop\"\n");
  } finally {
    await chmod(path, 0o644);
  }
});
