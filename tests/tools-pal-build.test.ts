import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { llvmInstall } from "../packages/core/src/backends/pulse-c/index.ts";

// The tool set's PAL build installs LLVM on Linux as root. It must do that only through the pulse-c backend's own
// install, which trusts apt.llvm.org's key by its pinned SHA-256 and for that archive alone, never through a script
// that adds a key nothing pinned to apt's global trust.
const repo = fileURLToPath(new URL("..", import.meta.url));

test("PAL's tool set build installs LLVM with the backend's llvmInstall, and nothing that trusts an unpinned key", () => {
  const build = readFileSync(join(repo, "scripts/tools/pal/build.sh"), "utf8");
  assert.match(build, /sh -c "\$LLVM_INSTALL"/);
  for (const banned of ["llvm.sh", "trusted.gpg", "apt-key", "add-apt-repository"]) assert.ok(!build.includes(banned), `build.sh names ${banned}`);
  const pins = execFileSync(process.execPath, [join(repo, "scripts/tools/pal/pins.mjs"), repo], { encoding: "utf8" });
  const printed = /^LLVM_INSTALL='((?:[^']|'\\'')*)'$/m.exec(pins)?.[1]?.replaceAll("'\\''", "'");
  assert.equal(printed, llvmInstall.argv.at(-1));
});
