import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chmod, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { posixSh } from "../src/backends/sh.ts";
import { runProcess } from "../src/workflows/lib/processes.ts";
import { shell } from "./support/shell.ts";

const posix = process.platform === "win32" ? "the shells here are POSIX shells" : false;

/**
 * A HOME whose .bashrc puts a decoy folder first on PATH, a BASH_ENV file that does the same, and a decoy git there that
 * leaves a mark when it runs. bash reads ~/.bashrc when it runs a command (-c) with a socket on stdin, as a Node child's
 * default stdio is, or with SSH_CLIENT set, unless it starts with --norc, and reads BASH_ENV in any non-interactive run;
 * the environment has neither SHLVL, which would hide the first, nor a .bashrc of the person running the tests.
 */
async function decoyHome(t: { after(fn: () => Promise<void>): void }) {
  const root = temporary("pdd-kit-bashrc-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const decoy = join(root, "decoy");
  const mark = join(root, "decoy-ran");
  await mkdir(decoy);
  await writeFile(join(decoy, "git"), '#!/bin/sh\n: > "$DECOY_MARK"\n');
  await chmod(join(decoy, "git"), 0o755);
  await writeFile(join(root, ".bashrc"), 'PATH="$DECOY_FOLDER:$PATH"\nexport PATH\n');
  await writeFile(join(root, "bash-env"), 'PATH="$DECOY_FOLDER:$PATH"\nexport PATH\n');
  const env = { HOME: root, PATH: "/usr/bin:/bin", SSH_CLIENT: "192.0.2.1 50000 22", BASH_ENV: join(root, "bash-env"), DECOY_FOLDER: decoy, DECOY_MARK: mark };
  return { env, mark, decoy };
}

const script = 'git --version > /dev/null 2>&1; printf "%s" "$PATH"';

test("the tests' bash reads no ~/.bashrc and no BASH_ENV: neither puts its decoy git first on PATH, under SSH or with a socket on stdin", { skip: posix || !existsSync("/bin/bash") && "no bash here" }, async t => {
  const { env, mark } = await decoyHome(t);
  const ran = await shell(script, { env, shell: "bash" });
  assert.equal(ran.code, 0, ran.stderr);
  assert.equal(ran.stdout, "/usr/bin:/bin");
  assert.equal(existsSync(mark), false, "the decoy git ran");
});

test("a backend's own sh command reads no ~/.bashrc and no BASH_ENV either", { skip: posix }, async t => {
  const { env, mark } = await decoyHome(t);
  const ran = await runProcess([posixSh, "-c", script], { cwd: tmpdir(), env, signal: AbortSignal.timeout(60_000) });
  assert.equal(ran.exit_code, 0, ran.stderr);
  assert.equal(ran.stdout, "/usr/bin:/bin");
  assert.equal(existsSync(mark), false, "the decoy git ran");
});
