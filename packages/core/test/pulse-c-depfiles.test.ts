import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { openedFiles } from "../src/backends/pulse-c/build.ts";

// The dependency files gcc and clang write themselves, read back to the files the compiler opened: a name with a space,
// one with a #, one with a $, and a folder with a space on the way, each as make escapes it, and on Windows a drive
// letter and \ between names.
for (const compiler of ["gcc", "clang"]) {
  const found = spawnSync(compiler, ["--version"], { stdio: "ignore" }).status === 0;
  test(`pulse-c: the files ${compiler}'s own -MD dependency file names are the files it opened, a space, # and $ in their names included`, { skip: found ? false : `${compiler} isn't on PATH` }, async t => {
    const dir = await mkdtemp(join(tmpdir(), "pdd-kit-depfile-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    await mkdir(join(dir, "my dir"));
    await writeFile(join(dir, "my dir", "odd#name.h"), "int odd;\n");
    await writeFile(join(dir, "cost$.h"), "int cost;\n");
    await writeFile(join(dir, "a b.c"), "#include \"my dir/odd#name.h\"\n#include \"cost$.h\"\nint main(void) { return odd + cost; }\n");
    // By absolute path, as the trust account names a file to its build: on Windows, one with \ between names.
    const ran = spawnSync(compiler, ["-MD", "-MF", join(dir, "a.d"), "-c", join(dir, "a b.c"), "-o", join(dir, "a.o")], { cwd: dir, encoding: "utf8" });
    assert.equal(ran.status, 0, ran.stderr);
    // Each name is a file that exists (gcc also names the stdc-predef.h it reads first), among them the three written here.
    const opened = openedFiles(await readFile(join(dir, "a.d"), "utf8"), dir).map(file => realpathSync(file));
    for (const file of ["a b.c", join("my dir", "odd#name.h"), "cost$.h"]) assert.ok(opened.includes(realpathSync(join(dir, file))), `${file} is among ${opened.join(", ")}`);
  });
}

// GCC escapes a tab in a name as it does a space; clang writes the tab as it is, which make, and so the account, reads as
// two names that don't exist, and refuses. A Windows file name can't hold a tab, and macOS's gcc is clang.
const gnu = /Free Software Foundation/.test(spawnSync("gcc", ["--version"], { encoding: "utf8" }).stdout ?? "");
test("pulse-c: the file with a tab in its name that GCC's own -MD dependency file names is the file it opened", { skip: process.platform === "win32" ? "a Windows file name can't hold a tab" : gnu ? false : "GCC isn't on PATH as gcc" }, async t => {
  const dir = await mkdtemp(join(tmpdir(), "pdd-kit-depfile-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, "tab\tname.h"), "int tabbed;\n");
  await writeFile(join(dir, "a.c"), "#include \"tab\tname.h\"\nint main(void) { return tabbed; }\n");
  const ran = spawnSync("gcc", ["-MD", "-MF", join(dir, "a.d"), "-c", join(dir, "a.c"), "-o", join(dir, "a.o")], { cwd: dir, encoding: "utf8" });
  assert.equal(ran.status, 0, ran.stderr);
  const opened = openedFiles(await readFile(join(dir, "a.d"), "utf8"), dir).map(file => realpathSync(file));
  assert.ok(opened.includes(realpathSync(join(dir, "tab\tname.h"))), `tab\\tname.h is among ${opened.join(", ")}`);
});
