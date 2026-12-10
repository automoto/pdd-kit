import { constants } from "node:fs";
import { access, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { posix, win32 } from "node:path";

import { buildGuardLine, systemLine, systemProgramLine } from "../system.ts";
import { findUnzipLines, unzipLine } from "../unzip-rules.ts";
import { elanPin, elanToolchainFolder, leanToolchainPin } from "./pins.ts";

/** A pin's release archives, by the target each is built for. */
type Archives = Readonly<Record<string, { file: string; sha256: string }>>;

/**
 * Each target elan and Lean may publish an archive for, with what `$system` (system.ts's systemLine) reads on the
 * machines it runs on, as `case` patterns: `uname -s` and `uname -m` joined by a dash, and `-musl` after them on a Linux
 * whose C library is musl. On Windows they are Git for Windows' or MSYS2's, whose `uname -s` reads like
 * `MINGW64_NT-10.0-26100`; elan and Lean ship one Windows build, for x86_64, which an ARM64 Windows runs emulated. A
 * pin's archives are tried in this order, those it has alone, so a musl build a release adds is taken with no other change.
 */
const targets: readonly (readonly [string, string])[] = [
  ["x86_64-unknown-linux-gnu", "Linux-x86_64"],
  ["x86_64-unknown-linux-musl", "Linux-x86_64-musl"],
  ["aarch64-unknown-linux-gnu", "Linux-aarch64 | Linux-arm64"],
  ["aarch64-unknown-linux-musl", "Linux-aarch64-musl | Linux-arm64-musl"],
  ["aarch64-apple-darwin", "Darwin-arm64"],
  ["x86_64-apple-darwin", "Darwin-x86_64"],
  ["x86_64-pc-windows-msvc", "MINGW* | MSYS*"],
];

/** The rows of {@link targets} `archives` has an archive for. */
const targetsOf = (archives: Archives) => targets.filter(([target]) => Object.hasOwn(archives, target));

/**
 * The lines that download `what`'s release archive for the machine into `$work/$archive` and stop unless its SHA-256 is
 * the pinned one: they pick the archive from `$system` (system.ts's systemLine: `uname`, and on Linux its C library), and
 * a machine with none stops before anything is downloaded, naming the targets there are archives for; they fetch it
 * from `release` with the system's own curl (`system_program`, and Windows' own curl under Git for Windows), reading no
 * curl configuration file (`--disable`, which curl takes only as its first argument), over https, and
 * compare its SHA-256 with the pin before anything else reads it. They expect `$work`, a folder of the script's own.
 */
function checkedDownload(what: string, release: string, archives: Archives): string[] {
  const rows = targetsOf(archives).map(([target, patterns]) => `${patterns}) archive=${archives[target]!.file} pinned=${archives[target]!.sha256} ;;`);
  return [
    `case "$system" in ${rows.join(" ")} *) echo "${what} has no build for this machine ($system), so nothing was installed: pdd-kit installs it on ${Object.keys(archives).join(", ")}" >&2; exit 1 ;; esac`,
    `case "$system" in MINGW* | MSYS*) curl="$(system_run cygpath -u -S)/curl.exe" ;; *) curl="$(system_program curl)" || { echo "there is no curl in the system's folders, so nothing was installed" >&2; exit 1; } ;; esac`,
    `"$curl" --disable --proto '=https' --tlsv1.2 -sSfL -o "$work/$archive" "${release}/$archive"`,
    'sum="$(system_run sha256sum "$work/$archive" 2>/dev/null || system_run shasum -a 256 "$work/$archive")"',
    `[ "\${sum%% *}" = "$pinned" ] || { echo "$archive has SHA-256 \${sum%% *}, not the $pinned pdd-kit pins, so nothing was installed" >&2; exit 1; }`,
  ];
}

/**
 * The shell line that unsets every variable in the environment whose name is one of `names` in any case, as Windows reads
 * names. It lists and matches the names in the C locale, where case is ASCII's whatever locale the shell runs in: in a
 * Turkish one, `i` isn't `I` in another case. The commands after it keep the shell's locale. awk lists the names from
 * ENVIRON, so the script holds only names, never a value, and a trace of it shows no secret the environment holds. It
 * stops when awk or grep fails, even after part of its output, rather than go on with a spelling it couldn't see; only
 * grep's "no match" goes on.
 */
const unsetEverySpelling = (names: readonly string[]) => {
  const refuse = `{ printf '%s\\n' "the environment's variable names can't be read, so elan didn't run and downloaded nothing" >&2; exit 1; }`;
  return [
    `spelling_names="$(LC_ALL=C system_run awk 'BEGIN { for (name in ENVIRON) print name }')" || ${refuse}`,
    `spelling_status=0; spelled="$(printf '%s\\n' "$spelling_names" | LC_ALL=C system_run grep -ixE '${names.join("|")}')" || spelling_status=$?`,
    `[ "$spelling_status" -le 1 ] || ${refuse}`,
    'for name in $spelled; do unset "$name"; done',
  ].join("; ");
};

/**
 * The lines that settle the elan home and export it as ELAN_HOME, so every later line and every elan and lake they run
 * use the one folder these lines checked, and nothing derives it again after a `cd`. elan 4.4.0 joins a present
 * ELAN_HOME, an empty one included, to the folder each of its commands runs in (`elan_home`, src/elan-utils/src/utils.rs),
 * so a relative or empty one names a different folder in each Lake package. With no ELAN_HOME the home is HOME's `.elan`.
 * The path must be absolute by the rules of the system the script runs on: it starts with `/` on Linux and macOS; under
 * Git for Windows, `cygpath -w` gives it as Windows names it, and it starts with a drive letter and a separator, or is a
 * UNC path with both a server and a share. They stop on an empty one, a relative one, one with a control character, which a GITHUB_PATH line can't
 * carry, and one with PATH's separator (`:`, or `;` on Windows), which would split the toolchain's folder on PATH, naming
 * the variable. `pinnedLeanInstalled` applies the same rules. Before they export ELAN_HOME, they remove every other
 * spelling of it, such as `Elan_Home`, which Windows reads as the same name. They set `elan_dir` to the same folder as the
 * shell's own tools spell it, for the lines after them.
 */
function elanHomeLines(): string[] {
  const refuse = (what: string) => `{ printf '%s\\n' "${what}, so elan didn't run and downloaded nothing: set ELAN_HOME to an absolute path" >&2; exit 1; }`;
  return [
    'case "$(system_run uname -s)" in MINGW* | MSYS* | CYGWIN*) windows=1 ;; *) windows= ;; esac',
    'if [ -n "${ELAN_HOME+set}" ]; then elan_home="$ELAN_HOME"; named=ELAN_HOME; else elan_home="${HOME:-}"; named=HOME; fi',
    `case "$named:$elan_home" in ELAN_HOME:) ${refuse(homeRefusals.emptyElanHome)} ;; HOME:) ${refuse(homeRefusals.emptyHome)} ;; *[[:cntrl:]]*) ${refuse(`$named ${homeRefusals.control}`)} ;; esac`,
    '[ -z "$windows" ] || elan_home="$(system_run cygpath -w "$elan_home")"',
    `case "$windows:$elan_home" in :/*:*) ${refuse(`$named ${homeRefusals.separator}`)} ;; :/*) ;; 1:*";"*) ${refuse(`$named ${homeRefusals.separator}`)} ;; 1:[A-Za-z]:[/\\\\]* | 1:\\\\\\\\[!/\\\\]*[/\\\\][!/\\\\]*) ;; *) ${refuse(`$named ${homeRefusals.relative}`)} ;; esac`,
    'if [ "$named" = ELAN_HOME ]; then :; elif [ -n "$windows" ]; then elan_home="$elan_home\\.elan"; else elan_home="$elan_home/.elan"; fi',
    // Every other spelling of ELAN_HOME goes before the one checked is exported: a shell tells them apart, but Windows
    // reads names in any case, so elan there could read another.
    unsetEverySpelling(["ELAN_HOME"]),
    'ELAN_HOME="$elan_home"',
    "export ELAN_HOME",
    // The same folder as this shell's own tools spell it, for the lines after these: under Git for Windows, cygpath -u's
    // spelling of the one ELAN_HOME exported.
    'if [ -n "$windows" ]; then elan_dir="$(system_run cygpath -u "$ELAN_HOME")"; else elan_dir="$ELAN_HOME"; fi',
  ];
}

/** What `elanHomeLines` and `pinnedLeanInstalled` say when they refuse a home, after the variable's name where it has none. */
const homeRefusals = {
  emptyElanHome: "ELAN_HOME is set but empty, which elan reads as the folder each command runs in",
  emptyHome: "ELAN_HOME isn't set and HOME is empty",
  control: "holds a control character",
  relative: "isn't an absolute path on this system, and elan reads a relative one from the folder each command runs in",
  separator: "holds PATH's separator, which the pinned toolchain's folder can't carry on PATH",
};

/**
 * The shell script that installs the pinned elan, `elanPin`, the way elan's own elan-init.sh does at that release: it
 * downloads the release's archive for the machine, checked as `checkedDownload` checks it, unpacks the one `elan-init`
 * in it and runs `elan-init -y --default-toolchain none`. It leaves an elan already on PATH as it is. Under GitHub Actions
 * it adds elan's bin folder to `$GITHUB_PATH`, as Windows names it on Windows, so the steps after it find `elan` and
 * `lake`. It is one command a line, so `.join("\n")` is the script.
 */
export function elanInstallLines(): string[] {
  // elan is installed only to run the pinned Lean: on a machine Lean has no build for, such as a Linux whose C library
  // is musl, it stops first, before it downloads anything.
  return [
    "set -eu",
    systemProgramLine,
    systemLine,
    buildGuardLine(`Lean ${leanToolchainPin.version}`, Object.keys(leanToolchainPin.archives), targetsOf(leanToolchainPin.archives)),
    "if command -v elan >/dev/null; then exit 0; fi",
    ...elanHomeLines(),
    'work="$(system_run mktemp -d)"',
    "trap 'system_run rm -rf \"$work\"' EXIT",
    ...checkedDownload(`elan ${elanPin.version}`, `https://github.com/leanprover/elan/releases/download/v${elanPin.version}`, elanPin.archives),
    'system_run mkdir "$work/elan"',
    ...findUnzipLines(),
    `case "$archive" in *.zip) ${unzipLine('"$work/$archive"', '"$work/elan"')} ;; *) system_run tar -xzf "$work/$archive" -C "$work/elan" ;; esac`,
    'init="$work/elan/elan-init"',
    '[ -f "$init" ] || init="$init.exe"',
    '"$init" -y --default-toolchain none',
    'bin="$elan_dir/bin"',
    'case "$system" in MINGW* | MSYS*) bin="$(system_run cygpath -w "$bin")" ;; esac',
    `[ -z "\${GITHUB_PATH:-}" ] || printf '%s\\n' "$bin" >> "$GITHUB_PATH"`,
  ];
}

/**
 * The shell script that installs the pinned Lean toolchain, `leanToolchainPin`, where elan looks for it, so elan never
 * downloads it: elan names the toolchain `leanprover/lean4:v4.34.0` the folder `leanprover--lean4---v4.34.0` under its
 * `toolchains` (`Toolchain::from`, src/elan/toolchain.rs at elan 4.4.0), and runs a toolchain whose folder is there
 * without installing it (`exists`, `install_from_dist_if_not_installed`). The script downloads the release's zip for the
 * machine, checked as `checkedDownload` checks it, into a folder it makes beside that one, unzips it there, and moves its
 * one toolchain folder, which must hold `bin/lean`, into place: it gives the folder elan's name inside its own folder,
 * then moves it into `toolchains`. That move fails when a folder of the name is there and holds anything, on Linux, macOS
 * and Windows alike, so the run never writes into a folder another install made. A toolchain folder already there is
 * left as it is, and so is everything in it. When another install puts one there between the run's look and its move,
 * the run uses it if it holds `bin/lean`, and stops otherwise. It runs no elan, so it needs none on PATH. It is one
 * command a line, so `.join("\n")` is the script.
 */
export function leanToolchainInstallLines(): string[] {
  return [
    "set -eu",
    systemProgramLine,
    ...elanHomeLines(),
    'toolchains="$elan_dir/toolchains"',
    `dest="$toolchains/${elanToolchainFolder(leanToolchainPin.toolchain)}"`,
    'if [ -e "$dest" ]; then exit 0; fi',
    systemLine,
    'system_run mkdir -p "$toolchains"',
    'work="$(system_run mktemp -d "$toolchains/.pdd-kit-lean.XXXXXX")"',
    "trap 'system_run rm -rf \"$work\"' EXIT",
    ...checkedDownload(`Lean ${leanToolchainPin.version}`, `https://github.com/leanprover/lean4/releases/download/v${leanToolchainPin.version}`, leanToolchainPin.archives),
    ...findUnzipLines(),
    unzipLine('"$work/$archive"', '"$work/lean"'),
    'set -- "$work/lean"/*',
    '[ "$#" = 1 ] && { [ -f "$1/bin/lean" ] || [ -f "$1/bin/lean.exe" ]; } || { echo "$archive holds no one toolchain folder with bin/lean, so nothing was installed" >&2; exit 1; }',
    'system_run mkdir "$work/place"',
    'system_run mv "$1" "$work/place/${dest##*/}"',
    `system_run mv "$work/place/\${dest##*/}" "$toolchains/" 2>/dev/null || { [ -f "$dest/bin/lean" ] || [ -f "$dest/bin/lean.exe" ]; } || { printf '%s\\n' "the toolchain couldn't be moved to $dest, and no toolchain with bin/lean is there, so nothing was installed" >&2; exit 1; }`,
  ];
}


/**
 * The shell lines that let elan run only the pinned Lean toolchain, never one it would download. elan 4.4.0 downloads
 * any toolchain it selects that isn't installed, with no checksum and no setting that turns that off
 * (`Cfg::find_override_toolchain_or_default`, src/elan/config.rs, and `Toolchain::install_from_dist_if_not_installed`,
 * src/elan/toolchain.rs). So these lines settle the elan home as `elanHomeLines` does and export it, and stop unless the
 * pinned toolchain's `bin` there holds an executable `lean` and `lake` under this system's names (`lean.exe` and
 * `lake.exe` under Git for Windows). They set LAKE and LEAN to those programs' absolute paths: the commands after them
 * run `"$LAKE"` (and `"$LAKE" env "$LEAN"` where they need Lake's environment), never a `lake` or `lean` PATH names, so
 * an unusable pinned program can't fall through to another. They remove every spelling of ELAN_TOOLCHAIN and of each of
 * `leanOverrides`, the variables Lake reads to pick a toolchain or a program, then set the pinned toolchain's own, as
 * `pinnedLeanChildEnvironment` does: LAKE_OVERRIDE_LEAN false, so Lake uses the Lean beside it, LEAN and LEAN_SYSROOT the
 * pinned lean and toolchain folder, and ELAN empty, so Lake starts no elan. They put that `bin` first on PATH, for the tools the pinned lake starts itself, and export `ELAN_TOOLCHAIN` naming the
 * toolchain, which elan takes before any directory override or lean-toolchain file (`Cfg::find_override`) should anything
 * still ask elan.
 */
export function pinnedLeanLines(): string[] {
  return [
    systemProgramLine,
    ...elanHomeLines(),
    `lean_home="$elan_dir/toolchains/${elanToolchainFolder(leanToolchainPin.toolchain)}"`,
    'lean_bin="$lean_home/bin"',
    'if [ -n "$windows" ]; then exe=.exe; else exe=; fi',
    'LAKE="$lean_bin/lake$exe"',
    'LEAN="$lean_bin/lean$exe"',
    `{ [ -f "$LAKE" ] && [ -x "$LAKE" ] && [ -f "$LEAN" ] && [ -x "$LEAN" ]; } || { printf '%s\\n' "${missingLean("$lean_home")}" >&2; exit 1; }`,
    // Every spelling of ELAN_TOOLCHAIN and of each variable Lake reads to pick a toolchain or a program goes (Windows reads
    // names in any case), then the pinned toolchain's own, as pinnedLeanChildEnvironment gives them.
    unsetEverySpelling(["ELAN_TOOLCHAIN", ...leanOverrides]),
    'LAKE_OVERRIDE_LEAN=false',
    'LEAN="$lean_bin/lean$exe"',
    'LEAN_SYSROOT="$lean_home"',
    "ELAN=",
    "export LAKE_OVERRIDE_LEAN LEAN LEAN_SYSROOT ELAN",
    'PATH="$lean_bin:$PATH"',
    "export PATH",
    `ELAN_TOOLCHAIN=${leanToolchainPin.toolchain}`,
    "export ELAN_TOOLCHAIN",
  ];
}

/** The toolchain names a refusal prints as they are: any other text a lean-toolchain holds is the repository's, never printed. */
const toolchainName = /^leanprover\/lean4:v[0-9]+\.[0-9]+\.[0-9]+(-rc[0-9]+)?$/;

/**
 * The shell lines that stop unless the Lake package in the current folder names the pinned toolchain in its
 * lean-toolchain, so a package that asks for another toolchain is never built with the pinned one in its place, nor
 * handed to elan to download. The refusal prints what the file names only when it is a toolchain name
 * (`toolchainName`), and the folder with its control characters taken out, so a repository's text can't start a line of
 * its own in a CI log.
 */
export function pinnedLeanPackageLines(): string[] {
  const refusal = (says: string) => `printf '%s\\n' "$here/lean-toolchain ${says}, the toolchain PDD Kit pins and checks, so elan didn't run and downloaded nothing: name ${leanToolchainPin.toolchain} there" >&2`;
  return [
    `named="$(system_run sed -n '1s/[[:space:]]*$//p' lean-toolchain 2>/dev/null || :)"`,
    `[ "$named" = ${leanToolchainPin.toolchain} ] || { here="$(pwd | system_run tr -d '[:cntrl:]')"; if printf '%s\\n' "$named" | system_run grep -Eqx '${toolchainName.source.slice(1, -1).replaceAll("\\/", "/")}'; then ${refusal(`names $named, not ${leanToolchainPin.toolchain}`)}; else ${refusal(`doesn't name ${leanToolchainPin.toolchain}`)}; fi; exit 1; }`,
  ];
}

/**
 * The variables Lake reads, at the pinned Lean, to pick a toolchain or a program it runs, besides PATH, ELAN_HOME and
 * ELAN_TOOLCHAIN: `findInstall?`, `findLeanInstall?`, `findLakeInstall?` and `findElanInstall?`, and `LeanInstall.get`'s
 * `findAr` and `setCc`, in Lake's Config/InstallPath.lean, and `getCurl` in Util/Url.lean.
 */
export const leanOverrides = ["LAKE_OVERRIDE_LEAN", "LEAN", "LEAN_SYSROOT", "LAKE_HOME", "ELAN", "LEAN_CC", "LEAN_AR", "CURL"] as const;

/** The pinned toolchain as a check found it: the elan home, the toolchain's folder, its `bin`, and its lean. */
export type PinnedToolchain = { home: string; folder: string; bin: string; lean: string };

/**
 * The environment for every Lean and Lake process pdd-kit starts: `env` without any spelling of PATH, ELAN_HOME,
 * ELAN_TOOLCHAIN or `leanOverrides` (Windows reads names in any case), then the pinned toolchain's own: its `bin` first
 * on PATH, ELAN_HOME the home checked, ELAN_TOOLCHAIN naming it, LAKE_OVERRIDE_LEAN false, so Lake uses the Lean beside
 * it, LEAN and LEAN_SYSROOT that lean and the toolchain's folder, and ELAN empty, so Lake starts no elan.
 */
export function pinnedLeanChildEnvironment(env: NodeJS.ProcessEnv, pinned: PinnedToolchain, platform: NodeJS.Platform = process.platform): NodeJS.ProcessEnv & { ELAN_HOME: string; ELAN_TOOLCHAIN: string } {
  const replaced = new Set<string>(["PATH", "ELAN_HOME", "ELAN_TOOLCHAIN", ...leanOverrides]);
  const pathKey = Object.keys(env).find(key => key.toUpperCase() === "PATH") ?? "PATH";
  const path = [pinned.bin, ...env[pathKey] ? [env[pathKey]] : []].join(platform === "win32" ? ";" : ":");
  const kept = Object.fromEntries(Object.entries(env).filter(([key]) => !replaced.has(key.toUpperCase())));
  return {
    ...kept,
    [pathKey]: path, ELAN_HOME: pinned.home, ELAN_TOOLCHAIN: leanToolchainPin.toolchain,
    LAKE_OVERRIDE_LEAN: "false", LEAN: pinned.lean, LEAN_SYSROOT: pinned.folder, ELAN: "",
  };
}

/** What a check says when the pinned toolchain isn't in `folder` with an executable `bin/lean` and `bin/lake`. */
const missingLean = (folder: string) => `Lean ${leanToolchainPin.version} isn't where elan finds it (${folder}), so elan didn't run and downloaded nothing: install it with PDD Kit's pinned Lean install first`;

/**
 * The pinned Lean toolchain in the elan home `env` names, by the rules `elanHomeLines` applies on `platform`: the
 * absolute paths of its own `lake` and `lean`, which every `lake` and `lake env lean` pdd-kit runs are, and the
 * environment `pinnedLeanChildEnvironment` makes from `env` for that toolchain, with ELAN_HOME the home checked,
 * normalized. Or why Lean
 * mustn't run: the home is empty, relative on this system, or holds a control character or PATH's separator, or the
 * toolchain's `bin` doesn't hold an executable `lean` and `lake` there under this system's names. It never falls back to a
 * lake on PATH.
 */
export async function pinnedLeanInstalled(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): Promise<PinnedLean> {
  const windows = platform === "win32";
  const paths = windows ? win32 : posix;
  const named = env.ELAN_HOME !== undefined ? "ELAN_HOME" : "HOME";
  const given = env.ELAN_HOME ?? env.HOME ?? (windows ? homedir() : "");
  const refuse = (what: string) => ({ problem: `${what}, so elan didn't run and downloaded nothing: set ELAN_HOME to an absolute path` });
  if (given === "") return refuse(named === "ELAN_HOME" ? homeRefusals.emptyElanHome : homeRefusals.emptyHome);
  if (/[\x00-\x1f\x7f]/.test(given)) return refuse(`${named} ${homeRefusals.control}`);
  // Fully qualified once normalized: a drive's root, or a UNC path with a server and a share, on Windows.
  const normalized = paths.normalize(given);
  if (!(windows ? /^([A-Za-z]:\\|\\\\[^\\]+\\[^\\]+)/.test(normalized) : normalized.startsWith("/"))) return refuse(`${named} ${homeRefusals.relative}`);
  if (normalized.includes(windows ? ";" : ":")) return refuse(`${named} ${homeRefusals.separator}`);
  const home = named === "ELAN_HOME" ? normalized : paths.join(normalized, ".elan");
  const folder = paths.join(home, "toolchains", elanToolchainFolder(leanToolchainPin.toolchain));
  const bin = paths.join(folder, "bin");
  const program = (name: string) => paths.join(bin, windows ? `${name}.exe` : name);
  const runnable = async (path: string) => (await stat(path).catch(() => undefined))?.isFile() === true && (windows || await access(path, constants.X_OK).then(() => true, () => false));
  if (!await runnable(program("lean")) || !await runnable(program("lake"))) return { problem: missingLean(folder) };
  return { lake: program("lake"), lean: program("lean"), env: pinnedLeanChildEnvironment(env, { home, folder, bin, lean: program("lean") }, platform) };
}

/**
 * How lake or lean may run, as `pinnedLeanInstalled` and `pinnedLeanEnvironment` say: the pinned toolchain's own `lake`
 * and `lean`, by absolute path, and the environment to run them with, or why not.
 */
export type PinnedLean = { lake: string; lean: string; env: NodeJS.ProcessEnv & { ELAN_HOME: string; ELAN_TOOLCHAIN: string } } | { problem: string };

/**
 * The environment to run lake or lean with in the Lake package at `dir`, as `pinnedLeanLines` and
 * `pinnedLeanPackageLines` allow it: `pinnedLeanInstalled`'s, once the package's lean-toolchain names the pinned
 * toolchain. Or why elan mustn't run there. Like the shell lines, it prints what the file names only when it is a
 * toolchain name, and the path with its control characters taken out.
 */
export async function pinnedLeanEnvironment(dir: string, env: NodeJS.ProcessEnv = process.env): Promise<PinnedLean> {
  const file = (process.platform === "win32" ? win32 : posix).join(dir, "lean-toolchain");
  const named = (await readFile(file, "utf8").catch(() => "")).split("\n")[0]!.trimEnd();
  if (named !== leanToolchainPin.toolchain) {
    const shown = file.replace(/[\x00-\x1f\x7f]/g, "");
    const says = toolchainName.test(named) ? `names ${named}, not ${leanToolchainPin.toolchain}` : `doesn't name ${leanToolchainPin.toolchain}`;
    return { problem: `${shown} ${says}, the toolchain PDD Kit pins and checks, so elan didn't run and downloaded nothing: name ${leanToolchainPin.toolchain} there` };
  }
  return pinnedLeanInstalled(env, process.platform);
}
