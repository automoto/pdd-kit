import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { readGitRoot } from "../src/readers/git-root.ts";

test("git rev-parse reports one root, with whitespace in its name distinct from the final line ending", () => {
  assert.equal(readGitRoot("/work/name \u00a0\n"), "/work/name \u00a0");
  if (process.platform === "win32") assert.equal(readGitRoot("C:/work/project\r\n"), "C:/work/project");
  else {
    assert.equal(readGitRoot("/work/first\nsecond\n\n"), "/work/first\nsecond\n");
    assert.equal(readGitRoot("/work/project\r\n"), "/work/project\r");
  }
  assert.equal(readGitRoot("\n"), undefined);
});
