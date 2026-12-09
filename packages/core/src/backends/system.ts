/**
 * The machine a tool's install runs on, as pdd-kit names it to choose the tool's build: Node's `<platform>-<arch>`
 * (`linux-x64`, `darwin-arm64`, `win32-x64`, ...), with `-musl` after it on a Linux whose C library is musl, such as
 * Alpine Linux (`linux-x64-musl`). A Linux build named without `-musl` is a glibc one, which doesn't run on musl. Node
 * and the sh lines of an install tell musl apart by asking the C library, never by `uname`, which names a musl Linux as
 * it names a glibc one. A pin lists its builds by these names, so a build it gains for musl is installed with no other
 * change. This module is verus/system.ts as it is, kept there because trust-gate.mjs's Verus body is built from that
 * folder's modules alone; verus-environment.test.ts holds the two the same.
 */

let muslHost: boolean | undefined;

/** Whether this process runs on a Linux whose C library is musl: Node's own report of the process names no glibc. */
function onMusl(): boolean {
  if (process.platform !== "linux") return false;
  muslHost ??= !(process.report.getReport() as { header?: { glibcVersionRuntime?: string } }).header?.glibcVersionRuntime;
  return muslHost;
}

/**
 * A platform as pdd-kit names it (see the module), for `platform` and `arch` as Node names them; with `-musl` when this
 * process runs on a musl Linux and `platform` is Linux.
 */
export const hostPlatform = (platform: string = process.platform, arch: string = process.arch, musl: boolean = platform === "linux" && onMusl()) =>
  `${platform}-${arch}${musl ? "-musl" : ""}`;

/**
 * The sh line that sets `$system` to what `uname -s` and `uname -m` print, joined by a dash, with `-musl` after it on a
 * Linux whose C library is musl. musl's `ldd --version` prints its name on stderr and exits 1, so its words are read,
 * never its exit status; glibc's names GNU libc or GLIBC. With no ldd that says either, the dynamic loaders decide: a
 * musl one alone (`/lib/ld-musl-*.so.1`) is musl, glibc's alone (`ld-linux*.so.*` in /lib or /lib64) glibc, and both or
 * neither `-unknown-libc`, which no build is for, so an install stops rather than guess. `run` comes before each
 * program's name: `command -p `, the system's own, for {@link systemLine}, or nothing, for a script that runs every
 * program from PATH.
 */
export const systemLineOf = (run: string) =>
  `system="$(${run}uname -s)-$(${run}uname -m)"; case "$system" in Linux-*) case "$(${run}ldd --version 2>&1 || :)" in *musl*) system="$system-musl" ;; *GLIBC* | *"GNU libc"*) ;; *) libc=; for loader in /lib/ld-musl-*.so.1 /lib/ld-linux*.so.* /lib64/ld-linux*.so.*; do [ -e "$loader" ] || continue; case "$loader" in */ld-musl-*) libc="$libc musl" ;; *) libc="$libc glibc" ;; esac; done; case "$libc" in " musl") system="$system-musl" ;; *musl* | "") system="$system-unknown-libc" ;; esac ;; esac ;; esac`;

/** {@link systemLineOf} with the system's own uname and ldd (`command -p`), never one PATH names. */
export const systemLine = systemLineOf("command -p ");

/**
 * Each platform with the `case` patterns of `$system` (see systemLine) on its machines, in the order they are tried.
 * On Windows they are Git for Windows' or MSYS2's, whose `uname -s` reads like `MINGW64_NT-10.0-26100`. On an ARM64
 * Windows it runs as x86_64 and says so in `uname -m`, but `uname -s` ends in `-ARM64`, so ARM64 is tried first. Each
 * Linux platform is there twice: for glibc, and with `-musl` for musl.
 */
export const systemPatterns: readonly (readonly [string, string])[] = ([
  ["linux-x64", "Linux-x86_64"],
  ["linux-arm64", "Linux-aarch64 | Linux-arm64"],
  ["darwin-arm64", "Darwin-arm64"],
  ["darwin-x64", "Darwin-x86_64"],
  ["win32-arm64", "MINGW*-ARM64-* | MSYS*-ARM64-* | MINGW*-aarch64 | MSYS*-aarch64"],
  ["win32-x64", "MINGW*-x86_64 | MSYS*-x86_64"],
] as const).flatMap(([platform, patterns]): (readonly [string, string])[] =>
  platform.startsWith("linux-") ? [[platform, patterns], [`${platform}-musl`, patterns.split(" | ").map(pattern => `${pattern}-musl`).join(" | ")]] : [[platform, patterns]]);

/** `platforms`, as a person reads them: a Linux one without `-musl` is named a glibc one. */
export const platformsText = (platforms: readonly string[]) => platforms.map(platform => /^linux-[^-]+$/.test(platform) ? `${platform} with glibc` : platform).join(", ");

/**
 * The sh line, after systemLine, that stops an install before it downloads anything on a machine `what` has no build
 * for: `builds` are the names its pin gives its builds (platforms, or target triples), in the pin's order, and `rows`
 * the `case` patterns of `$system` each runs on, {@link patternsOf}'s for platforms. The message names every build.
 */
export const buildGuardLine = (what: string, builds: readonly string[], rows: readonly (readonly [string, string])[] = patternsOf(builds)) =>
  `case "$system" in ${rows.length ? `${rows.map(([, patterns]) => patterns).join(" | ")}) ;; ` : ""}*) echo "${what} has no build for this machine ($system), so nothing was installed: pdd-kit installs it on ${platformsText(builds)}" >&2; exit 1 ;; esac`;

/**
 * {@link systemPatterns}, the rows of the platforms in `platforms` alone, such as those a pin has a build for. Windows on
 * ARM64 runs an x64 build emulated, so where `platforms` has win32-x64 and not win32-arm64, the win32-x64 row takes an
 * ARM64 Windows too, whether its shell reads the machine as ARM64 or as x86_64 (see buildHere).
 */
export const patternsOf = (platforms: readonly string[]): (readonly [string, string])[] => systemPatterns.flatMap(([platform, patterns]): (readonly [string, string])[] => {
  if (!platforms.includes(platform)) return [];
  const arm64 = systemPatterns.find(([other]) => other === "win32-arm64")![1];
  return [[platform, platform === "win32-x64" && !platforms.includes("win32-arm64") ? `${arm64} | ${patterns}` : patterns]];
});

/**
 * The one of `platforms`, such as those a pin has a build for, whose build runs on `here`: `here` itself, else on Windows
 * on ARM64 win32-x64, whose build it runs emulated, as {@link patternsOf}'s rows take it; undefined when none does.
 */
export const buildHere = (platforms: readonly string[], here: string = hostPlatform()) =>
  platforms.includes(here) ? here : here === "win32-arm64" && platforms.includes("win32-x64") ? "win32-x64" : undefined;
