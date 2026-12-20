import { existsSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

import { processFailure, runProcess } from "../../workflows/lib/processes.ts";
import { pinnedToolHome, toolsHome, type PinnedTool, type Platform } from "../install.ts";
import { absolutePathFolders, pathName } from "../path-program.ts";
import { verifierText, verifierTool } from "../verifier-archives.ts";

const temurinRelease = "https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2";

/**
 * The shared Java runtime for JVM-based verifiers (TLC, Apalache, and Gobra): Eclipse Temurin's JRE 21.0.13.1+2.
 * `archives` is the release's JRE archive for each platform it ships one for, with the SHA-256 the GitHub release
 * lists for it; the release has no JRE for Windows on Arm. `sources` is the release's source archive, published beside
 * the JRE pdd-kit builds from these. `commit` is the adoptium/jdk21u commit of the `jdk-21.0.13.1+2_adopt` tag, the
 * one each JRE's `release` file names as its SOURCE.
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

/** The Java runtime's major release from what `java -version` prints, such as 21 for `openjdk version "21.0.3"` and 8 for `"1.8.0_402"`. */
export function javaRelease(versionOutput: string): number | undefined {
  const quoted = /version "(\d+)(?:\.(\d+))?/.exec(versionOutput);
  if (quoted === null) return undefined;
  const major = Number(quoted[1]);
  return major === 1 && quoted[2] !== undefined ? Number(quoted[2]) : major;
}

/** The `java` binary inside an installed JRE folder. */
export const javaBinary = (dir: string, platform: NodeJS.Platform = process.platform) =>
  join(dir, "bin", platform === "win32" ? "java.exe" : "java");

async function javaVersion(binary: string, signal: AbortSignal): Promise<string> {
  const run = await runProcess([binary, "-version"], { cwd: process.cwd(), timeoutMs: 60_000, signal });
  return processFailure(run, 60_000) === undefined ? `${run.stderr}\n${run.stdout}` : "";
}

export const jreTool = verifierTool(javaRuntimePin.tool, javaRuntimePin.version, async (dir, signal) => {
  const release = await verifierText(dir, "release");
  return release.includes(`JAVA_RUNTIME_VERSION="${javaRuntimePin.version}`) && release.includes('IMAGE_TYPE="JRE"')
    && (await javaVersion(javaBinary(dir), signal)).includes(javaRuntimePin.version);
});

/**
 * Ensures the pinned Temurin JRE is installed (or reuses a compatible system `java` when the checker is already
 * installed and no pinned JRE is present) and returns an environment with `JAVA_HOME` and `PATH` pointing to it.
 */
export async function ensureJava(checker: PinnedTool, release: number, signal: AbortSignal): Promise<NodeJS.ProcessEnv> {
  if (!existsSync(javaBinary(join(toolsHome(), jreTool.tool, jreTool.version)))
    && await checker.installed(join(toolsHome(), checker.tool, checker.version), signal)
    && (javaRelease(await javaVersion("java", signal)) ?? 0) >= release) return process.env;
  const home = resolve(await pinnedToolHome(jreTool, signal));
  const path = pathName(process.env, process.platform) ?? "PATH";
  return { ...process.env, JAVA_HOME: home, [path]: `${join(home, "bin")}${delimiter}${absolutePathFolders().join(delimiter)}` };
}
