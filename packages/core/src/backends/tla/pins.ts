import { createHash } from "node:crypto";
import { constants, createReadStream } from "node:fs";
import { access } from "node:fs/promises";
import { join } from "node:path";

import { processFailure, runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import { pinnedToolHome, toolsHome, ToolInstallStop, type PinnedTool } from "../install.ts";
import { matchesPin, pinnedInstallLines, verifiedDownloadLines } from "../pinned-download-rules.ts";
import type { Platform } from "../install.ts";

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

const releaseHosts = ["github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"];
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

/** A pinned install's shell script: under `set -eu`, `file` downloaded from `url` and kept only with `sha256`, then `after`. */
const pinnedInstall = (file: string, url: string, sha256: string, after: string[] = []) =>
  pinnedInstallLines(shellQuote(`${file}.part`), shellQuote(file), shellQuote(url), sha256, after).join("\n");

/** The SHA-256 of a file, or undefined when it can't be read. */
export async function fileSha256(path: string): Promise<string | undefined> {
  const hash = createHash("sha256");
  try {
    for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  } catch {
    return undefined;
  }
  return hash.digest("hex");
}

/** tla2tools.jar at its pinned release, from `url`: installed when the jar in the folder has the pinned SHA-256. */
export const tlaToolsTool = (url: string = tlaToolsPin.url): PinnedTool => ({
  tool: tlaToolsPin.tool,
  version: tlaToolsPin.version,
  installed: async dir => {
    const sum = await fileSha256(join(dir, "tla2tools.jar"));
    return matchesPin(sum !== undefined, sum ?? "", tlaToolsPin.sha256);
  },
  install: () => [{ argv: ["sh", "-c", pinnedInstall("tla2tools.jar", url, tlaToolsPin.sha256)] }],
  hosts: releaseHosts,
  relocatable: true,
  timeoutMs: installTimeoutMs,
});

const apalacheFolder = `apalache-${apalachePin.version}`;

/** The pinned `apalache-mc` inside an Apalache install folder: the release's `apalache-mc.bat` on Windows. */
export const apalacheBinary = (dir: string, platform: NodeJS.Platform = process.platform) =>
  join(dir, apalacheFolder, "bin", platform === "win32" ? "apalache-mc.bat" : "apalache-mc");

/** Apalache at its pinned release, from `url`: the archive's SHA-256 is checked before it is unpacked. */
export const apalacheTool = (url: string = apalachePin.url): PinnedTool => ({
  tool: apalachePin.tool,
  version: apalachePin.version,
  installed: async dir => await access(apalacheBinary(dir), constants.X_OK).then(() => true, () => false)
    && await access(join(dir, apalacheFolder, "lib", "apalache.jar")).then(() => true, () => false),
  install: () => [{ argv: ["sh", "-c", pinnedInstall("apalache.tgz", url, apalachePin.sha256, ["tar xzf apalache.tgz", "rm apalache.tgz"])] }],
  hosts: releaseHosts,
  relocatable: true,
  timeoutMs: installTimeoutMs,
});

/** The Java runtime's major release from what `java -version` prints, such as 21 for `openjdk version "21.0.3"` and 8 for `"1.8.0_402"`. */
export function javaRelease(versionOutput: string): number | undefined {
  const quoted = /version "(\d+)(?:\.(\d+))?/.exec(versionOutput);
  if (quoted === null) return undefined;
  const major = Number(quoted[1]);
  return major === 1 && quoted[2] !== undefined ? Number(quoted[2]) : major;
}

/**
 * Stops unless a Java runtime of at least `release` is on PATH. pdd-kit installs the TLA+ tools, not Java, so a missing
 * or older Java stops with what to install.
 */
export async function requireJava(release: number, purpose: string, signal: AbortSignal): Promise<void> {
  const run = await runProcess(["java", "-version"], { cwd: process.cwd(), timeoutMs: 60_000, signal });
  const failure = processFailure(run, 60_000);
  const found = failure === undefined ? javaRelease(`${run.stderr}\n${run.stdout}`) : undefined;
  if (found !== undefined && found >= release) return;
  const seen = failure !== undefined ? `\`java -version\` ${failure}` : found === undefined ? "`java -version` printed no version pdd-kit can read" : `the Java on PATH is ${found}`;
  throw new ToolInstallStop("java", `${release} or later`, `${purpose} runs on Java ${release} or later, and ${seen}. pdd-kit installs the TLA+ tools but not Java: install a Java runtime (the system's package, or a JDK such as Eclipse Temurin), put \`java\` on PATH, and run this again.`);
}

/** Makes the pinned tla2tools.jar the one this run's TLC commands use, installing it into pdd-kit's tools folder when it isn't there. */
export async function ensureTlaTools(signal: AbortSignal): Promise<string> {
  await requireJava(tlaToolsPin.javaRelease, "TLC", signal);
  return join(await pinnedToolHome(tlaToolsTool(), signal), "tla2tools.jar");
}

/** The pinned `apalache-mc`, installed the first time a unit asks for Apalache's symbolic checks. */
export async function ensureApalache(signal: AbortSignal): Promise<string> {
  await requireJava(apalachePin.javaRelease, "Apalache", signal);
  return apalacheBinary(await pinnedToolHome(apalacheTool(), signal));
}
