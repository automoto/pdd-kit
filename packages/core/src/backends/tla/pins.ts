import { createHash } from "node:crypto";
import { constants, createReadStream } from "node:fs";
import { access } from "node:fs/promises";
import { join, win32 } from "node:path";

import { processFailure, runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import { pinnedToolHome, toolsHome, ToolInstallStop, type PinnedTool } from "../install.ts";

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

/**
 * The Java runtime for TLC and Apalache: Eclipse Temurin's JRE for x86_64 Linux, and the same release for x86_64
 * Windows (`windows`), each with the SHA-256 of its archive. Release 21 runs both.
 */
export const javaRuntimePin = {
  tool: "temurin-jre",
  version: "21.0.13.1+2",
  url: "https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2/OpenJDK21U-jre_x64_linux_hotspot_21.0.13.1_2.tar.gz",
  sha256: "18f44fab9065217f3ba61d0eef8a7b5f3c3713aa7293001b0d4ac10ede3850f0",
  windows: {
    url: "https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2/OpenJDK21U-jre_x64_windows_hotspot_21.0.13.1_2.zip",
    sha256: "e15ee1e54a5a3b38027a09cedfa87bc3348d7dd3ce50866dd3d9671d7fffc6c1",
  },
} as const;

const releaseHosts = ["github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"];
const installTimeoutMs = 15 * 60_000;

/** The pinned jar's place in pdd-kit's tools folder, where the backend's install puts it and every command runs it from. */
export const tlaJar = (home = toolsHome()) => join(home, tlaToolsPin.tool, tlaToolsPin.version, "tla2tools.jar");

/** The same place as a shell word, so a command, a CI step and pdd-setup find the jar the backend installs without pdd-kit. */
export const tlaJarInShell = `"\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/${tlaToolsPin.tool}/${tlaToolsPin.version}/tla2tools.jar"`;

/** Shell lines that download `url` to `file` in the working directory and keep it only when its SHA-256 is `sha256`. */
export const verifiedDownload = (file: string, url: string, sha256: string) => [
  `curl -sSfL --retry 3 -o ${shellQuote(`${file}.part`)} ${shellQuote(url)}`,
  `sum=$( (sha256sum ${shellQuote(`${file}.part`)} 2>/dev/null || shasum -a 256 ${shellQuote(`${file}.part`)}) | cut -d' ' -f1)`,
  `if [ "$sum" != ${sha256} ]; then echo "${file} from ${url} has sha256 $sum, not the pinned ${sha256}" >&2; rm -f ${shellQuote(`${file}.part`)}; exit 1; fi`,
  `mv ${shellQuote(`${file}.part`)} ${shellQuote(file)}`,
];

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
  installed: async dir => await fileSha256(join(dir, "tla2tools.jar")) === tlaToolsPin.sha256,
  install: () => [{ argv: ["sh", "-c", ["set -eu", ...verifiedDownload("tla2tools.jar", url, tlaToolsPin.sha256)].join("\n")] }],
  hosts: releaseHosts,
  relocatable: true,
  timeoutMs: installTimeoutMs,
});

const apalacheFolder = `apalache-${apalachePin.version}`;

/** The pinned `apalache-mc` inside an Apalache install folder: the release's `apalache-mc.bat` on Windows. */
export const apalacheBinary = (dir: string, platform: NodeJS.Platform = process.platform) =>
  join(dir, apalacheFolder, "bin", platform === "win32" ? "apalache-mc.bat" : "apalache-mc");

/**
 * The command that runs the pinned `binary` with `args`: on Windows, `apalache-mc.bat` through cmd.exe, since Windows
 * runs a batch file only through its command interpreter. cmd reads its own command line, so it is handed that line as
 * is (`verbatim`): `/s /c` and the whole command in quotes, each word in quotes of its own, which keeps the spaces and
 * the `&`, `|`, `<`, `>` and `^` of a word in that word. A word cmd or Java would read otherwise is refused: one with a
 * quote, a `%` (cmd expands `%NAME%` inside quotes), a line break (which ends cmd's command), or a trailing backslash
 * (which Java reads as escaping the closing quote). Without ComSpec, cmd.exe is Windows' own, by its path, never a
 * program of that name in the folder Apalache runs in.
 */
export function apalacheCommand(binary: string, args: readonly string[], platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env): { argv: string[]; verbatim: boolean } {
  if (platform !== "win32") return { argv: [binary, ...args], verbatim: false };
  const quoted = [binary, ...args].map(word => {
    if (/["%\r\n]|\\$/.test(word)) throw new Error(`cmd.exe can't hand apalache-mc.bat ${JSON.stringify(word)} as it is: it has a quote, a %, a line break or a trailing backslash in it`);
    return `"${word}"`;
  });
  return { argv: [env.ComSpec || win32.join(env.SystemRoot || "C:\\Windows", "System32", "cmd.exe"), "/d", "/s", "/c", `"${quoted.join(" ")}"`], verbatim: true };
}

/** Apalache at its pinned release, from `url`: the archive's SHA-256 is checked before it is unpacked. */
export const apalacheTool = (url: string = apalachePin.url): PinnedTool => ({
  tool: apalachePin.tool,
  version: apalachePin.version,
  installed: async dir => await access(apalacheBinary(dir), constants.X_OK).then(() => true, () => false)
    && await access(join(dir, apalacheFolder, "lib", "apalache.jar")).then(() => true, () => false),
  install: () => [{ argv: ["sh", "-c", ["set -eu", ...verifiedDownload("apalache.tgz", url, apalachePin.sha256), "tar xzf apalache.tgz", "rm apalache.tgz"].join("\n")] }],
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
