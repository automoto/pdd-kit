import { createHash } from "node:crypto";

import { verusRust, verusRustPin, verusRustSrcPin, verusRustToolsPin } from "../src/backends/verus/release.ts";

/**
 * Whether every Rust pin's SHA-256 is the one the Rust release itself publishes: CI runs this whenever a file that holds
 * a Rust pin changes, so a hash a version bump forgot, or one mistyped, fails before merge instead of at a download on a
 * person's machine or in a machine image's build. It fetches the release's channel manifest and the SHA-256 the release
 * publishes for it, checks the manifest against that and against the pin's own, and checks each archive's SHA-256
 * against the manifest's.
 *
 *   node scripts/rust-pins.ts
 */

/** Each Rust archive pdd-kit pins, by what it is, with its URL and SHA-256. */
export const rustArchives = (): { name: string; url: string; sha256: string }[] => [
  ...verusRustPin.components.map(component => ({ ...component, name: `${component.name} (Linux)` })),
  ...verusRustPin.windows.components.map(component => ({ ...component, name: `${component.name} (Windows)` })),
  verusRustSrcPin,
  ...verusRustToolsPin.components,
];

/**
 * The SHA-256 a channel manifest lists for each archive, by the archive's URL: every `url = "…"` with the `hash = "…"`
 * of the same table (`[pkg.<package>.target.<target>]`).
 */
export function manifestHashes(manifest: string): Map<string, string> {
  const hashes = new Map<string, string>();
  for (const table of manifest.split(/^\[/m)) {
    const url = /^url = "([^"]+)"$/m.exec(table)?.[1];
    const hash = /^hash = "([0-9a-f]{64})"$/m.exec(table)?.[1];
    if (url !== undefined && hash !== undefined) hashes.set(url, hash);
  }
  return hashes;
}

/**
 * Why the Rust pins disagree with the release's own record, or nothing when they agree: `manifest` is the text of
 * `channel-rust-<version>.toml` and `published` the text of its `.sha256`. The manifest's SHA-256 must be the published
 * one and the channel pin's, its date the pins' date, and each archive's SHA-256 the manifest's for its URL.
 */
export function rustPinProblems(manifest: string, published: string, archives = rustArchives()): string[] {
  const problems: string[] = [];
  const sha256 = createHash("sha256").update(manifest).digest("hex");
  const expected = published.trim().split(/\s+/)[0];
  if (sha256 !== expected) problems.push(`channel-rust-${verusRust.version}.toml's SHA-256 is ${sha256}, and the release publishes ${expected}`);
  if (sha256 !== verusRustToolsPin.channel.sha256) problems.push(`verusRustToolsPin.channel.sha256 is ${verusRustToolsPin.channel.sha256}, and channel-rust-${verusRust.version}.toml's is ${sha256}`);
  const date = /^date = "([^"]+)"$/m.exec(manifest)?.[1];
  if (date !== verusRust.date) problems.push(`verusRust.date is ${verusRust.date}, and channel-rust-${verusRust.version}.toml's date is ${date ?? "missing"}`);
  const hashes = manifestHashes(manifest);
  for (const archive of archives) {
    const listed = hashes.get(archive.url);
    if (listed === undefined) problems.push(`${archive.name}: channel-rust-${verusRust.version}.toml lists no ${archive.url}`);
    else if (listed !== archive.sha256) problems.push(`${archive.name}: the pin's SHA-256 is ${archive.sha256}, and channel-rust-${verusRust.version}.toml lists ${listed} for ${archive.url}`);
  }
  return problems;
}

/** The text at `url`, or a failure naming it. */
async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.text();
}

if (import.meta.main) {
  const url = verusRustToolsPin.channel.url;
  const problems = rustPinProblems(await fetchText(url), await fetchText(`${url}.sha256`));
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(`every Rust pin's SHA-256 is the one channel-rust-${verusRust.version}.toml lists, and that manifest is the one Rust ${verusRust.version} publishes`);
}
