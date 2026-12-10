import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chmod, realpath, rm, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { test, type TestContext } from "node:test";

import { repositoryRoot } from "../src/plans/plan-tests.ts";
import { temporary } from "./support/hermetic.ts";

const posixOnly = { skip: process.platform === "win32" && "plants POSIX shell scripts" };

/** A project folder holding a program for each of `names`, each of which leaves a file named `ran-<name>` when it runs. */
async function plantedFolder(t: TestContext, names: readonly string[]) {
  const folder = await realpath(temporary("pdd-kit-planted-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  for (const name of names) {
    const program = join(folder, name);
    await writeFile(program, `#!/bin/sh\n: > "$(dirname "$0")/ran-${name}"\necho planted\n`);
    await chmod(program, 0o755);
  }
  return { folder, ran: (name: string) => existsSync(join(folder, `ran-${name}`)) };
}

/** Puts `entry` first on this process's PATH for the test: what a command started by name with no env of its own searches. */
function firstOnPath(t: TestContext, entry: string) {
  const before = process.env.PATH;
  process.env.PATH = `${entry}:${before ?? ""}`;
  t.after(() => { process.env.PATH = before; });
}

test("a plan's repository is read with the git PATH's absolute folders hold, never one a relative PATH entry finds", posixOnly, async t => {
  const { folder, ran } = await plantedFolder(t, ["git"]);
  firstOnPath(t, relative(process.cwd(), folder));
  assert.notEqual(await repositoryRoot(folder), "planted");
  assert.equal(ran("git"), false, "the planted git ran");
});
