import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import fsPromises, { readdir } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { test } from "node:test";

import { writeNewFile } from "../src/backends/new-file.ts";

/** Runs `body` with node:fs/promises' `link` failing with `code` (none when undefined), as every module that imports it sees it, then puts it back. */
async function linkFailing<T>(code: string | undefined, body: () => Promise<T>): Promise<T> {
  const target = fsPromises as unknown as Record<string, unknown>;
  const real = target.link;
  target.link = async () => { throw Object.assign(new Error(`${code ?? "no code"}: link`), code === undefined ? {} : { code }); };
  syncBuiltinESMExports();
  try {
    return await body();
  } finally {
    target.link = real;
    syncBuiltinESMExports();
  }
}

/** How writeNewFile fails when the link fails with `code`, and what it leaves in a folder it had to itself. */
async function failure(code: string | undefined): Promise<{ message: string; rethrown: boolean; left: string[] }> {
  const folder = temporary("pdd-kit-new-file-rules-");
  const error = await linkFailing(code, () => writeNewFile(join(folder, "copy.ts"), "copy\n").then(() => undefined, (failed: Error) => failed));
  assert.ok(error instanceof Error, `the call fails for ${code}`);
  return { message: error.message, rethrown: error.message === `${code ?? "no code"}: link`, left: await readdir(folder) };
}

test("each code a volume without hard links gives fails the call naming that volume's need, and writes nothing in place", async () => {
  for (const code of ["EPERM", "ENOTSUP", "EOPNOTSUPP", "ENOSYS", "EXDEV", "EISDIR"]) {
    const { message, left } = await failure(code);
    assert.equal(message, `its volume must support hard links, which pdd-kit makes the file with (${code})`);
    assert.deepEqual(left, [], `${code}: no file in place, and the folder written in first is gone`);
  }
});

test("a taken name fails the call saying so", async () => {
  const { message, left } = await failure("EEXIST");
  assert.equal(message, "something already has its name");
  assert.deepEqual(left, []);
});

test("a permission error, a full or read-only volume, an unknown code, a code in another case and no code are rethrown as they were, and write nothing in place", async () => {
  for (const code of ["EACCES", "ENOSPC", "EROFS", "EIO", "EWHATEVER", "eperm", "", undefined]) {
    const { rethrown, left } = await failure(code);
    assert.ok(rethrown, `${code} is rethrown`);
    assert.deepEqual(left, [], `${code}: no file in place`);
  }
});
