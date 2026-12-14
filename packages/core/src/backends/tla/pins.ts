import { constants, existsSync } from "node:fs";
import { access } from "node:fs/promises";
import { delimiter, join, resolve } from "node:path";

import { processFailure, runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import { pinnedToolHome, toolsHome, type PinnedTool, type Platform } from "../install.ts";
import { absolutePathFolders, pathName } from "../path-program.ts";
import { matchesPin, verifiedDownloadLines } from "../pinned-download-rules.ts";
import { fileSha256, verifierText, verifierTool } from "../verifier-archives.ts";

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

const temurinRelease = "https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2";

/**
 * The Java runtime for TLC and Apalache: Eclipse Temurin's JRE 21.0.13.1+2, release 21, which runs both. `archives` is
 * the release's JRE archive for each platform it ships one for, with the SHA-256 the GitHub release lists for it; the
 * release has no JRE for Windows on Arm. `sources` is the release's source archive, published beside the JRE pdd-kit
 * builds from these. `commit` is the adoptium/jdk21u commit of the `jdk-21.0.13.1+2_adopt` tag, the one each JRE's
 * `release` file names as its SOURCE.
 */
export const javaRuntimePin = {
  tool: "temurin-jre",
  version: "21.0.13.1+2",
  commit: "8799347eca78943c35c07c3b1842df37f0467f11",
  archives: {
    "linux-x64": { url: `${temurinRelease}/OpenJDK21U-jre_x64_linux_hotspot_21.0.13.1_2.tar.gz`, sha256: "18f44fab9065217f3ba61d0eef8a7b5f3c3713aa7293001b0d4ac10ede3850f0" },
    "linux-arm64": { url: `${temurinRelease}/OpenJDK21U-jre_aarch64_linux_hotspot_21.0.13.1_2.tar.gz`, sha256: "52bc58323d9266538a6361a3cf8365fc1186dd9510d7f33f623681c4aabb7e72" },
    "darwin-arm64": { url: `${temurinRelease}/OpenJDK21U-jre_aarch64_mac_hotspot_21.0.13.1_2.tar.gz`, sha256: "848feb1906c7de79de4f8391636042193fbd46eff86e26299506c4656f62c260" },
    "darwin-x64": { url: `${temurinRelease}/OpenJDK21U-jre_x64_mac_hotspot_21.0.13.1_2.tar.gz`, sha256: "10cee6ba4cd83fd4613a3f0bb3ef9dddd68c68d5f3ccfcc7e456707c9e1eafe0" },
    "win32-x64": { url: `${temurinRelease}/OpenJDK21U-jre_x64_windows_hotspot_21.0.13.1_2.zip`, sha256: "e15ee1e54a5a3b38027a09cedfa87bc3348d7dd3ce50866dd3d9671d7fffc6c1" },
  },
  sources: { url: `${temurinRelease}/OpenJDK21U-jdk-sources_21.0.13.1_2.tar.gz`, sha256: "427e3eaec042f61c93258b5a42c86f3ddbad45a2ba95132dd4a3e3c07414bc8c" },
} as const satisfies { tool: string; version: string; commit: string; archives: Partial<Record<Platform, { url: string; sha256: string }>>; sources: { url: string; sha256: string } };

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

/** The Java runtime's major release from what `java -version` prints, such as 21 for `openjdk version "21.0.3"` and 8 for `"1.8.0_402"`. */
export function javaRelease(versionOutput: string): number | undefined {
  const quoted = /version "(\d+)(?:\.(\d+))?/.exec(versionOutput);
  if (quoted === null) return undefined;
  const major = Number(quoted[1]);
  return major === 1 && quoted[2] !== undefined ? Number(quoted[2]) : major;
}

const javaBinary = (dir: string) => join(dir, "bin", process.platform === "win32" ? "java.exe" : "java");

async function javaVersion(binary: string, signal: AbortSignal): Promise<string> {
  const run = await runProcess([binary, "-version"], { cwd: process.cwd(), timeoutMs: 60_000, signal });
  return processFailure(run, 60_000) === undefined ? `${run.stderr}\n${run.stdout}` : "";
}

const jre = verifierTool(javaRuntimePin.tool, javaRuntimePin.version, async (dir, signal) => {
  const release = await verifierText(dir, "release");
  return release.includes(`JAVA_RUNTIME_VERSION="${javaRuntimePin.version}`) && release.includes('IMAGE_TYPE="JRE"')
    && (await javaVersion(javaBinary(dir), signal)).includes(javaRuntimePin.version);
});

async function ensureJava(checker: PinnedTool, release: number, signal: AbortSignal): Promise<NodeJS.ProcessEnv> {
  if (!existsSync(javaBinary(join(toolsHome(), jre.tool, jre.version)))
    && await checker.installed(join(toolsHome(), checker.tool, checker.version), signal)
    && (javaRelease(await javaVersion("java", signal)) ?? 0) >= release) return process.env;
  const home = resolve(await pinnedToolHome(jre, signal));
  const path = pathName(process.env, process.platform) ?? "PATH";
  return { ...process.env, JAVA_HOME: home, [path]: `${join(home, "bin")}${delimiter}${absolutePathFolders().join(delimiter)}` };
}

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
