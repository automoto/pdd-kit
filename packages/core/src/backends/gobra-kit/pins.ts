import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { join } from "node:path";

import { processFailure, runProcess } from "../../workflows/lib/processes.ts";
import { pinnedToolHome, toolsHome, type PinnedTool } from "../install.ts";
import { ensureJava, javaRuntimePin } from "../java-kit/pins.ts";
import { verifierTool } from "../verifier-archives.ts";
import { gobraJavaPin, gobraPin, gobraZ3Pin } from "./pin-data.ts";

export { gobraJavaPin, gobraPin, gobraZ3Pin, javaRuntimePin };

const installTimeoutMs = 15 * 60_000;

/** The pinned `gobra.jar` inside pdd-kit's tools folder. */
export const gobraJar = (home = toolsHome()) => join(home, gobraPin.tool, gobraPin.version, "gobra.jar");

/** The pinned `gobra.jar` path as a POSIX shell word. */
export const gobraJarInShell = `"\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/${gobraPin.tool}/${gobraPin.version}/gobra.jar"`;

/** The pinned Z3 executable inside a `gobra-z3` install folder. */
export const gobraZ3Binary = (dir: string, platform: NodeJS.Platform = process.platform) =>
  join(dir, "bin", platform === "win32" ? "z3.exe" : "z3");

/** The pinned Z3 executable inside pdd-kit's tools folder. */
export const gobraZ3Path = (home = toolsHome(), platform: NodeJS.Platform = process.platform) =>
  gobraZ3Binary(join(home, gobraZ3Pin.tool, gobraZ3Pin.version), platform);

/** The pinned Z3 executable as a POSIX shell word. */
export const gobraZ3InShell = `"\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/${gobraZ3Pin.tool}/${gobraZ3Pin.version}/bin/z3"`;

export async function gobraJarInstalled(dir: string): Promise<boolean> {
  return access(join(dir, "gobra.jar"), constants.R_OK).then(() => true, () => false);
}

export async function gobraZ3Installed(dir: string, signal: AbortSignal = new AbortController().signal): Promise<boolean> {
  const bin = gobraZ3Binary(dir);
  const ok = await access(bin, constants.X_OK).then(() => true, () => false);
  if (!ok) return false;
  const run = await runProcess([bin, "--version"], { cwd: process.cwd(), timeoutMs: 30_000, signal });
  return processFailure(run, 30_000) === undefined && `${run.stdout}\n${run.stderr}`.includes(gobraZ3Pin.version);
}

function checkerTool({ tool, version }: Pick<PinnedTool, "tool" | "version">, installed: PinnedTool["installed"]): PinnedTool {
  return { ...verifierTool(tool, version, installed, installed), timeoutMs: installTimeoutMs };
}

export const gobraTool = () => checkerTool(gobraPin, gobraJarInstalled);
export const gobraZ3Tool = () => checkerTool(gobraZ3Pin, gobraZ3Installed);

/** Ensures the pinned Temurin JRE, `gobra.jar`, and `gobra-z3` are installed and returns their absolute paths and env. */
export async function ensureGobra(signal: AbortSignal) {
  const jarTool = gobraTool();
  const z3Tool = gobraZ3Tool();
  const env = await ensureJava(jarTool, gobraPin.javaRelease, signal);
  const jarDir = await pinnedToolHome(jarTool, signal);
  const z3Dir = await pinnedToolHome(z3Tool, signal);
  return { jar: join(jarDir, "gobra.jar"), z3: gobraZ3Binary(z3Dir), env };
}
