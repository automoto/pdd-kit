#!/usr/bin/env node
// Prints what PAL's tools build reads from the code's pins, as shell assignments: `node pins.mjs <repo root> <platform>`.
// No digest or version is written in the build scripts themselves.
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [root] = process.argv.slice(2);
const load = path => import(pathToFileURL(join(root, "packages/core/src/backends", path)).href);
const { palPin, palLlvmDarwinX64, palWindowsSources } = await load("pulse-c/pal.ts");
const { palLlvmMajor, palLlvmAptKey } = await load("pulse-c/llvm.ts");
const { llvmInstall } = await load("pulse-c/llvm-install.ts");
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
  // darwin-x64's LLVM: conda-forge's packages, each file by URL and SHA-256 (one "url sha256" a line), and the micromamba
  // that installs them.
  MICROMAMBA_URL: palLlvmDarwinX64.micromamba.url,
  MICROMAMBA_SHA256: palLlvmDarwinX64.micromamba.sha256,
  MICROMAMBA_EXECUTABLE_SHA256: palLlvmDarwinX64.micromamba.executableSha256,
  LLVM_CONDA: palLlvmDarwinX64.packages.map(({ url, sha256 }) => `${url} ${sha256}`).join("\n"),
  // The source of each LGPL library a PAL package bundles, which the release carries: every file, one "file url sha256"
  // a line, with the mirror it is fetched from when its server doesn't answer after it, and as JSON for the licenses each
  // platform's package names them in.
  PAL_SOURCES: [...palLlvmDarwinX64.sources, ...palWindowsSources].map(source => `${source.file} ${source.url} ${source.sha256}${"mirror" in source ? ` ${source.mirror}` : ""}`).join("\n"),
  LLVM_CONDA_SOURCES_JSON: JSON.stringify(palLlvmDarwinX64.sources),
  PAL_WINDOWS_SOURCES_JSON: JSON.stringify(palWindowsSources),
  RUST_VERSION: verusRust.version,
  FSTAR_VERSION: fstarPin.version,
};
for (const [name, value] of Object.entries(lines)) process.stdout.write(`${name}=${quote(value)}\n`);
