#!/usr/bin/env node
// Prints, as JSON, what the verus family builds for one platform, read from the pins in the code and, for the Rust
// toolchain, from the pinned channel manifest: `node pins.mjs <repo root> <platform> [<channel manifest file>]`.
// Without the manifest file it prints the pins only; with it, it also checks the manifest's SHA-256 against the pin and
// lists each component archive the toolchain needs, with the SHA-256 the manifest gives it.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { bundleOf, needTarget, toolchainArchives, tripleOf } from "../../../packages/core/src/backends/verus/toolset-rules.ts";

const [root, platform, manifestFile] = process.argv.slice(2);
// The platforms the family builds for; each one's Rust triple and Verus bundle are the proved tripleOf and bundleOf's.
const platforms = ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64", "win32-x64", "win32-arm64"];
const fail = (message) => {
  process.stderr.write(`pins.mjs: ${message}\n`);
  process.exit(1);
};
if (!root || tripleOf(platform ?? "") === "") fail(`usage: node pins.mjs <repo root> <${platforms.join("|")}> [<channel manifest file>]`);

const release = await import(pathToFileURL(join(root, "packages/core/src/backends/verus/release.ts")).href);
const { verusRelease, verusRust, verusRustToolsPin, rustupPin, verusZ3 } = release;
const verusSha = typeof verusRelease.sha256 === "string"
  ? { "linux-x64": verusRelease.sha256, "win32-x64": verusRelease.windows?.sha256 }[platform]
  : verusRelease.sha256[platform];
const rustupInit = rustupPin.init?.[platform];
if (!verusSha) fail(`the code pins no Verus bundle for ${platform}`);
if (!rustupInit?.sha256) fail(`the code pins no rustup-init for ${platform} (rustupPin.init)`);
if (rustupInit.triple !== tripleOf(platform)) fail(`rustupPin.init names ${rustupInit.triple} for ${platform}, not ${tripleOf(platform)}`);
if (!/^[0-9a-f]{40}$/.test(rustupPin.commit ?? "")) fail("the code pins no commit for rustup's release tag (rustupPin.commit)");
if (!/^[0-9a-f]{40}$/.test(verusZ3?.commit ?? "") || !verusZ3?.version) fail("the code pins no Z3 version and commit (verusZ3)");

const triple = tripleOf(platform);
const exe = platform.startsWith("win32") ? ".exe" : "";
const out = {
  platform,
  triple,
  verus: {
    version: verusRelease.version,
    commit: verusRelease.commit,
    bundle: bundleOf(platform),
    url: `https://github.com/verus-lang/verus/releases/download/release/${verusRelease.version}/verus-${verusRelease.version}-${bundleOf(platform)}.zip`,
    sha256: verusSha,
    z3: { version: verusZ3.version, commit: verusZ3.commit },
  },
  rust: {
    version: verusRust.version,
    toolchain: `${verusRust.version}-${triple}`,
    rustup: { version: rustupPin.version, commit: rustupPin.commit, url: `https://static.rust-lang.org/rustup/archive/${rustupPin.version}/${triple}/rustup-init${exe}`, sha256: rustupInit.sha256 },
    channel: verusRustToolsPin.channel,
  },
};

if (manifestFile) {
  // The proved toolchainArchives reads the manifest only when its SHA-256 is the pinned one, and takes each component
  // the toolchain needs with the SHA-256 the manifest gives it; reading the file and hashing it stay here.
  const text = readFileSync(manifestFile);
  const found = createHash("sha256").update(text).digest("hex");
  const toolchain = toolchainArchives(text.toString("utf8").split("\n"), found, out.rust.channel.sha256, triple);
  if (toolchain.status === "hash") fail(`${manifestFile} has SHA-256 ${found}, not the ${out.rust.channel.sha256} the code pins`);
  if (toolchain.status === "unavailable") fail(`channel-rust-${verusRust.version}.toml has no ${toolchain.failedName} for ${needTarget(triple, toolchain.failed)}`);
  if (toolchain.status === "unlisted") fail(`channel-rust-${verusRust.version}.toml lists no archive for ${toolchain.failedName} on ${needTarget(triple, toolchain.failed)}`);
  out.rust.components = toolchain.names.map((name, k) => ({ name, url: toolchain.urls[k], sha256: toolchain.hashes[k] }));
}
process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
