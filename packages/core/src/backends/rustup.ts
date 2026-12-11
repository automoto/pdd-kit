import { platformOf, ToolInstallStop } from "./install.ts";
import { patternsOf, platformsText, systemLine, systemProgramLine } from "./system.ts";
import type { Command } from "./types.ts";
import { onPath } from "./verus/account.ts";
import { rustupPin } from "./verus/release.ts";

/** A rustup release's `rustup-init` for each platform pdd-kit installs rustup on, as {@link rustupPin} pins it. */
export interface RustupInitPin {
  version: string;
  init: Readonly<Record<string, { readonly triple: string; readonly sha256: string }>>;
}

/**
 * The `rustup-init` `pin` holds for a platform and architecture as Node names them, on a musl Linux its musl build (see
 * system.ts), or undefined when it holds none.
 */
export function pinnedRustupInit(platform: string = process.platform, arch: string = process.arch, pin: RustupInitPin = rustupPin) {
  const key = platformOf(platform as NodeJS.Platform, arch as NodeJS.Architecture);
  return Object.hasOwn(pin.init, key) ? pin.init[key] : undefined;
}

/**
 * The shell lines that install rustup where `needs` (rustup, or cargo) isn't on PATH, with `pin`'s `rustup-init` for the
 * machine they run on, which they read from `uname` and, on Linux, its C library (system.ts's systemLine), so the same
 * lines serve a CI runner and a person's machine, whichever wrote them. A machine `pin` has no `rustup-init` for, such as
 * a Linux whose C library is musl, stops them before anything is downloaded, naming the platforms it has one for. They download it into a
 * folder mktemp makes, run it only when its SHA-256 is the one `pin` lists for that machine, and run it as rustup's own
 * install script does: `-y --no-modify-path --default-toolchain <defaultToolchain>`. Every program they run is the
 * system's own (system.ts's `system_run`, and Windows' own curl under Git for Windows), never one PATH names, and curl reads no
 * configuration file but the address it is given on its standard input, so no program's arguments ever hold it.
 * RUSTUP_UPDATE_ROOT names a mirror in static.rust-lang.org/rustup's layout, as it does for rustup's own install script,
 * which the checksum holds to as well: an https:// address that names a host, or a file:// one, with no user or
 * password and no control character, or they stop before curl starts. In a GitHub Actions job, the folder rustup
 * installs to is added to the job's later steps' PATH (GITHUB_PATH), as a Windows path on Windows, where
 * `--no-modify-path` leaves it off.
 */
