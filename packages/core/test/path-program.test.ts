import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { absolutePathFolders, absolutePathLines, programOnPath } from "../src/backends/path-program.ts";

const posixOnly = process.platform === "win32" ? "the planted programs are sh scripts" : false;
const planted = "#!/bin/sh\ntouch \"$(dirname \"$0\")/planted-ran\"\nexit 1\n";

test("a program comes only from PATH's absolute folders: never a relative or empty entry, a file that can't run, or a folder of its name", { skip: posixOnly }, async () => {
  const root = await mkdtemp(join(tmpdir(), "pdd-kit-path-program-"));
  try {
    for (const folder of ["rel", "plain", "folder/tool", "runs", "later"]) await mkdir(join(root, folder), { recursive: true });
    for (const path of ["tool", "rel/tool", "runs/tool", "later/tool"]) {
      await writeFile(join(root, path), planted);
      await chmod(join(root, path), 0o755);
    }
    await writeFile(join(root, "plain", "tool"), planted);
    const PATH = ["", ".", "rel", join(root, "plain"), join(root, "folder"), join(root, "runs"), join(root, "later")].join(":");
    const before = process.cwd();
    process.chdir(root);
    try {
      assert.equal(programOnPath("tool", { PATH }, "linux"), join(root, "runs", "tool"));
      assert.equal(programOnPath("tool", { PATH: ".:rel:" }, "linux"), undefined);
      assert.equal(programOnPath("tool", {}, "linux"), undefined);
    } finally { process.chdir(before); }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("on Windows, a PATH folder counts only when it names its drive or share, whatever case PATH's name has and with ; inside quotes", () => {
  const Path = "C:\\Git\\cmd;\"D:\\with;semicolon\";\\drive-relative;relative;.;C:relative;\\\\server\\share\\bin;;";
  assert.deepEqual(absolutePathFolders({ Path }, "win32"), ["C:\\Git\\cmd", "D:\\with;semicolon", "\\\\server\\share\\bin"]);
  assert.deepEqual(absolutePathFolders({ PATH: Path }, "win32"), ["C:\\Git\\cmd", "D:\\with;semicolon", "\\\\server\\share\\bin"]);
  assert.deepEqual(absolutePathFolders({ PATH: "/usr/bin::.:rel:/opt/a b/bin" }, "linux"), ["/usr/bin", "/opt/a b/bin"]);
});

test("the shell lines keep only PATH's absolute folders, in order, and stop before anything runs when none is left", { skip: posixOnly }, async () => {
  const root = await mkdtemp(join(tmpdir(), "pdd-kit-path-lines-"));
  try {
    const spaced = join(root, "a b");
    await mkdir(spaced);
    await writeFile(join(spaced, "named"), "#!/bin/sh\necho from-the-spaced-folder\n");
    await chmod(join(spaced, "named"), 0o755);
    await writeFile(join(root, "git"), planted);
    await chmod(join(root, "git"), 0o755);
    const run = (PATH: string, then: string) => spawnSync("/bin/sh", ["-c", ["set -eu", ...absolutePathLines, then].join("\n")], { cwd: root, env: { PATH }, encoding: "utf8" });

    for (const PATH of ["", ".", ".:..", "::rel"]) {
      const stopped = run(PATH, "git --version");
      assert.equal(stopped.status, 1, `PATH ${JSON.stringify(PATH)}`);
      assert.match(stopped.stderr, /PATH names no absolute folder/);
      assert.equal(existsSync(join(root, "planted-ran")), false, `PATH ${JSON.stringify(PATH)} ran the planted git`);
    }

    const kept = run(`:.:${spaced}:rel:/usr/bin:/bin:`, 'printf "%s\\n" "$PATH"; named');
    assert.equal(kept.status, 0, kept.stderr);
    assert.equal(kept.stdout, `${spaced}:/usr/bin:/bin\nfrom-the-spaced-folder\n`);

    const git = run(".:/usr/bin:/bin", "git --version");
    assert.equal(existsSync(join(root, "planted-ran")), false, "the planted git in the folder the lines run in never runs");
    assert.equal(git.status, 0, git.stderr);
    assert.match(git.stdout, /^git version /, "the git of an absolute folder runs instead");
  } finally { await rm(root, { recursive: true, force: true }); }
});
