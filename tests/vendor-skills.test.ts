import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { temporary } from "../packages/core/test/support/hermetic.ts";

const run = promisify(execFile);
const repository = fileURLToPath(new URL("..", import.meta.url));
const scratch = temporary("pdd-kit-vendor-");
after(() => rm(scratch, { recursive: true, force: true }));

/** A copy of the script and two skills, laid out as in the repository, so a test never writes into this checkout. */
async function layout() {
  const root = await mkdtemp(join(scratch, "repo-"));
  await mkdir(join(root, "scripts"));
  await cp(join(repository, "scripts", "vendor-skills.mjs"), join(root, "scripts", "vendor-skills.mjs"));
  for (const name of ["pdd-plan", "verus"]) {
    await mkdir(join(root, "apps", "skills", "core", name, "references"), { recursive: true });
    await writeFile(join(root, "apps", "skills", "core", name, "SKILL.md"), `---\nname: ${name}\ndescription: test\n---\nbody\n`);
    await writeFile(join(root, "apps", "skills", "core", name, "references", "notes.md"), "notes\n");
  }
  await mkdir(join(root, "apps", "pi-extension"));
  await writeFile(join(root, "apps", "pi-extension", "package.json"), "{}\n");
  return root;
}

test("packing an agent package copies every core skill into its skills folder", async () => {
  const root = await layout();
  const app = join(root, "apps", "pi-extension");
  await mkdir(join(app, "skills", "stale"), { recursive: true });

  await run(process.execPath, [join(root, "scripts", "vendor-skills.mjs")], { cwd: app });

  assert.deepEqual((await readdir(join(app, "skills"))).sort(), ["pdd-plan", "verus"]);
  assert.deepEqual(await readdir(join(app, "skills", "verus", "references")), ["notes.md"]);
});

test("run anywhere but an agent package, it deletes nothing", async () => {
  const root = await layout();
  for (const cwd of [root, join(root, "apps"), join(root, "apps", "skills"), scratch]) {
    await assert.rejects(run(process.execPath, [join(root, "scripts", "vendor-skills.mjs"), "."], { cwd }), (error: { code?: number }) => error.code === 2);
  }
  assert.deepEqual((await readdir(join(root, "apps", "skills", "core"))).sort(), ["pdd-plan", "verus"]);
  assert.deepEqual((await readdir(root)).sort(), ["apps", "scripts"]);
});
