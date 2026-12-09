import { accessSync, constants, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { onPath, toolsHome, type PinnedTool } from "../install.ts";
import { requirePinnedRustup, rustupInstallLines } from "../rustup.ts";
import { nameVerusZ3, verusInstallLines } from "./account.ts";
import { checkoutsOf, pathEntries } from "./environment.ts";
import type { Command } from "../types.ts";
import { verusRelease } from "./release.ts";

/**
 * The release bundle of the platform pdd-kit runs on, as Verus names it: `x86-win` on Windows, `x86-linux` everywhere
 * else, the one platform pdd-kit pinned before Windows, which a CI runner and pdd-setup's Linux machine install.
 */
export const bundlePlatform = (platform: NodeJS.Platform = process.platform) => platform === "win32" ? "x86-win" : "x86-linux";

/**
 * The Linux x86 release bundle of the pinned Verus release, as CI and pdd-setup's Linux machine install it: into
 * pdd-kit's tools folder (`${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/verus/<version>/.verus/verus-x86-linux`), outside
 * the checkout, where {@link verusTool} installs it and the trust account trusts it; never into the project, whose
 * programs the account never runs. The zip's SHA-256 is checked against the pin before anything is unpacked, in a folder
 * of its own (see verusInstallLines). VERUS_RELEASES_URL names a mirror in GitHub's layout.
 */
export const verusBundle: Command = { argv: ["sh", "-c", verusInstallLines(verusRelease, "linux").join("\n")] };

/** pdd-kit's own installer of a Verus release bundle (scripts/verus-install.mjs), which needs only Node and curl. */
const installer = fileURLToPath(new URL("../../../scripts/verus-install.mjs", import.meta.url));

/**
 * The bundle of the platform pdd-kit runs on, as pdd-kit installs it for itself, into the folder pdd-kit's tools folder
 * then takes (see pinnedToolHome): with Node and curl alone, checked against the SHA-256
 * the pin names before anything is unpacked, in a folder of its own outside every trusted one.
 */
const verusBundleHere = (): Command => ({ argv: ["node", installer, verusRelease.version, `${bundlePlatform()}`, bundlePlatform() === "x86-win" ? verusRelease.windows.sha256 : verusRelease.sha256, "."] });

/** The Rust toolchain the unpacked bundle's version.json names, installed with rustup (and rustup first when it is missing); nothing when it names none. */
export const verusBundleToolchain: Command = { argv: ["sh", "-c", [
  "set -eu",
  `t="$(sed -n 's/.*"toolchain": *"\\([^ "]*\\).*/\\1/p' .verus/verus-${bundlePlatform()}/version.json)"`,
  '[ -n "$t" ] || exit 0',
  ...rustupInstallLines("rustup", "none"),
  '"$(command -v rustup || echo "${CARGO_HOME:-$HOME/.cargo}/bin/rustup")" toolchain install "$t" --profile minimal',
].join("\n")] };

/**
 * Puts the Verus release bundle in `folder` first on this process's PATH, so the sessions and commands it starts later
 * run it, with its Z3 named for them (see nameVerusZ3), so that `cargo verus` finds a crate nothing changed in fresh.
 */
export function useVerus(folder: string): void {
  onPath(folder);
  nameVerusZ3(folder);
}

/** The verus program in a bundle folder: `verus.exe` on Windows. */
export const verusProgram = (folder: string) => join(folder, process.platform === "win32" ? "verus.exe" : "verus");

/** The verus binary of a bundle unpacked in `dir`. */
export const bundledVerus = (dir: string) => verusProgram(join(dir, ".verus", `verus-${bundlePlatform()}`));

/** Whether `binary` is an executable Verus whose version.json beside it names the pinned commit; it reads the disk synchronously. */
export function isPinnedVerusSync(binary: string): boolean {
  try {
    accessSync(binary, constants.X_OK);
    return (JSON.parse(readFileSync(join(dirname(binary), "version.json"), "utf8")) as { verus?: { commit?: unknown } }).verus?.commit === verusRelease.commit;
  } catch {
    return false;
  }
}

/** Whether `binary` is an executable Verus whose version.json beside it names the pinned commit. */
export async function isPinnedVerus(binary: string): Promise<boolean> {
  return isPinnedVerusSync(binary);
}

/** The folder the release bundle of the platform pdd-kit runs on unpacks to, under a `.verus` folder. */
const bundleFolder = `verus-${bundlePlatform()}`;

/**
 * Every folder the pinned Verus may already be unpacked in, in the order pdd-kit takes them: the copy pdd-kit installs in
 * its tools folder (see `verusTool`); the project's own `.verus/verus-x86-linux` (`verus-x86-win` on Windows), where
 * pdd-setup puts it, then the main checkout's, since a linked worktree has none of the
 * project's ignored files; then `~/.local/verus/verus-x86-linux`, a bundle unpacked for the whole machine; then the
 * folders on PATH.
 */
export function verusBundleFolders(project: string, env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string[] {
  const folders = [
    join(toolsHome(env), verusTool.tool, verusTool.version, ".verus", bundleFolder),
    join(project, ".verus", bundleFolder),
    ...checkoutsOf(project).map(checkout => join(checkout, ".verus", bundleFolder)),
    join(home, ".local", "verus", bundleFolder),
    ...pathEntries(env),
  ];
  return [...new Set(folders)];
}

/**
 * The pinned Verus in a folder only the person writes: pdd-kit's tools folder, where pdd-setup and CI install it, then
 * `~/.local/verus`, a bundle unpacked for the whole machine. Never a project's own `.verus` or a folder PATH names: a
 * repository can hold a `.verus` with any version.json, so what an agent puts on its PATH at session start comes only
 * from here. Undefined when neither holds it; it installs nothing.
 */
export function userPinnedVerus(env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string | undefined {
  return [join(toolsHome(env), verusTool.tool, verusTool.version, ".verus", bundleFolder), join(home, ".local", "verus", bundleFolder)]
    .find(folder => isPinnedVerusSync(verusProgram(folder)));
}

/** The first of {@link verusBundleFolders} that holds the pinned Verus, or undefined when none does; it installs nothing. */
export function installedPinnedVerus(project: string, env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string | undefined {
  return verusBundleFolders(project, env, home).find(folder => isPinnedVerusSync(verusProgram(folder)));
}

/** The pinned Verus as pdd-kit installs it for itself: the release bundle and the Rust toolchain it names. */
export const verusTool: PinnedTool = {
  tool: "verus",
  version: verusRelease.version,
  installed: async dir => isPinnedVerus(bundledVerus(dir)),
  install: () => {
    requirePinnedRustup("verus", verusRelease.version, "rustup");
    return [verusBundleHere(), verusBundleToolchain];
  },
  hosts: ["github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com", "static.rust-lang.org"],
  relocatable: true,
};
