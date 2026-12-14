import { accessSync, constants, existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

import { onPath, pinnedToolHome, platformOf, toolsHome } from "../install.ts";
import { verifierTool } from "../verifier-archives.ts";
import { archivedRust, nameVerusZ3, rustToolchainReady, verusBundleName, verusInstallLines } from "./account.ts";
import { bundleVersion, checkoutsOf, pathEntries } from "./environment.ts";
import { programOnPath } from "../path-program.ts";
import type { Command } from "../types.ts";
import { verusRelease, verusRust } from "./release.ts";
import { tripleOf } from "./toolset-rules.ts";

export const verusBundle: Command = { argv: ["sh", "-c", verusInstallLines(verusRelease).join("\n")] };

/**
 * Puts the Verus release bundle in `folder` first on this process's PATH, so the sessions and commands it starts later
 * run it, with its Z3 named for them (see nameVerusZ3), so that `cargo verus` finds a crate nothing changed in fresh.
 */
export function useVerus(folder: string): void {
  const rust = archivedRust(join(toolsHome(), "rust", verusRust.version), verusToolchain);
  if (rust) {
    onPath(rust.bin);
    Object.assign(process.env, rust.env);
  }
  onPath(folder);
  nameVerusZ3(folder);
}

/** The verus program in a bundle folder: `verus.exe` on Windows. */
export const verusProgram = (folder: string) => join(folder, process.platform === "win32" ? "verus.exe" : "verus");

/** The verus binary of a bundle unpacked in `dir`. */
export const bundledVerus = (dir: string) => verusProgram(join(dir, ".verus", `verus-${verusBundleName()}`));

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
const bundleFolder = `verus-${verusBundleName()}`;

/**
 * Every folder the pinned Verus may already be unpacked in, in the order pdd-kit takes them: the copy pdd-kit installs in
 * its tools folder (see `verusTool`); the project's own `.verus/verus-<bundle>` (such as `verus-x86-linux`), where
 * pdd-setup puts it, then the main checkout's, since a linked worktree has none of the
 * project's ignored files; then `~/.local/verus/verus-<bundle>`, a bundle unpacked for the whole machine; then the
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
export const verusTool = verifierTool("verus", verusRelease.version, async dir => {
  const binary = bundledVerus(dir);
  const folder = dirname(binary);
  return isPinnedVerusSync(binary) && bundleVersion(folder)?.toolchain.split(" ")[0] === verusToolchain
    && ["z3", "cargo-verus", "rust_verify"].every(name => programOnPath(name, { PATH: folder }) !== undefined);
}, async dir => isPinnedVerusSync(bundledVerus(dir)));

export const verusToolchain = `${verusRust.version}-${tripleOf(platformOf())}`;
export const rustTool = verifierTool("rust", verusRust.version, async dir => archivedRust(dir, verusToolchain) !== undefined);

export async function resolveVerus(signal: AbortSignal, existing?: string): Promise<string> {
  const home = join(toolsHome(), verusTool.tool, verusTool.version);
  const managed = existing === undefined || existing === dirname(bundledVerus(home));
  const folder = managed ? dirname(bundledVerus(await pinnedToolHome(verusTool, signal))) : existing;
  const archive = managed && existsSync(join(home, "pdd-kit-build.json"));
  if (archive || existing === undefined || bundleVersion(folder)?.toolchain.split(" ")[0] === verusToolchain) {
    const legacy = !archive && programOnPath("rustup") && programOnPath("cargo") && rustToolchainReady(process.env.RUSTUP_HOME || join(homedir(), ".rustup"), verusToolchain);
    if (!legacy) await pinnedToolHome(rustTool, signal);
  }
  return folder;
}

export async function installVerus(signal: AbortSignal, existing?: string): Promise<string> {
  const folder = await resolveVerus(signal, existing);
  useVerus(folder);
  return folder;
}
