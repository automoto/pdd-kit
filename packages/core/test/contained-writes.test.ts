import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmod, link, lstat, mkdir, open, readdir, readFile, readlink, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { renameSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

import { loadNativeBinding } from "@githubnext/pdd-kit-natives/binding";

import { containedFolder, containedWrites, type ContainedWrites } from "../src/backends/contained-writes.ts";
import { needsLinks } from "./support/links.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

const windows = process.platform === "win32";
/** A link to a file needs a privilege on Windows that a person may not have; a link to a folder is a junction there, which needs none. */
const fileLinks = { skip: needsNativeAddon || needsLinks };
const native = { skip: needsNativeAddon };

/** Links `path` to the folder `target`: a symbolic link, or on Windows a junction. */
const folderLink = (target: string, path: string) => symlink(target, path, windows ? "junction" : "dir");

const bound = new WeakMap<TestContext, ContainedWrites[]>();

/**
 * A scratch folder for one test. After the test, every folder the test bound is closed first and the folder is removed
 * after that, since Windows can't remove a folder that a handle holds without delete sharing.
 */
async function folder(t: TestContext): Promise<string> {
  const root = temporary("pdd-kit-contained-");
  t.after(async () => {
    for (const files of bound.get(t) ?? []) files.close();
    await rm(root, { recursive: true, force: true });
  });
  return root;
}

/** The writes below `start` for one test, closed after it, before its scratch folders are removed. */
async function bind(t: TestContext, start: string): Promise<ContainedWrites> {
  const files = await containedWrites(start);
  bound.set(t, [...bound.get(t) ?? [], files]);
  return files;
}

test("a new file is written only where nothing is: a file already there keeps its text", native, async t => {
  const root = await folder(t);
  const files = await bind(t, root);
  const path = join(root, "crate", "src", "verus_specs.rs");
  assert.equal(await files.writeNew(path, "first\n"), true);
  assert.equal(await readFile(path, "utf8"), "first\n");
  assert.equal(await files.writeNew(path, "second\n"), false);
  assert.equal(await readFile(path, "utf8"), "first\n");
});

test("a new file is never written through a link, even one whose target is gone", fileLinks, async t => {
  const root = await folder(t);
  const target = join(root, "elsewhere.rs");
  const path = join(root, "lib.rs");
  await symlink(target, path);
  assert.equal(await (await bind(t, root)).writeNew(path, "text\n"), false);
  assert.equal(await readlink(path), target);
  assert.equal(await lstat(target).catch(() => undefined), undefined);
});

test("a new file is never written into a linked folder, and nothing is made where the link points", native, async t => {
  const root = await folder(t);
  const outside = join(root, "outside");
  await mkdir(outside);
  const crate = join(root, "crate");
  await mkdir(crate);
  await folderLink(outside, join(crate, "src"));
  await assert.rejects((await bind(t, crate)).writeNew(join(crate, "src", "lib.rs"), "text\n"), /is reached through the symbolic link .*src, so nothing was written to it/);
  assert.deepEqual(await readdir(outside), []);
});

test("outside a repository, files go into a folder whose parent isn't made yet: the missing folders are made through the handles", native, async t => {
  const root = await folder(t);
  const crate = join(root, "missing-parent", "shop");
  const files = await bind(t, crate);
  assert.equal(await files.writeNew(join(crate, "Cargo.toml"), "[package]\nname = \"shop\"\n"), true);
  assert.equal(await readFile(join(crate, "Cargo.toml"), "utf8"), "[package]\nname = \"shop\"\n");
});

test("outside a repository, a folder that can't be read stops the search for a folder to start from: nothing above it is bound", { skip: needsNativeAddon || (windows ? "Windows has no mode bits that lock a folder this way" : false) || (process.getuid?.() === 0 ? "root reads any folder" : false) }, async t => {
  const root = await folder(t);
  const locked = join(root, "locked");
  await mkdir(locked);
  await chmod(locked, 0o000);
  try {
    await assert.rejects(containedWrites(join(locked, "missing", "shop")), (error: NodeJS.ErrnoException) => error.code === "EACCES");
  } finally {
    await chmod(locked, 0o700);
  }
});

test("a missing folder planted as a link between the bind and the write is refused at its level, and nothing is made where it points", native, async t => {
  for (const level of [["missing-parent"], ["missing-parent", "shop"]]) {
    const root = await folder(t);
    const outside = join(root, "outside");
    await mkdir(outside);
    const crate = join(root, "missing-parent", "shop");
    const files = await bind(t, crate);
    await mkdir(join(root, ...level.slice(0, -1)), { recursive: true });
    await folderLink(outside, join(root, ...level));
    await assert.rejects(files.writeNew(join(crate, "Cargo.toml"), "text\n"), new RegExp(`is reached through the symbolic link .*${level.at(-1)}, so nothing was written to it`));
    assert.deepEqual(await readdir(outside), [], `nothing was made where the link at ${level.join("/")} points`);
  }
});

test("a lookup reads and names what is there through the same handles: a missing file or folder on the way is missing, a file where a folder would be too", native, async t => {
  const root = await folder(t);
  await mkdir(join(root, "crate", "src"), { recursive: true });
  await writeFile(join(root, "crate", "Cargo.toml"), "[package]\n");
  await writeFile(join(root, "crate", "plain"), "a file\n");
  const files = await bind(t, join(root, "crate"));
  const manifest = await files.read(join(root, "crate", "Cargo.toml"));
  assert.equal(manifest?.text, "[package]\n");
  // A read says which file it read, from the handle it read through: a second name of the file, as a hard link gives,
  // reads as that same file, and another file as another.
  await link(join(root, "crate", "Cargo.toml"), join(root, "crate", "Again.toml"));
  assert.deepEqual(await files.read(join(root, "crate", "Again.toml")), manifest);
  assert.notEqual((await files.read(join(root, "crate", "plain")))?.file, manifest?.file);
  assert.equal(await files.read(join(root, "crate", "missing.toml")), undefined);
  assert.equal(await files.read(join(root, "crate", "gone", "Cargo.toml")), undefined);
  assert.equal(await files.kind(join(root, "crate", "Cargo.toml")), "file");
  assert.equal(await files.kind(join(root, "crate", "src")), "folder");
  assert.equal(await files.kind(join(root, "crate", "src", "lib.rs")), "missing");
  assert.equal(await files.kind(join(root, "crate", "gone", "mod.rs")), "missing");
  assert.equal(await files.kind(join(root, "crate", "plain", "mod.rs")), "missing", "a file where a folder would be");
  await assert.rejects(files.read(join(root, "crate", "src")), /src isn't a file, so nothing was read from it/);
});

test("a lookup refuses a link on the way, or at the name it looks up, and reads nothing where it points", native, async t => {
  const root = await folder(t);
  const outside = join(root, "outside");
  await mkdir(join(outside, "verus_specs"), { recursive: true });
  await writeFile(join(outside, "verus_specs", "mod.rs"), "// elsewhere\n");
  const crate = join(root, "crate");
  await mkdir(join(crate, "src"), { recursive: true });
  const files = await bind(t, crate);
  await folderLink(join(outside, "verus_specs"), join(crate, "src", "verus_specs"));
  await assert.rejects(files.kind(join(crate, "src", "verus_specs", "mod.rs")), /mod\.rs is reached through the symbolic link .*verus_specs, so nothing was read from it/);
  await assert.rejects(files.read(join(crate, "src", "verus_specs", "mod.rs")), /mod\.rs is reached through the symbolic link .*verus_specs, so nothing was read from it/);
  await assert.rejects(files.kind(join(crate, "src", "verus_specs")), /verus_specs is reached through the symbolic link .*verus_specs, so nothing was read from it/);
});

test("a lookup refuses a file that is a link", fileLinks, async t => {
  const root = await folder(t);
  await writeFile(join(root, "outside.toml"), "[workspace]\n");
  const crate = join(root, "crate");
  await mkdir(crate);
  await symlink(join(root, "outside.toml"), join(crate, "Cargo.toml"));
  const files = await bind(t, crate);
  await assert.rejects(files.read(join(crate, "Cargo.toml")), /Cargo\.toml is reached through the symbolic link .*Cargo\.toml, so nothing was read from it/);
  await assert.rejects(files.kind(join(crate, "Cargo.toml")), /Cargo\.toml is reached through the symbolic link/);
});

test("a listing names each entry of a folder with its kind, a link as a link, and lists nothing for a missing folder or a file", native, async t => {
  const root = await folder(t);
  const plans = join(root, "project", ".pdd-kit", "plans");
  await mkdir(join(plans, "one"), { recursive: true });
  await writeFile(join(plans, "plan.json"), "{}\n");
  await mkdir(join(root, "outside"));
  await folderLink(join(root, "outside"), join(plans, "linked"));
  const files = await bind(t, join(root, "project"));
  assert.deepEqual(await files.list(plans), [{ name: "linked", kind: "link" }, { name: "one", kind: "folder" }, { name: "plan.json", kind: "file" }]);
  assert.equal(await files.list(join(plans, "gone")), undefined);
  assert.equal(await files.list(join(plans, "plan.json")), undefined, "a file where a folder would be");
  await assert.rejects(files.list(join(plans, "linked")), /linked is reached through the symbolic link .*linked, so nothing was read from it/);
  await assert.rejects(files.list(join(plans, "linked", "inner")), /inner is reached through the symbolic link .*linked, so nothing was read from it/);
});

test("a removal takes a file, a folder with everything in it and a link as itself, and nothing a link leads to", native, async t => {
  const root = await folder(t);
  const outside = join(root, "outside");
  await mkdir(join(outside, "kept"), { recursive: true });
  await writeFile(join(outside, "kept", "plan.json"), "outside\n");
  const plan = join(root, "project", ".pdd-kit", "plans", "p");
  await mkdir(join(plan, "accepted", "verified"), { recursive: true });
  await writeFile(join(plan, "plan.json"), "{}\n");
  await writeFile(join(plan, "accepted", "verified", "lib.rs"), "spec\n");
  await folderLink(outside, join(plan, "accepted", "outside"));
  await folderLink(outside, join(plan, "provisional"));
  const files = await bind(t, join(root, "project"));
  assert.equal(await files.remove(join(plan, "plan.json")), true);
  assert.equal(await files.remove(join(plan, "accepted")), true, "a folder holding a link to a folder outside");
  assert.equal(await files.remove(join(plan, "provisional")), true, "a link to a folder outside");
  assert.equal(await files.remove(join(plan, "plan.json")), false, "nothing is there any more");
  assert.equal(await files.remove(join(plan, "gone", "plan.json")), false);
  assert.deepEqual(await readdir(plan), []);
  assert.deepEqual(await readdir(outside, { recursive: true }), ["kept", join("kept", "plan.json")], "everything where the links lead stays");
});

test("a removal refuses a folder on the way that is a link, even one swapped in after the listing, and removes nothing where it leads", native, async t => {
  const root = await folder(t);
  const outside = join(root, "outside");
  await mkdir(outside);
  await writeFile(join(outside, "plan.json"), "outside\n");
  const plans = join(root, "project", ".pdd-kit", "plans");
  await mkdir(join(plans, "p"), { recursive: true });
  await writeFile(join(plans, "p", "plan.json"), "{}\n");
  const files = await bind(t, join(root, "project"));
  assert.deepEqual(await files.list(join(plans, "p")), [{ name: "plan.json", kind: "file" }]);
  await rename(join(plans, "p"), join(plans, "moved"));
  await folderLink(outside, join(plans, "p"));
  await assert.rejects(files.remove(join(plans, "p", "plan.json")), /plan\.json is reached through the symbolic link .*p, so nothing was removed/);
  assert.deepEqual(await readdir(outside), ["plan.json"]);
  assert.deepEqual(await readdir(join(plans, "moved")), ["plan.json"]);
});

test("on Windows a listing leaves out a name the one-name rule refuses, so each name it gives can be removed, and a removal takes the rest", { skip: needsNativeAddon || (!windows ? "Windows only" : false) }, async t => {
  const root = await folder(t);
  const plans = join(root, "project", "plans");
  await mkdir(plans, { recursive: true });
  await writeFile(join(plans, "plan.json"), "{}\n");
  // Windows' own path handling drops a trailing dot, and the \\?\ form keeps it.
  await writeFile(`\\\\?\\${join(plans, "trailing.")}`, "x");
  assert.deepEqual((await readdir(plans)).sort(), ["plan.json", "trailing."]);
  const files = await bind(t, join(root, "project"));
  const listed = await files.list(plans);
  assert.deepEqual(listed, [{ name: "plan.json", kind: "file" }]);
  for (const { name } of listed ?? []) assert.equal(await files.remove(join(plans, name)), true);
  assert.equal(await files.remove(plans), true, "the folder goes with the name the listing left out");
  assert.deepEqual(await readdir(join(root, "project")), []);
});

test("the bound folder's identity is its path's while the path names it, and differs once another folder takes that path", { skip: needsNativeAddon || (windows ? "Windows can't move the bound folder while its handle holds it" : false) }, async t => {
  const root = await folder(t);
  const project = join(root, "project");
  await mkdir(project);
  const files = await containedFolder(project);
  bound.set(t, [...bound.get(t) ?? [], files]);
  const identityOf = async (path: string) => {
    const found = await stat(path, { bigint: true });
    return `${found.dev}:${found.ino}`;
  };
  assert.equal(files.identity(), await identityOf(project));
  await rename(project, join(root, "moved"));
  await mkdir(project);
  assert.notEqual(files.identity(), await identityOf(project), "another folder at the path");
  assert.equal(files.identity(), await identityOf(join(root, "moved")), "the bound folder, moved");
});

test("a read of a pipe is refused at once, without waiting for a writer", { skip: needsNativeAddon || (windows ? "Windows has no pipes in a folder" : false) }, async t => {
  const root = await folder(t);
  const pipe = join(root, "Cargo.toml");
  spawnSync("mkfifo", [pipe]);
  const files = await bind(t, root);
  await assert.rejects(files.read(pipe), /Cargo\.toml isn't a file, so nothing was read from it/);
});

test("an edit changes the file in place, and leaves it as it is when the edit returns nothing", native, async t => {
  const root = await folder(t);
  const files = await bind(t, root);
  const path = join(root, "Cargo.toml");
  await writeFile(path, "[package]\nname = \"shop\"\nversion = \"0.1.0\"\n");
  assert.equal(await files.edit(path, text => text.replace("0.1.0", "0.2")), "[package]\nname = \"shop\"\nversion = \"0.2\"\n");
  assert.equal(await readFile(path, "utf8"), "[package]\nname = \"shop\"\nversion = \"0.2\"\n", "a shorter text leaves nothing of the old one behind");
  assert.equal(await files.edit(path, () => undefined), undefined);
  assert.equal(await readFile(path, "utf8"), "[package]\nname = \"shop\"\nversion = \"0.2\"\n");
});

test("an edit refuses a file reached through a linked folder, and writes nothing", native, async t => {
  const root = await folder(t);
  const outside = join(root, "outside");
  await mkdir(join(outside, "src"), { recursive: true });
  await writeFile(join(outside, "src", "lib.rs"), "fn outside() {}\n");
  const crate = join(root, "crate");
  await mkdir(crate);
  await folderLink(join(outside, "src"), join(crate, "src"));
  await assert.rejects((await bind(t, crate)).edit(join(crate, "src", "lib.rs"), text => `${text}// edited\n`), /is reached through the symbolic link .*crate.src, so nothing was written to it/);
  assert.equal(await readFile(join(outside, "src", "lib.rs"), "utf8"), "fn outside() {}\n");
});

test("an edit refuses a file that is a link, and writes nothing", fileLinks, async t => {
  const root = await folder(t);
  await writeFile(join(root, "outside.rs"), "fn outside() {}\n");
  const crate = join(root, "crate");
  await mkdir(crate);
  await symlink(join(root, "outside.rs"), join(crate, "main.rs"));
  await assert.rejects((await bind(t, crate)).edit(join(crate, "main.rs"), text => `${text}// edited\n`), /is reached through the symbolic link .*main\.rs, so nothing was written to it/);
  assert.equal(await readFile(join(root, "outside.rs"), "utf8"), "fn outside() {}\n");
});

test("an edit of a file that can't be written still reads it, and fails only when it would change it", { skip: needsNativeAddon || (process.getuid?.() === 0 ? "root writes any file" : false) }, async t => {
  const root = await folder(t);
  const files = await bind(t, root);
  const path = join(root, "Cargo.toml");
  await writeFile(path, "[package]\nname = \"shop\"\n");
  await chmod(path, 0o444);
  try {
    assert.equal(await files.edit(path, () => undefined), undefined);
    await assert.rejects(files.edit(path, text => `${text}version = "0.1.0"\n`), (error: NodeJS.ErrnoException) => ["EACCES", "EPERM"].includes(error.code ?? ""));
    assert.equal(await readFile(path, "utf8"), "[package]\nname = \"shop\"\n");
  } finally {
    await chmod(path, 0o644);
  }
});

test("a replace writes the bytes whole through the handles, making the missing folders, and replaces a file already there, leaving no temporary file", native, async t => {
  const root = await folder(t);
  const files = await bind(t, root);
  const path = join(root, "plan.assets", "cap.png");
  const first = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff]);
  await files.replace(path, first);
  assert.deepEqual(await readFile(path), first);
  const second = Buffer.from([0x00, 0x01]);
  await files.replace(path, second);
  assert.deepEqual(await readFile(path), second, "a shorter picture leaves nothing of the old one behind");
  assert.deepEqual(await readdir(join(root, "plan.assets")), ["cap.png"]);
});

test("a replace writes and replaces a file whose name is 255 bytes, of ASCII or of four-byte characters, leaving no temporary file", native, async t => {
  const root = await folder(t);
  const files = await bind(t, root);
  for (const name of ["a".repeat(251) + ".png", "\u{1F600}".repeat(62) + "abc.png"]) {
    assert.equal(Buffer.byteLength(name), 255);
    const path = join(root, name);
    await files.replace(path, Buffer.from("old"));
    await files.replace(path, Buffer.from("new"));
    assert.equal(await readFile(path, "utf8"), "new");
  }
  assert.equal((await readdir(root)).length, 2, "only the two files");
});

const unixModes = { skip: needsNativeAddon || (windows ? "Windows has no mode bits" : false) };

/** Makes the file `path` with `text` and gives it `mode`, and `group` when one is named, through one handle. */
async function made(path: string, text: string, mode: number, group?: number) {
  const handle = await open(path, "wx");
  try {
    await handle.writeFile(text);
    if (group !== undefined) await handle.chown((await handle.stat()).uid, group);
    await handle.chmod(mode);
  } finally {
    await handle.close();
  }
}

test("a replace keeps the read, write and run bits of the file it replaces, so a private file stays private, but never its set-user bit, and a new file gets an ordinary new file's", unixModes, async t => {
  const root = await folder(t);
  const files = await bind(t, root);
  for (const [mode, kept] of [[0o600, 0o600], [0o640, 0o640], [0o444, 0o444], [0o4755, 0o755]] as const) {
    const path = join(root, `kept-${mode.toString(8)}.png`);
    await made(path, "old", mode);
    await files.replace(path, Buffer.from("new"));
    assert.equal(await readFile(path, "utf8"), "new");
    assert.equal((await lstat(path)).mode & 0o7777, kept, `mode ${mode.toString(8)} becomes ${kept.toString(8)}`);
  }
  await writeFile(join(root, "ordinary.png"), "x");
  await files.replace(join(root, "fresh.png"), Buffer.from("x"));
  assert.equal((await lstat(join(root, "fresh.png"))).mode & 0o7777, (await lstat(join(root, "ordinary.png"))).mode & 0o7777);
});

test("a replace keeps the group of the file it replaces when it isn't the one a new file gets, so the same people can read it", unixModes, async t => {
  const root = await folder(t);
  const files = await bind(t, root);
  await writeFile(join(root, "probe.png"), "x");
  const { gid } = await lstat(join(root, "probe.png"));
  const other = process.getgroups?.().find(group => group !== gid);
  if (other === undefined) return t.skip("this user is in no other group");
  const path = join(root, "cap.png");
  await made(path, "old", 0o640, other);
  await files.replace(path, Buffer.from("new"));
  assert.equal(await readFile(path, "utf8"), "new");
  const after = await lstat(path);
  assert.equal(after.gid, other);
  assert.equal(after.mode & 0o777, 0o640);
});

/** Runs a command, and says whether it ran and exited 0. */
const ran = (command: string, args: string[]) => spawnSync(command, args, { encoding: "utf8" }).status === 0;
const listed = (command: string, args: string[]) => spawnSync(command, args, { encoding: "utf8" }).stdout ?? "";

test("a replace keeps the POSIX access control list of the file it replaces, and one staged in a folder with a default list gets an ordinary file's none", { skip: needsNativeAddon || (process.platform !== "linux" ? "POSIX access control lists are Linux's" : false) }, async t => {
  const root = await folder(t);
  if (!ran("setfacl", ["-m", "u:nobody:r", root])) return t.skip("setfacl isn't here, or this file system has no access control lists");
  const files = await bind(t, root);
  const listedPath = join(root, "listed.png");
  await made(listedPath, "old", 0o640);
  assert.ok(ran("setfacl", ["-m", "u:nobody:r", listedPath]));
  await files.replace(listedPath, Buffer.from("new"));
  assert.equal((await lstat(listedPath)).mode & 0o777, 0o640, "its bits are kept");
  assert.match(listed("getfacl", ["-c", listedPath]), /^user:nobody:r--$/m, "its list is kept");
  const plain = join(root, "plain.png");
  await made(plain, "old", 0o644);
  assert.ok(ran("setfacl", ["-d", "-m", "u:nobody:rw", root]));
  await files.replace(plain, Buffer.from("new"));
  assert.equal((await lstat(plain)).mode & 0o777, 0o644, "the plain file's bits are kept");
  assert.doesNotMatch(listed("getfacl", ["-c", plain]), /user:nobody/, "the folder's default list isn't inherited");
});

test("a replace keeps the macOS access control list of the file it replaces, and one staged in a folder with an inherited list gets none", { skip: needsNativeAddon || (process.platform !== "darwin" ? "extended access control lists are macOS's" : false) }, async t => {
  const root = await folder(t);
  const files = await bind(t, root);
  const listedPath = join(root, "listed.png");
  await made(listedPath, "old", 0o640);
  if (!ran("chmod", ["+a", "everyone allow read", listedPath])) return t.skip("this volume has no access control lists");
  await files.replace(listedPath, Buffer.from("new"));
  assert.equal((await lstat(listedPath)).mode & 0o777, 0o640, "its bits are kept");
  assert.match(listed("ls", ["-le", listedPath]), /everyone allow read/, "its list is kept");
  const plain = join(root, "plain.png");
  await made(plain, "old", 0o644);
  assert.ok(ran("chmod", ["+a", "everyone allow read,write,append,delete,add_file,add_subdirectory,delete_child,file_inherit,directory_inherit", root]));
  await files.replace(plain, Buffer.from("new"));
  assert.equal((await lstat(plain)).mode & 0o777, 0o644, "the plain file's bits are kept");
  assert.doesNotMatch(listed("ls", ["-le", plain]), /allow/, "the folder's inherited list isn't kept");
});

test("a replace refuses a file that is a link, and writes nothing where it points", fileLinks, async t => {
  const root = await folder(t);
  await writeFile(join(root, "outside.png"), "keep");
  await mkdir(join(root, "plan.assets"));
  await symlink(join(root, "outside.png"), join(root, "plan.assets", "cap.png"));
  await assert.rejects((await bind(t, root)).replace(join(root, "plan.assets", "cap.png"), Buffer.from("new")), /cap\.png is reached through the symbolic link .*cap\.png, so nothing was written to it/);
  assert.equal(await readFile(join(root, "outside.png"), "utf8"), "keep");
  assert.deepEqual(await readdir(join(root, "plan.assets")), ["cap.png"], "no temporary file is left");
});

test("a replace refuses a folder planted as a link between the bind and the write at its level, and makes nothing where it points", native, async t => {
  const root = await folder(t);
  const outside = join(root, "outside");
  await mkdir(outside);
  const plans = join(root, "plans");
  await mkdir(plans);
  const files = await bind(t, plans);
  await folderLink(outside, join(plans, "plan.assets"));
  await assert.rejects(files.replace(join(plans, "plan.assets", "cap.png"), Buffer.from("x")), /is reached through the symbolic link .*plan\.assets, so nothing was written to it/);
  assert.deepEqual(await readdir(outside), []);
});

test("a replace of a path outside the bound folder is refused before anything is made", native, async t => {
  const root = await folder(t);
  const crate = join(root, "crate");
  await mkdir(crate);
  // With no repository, the writes start from the crate's parent, root: a path above root is outside.
  const files = await bind(t, crate);
  const outside = `${root}-outside`;
  await assert.rejects(files.replace(join(outside, "cap.png"), Buffer.from("x")), /"\.\." isn't one name in a folder/);
  assert.equal(await lstat(outside).catch(() => undefined), undefined, "nothing was made outside");
});

test("a folder swapped for a link while an edit runs can't redirect its write", native, async t => {
  const root = await folder(t);
  const outside = join(root, "outside");
  await mkdir(outside);
  await writeFile(join(outside, "lib.rs"), "fn outside() {}\n");
  const crate = join(root, "crate");
  await mkdir(join(crate, "src"), { recursive: true });
  await writeFile(join(crate, "src", "lib.rs"), "fn inside() {}\n");
  const src = join(crate, "src");
  const moved = join(crate, "src-moved");
  let swapped: Error | undefined;
  await (await bind(t, crate)).edit(join(src, "lib.rs"), text => {
    // The file is open by now: swap its folder for a link to another folder, as another process could.
    try {
      renameSync(src, moved);
    } catch (error) {
      swapped = error as Error;
      return `${text}// edited\n`;
    }
    symlinkSync(outside, src, windows ? "junction" : "dir");
    return `${text}// edited\n`;
  });
  assert.equal(await readFile(join(outside, "lib.rs"), "utf8"), "fn outside() {}\n", "the folder the link points to is untouched");
  if (windows) {
    // The walk holds each folder open without FILE_SHARE_DELETE, so no one can rename it while the write runs.
    assert.match(String((swapped as NodeJS.ErrnoException | undefined)?.code), /^(EPERM|EACCES|EBUSY)$/, "Windows refuses to rename a folder the walk holds open");
    assert.equal(await readFile(join(src, "lib.rs"), "utf8"), "fn inside() {}\n// edited\n");
  } else {
    assert.equal(swapped, undefined);
    assert.equal(await readFile(join(moved, "lib.rs"), "utf8"), "fn inside() {}\n// edited\n", "the write went to the file that was opened, now in the moved folder");
  }
});

test("the folder the writes start from is bound once: swapping it for a link afterwards can't redirect a later write", native, async t => {
  const root = await folder(t);
  const outside = join(root, "outside");
  await mkdir(outside);
  // The crate is its repository's top, so the writes start at the crate folder itself.
  const crate = join(root, "crate");
  await mkdir(join(crate, ".git"), { recursive: true });
  await mkdir(join(crate, "src"));
  const files = await bind(t, crate);
  const moved = join(root, "crate-moved");
  let swapped: NodeJS.ErrnoException | undefined;
  try {
    await rename(crate, moved);
    await folderLink(outside, crate);
  } catch (error) {
    swapped = error as NodeJS.ErrnoException;
  }
  assert.equal(await files.writeNew(join(crate, "src", "lib.rs"), "fn f() {}\n"), true);
  assert.deepEqual(await readdir(outside), [], "nothing was written where the link points");
  if (windows) {
    assert.match(String(swapped?.code), /^(EPERM|EACCES|EBUSY)$/, "Windows refuses to rename the folder its handle holds");
    assert.equal(await readFile(join(crate, "src", "lib.rs"), "utf8"), "fn f() {}\n");
  } else {
    assert.equal(swapped, undefined);
    assert.equal(await readFile(join(moved, "src", "lib.rs"), "utf8"), "fn f() {}\n", "the write went to the bound folder, now moved");
  }
});

test("after close, a write fails and writes nothing", native, async t => {
  const root = await folder(t);
  const files = await bind(t, root);
  files.close();
  await assert.rejects(files.writeNew(join(root, "lib.rs"), "text\n"), /That folder is closed, so nothing was written below it\./);
  assert.deepEqual(await readdir(root), []);
});

test("a write is refused for a part that isn't one name before any folder on its way is made", native, async t => {
  const root = await folder(t);
  // The native module itself: contained-writes.ts resolves each path first, and `resolve` removes a .. inside it.
  const addon = await loadNativeBinding();
  const found = await stat(root, { bigint: true });
  const bound = (await addon.containedOpen(root, `${found.dev}:${found.ino}`)).folder;
  try {
    await assert.rejects(addon.containedWriteNew(bound, ["made", "..", "lib.rs"], "text\n"), /"\.\." isn't one name in a folder/);
  } finally {
    addon.containedClose(bound);
  }
  assert.deepEqual(await readdir(root), []);
});

test("a write follows the one-name rule of the system it runs on: a folder name ending in a dot is refused on Windows only", native, async t => {
  const root = await folder(t);
  const path = join(root, "crate.", "src", "lib.rs");
  const write = (await bind(t, root)).writeNew(path, "text\n");
  if (windows) {
    await assert.rejects(write, /"crate\." isn't one name in a folder/);
    assert.deepEqual(await readdir(root), []);
  } else {
    assert.equal(await write, true);
    assert.equal(await readFile(path, "utf8"), "text\n");
  }
});

/** The race below: a child process that swaps `src` for a link to `outside` and back, as fast as it can, until killed. */
const swapper = `
const fs = require("node:fs");
const [src, real, outside, kind] = process.argv.slice(1);
for (;;) {
  try { fs.renameSync(src, real); } catch {}
  try { fs.symlinkSync(outside, src, kind); } catch {}
  try { fs.unlinkSync(src); } catch { try { fs.rmdirSync(src); } catch {} }
  try { fs.renameSync(real, src); } catch {}
}`;

test("a process swapping a folder for a link and back while files are written there never gets a file written where the link points", native, async t => {
  const root = await folder(t);
  const outside = join(root, "outside");
  await mkdir(outside);
  const crate = join(root, "crate");
  const src = join(crate, "src");
  await mkdir(src, { recursive: true });
  const real = join(crate, "src-real");
  const child = spawn(process.execPath, ["-e", swapper, src, real, outside, windows ? "junction" : "dir"], { stdio: "ignore" });
  const exited = new Promise(done => child.once("exit", done));
  t.after(async () => {
    child.kill();
    await exited;
  });
  const files = await bind(t, crate);
  let written = 0;
  for (let at = Date.now(), index = 0; Date.now() - at < 3_000; index++) {
    const made = await files.writeNew(join(src, `file-${index}.rs`), `${index}\n`).catch(() => false);
    if (made) written++;
  }
  child.kill();
  await exited;
  assert.deepEqual(await readdir(outside), [], "no write, and no empty file, ever landed where the link pointed");
  const kept = [...await readdir(src).catch(() => []), ...await readdir(real).catch(() => [])];
  assert.equal(kept.length, written, "every write that succeeded is in the real folder");
});

test("pdd-kit tool verus scaffold refuses, before it writes anything, when PDD Kit's native module doesn't load", async t => {
  const root = await folder(t);
  const crate = join(root, "shop");
  await mkdir(join(crate, "src"), { recursive: true });
  const manifest = "[package]\nname = \"shop\"\nversion = \"0.1.0\"\nedition = \"2021\"\n";
  await writeFile(join(crate, "Cargo.toml"), manifest);
  await writeFile(join(crate, "src", "lib.rs"), "pub fn f() {}\n");
  const home = join(root, "home");
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("../bin/pdd-kit.mjs", import.meta.url)), "tool", "verus", "scaffold", "--crate", crate], {
    encoding: "utf8",
    env: { ...process.env, HOME: home, USERPROFILE: home, PDD_KIT_TOOLS_HOME: join(home, "tools"), NAPI_RS_NATIVE_LIBRARY_PATH: join(root, "missing.node") },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /scaffold needs PDD Kit's native module, which writes a crate's files through folder handles, so nothing was written\.\n/);
  assert.match(result.stderr, /PDD Kit can't load its native module|PDD Kit has no prebuilt native module|isn't installed|This PDD Kit was built for/, "the message says how to get the module");
  assert.equal(await readFile(join(crate, "Cargo.toml"), "utf8"), manifest);
  assert.deepEqual((await readdir(join(crate, "src"))).sort(), ["lib.rs"]);
  assert.equal(await readFile(join(crate, "src", "lib.rs"), "utf8"), "pub fn f() {}\n");
});

test("a link on the way to the folder the writes start from that can't be followed, as into a folder that can't be read, stops the binding: only a link that leads nowhere reads as missing", { skip: needsNativeAddon || (windows ? "Windows has no mode bits that lock a folder this way" : false) || (process.getuid?.() === 0 ? "root reads any folder" : false) }, async t => {
  const root = await folder(t);
  await mkdir(join(root, "locked", "inside"), { recursive: true });
  await symlink(join(root, "locked", "inside"), join(root, "link"));
  await chmod(join(root, "locked"), 0o000);
  try {
    await assert.rejects(containedWrites(join(root, "link", "new.txt")), { code: "EACCES" });
  } finally {
    await chmod(join(root, "locked"), 0o700);
  }
});

test("a lookup the native module answers in another shape, as one built from older sources does, stops, naming what it gave and how to rebuild it, never the answer itself", native, async t => {
  const root = await folder(t);
  await writeFile(join(root, "notes.txt"), "private text\n");
  const natives = pathToFileURL(createRequire(import.meta.url).resolve("@githubnext/pdd-kit-natives")).href;
  const cases = [
    ["containedRead", "read", "() => \"private text\\n\"", "a string, where this PDD Kit takes a file's text and which file it is"],
    ["containedKind", "kind", "() => 1", "a number, where this PDD Kit takes one of missing, file, folder, other"],
    ["containedList", "list", "() => [{ name: \"notes.txt\" }]", "a list of another shape, where this PDD Kit takes a list of names, each with its kind"],
    // A module built before the open checked the folder it binds answers with the folder's number, at once or later.
    ["containedOpen", "read", "() => 1", "a number, where this PDD Kit takes a folder bound, checked to be the one found"],
    ["containedOpen", "read", "async () => 1", "a number, where this PDD Kit takes a folder bound, checked to be the one found"],
  ] as const;
  for (const [name, lookup, answer, said] of cases) {
    const older = join(root, `${name}.mjs`);
    await writeFile(older, [
      "import { registerHooks } from \"node:module\";",
      "registerHooks({ load(url, context, nextLoad) {",
      "  const loaded = nextLoad(url, context);",
      `  if (url !== ${JSON.stringify(natives)}) return loaded;`,
      `  return { ...loaded, source: String(loaded.source).replace(${JSON.stringify(`export { ${name} }`)}, ${JSON.stringify(`const older = ${answer};\nexport { older as ${name} }`)}) };`,
      "} });",
      "",
    ].join("\n"));
    const probe = `const { containedWrites } = await import(${JSON.stringify(new URL("../src/backends/contained-writes.ts", import.meta.url).href)});
let files;
try { files = await containedWrites(${JSON.stringify(join(root, "new"))}); await files.${lookup}(${JSON.stringify(lookup === "list" ? root : join(root, "notes.txt"))}); } catch (error) { console.log(error.constructor.name + "\\n" + error.message); } finally { files?.close(); }`;
    const run = spawnSync(process.execPath, ["--import", pathToFileURL(older).href, "--input-type=module", "-e", probe], { encoding: "utf8", timeout: 60_000 });
    assert.equal(run.status, 0, `${name}: ${run.stderr}`);
    assert.match(run.stdout, new RegExp(`^NativeModuleMismatch\\nPDD Kit's native module doesn't match this PDD Kit, as one built from older sources doesn't: its ${name} gave ${said}\\.\\nRebuild it: in the PDD Kit checkout, .+, run npm run build:native \\(it needs Rust, from https://rustup\\.rs, and a C compiler\\)\\.\\n$`), name);
    assert.doesNotMatch(run.stdout, /private text/, `${name}: the answer itself stays out of the message`);
  }
});
