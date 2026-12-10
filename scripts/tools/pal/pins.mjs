#!/usr/bin/env node
// Prints what PAL's tools build reads from the code's pins, as shell assignments: `node pins.mjs <repo root> <platform>`.
// No digest or version is written in the build scripts themselves.
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [root, platform] = process.argv.slice(2);
const load = path => import(pathToFileURL(join(root, "packages/core/src/backends", path)).href);
const { palPin, palBuild } = await load("pulse-c/pal.ts");
const { fstarPin } = await load("pulse-c/toolchain.ts");
const { verusRust } = await load("verus/release.ts");
const quote = value => `'${String(value).replaceAll("'", "'\\''")}'`;
const patches = palBuild.patches[platform] ?? [];
const lines = {
  PAL_COMMIT: palPin.version,
  PAL_SOURCE: palPin.source,
  LLVM_VERSION: palBuild.llvm.version,
  LLVM_URL: palBuild.llvm.url,
  LLVM_SHA256: palBuild.llvm.sha256,
  LLVM_WIN_URL: palBuild.llvmWindows.url,
  LLVM_WIN_SHA256: palBuild.llvmWindows.sha256,
  RUST_VERSION: verusRust.version,
  FSTAR_VERSION: fstarPin.version,
  PATCHES: patches.map(patch => `${patch.file}:${patch.sha256}`).join(" "),
};
for (const [name, value] of Object.entries(lines)) process.stdout.write(`${name}=${quote(value)}\n`);
