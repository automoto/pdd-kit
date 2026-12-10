#!/usr/bin/env node
// Prints what PAL's tools build reads from the code's pins, as shell assignments: `node pins.mjs <repo root> <platform>`.
// No digest or version is written in the build scripts themselves.
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [root] = process.argv.slice(2);
const load = path => import(pathToFileURL(join(root, "packages/core/src/backends", path)).href);
const { palPin } = await load("pulse-c/pal.ts");
const { palLlvmMajor, palLlvmAptKey } = await load("pulse-c/llvm.ts");
const { llvmInstall } = await load("pulse-c/index.ts");
const { fstarPin } = await load("pulse-c/toolchain.ts");
const { verusRust } = await load("verus/release.ts");
const quote = value => `'${String(value).replaceAll("'", "'\\''")}'`;
const lines = {
  PAL_COMMIT: palPin.version,
  PAL_SOURCE: palPin.source,
  LLVM_MAJOR: palLlvmMajor,
  // The pulse-c backend's own Linux install of PAL's LLVM: the distribution's packages when it has them, else
  // apt.llvm.org's archive, trusted with the pinned key (palLlvmAptKey) for that archive alone.
  LLVM_INSTALL: llvmInstall.argv.at(-1),
  LLVM_KEY_URL: palLlvmAptKey.url,
  LLVM_KEY_SHA256: palLlvmAptKey.sha256,
  RUST_VERSION: verusRust.version,
  FSTAR_VERSION: fstarPin.version,
};
for (const [name, value] of Object.entries(lines)) process.stdout.write(`${name}=${quote(value)}\n`);
