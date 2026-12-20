import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { join } from "node:path";

import { processFailure, runProcess } from "../../workflows/lib/processes.ts";
import { pinnedToolHome, toolsHome, type PinnedTool, type Platform } from "../install.ts";
import { ensureJava, javaRuntimePin } from "../java-kit/pins.ts";
import { verifierTool } from "../verifier-archives.ts";

export { javaRuntimePin };

/**
 * The Gobra commit pinned for Go verification, built into a platform-independent fat jar (`gobra.jar`) with `sbt
 * assembly` and run on the shared Temurin JRE 21 (`java-kit/pins.ts`). `antlr` and `sbt` are the pinned build-time
 * tools `scripts/tools/gobra/build.sh` checks by SHA-256 before assembling `gobra.jar`.
 */
export const gobraPin = {
  tool: "gobra",
  version: "baa53cceb32035d0edf36bad9f132a92a16d8d06",
  commit: "baa53cceb32035d0edf36bad9f132a92a16d8d06",
  repository: "https://github.com/viperproject/gobra.git",
  javaRelease: 21,
  antlr: {
    version: "4.13.1",
    url: "https://www.antlr.org/download/antlr-4.13.1-complete.jar",
    sha256: "bc13a9c57a8dd7d5196888211e5ede657cb64a3ce968608697e4f668251a8487",
  },
  sbt: {
    version: "1.13.0",
    url: "https://github.com/sbt/sbt/releases/download/v1.13.0/sbt-1.13.0.tgz",
    sha256: "06806805ffd26232727326216766ed4793b549f8c1e6ffeef2e610db7245b698",
  },
} as const;

const z3Release = "https://github.com/Z3Prover/z3/releases/download/z3-4.16.0";

/**
 * The Z3 release Gobra's Silicon backend is tested against (4.16.0, commit `ddb49568d3520e99799e364fb22f35fc67d887b1`).
 * Each platform archive is checked by its GitHub Release SHA-256 before staging `bin/z3`.
 */
export const gobraZ3Pin = {
  tool: "gobra-z3",
  version: "4.16.0",
  commit: "ddb49568d3520e99799e364fb22f35fc67d887b1",
  archives: {
    "linux-x64": { url: `${z3Release}/z3-4.16.0-x64-glibc-2.39.zip`, sha256: "7288c49a5bd6dbafd7b0b0d1f65956b91672da24b08f09242919af159be3418e" },
    "linux-arm64": { url: `${z3Release}/z3-4.16.0-arm64-glibc-2.38.zip`, sha256: "87fcd963d3eecb0f12cf1c3ef0ad74e84a3a7bd3caed5d94445645ef94ae6274" },
    "darwin-arm64": { url: `${z3Release}/z3-4.16.0-arm64-osx-15.7.3.zip`, sha256: "41828fa07d5cb77bfaee326e8e6dac074f26329c09c633f9e66012bb917cf8ae" },
    "darwin-x64": { url: `${z3Release}/z3-4.16.0-x64-osx-15.7.3.zip`, sha256: "d95519c4f3ed9393bb5f996e514c8f177bb148989bdfc32e95587f0307c4e7b0" },
    "win32-x64": { url: `${z3Release}/z3-4.16.0-x64-win.zip`, sha256: "de4d813e47202394a093547dbdb5699ee076529aa853463e007539775cd7e836" },
  },
} as const satisfies { tool: string; version: string; commit: string; archives: Partial<Record<Platform, { url: string; sha256: string }>> };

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
