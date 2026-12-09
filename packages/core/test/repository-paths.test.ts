import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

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