export function rustupInstallLines(needs: "rustup" | "cargo", defaultToolchain: string, pin: RustupInitPin = rustupPin): string[] {
  const inits = patternsOf(Object.keys(pin.init)).map(([platform, patterns]) => `${patterns}) triple=${pin.init[platform]!.triple} pinned=${pin.init[platform]!.sha256} ;;`);
  return [
    `command -v ${needs} >/dev/null 2>&1 || (`,
    "set -eu",
    systemProgramLine,
    `version=${pin.version}`,
    'root="${RUSTUP_UPDATE_ROOT:-https://static.rust-lang.org/rustup}"',
    `case "$root" in https://* | file://*) ;; *) echo "RUSTUP_UPDATE_ROOT isn't an https:// or file:// address, so nothing was installed" >&2; exit 1 ;; esac`,
    `case "$root" in *[[:cntrl:]]*) echo "RUSTUP_UPDATE_ROOT holds a control character, so nothing was installed" >&2; exit 1 ;; esac`,
    // A query the mirror needs, such as a token, goes after the file's path; the address before it names the host.
    `case "$root" in *'?'*) query="?\${root#*'?'}"; root="\${root%%'?'*}" ;; *) query= ;; esac`,
    'authority="${root#*://}"',
    'authority="${authority%%/*}"',
    `case "$authority" in *@*) echo "RUSTUP_UPDATE_ROOT names a user or password, so nothing was installed: name a mirror that needs none" >&2; exit 1 ;; esac`,
    `case "$root" in https://*) [ -n "$authority" ] || { echo "RUSTUP_UPDATE_ROOT names no host after https://, so nothing was installed" >&2; exit 1; } ;; esac`,
    systemLine,
    `case "$system" in ${inits.join(" ")} *) echo "rustup $version has no build for this machine ($system), so nothing was installed: pdd-kit installs it on ${platformsText(Object.keys(pin.init))}. Install rustup yourself, then run this again" >&2; exit 1 ;; esac`,
    // Git for Windows' own folders hold no curl: Windows' is the system's own there.
    `case "$system" in MINGW* | MSYS*) exe=.exe; curl="$(system_run cygpath -u -S)/curl.exe" ;; *) exe=; curl="$(system_program curl)" || { echo "there is no curl in the system's folders, so nothing was installed" >&2; exit 1; } ;; esac`,
    'work="$(system_run mktemp -d)"',
    "trap 'system_run rm -rf \"$work\"' EXIT",
    'init="$work/rustup-init$exe"',
    // The address goes to curl on its standard input, as its configuration, quoted as curl's configuration quotes a value,
    // so no program's arguments ever hold any part of it.
    `url="$(printf '%s' "$root/archive/$version/$triple/rustup-init$exe$query" | system_run sed -e 's/[\\\\"]/\\\\&/g')"`,
    `printf 'url = "%s"\\n' "$url" | "$curl" --disable --config - --proto '=https,file' --tlsv1.2 -sSfL -o "$init"`,
    'sum="$(system_run sha256sum "$init" 2>/dev/null || system_run shasum -a 256 "$init")"',
    `[ "\${sum%% *}" = "$pinned" ] || { echo "rustup-init $version for $triple has SHA-256 \${sum%% *}, not the $pinned pdd-kit pins, so it didn't run" >&2; exit 1; }`,
    'system_run chmod +x "$init"',
    `"$init" -y --no-modify-path --default-toolchain ${defaultToolchain}`,
    // GitHub Actions reads GITHUB_PATH as Windows paths on a Windows runner.
    `if [ -n "\${GITHUB_PATH:-}" ]; then bin="\${CARGO_HOME:-$HOME/.cargo}/bin"; if [ -n "$exe" ]; then bin="$(system_run cygpath -w "$bin")"; fi; printf '%s\\n' "$bin" >> "$GITHUB_PATH"; fi`,
    ")",
  ];
}

/**
 * {@link rustupInstallLines} as one command: rustup installed from the pinned `rustup-init` where `needs` isn't on PATH.
 * `before` are lines it runs first, such as the guard of the tool rustup is installed for (see system.ts's
 * buildGuardLine), which stops it on a machine that tool has no build for.
 */
export const rustupInstall = (needs: "rustup" | "cargo", defaultToolchain: string, before: readonly string[] = []): Command => ({ argv: ["sh", "-c", [...before, ...rustupInstallLines(needs, defaultToolchain)].join("\n")], lock: { tool: "rustup", version: rustupPin.version } });

/**
 * Stops `tool`'s install before any of its commands runs where it would need `rustup-init` and pdd-kit pins none for this
 * machine: `needs` isn't on PATH, and {@link rustupPin} has no `rustup-init` for the platform and architecture Node runs on.
 */
export function requirePinnedRustup(tool: string, version: string, needs: "rustup" | "cargo", env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, arch: string = process.arch, pin: RustupInitPin = rustupPin): void {
  if (pinnedRustupInit(platform, arch, pin) !== undefined || onPath(needs, env, platform) !== undefined) return;
  throw new ToolInstallStop(tool, version, `${tool} ${version} needs ${needs}, which isn't on PATH, and pdd-kit pins no rustup-init of rustup ${pin.version} for ${platformOf(platform, arch as NodeJS.Architecture)}, so nothing was installed: install rustup, then run this again.`);
}
