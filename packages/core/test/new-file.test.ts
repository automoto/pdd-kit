import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import fsPromises, { readdir, readFile, symlink } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { test } from "node:test";

import { writeNewFile } from "../src/backends/new-file.ts";
import { needsLinks } from "./support/links.ts";

/** Runs `body` with node:fs/promises' `name` replaced by `stand`, as every module that imports it sees it, then puts it back. */
async function replaced<T>(name: "mkdir" | "rm", stand: (real: (...args: never[]) => Promise<unknown>) => (...args: never[]) => Promise<unknown>, body: () => Promise<T>): Promise<T> {
  const target = fsPromises as unknown as Record<string, (...args: never[]) => Promise<unknown>>;
  const real = target[name]!;
  target[name] = stand(real.bind(fsPromises));
  syncBuiltinESMExports();
  try {
    return await body();
  } finally {
    target[name] = real;
    syncBuiltinESMExports();
  }
}

test("writeNewFile never writes through a dangling link that holds its name, as Windows' exclusive open would, and leaves only the files it was asked for", { skip: needsLinks }, async () => {
  const folder = temporary("pdd-kit-new-file-");
  const outside = join(temporary("pdd-kit-new-file-outside-"), "planted.ts");
  await symlink(outside, join(folder, "copy.ts"), "file");
  await assert.rejects(writeNewFile(join(folder, "copy.ts"), "copy\n"), { message: "something already has its name" });
  assert.equal(existsSync(outside), false, "nothing is made where the link leads");
  await writeNewFile(join(folder, "new.ts"), "new\n");
  assert.equal(await readFile(join(folder, "new.ts"), "utf8"), "new\n");
  assert.deepEqual((await readdir(folder)).sort(), ["copy.ts", "new.ts"], "the folder it writes in first is gone, and the link stays");
});

test("writeNewFile's own folder holds the file under a name no one can know before, so a link planted there under a fixed name is never followed", { skip: needsLinks }, async () => {
  const folder = temporary("pdd-kit-new-file-");
  const outside = join(temporary("pdd-kit-new-file-outside-"), "planted.ts");
  // Another account wins the race into the new folder and plants dangling links under the names a fixed name would take.
  await replaced("mkdir", real => async (...args) => {
    const made = await real(...args);
    for (const name of ["file", "0", "copy.ts"]) await symlink(outside, join(String(args[0]), name), "file");
    return made;
  }, () => writeNewFile(join(folder, "copy.ts"), "copy\n"));
  assert.equal(existsSync(outside), false, "nothing is made where the planted links lead");
  assert.equal(await readFile(join(folder, "copy.ts"), "utf8"), "copy\n");
});

test("writeNewFile resolves once the file has its name, though removing its own folder then fails, so the caller still owns and removes the file", async () => {
  const folder = temporary("pdd-kit-new-file-");
  await replaced("rm", () => async () => { throw Object.assign(new Error("EIO: i/o error, rm"), { code: "EIO" }); }, () => writeNewFile(join(folder, "copy.ts"), "copy\n"));
  assert.equal(await readFile(join(folder, "copy.ts"), "utf8"), "copy\n");
});
