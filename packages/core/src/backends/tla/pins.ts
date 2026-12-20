import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { join } from "node:path";

import { shellQuote } from "../../workflows/lib/processes.ts";
import { pinnedToolHome, toolsHome, type PinnedTool } from "../install.ts";
import { ensureJava, javaRelease, javaRuntimePin } from "../java-kit/pins.ts";
import { matchesPin, verifiedDownloadLines } from "../pinned-download-rules.ts";
import { fileSha256, verifierTool } from "../verifier-archives.ts";

export { javaRelease, javaRuntimePin };

/** The TLA+ tools release the backend is pinned to: the jar holding TLC and SANY, its SHA-256, and the commit its tag names. */
export const tlaToolsPin = {
  tool: "tla2tools",
  version: "1.7.4",
  commit: "5a47802b5c391f59ecdd44117981f4ff8c0656ba",
  url: "https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar",
  sha256: "936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88",
  javaRelease: 8,
} as const;

/**
 * The Apalache release the backend installs when a unit asks for its symbolic checks, the SHA-256 of its archive, and the
 * commit its tag names. The one archive serves Linux and Windows: it holds `bin/apalache-mc` and `bin/apalache-mc.bat`.
 */
export const apalachePin = {
  tool: "apalache",
  version: "0.63.0",
  commit: "67b8ec69d8b3d702ed9afcf6a4a086fe0ab3cb5f",
  url: "https://github.com/apalache-mc/apalache/releases/download/v0.63.0/apalache-0.63.0.tgz",
  sha256: "a756e96af249bf33cd7629667a49472cb26ac8227c48583da139b414834d59df",
  javaRelease: 21,
} as const;

const installTimeoutMs = 15 * 60_000;

/** The pinned jar's place in pdd-kit's tools folder, where the backend's install puts it and every command runs it from. */
export const tlaJar = (home = toolsHome()) => join(home, tlaToolsPin.tool, tlaToolsPin.version, "tla2tools.jar");

/** The same place as a shell word, so a command, a CI step and pdd-setup find the jar the backend installs without pdd-kit. */
export const tlaJarInShell = `"\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/${tlaToolsPin.tool}/${tlaToolsPin.version}/tla2tools.jar"`;

/**
 * Shell lines that download `url` to `file` in the working directory and keep it only when its SHA-256 is `sha256`
 * (pinned-download-rules.ts decides them, from the words quoted here).
 */
export const verifiedDownload = (file: string, url: string, sha256: string) =>
  verifiedDownloadLines(shellQuote(`${file}.part`), shellQuote(file), shellQuote(url), sha256);

function checkerTool({ tool, version }: Pick<PinnedTool, "tool" | "version">, installed: PinnedTool["installed"]): PinnedTool {
  return { ...verifierTool(tool, version, installed, installed), timeoutMs: installTimeoutMs };
}

export async function tlaJarInstalled(dir: string): Promise<boolean> {
  const sum = await fileSha256(join(dir, "tla2tools.jar"));
  return matchesPin(sum !== undefined, sum ?? "", tlaToolsPin.sha256);
}

export const tlaToolsTool = () => checkerTool(tlaToolsPin, tlaJarInstalled);

const apalacheFolder = `apalache-${apalachePin.version}`;

/** The pinned `apalache-mc` inside an Apalache install folder: the release's `apalache-mc.bat` on Windows. */
export const apalacheBinary = (dir: string, platform: NodeJS.Platform = process.platform) =>
  join(dir, apalacheFolder, "bin", platform === "win32" ? "apalache-mc.bat" : "apalache-mc");

export async function apalacheInstalled(dir: string): Promise<boolean> {
  return await access(apalacheBinary(dir), constants.X_OK).then(() => true, () => false)
    && await access(join(dir, apalacheFolder, "lib", "apalache.jar")).then(() => true, () => false);
}

export const apalacheTool = () => checkerTool(apalachePin, apalacheInstalled);

export async function ensureTlaTools(signal: AbortSignal) {
  const tool = tlaToolsTool();
  const env = await ensureJava(tool, tlaToolsPin.javaRelease, signal);
  return { jar: join(await pinnedToolHome(tool, signal), "tla2tools.jar"), env };
}

export async function ensureApalache(signal: AbortSignal) {
  const tool = apalacheTool();
  const env = await ensureJava(tool, apalachePin.javaRelease, signal);
  return { binary: apalacheBinary(await pinnedToolHome(tool, signal)), env };
}
