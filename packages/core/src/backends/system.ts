/**
 * The machine a tool's install runs on, as pdd-kit names it to choose the tool's build: Node's `<platform>-<arch>`
 * (`linux-x64`, `darwin-arm64`, `win32-x64`, ...), with `-musl` after it on a Linux whose C library is musl, such as
 * Alpine Linux (`linux-x64-musl`). A Linux build named without `-musl` is a glibc one, which doesn't run on musl. Node
 * and the sh lines of an install tell musl apart by asking the C library, never by `uname`, which names a musl Linux as
 * it names a glibc one. A pin lists its builds by these names, so a build it gains for musl is installed with no other
 * change. This module is verus/system.ts as it is, kept there because trust-gate.mjs's Verus body is built from that
 * folder's modules alone; verus-environment.test.ts holds the two the same.
 */

import { buildFor, platformLabel, platformName, rowFor } from "./verus/platform-rules.ts";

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
  platformName(platform, arch, musl);

/**
 * The sh line that defines `system_program` and `system_run`, for a script that runs the system's own programs, never
 * one PATH names. `system_program NAME` prints the file NAME in the system's default PATH by its absolute path, and
 * fails when no folder there holds one. The folders are the ones `getconf PATH` prints, with getconf run as
 * /usr/bin/getconf or /bin/getconf, or else /usr/bin and /bin; an entry that isn't absolute is skipped. `system_run NAME
 * ARGS…` runs that file with ARGS, or says there is none and returns 127. Neither reads the caller's PATH or the folder
 * the script runs in, and the file runs by its path, so no function, alias, builtin or remembered path of that name
 * stands in for it. They use only what Bash 3.2, Bash 5, dash and zsh read alike: `[`, `printf`, `case` and `${x%%:*}`.
 * They replace `command -p`. Bash 3.2, which is macOS's /bin/sh, answers `command -p -v` before it switches to the
 * default PATH (bash-3.2/builtins/command.def), so it names the caller's PATH's file. When it runs a program under
 * `command -p`, it keeps the paths it remembered from the caller's PATH.
 */
export const systemProgramLine = `system_program() { (pdd_dirs=; for pdd_getconf in /usr/bin/getconf /bin/getconf; do if [ -x "$pdd_getconf" ]; then pdd_dirs="$("$pdd_getconf" PATH 2>/dev/null)" || pdd_dirs=; break; fi; done; [ -n "$pdd_dirs" ] || pdd_dirs=/usr/bin:/bin; pdd_rest="$pdd_dirs:"; while [ -n "$pdd_rest" ]; do pdd_dir="\${pdd_rest%%:*}"; pdd_rest="\${pdd_rest#*:}"; case "$pdd_dir" in /*) if [ -f "$pdd_dir/$1" ] && [ -x "$pdd_dir/$1" ]; then printf '%s\\n' "$pdd_dir/$1"; exit 0; fi ;; esac; done; exit 1); }; system_run() { pdd_program="$(system_program "$1")" || { printf '%s\\n' "there is no $1 in the system's folders, so it didn't run" >&2; return 127; }; shift; "$pdd_program" "$@"; }`;

/**
 * The sh line that sets `$system` to what `uname -s` and `uname -m` print, joined by a dash, with `-musl` after it on a
 * Linux whose C library is musl. musl's `ldd --version` prints its name on stderr and exits 1, so its words are read,
 * never its exit status; glibc's names GNU libc or GLIBC. With no ldd that says either, the dynamic loaders decide: a
 * musl one alone (`/lib/ld-musl-*.so.1`) is musl, glibc's alone (`ld-linux*.so.*` in /lib or /lib64) glibc, and both or
 * neither `-unknown-libc`, which no build is for, so an install stops rather than guess. `run` comes before each
 * program's name: `system_run `, the system's own, for {@link systemLine}, or nothing, for a script that runs every
 * program from PATH.
 */
export const systemLineOf = (run: string) =>
  `system="$(${run}uname -s)-$(${run}uname -m)"; case "$system" in Linux-*) case "$(${run}ldd --version 2>&1 || :)" in *musl*) system="$system-musl" ;; *GLIBC* | *"GNU libc"*) ;; *) libc=; for loader in /lib/ld-musl-*.so.1 /lib/ld-linux*.so.* /lib64/ld-linux*.so.*; do [ -e "$loader" ] || continue; case "$loader" in */ld-musl-*) libc="$libc musl" ;; *) libc="$libc glibc" ;; esac; done; case "$libc" in " musl") system="$system-musl" ;; *musl* | "") system="$system-unknown-libc" ;; esac ;; esac ;; esac`;

/** {@link systemLineOf} with the system's own uname and ldd ({@link systemProgramLine}'s `system_run`), never one PATH names. */
export const systemLine = systemLineOf("system_run ");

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
export const platformsText = (platforms: readonly string[]) => platforms.map(platform => platformLabel(platform)).join(", ");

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
  const row = rowFor(platform, patterns, systemPatterns.find(([other]) => other === "win32-arm64")![1], [...platforms]);
  return row.listed ? [[platform, row.patterns]] : [];
});

/**
 * The one of `platforms`, such as those a pin has a build for, whose build runs on `here`: `here` itself, else on Windows
 * on ARM64 win32-x64, whose build it runs emulated, as {@link patternsOf}'s rows take it; undefined when none does.
 */
export const buildHere = (platforms: readonly string[], here: string = hostPlatform()) => {
  const pick = buildFor([...platforms], here);
  return pick.found ? pick.build : undefined;
};
