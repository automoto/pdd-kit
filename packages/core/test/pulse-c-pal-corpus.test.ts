import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile, readlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { palTrust } from "../src/backends/pulse-c/trust.ts";
import { temporary } from "./support/hermetic.ts";

const realPal = process.env.PDD_KIT_REAL_PAL === "1" ? false : "set PDD_KIT_REAL_PAL=1, with PDD_KIT_PAL_HOME naming a PAL checkout built at the pinned commit, to read PAL's own tests with it";

// The obligations come from clang's AST by PAL's own rules, which a PAL or LLVM pin can change: over PAL's own tests at
// the pin, each function a test's C defines must have the module PAL wrote for it, unless the test itself admits or
// assumes, which the account refuses for that.
test("real PAL: over PAL's own tests that it translates cleanly, the account finds a proved module for each function a test's C defines, and a function short of one only where the test admits or assumes", { skip: realPal, timeout: 3_600_000 }, async t => {
  const home = process.env.PDD_KIT_PAL_HOME!;
  const pal = join(home, "target", "debug", "pal");
  const corpus = join(home, "test");
  const root = temporary("pdd-kit-real-pal-corpus-");
  const saved = { CC: process.env.CC, CFLAGS: process.env.CFLAGS };
  t.after(() => {
    for (const [name, value] of Object.entries(saved)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  });
  // The build is clang, whose --target some tests' compile_flags.txt give, with the -D and -I PAL's test gives both.
  process.env.CC = "clang";
  let read = 0;
  const failures: string[] = [];
  for (const name of (await readdir(corpus)).sort()) {
    // A test PAL translates and verifies, with no option the gate can't read as PAL's.
    if (await readlink(join(corpus, name, "Makefile")).catch(() => "") !== "../_templates/Makefile" || existsSync(join(corpus, name, "pal_opts"))) continue;
    const dir = join(root, name);
    execFileSync("cp", ["-RL", join(corpus, name), dir]);
    const files = (await readdir(dir)).filter(file => file.endsWith(".c")).sort().map(file => join(dir, file));
    const extra = (await readFile(join(dir, "extra_opts"), "utf8").catch(() => "")).trim().split(/\s+/).filter(Boolean).map(option => option.replace(/^-I(?!\/)/, `-I${dir}/`));
    const options = ["-I", join(home, "test"), ...existsSync(join(dir, "include")) ? ["-I", join(dir, "include")] : [], ...extra];
    const out = join(dir, "out");
    const translated = spawnSync(pal, [...options, "--outdir", out, ...files], { cwd: dir, encoding: "utf8" });
    if (translated.status !== 0 || (await readFile(join(out, "diagnostics.json"), "utf8").catch(() => "")).trim() !== "{}") continue;
    const ir = spawnSync(pal, [...options, "--outdir", join(dir, "ir"), ...files, "--print-ir"], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 26 });
    await writeFile(join(out, "pal.ir"), ir.stdout);
    await writeFile(join(out, "pal.argv"), [pal, ...options, ""].join("\n"));
    // F* isn't run: each module's messages are what F* prints verifying it, so the account reads every module as verified
    // and the comparison is of the obligations with the modules PAL wrote.
    for (const file of await readdir(out)) {
      const module = file.replace(/\.fsti?$/, "");
      if (/\.fsti?$/.test(file)) await writeFile(join(out, `${file}.messages`), `Verified ${file.endsWith(".fsti") ? "i'face (or impl+i'face)" : "module"}: ${module}\nAll verification conditions discharged successfully\n`);
    }
    process.env.CFLAGS = extra.join(" ");
    const account = (await palTrust({ runs: [{ files, specs: [], out }], root: dir })).text.split("\n");
    read++;
    const coverage = account.filter(line => /^(?:UNPROVED|UNREAD|AST|SKIPPED|UNKNOWN) |^STRAY .* pal-function /.test(line));
    if (coverage.length && !account.some(line => /^(?:ESCAPE|ASSUMPTION) /.test(line))) failures.push(`${name}:\n${coverage.join("\n")}`);
  }
  assert.ok(read > 300, `only ${read} of PAL's tests translated cleanly`);
  assert.deepEqual(failures, []);
});
