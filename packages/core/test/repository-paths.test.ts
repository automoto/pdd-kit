import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { fromRelative } from "../src/path-rules.ts";
import { pathFrom, repositoryPath, shownPath } from "../src/workflows/lib/repository-paths.ts";

test("a file's repository path is its real path from the repository's real top, with / between names, however either is spelled", async t => {
  const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-repository-path-"));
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
  const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-path-from-"));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  await mkdir(join(scratch, "real"));
  await writeFile(join(scratch, "real", "two.js"), "");
  await symlink(join(scratch, "real", "two.js"), join(scratch, "linked.js"), "file").catch(() => undefined);
  assert.equal(pathFrom(scratch, join(scratch, "linked.js")), "linked.js");
  assert.equal(pathFrom(scratch, join(scratch, "real", "two.js")), "real/two.js");
  assert.equal(pathFrom(scratch, scratch), ".");
  assert.equal(pathFrom(join(scratch, "real"), join(scratch, "linked.js")), join(scratch, "linked.js"), "outside, as given");
});

test("a path from a folder is shown with / between names, and the folder rule alone decides what is outside", () => {
  assert.equal(fromRelative("", false, "/"), ".", "the folder itself");
  assert.equal(fromRelative("src/spec/Increment.lean", false, "/"), "src/spec/Increment.lean");
  assert.equal(fromRelative("src\\spec\\Increment.lean", false, "\\"), "src/spec/Increment.lean", "Windows' separator becomes /");
  assert.equal(fromRelative("..cache/a.c", false, "/"), "..cache/a.c", "a name that starts with two dots is inside");
  assert.equal(fromRelative("..", false, "/"), undefined);
  assert.equal(fromRelative("../a.c", false, "/"), undefined);
  assert.equal(fromRelative("..\\a.c", false, "\\"), undefined);
  assert.equal(fromRelative("..\\a.c", false, "/"), undefined, "a first name `..` ended by a backslash is outside on every system, as the folder rule reads it");
  assert.equal(fromRelative("D:\\other\\a.c", true, "\\"), undefined, "another drive");
});

test("a file in a folder whose name starts with two dots is in the repository, by one path however it is reached", async t => {
  const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-repository-path-dots-"));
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
