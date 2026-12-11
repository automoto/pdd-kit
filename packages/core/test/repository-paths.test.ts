import assert from "node:assert/strict";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { fromRelative } from "../src/path-rules.ts";
import { pathFrom, repositoryPath, shownPath } from "../src/workflows/lib/repository-paths.ts";
import { temporary } from "./support/hermetic.ts";

test("a file's repository path is its real path from the repository's real top, with / between names, however either is spelled", async t => {
  const scratch = temporary("pdd-kit-repository-path-");
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const root = join(scratch, "repo");
  await mkdir(join(root, "src", "spec"), { recursive: true });
  await writeFile(join(root, "src", "spec", "Increment.lean"), "");
  await writeFile(join(scratch, "outside.c"), "");
  // The repository reached through a link, as a temporary folder on macOS is.
  const linked = join(scratch, "linked");
  await symlink(root, linked, process.platform === "win32" ? "junction" : "dir");

  assert.equal(repositoryPath(root, join(root, "src", "spec", "Increment.lean")), "src/spec/Increment.lean");
  assert.equal(repositoryPath(linked, join(root, "src", "spec", "Increment.lean")), "src/spec/Increment.lean", "the top through a link");
  assert.equal(repositoryPath(root, join(linked, "src", "spec", "Increment.lean")), "src/spec/Increment.lean", "the file through a link");
  assert.equal(repositoryPath(root, root), ".");
  assert.equal(repositoryPath(root, join(scratch, "outside.c")), undefined, "outside the repository");
  assert.equal(repositoryPath(root, join(root, "src", "gone.c")), undefined, "a file that isn't there has no real path");
  assert.equal(repositoryPath(join(scratch, "no-repo"), join(root, "src")), undefined, "nor a top that isn't there");

  assert.equal(shownPath(root, join(linked, "src", "spec", "Increment.lean")), "src/spec/Increment.lean");
  assert.equal(shownPath(root, join(root, "src", "gone.c")), "src/gone.c", "a file that isn't there, by its path from the top as written");
  assert.equal(shownPath(root, join(scratch, "outside.c")), join(scratch, "outside.c"), "a path outside is shown as given");
});

test("a path from the project as written follows no link: a file reached through one is named by the link, never by where it leads", async t => {
  const scratch = temporary("pdd-kit-path-from-");
  t.after(() => rm(scratch, { recursive: true, force: true }));
  await mkdir(join(scratch, "real"));
  await writeFile(join(scratch, "real", "two.js"), "");
  await symlink(join(scratch, "real", "two.js"), join(scratch, "linked.js"), "file").catch(() => undefined);
  assert.equal(pathFrom(scratch, join(scratch, "linked.js")), "linked.js");
  assert.equal(pathFrom(scratch, join(scratch, "real", "two.js")), "real/two.js");
  assert.equal(pathFrom(scratch, scratch), ".");
  assert.equal(pathFrom(join(scratch, "real"), join(scratch, "linked.js")), join(scratch, "linked.js"), "outside, as given");
});

test("a path from a folder is shown with / between names, and is outside only when absolute or its first name up to the system's separator is ..", () => {
  assert.equal(fromRelative("", false, "/"), ".", "the folder itself");
  assert.equal(fromRelative("src/spec/Increment.lean", false, "/"), "src/spec/Increment.lean");
  assert.equal(fromRelative("src\\spec\\Increment.lean", false, "\\"), "src/spec/Increment.lean", "Windows' separator becomes /");
  assert.equal(fromRelative("..cache/a.c", false, "/"), "..cache/a.c", "a name that starts with two dots is inside");
  assert.equal(fromRelative("..", false, "/"), undefined);
  assert.equal(fromRelative("../a.c", false, "/"), undefined);
  assert.equal(fromRelative("..\\a.c", false, "\\"), undefined);
  assert.equal(fromRelative("..\\a.c", false, "/"), "..\\a.c", "on POSIX a backslash is part of a name");
  assert.equal(fromRelative("D:\\other\\a.c", true, "\\"), undefined, "another drive");
});

test("a file in a folder whose name starts with two dots is in the repository, by one path however it is reached", async t => {
  const scratch = temporary("pdd-kit-repository-path-dots-");
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const root = join(scratch, "repo");
  await mkdir(join(root, "..cache"), { recursive: true });
  await writeFile(join(root, "..cache", "a.c"), "");
  const linked = join(scratch, "linked");
  await symlink(root, linked, process.platform === "win32" ? "junction" : "dir");
  assert.equal(repositoryPath(root, join(root, "..cache", "a.c")), "..cache/a.c");
  assert.equal(repositoryPath(linked, join(linked, "..cache", "a.c")), "..cache/a.c");
  assert.equal(pathFrom(root, join(root, "..cache", "a.c")), "..cache/a.c");
  assert.equal(pathFrom(root, join(scratch, "elsewhere.c")), join(scratch, "elsewhere.c"), "outside, the path as given");
});

test("on POSIX, a file whose name starts with two dots and a backslash is in the repository, by one path however it is reached", { skip: process.platform === "win32" ? "a backslash separates names on Windows" : false }, async t => {
  const scratch = temporary("pdd-kit-repository-path-backslash-");
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const root = join(scratch, "repo");
  await mkdir(root, { recursive: true });
  await writeFile(join(root, "..\\a.c"), "");
  const linked = join(scratch, "linked");
  await symlink(root, linked, "dir");
  assert.equal(repositoryPath(root, join(root, "..\\a.c")), "..\\a.c");
  assert.equal(repositoryPath(linked, join(linked, "..\\a.c")), "..\\a.c");
  assert.equal(shownPath(root, join(root, "..\\a.c")), "..\\a.c");
});

test("an account prints a path with a control character in it quoted, with each control escaped, so a name can't drive the terminal and no two paths print alike", async t => {
  const scratch = temporary("pdd-kit-shown-path-controls-");
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const root = join(scratch, "repo");
  await mkdir(root, { recursive: true });
  // Not on disk, so these are shown as written from the repository.
  assert.equal(shownPath(root, join(root, "a\u001b[2Jb.c")), '"a\\u001b[2Jb.c"');
  assert.equal(shownPath(root, join(root, "bell\u0007\nnext.c")), '"bell\\u0007\\nnext.c"');
  assert.equal(shownPath(root, join(root, "del\u007f csi\u009b.c")), '"del\\u007f csi\\u009b.c"');
  // A name that starts with a double quote is quoted too, so it can't print as another name's quoted form.
  assert.equal(shownPath(root, join(root, '"quoted".c')), '"\\"quoted\\".c"');
  assert.equal(shownPath(root, join(root, "src", "plain name é.c")), "src/plain name é.c", "a name with no control character prints as it is");
  if (process.platform !== "win32") {
    // On POSIX a backslash is part of a name, so a name can spell another's quoted form, and still prints apart from it.
    assert.equal(shownPath(root, join(root, '"a\\u001b[2Jb.c"')), '"\\"a\\\\u001b[2Jb.c\\""');
    // A real file, named by its repository path.
    await writeFile(join(root, "real\u001b]0;title\u0007.c"), "");
    assert.equal(shownPath(root, join(root, "real\u001b]0;title\u0007.c")), '"real\\u001b]0;title\\u0007.c"');
  }
});
