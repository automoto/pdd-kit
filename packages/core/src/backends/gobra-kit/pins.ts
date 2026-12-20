import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { delimiter, join, resolve } from "node:path";

import { processFailure, runProcess } from "../../workflows/lib/processes.ts";
import { pinnedToolHome, type PinnedTool } from "../install.ts";
import { javaRuntimePin, jreTool } from "../java-kit/pins.ts";
import { absolutePathFolders, pathName } from "../path-program.ts";
import { verifierTool } from "../verifier-archives.ts";
import { gobraJavaPin, gobraPin, gobraZ3Pin } from "./pin-data.ts";

export { gobraJavaPin, gobraPin, gobraZ3Pin, javaRuntimePin };

const installTimeoutMs = 15 * 60_000;

/** The pinned Z3 executable inside a `gobra-z3` install folder. */
export const gobraZ3Binary = (dir: string, platform: NodeJS.Platform = process.platform) =>
  join(dir, "bin", platform === "win32" ? "z3.exe" : "z3");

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
  return { ...verifierTool(tool, version, installed), timeoutMs: installTimeoutMs };
}

export const gobraTool = () => checkerTool(gobraPin, gobraJarInstalled);
export const gobraZ3Tool = () => checkerTool(gobraZ3Pin, gobraZ3Installed);

/**
 * Ensures the pinned `gobra-z3` (strictest glibc floor first, so older Linux refuses before downloading JRE/JAR),
 * Temurin JRE 21 (never bypassed by ambient system Java), and `gobra.jar` are installed and returns their paths and env.
 */
export async function ensureGobra(signal: AbortSignal) {
  const z3Dir = await pinnedToolHome(gobraZ3Tool(), signal);
  const jreHome = resolve(await pinnedToolHome(jreTool, signal));
  const jarDir = await pinnedToolHome(gobraTool(), signal);
  const pathKey = pathName(process.env, process.platform) ?? "PATH";
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    JAVA_HOME: jreHome,
    [pathKey]: `${join(jreHome, "bin")}${delimiter}${absolutePathFolders().join(delimiter)}`,
  };
  return { jar: join(jarDir, "gobra.jar"), z3: gobraZ3Binary(z3Dir), env };
}
