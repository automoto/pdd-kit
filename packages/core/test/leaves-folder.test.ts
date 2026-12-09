import "./support/setup.ts";
import assert from "node:assert/strict";
import { posix, relative, win32 } from "node:path";
import { test } from "node:test";

import { leavesFolder } from "../src/leaves-folder.ts";

test("a relative path leaves its folder only when its first segment is `..`, so a name such as `..cache` stays inside", () => {
  for (const path of ["", "src/a.ts", ".github", "...", "..cache", "..cache/x", "..cache\\x"]) assert.equal(leavesFolder(path), false, path);
  for (const path of ["..", "../x", "..\\x", "../../x", "..\\..\\x"]) assert.equal(leavesFolder(path), true, path);
  assert.equal(leavesFolder(process.platform === "win32" ? "D:\\x" : "/x"), true, "an absolute path, which relative gives for another drive");
  assert.equal(leavesFolder(relative(process.cwd(), process.cwd())), false, "the folder itself");
});

test("it reads what path.relative writes on each platform the same way", () => {
  assert.equal(leavesFolder(posix.relative("/r", "/r/..cache/x")), false);
  assert.equal(leavesFolder(posix.relative("/a/b/r", "/a/x")), true);
  assert.equal(leavesFolder(win32.relative("C:\\r", "C:\\r\\..cache\\x")), false);
  assert.equal(leavesFolder(win32.relative("C:\\a\\b\\r", "C:\\a\\x")), true);
});
