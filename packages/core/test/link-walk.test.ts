import assert from "node:assert/strict";
import { chmodSync } from "node:fs";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { linkBelow } from "../src/backends/link-walk.ts";
import { temporary } from "./support/hermetic.ts";

const noLinks = process.platform === "win32" && "a link to a folder needs the right to make one";

test("the walk below a folder finds no link on a way of plain folders, whether or not the path is there yet", async t => {
  const root = temporary("pdd-kit-link-walk-");
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "a", "b"), { recursive: true });
  await writeFile(join(root, "a", "b", "file"), "");
  assert.equal(linkBelow(root, join(root, "a", "b", "file")), undefined);
  assert.equal(linkBelow(root, join(root, "a", "missing", "deeper")), undefined, "nothing is below a part that isn't there");
  assert.equal(linkBelow(root, root), undefined, "the folder itself is no step below it");
});

test("the walk below a folder names the first link on the way, the path itself included", { skip: noLinks }, async t => {
  const root = temporary("pdd-kit-link-walk-");
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "elsewhere", "b"), { recursive: true });
  await mkdir(join(root, "a"), { recursive: true });
  await symlink(join(root, "elsewhere"), join(root, "a", "linked"), "dir");
  await symlink(join(root, "elsewhere", "b"), join(root, "a", "last"), "dir");
  assert.equal(linkBelow(root, join(root, "a", "linked", "b", "file")), join(root, "a", "linked"));
  assert.equal(linkBelow(root, join(root, "a", "last")), join(root, "a", "last"));
});

test("the walk below a folder stops its caller when the path isn't below it, or a part on the way can't be looked at", { skip: noLinks }, async t => {
  const root = temporary("pdd-kit-link-walk-");
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "inside"), { recursive: true });
  await writeFile(join(root, "inside", "file"), "");
  assert.throws(() => linkBelow(join(root, "inside"), join(root, "outside")), /isn't below/);
  // A name that holds a control character is printed quoted, each control escaped, as an account prints a path.
  assert.throws(() => linkBelow(join(root, "inside"), join(root, "out\u001b[2Jside")), (error: Error) => error.message.includes('out\\u001b[2Jside"') && !error.message.includes("\u001b"));
  assert.throws(() => linkBelow(root, join(root, "inside", "file", "below")), { code: "ENOTDIR" }, "a file on the way rules nothing out");
  if (process.getuid?.() !== 0) {
    chmodSync(join(root, "inside"), 0o000);
    try {
      assert.throws(() => linkBelow(root, join(root, "inside", "file")), { code: "EACCES" }, "a folder that can't be read rules nothing out");
    } finally {
      chmodSync(join(root, "inside"), 0o700);
    }
  }
});
