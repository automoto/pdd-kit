#!/usr/bin/env node
// Prints, as JSON, what the verus family builds for one platform, read from the pins in the code and, for the Rust
// toolchain, from the pinned channel manifest: `node pins.mjs <repo root> <platform> [<channel manifest file>]`.
// Without the manifest file it prints the pins only; with it, it also checks the manifest's SHA-256 against the pin and
// lists each component archive the toolchain needs, with the SHA-256 the manifest gives it.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [root, platform, manifestFile] = process.argv.slice(2);
const triples = {
  "linux-x64": "x86_64-unknown-linux-gnu",
  "linux-arm64": "aarch64-unknown-linux-gnu",
  "darwin-arm64": "aarch64-apple-darwin",
  "darwin-x64": "x86_64-apple-darwin",
  "win32-x64": "x86_64-pc-windows-msvc",
  "win32-arm64": "aarch64-pc-windows-msvc",
};
const bundles = {
  "linux-x64": "x86-linux",
  "linux-arm64": "arm64-linux",
  "darwin-arm64": "arm64-macos",
  "darwin-x64": "x86-macos",
  "win32-x64": "x86-win",
  "win32-arm64": "arm64-win",
};
const fail = (message) => {
  process.stderr.write(`pins.mjs: ${message}\n`);
  process.exit(1);
};
if (!root || !(platform in triples)) fail(`usage: node pins.mjs <repo root> <${Object.keys(triples).join("|")}> [<channel manifest file>]`);

const release = await import(pathToFileURL(join(root, "packages/core/src/backends/verus/release.ts")).href);
const { verusRelease, verusRust, verusRustToolsPin, rustupPin, verusZ3 } = release;
const verusSha = typeof verusRelease.sha256 === "string"
  ? { "linux-x64": verusRelease.sha256, "win32-x64": verusRelease.windows?.sha256 }[platform]
  : verusRelease.sha256[platform];
const rustupInit = rustupPin.init?.[platform];
if (!verusSha) fail(`the code pins no Verus bundle for ${platform}`);
if (!rustupInit?.sha256) fail(`the code pins no rustup-init for ${platform} (rustupPin.init)`);
if (rustupInit.triple !== triples[platform]) fail(`rustupPin.init names ${rustupInit.triple} for ${platform}, not ${triples[platform]}`);
if (!/^[0-9a-f]{40}$/.test(rustupPin.commit ?? "")) fail("the code pins no commit for rustup's release tag (rustupPin.commit)");
if (!/^[0-9a-f]{40}$/.test(verusZ3?.commit ?? "") || !verusZ3?.version) fail("the code pins no Z3 version and commit (verusZ3)");

const triple = triples[platform];
const exe = platform.startsWith("win32") ? ".exe" : "";
const out = {
  platform,
  triple,
  verus: {
    version: verusRelease.version,
    commit: verusRelease.commit,
    bundle: bundles[platform],
    url: `https://github.com/verus-lang/verus/releases/download/release/${verusRelease.version}/verus-${verusRelease.version}-${bundles[platform]}.zip`,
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
  const text = readFileSync(manifestFile);
  const found = createHash("sha256").update(text).digest("hex");
  if (found !== out.rust.channel.sha256) fail(`${manifestFile} has SHA-256 ${found}, not the ${out.rust.channel.sha256} the code pins`);
  const sections = new Map();
  let current;
  for (const line of text.toString("utf8").split("\n")) {
    const header = /^\[(.+)\]\s*$/.exec(line);
    if (header) {
      current = new Map();
      sections.set(header[1], current);
    } else if (current) {
      const pair = /^([a-z_]+) = "(.*)"\s*$/.exec(line) ?? /^([a-z_]+) = (true|false)\s*$/.exec(line);
      if (pair) current.set(pair[1], pair[2]);
    }
  }
  const renamed = (name) => sections.get(`renames.${name}`)?.get("to") ?? name;
  const components = [["rustc", triple], ["cargo", triple], ["rust-std", triple], ["rust-src", '"*"'], [renamed("rustfmt"), triple], [renamed("clippy"), triple]];
  out.rust.components = components.map(([name, target]) => {
    const section = sections.get(`pkg.${name}.target.${target}`);
    if (section?.get("available") !== "true") fail(`channel-rust-${verusRust.version}.toml has no ${name} for ${target}`);
    const url = section.get("xz_url") ?? section.get("url");
    const sha256 = section.get("xz_hash") ?? section.get("hash");
    if (!url || !/^[0-9a-f]{64}$/.test(sha256 ?? "")) fail(`channel-rust-${verusRust.version}.toml lists no archive for ${name} on ${target}`);
    return { name, url, sha256 };
  });
}
process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
