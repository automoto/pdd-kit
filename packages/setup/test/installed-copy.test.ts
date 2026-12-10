import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs, { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { after, test } from "node:test";

import { temporary } from "../../core/test/support/hermetic.ts";
import { copyPlan, recordCopy, recordFile, removeCopy } from "../src/installed-copy.ts";

const scratch = temporary("pdd-kit-installed-copy-");
after(() => rmSync(scratch, { recursive: true, force: true }));

let copies = 0;
/** An empty folder for one test's copy of PDD Kit. */
function copyFolder(): string {
  const copy = join(scratch, `copy-${copies++}`);
  mkdirSync(copy);
  return copy;
}

const sha256 = (text: string) => `sha256:${createHash("sha256").update(text).digest("hex")}`;

test("a hand-edited record that lists the .git folder, a pipe and an unread file plans to keep them", { skip: process.platform === "win32" ? "mkfifo makes a pipe on macOS and Linux" : false }, () => {
  const copy = copyFolder();
  mkdirSync(join(copy, ".git"));
  writeFileSync(join(copy, ".git", "HEAD"), "ref: refs/heads/main\n");
  assert.equal(spawnSync("mkfifo", [join(copy, "x")]).status, 0);
  writeFileSync(join(copy, "y"), "y\n");
  writeFileSync(join(copy, "z.txt"), "z\n");
  writeFileSync(recordFile(copy), `${JSON.stringify({ id: "1", files: { ".git": "git", x: "other", y: "file", "z.txt": sha256("z\n") } })}\n`);
  const plan = copyPlan(copy);
  assert.deepEqual(plan?.remove, ["z.txt"]);
  assert.deepEqual(plan?.keep.sort(), [".git", "x", "y"]);
});

test("two file names that read back as the same text are one entry, as they were before", { skip: process.platform === "linux" ? false : "only Linux keeps a file name that isn't UTF-8" }, () => {
  const copy = copyFolder();
  writeFileSync(join(copy, "\uFFFD"), "valid\n");
  writeFileSync(Buffer.concat([Buffer.from(`${copy}/`), Buffer.from([0xff])]), "raw\n");
  recordCopy(copy);
  const { files } = JSON.parse(readFileSync(recordFile(copy), "utf8")) as { files: Record<string, string> };
  assert.deepEqual(files, { "\uFFFD": sha256("valid\n") });
  assert.deepEqual(copyPlan(copy), { remove: ["\uFFFD"], keep: [], bytes: 6 });
});

/**
 * Runs `run` with the record of `copy` replaced by `second`, or removed when it is undefined, just before removeCopy reads
 * it the second time: after it planned the removal and before it removes anything.
 */
function withSecondRead<T>(copy: string, second: string | undefined, run: () => T): T {
  const original = fs.readFileSync;
  let reads = 0;
  fs.readFileSync = ((path: fs.PathOrFileDescriptor, ...rest: [never]) => {
    if (path === recordFile(copy) && ++reads === 2) {
      if (second === undefined) rmSync(path);
      else writeFileSync(path, second);
    }
    return original(path, ...rest);
  }) as typeof fs.readFileSync;
  syncBuiltinESMExports();
  try {
    return run();
  } finally {
    fs.readFileSync = original;
    syncBuiltinESMExports();
  }
}

/** A copy holding a.txt and b.txt, recorded by the installer. */
function recordedCopy(): string {
  const copy = copyFolder();
  writeFileSync(join(copy, "a.txt"), "a\n");
  writeFileSync(join(copy, "b.txt"), "b\n");
  recordCopy(copy);
  return copy;
}

test("removing a copy whose record goes after the plan removes nothing, as before", () => {
  const copy = recordedCopy();
  assert.deepEqual(withSecondRead(copy, undefined, () => removeCopy(copy)), { kept: [], recorded: false });
  assert.ok(existsSync(join(copy, "a.txt")) && existsSync(join(copy, "b.txt")));
});

test("removing a copy whose record changes a file's SHA-256 after the plan keeps that file, as before", () => {
  const copy = recordedCopy();
  const second = JSON.stringify({ id: "2", files: { "a.txt": sha256("other\n"), "b.txt": sha256("b\n") } });
  assert.deepEqual(withSecondRead(copy, second, () => removeCopy(copy)), { kept: ["a.txt"], recorded: true });
  assert.ok(existsSync(join(copy, "a.txt")) && !existsSync(join(copy, "b.txt")));
});

test("removing a copy whose record no longer lists a file after the plan keeps that file", () => {
  const copy = recordedCopy();
  const second = JSON.stringify({ id: "2", files: { "b.txt": sha256("b\n") } });
  assert.deepEqual(withSecondRead(copy, second, () => removeCopy(copy)), { kept: ["a.txt"], recorded: true });
  assert.ok(existsSync(join(copy, "a.txt")) && !existsSync(join(copy, "b.txt")));
});
