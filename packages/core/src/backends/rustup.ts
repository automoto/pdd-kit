import { ToolInstallStop } from "./install.ts";
import type { Command } from "./types.ts";
import { onPath } from "./verus/account.ts";
import { rustupPin } from "./verus/release.ts";

/** A rustup release's `rustup-init` for each platform pdd-kit installs rustup on, as {@link rustupPin} pins it. */
export interface RustupInitPin {
  version: string;
  init: Readonly<Record<string, { readonly triple: string; readonly sha256: string }>>;
}

/**
 * What `uname -s` and `uname -m` print, joined by a dash, on each platform, as `case` patterns, in the order they are
 * tried. On Windows they are Git for Windows' or MSYS2's, whose `uname -s` reads like `MINGW64_NT-10.0-26100`. On an
 * ARM64 Windows it runs as x86_64 and says so in `uname -m`, but `uname -s` ends in `-ARM64`, so ARM64 is tried first.
 */
const unamePatterns: readonly (readonly [string, string])[] = [
  ["linux-x64", "Linux-x86_64"],
  ["linux-arm64", "Linux-aarch64 | Linux-arm64"],
  ["darwin-arm64", "Darwin-arm64"],
  ["darwin-x64", "Darwin-x86_64"],
  ["win32-arm64", "MINGW*-ARM64-* | MSYS*-ARM64-* | MINGW*-aarch64 | MSYS*-aarch64"],
  ["win32-x64", "MINGW*-x86_64 | MSYS*-x86_64"],
];

/** The `rustup-init` `pin` holds for a platform and architecture as Node names them, or undefined when it holds none. */
export function pinnedRustupInit(platform: string = process.platform, arch: string = process.arch, pin: RustupInitPin = rustupPin) {
  const key = `${platform}-${arch}`;
  return Object.hasOwn(pin.init, key) ? pin.init[key] : undefined;
}

/**
 * The shell lines that install rustup where `needs` (rustup, or cargo) isn't on PATH, with `pin`'s `rustup-init` for the
 * machine they run on, which they read from `uname`, so the same lines serve a CI runner and a person's machine, whichever
 * wrote them. A machine `pin` has no `rustup-init` for stops them before anything is downloaded. They download it into a
 * folder mktemp makes, run it only when its SHA-256 is the one `pin` lists for that machine, and run it as rustup's own
 * install script does: `-y --no-modify-path --default-toolchain <defaultToolchain>`. Every program they run is the
 * system's own (`command -p`, and Windows' own curl under Git for Windows), never one PATH names, and curl reads no
 * configuration file but the address it is given on its standard input, so no program's arguments ever hold it.
 * RUSTUP_UPDATE_ROOT names a mirror in static.rust-lang.org/rustup's layout, as it does for rustup's own install script,
 * which the checksum holds to as well: an https:// address that names a host, or a file:// one, with no user or
 * password and no control character, or they stop before curl starts. In a GitHub Actions job, the folder rustup
 * installs to is added to the job's later steps' PATH (GITHUB_PATH), as a Windows path on Windows, where
 * `--no-modify-path` leaves it off.
 */
export function rustupInstallLines(needs: "rustup" | "cargo", defaultToolchain: string, pin: RustupInitPin = rustupPin): string[] {
  const inits = unamePatterns.flatMap(([platform, patterns]) => {
    const init = pinnedRustupInit(...(platform.split("-") as [string, string]), pin);
    return init === undefined ? [] : [`${patterns}) triple=${init.triple} pinned=${init.sha256} ;;`];
  });
  return [
    `command -v ${needs} >/dev/null 2>&1 || (`,
    "set -eu",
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
    'system="$(command -p uname -s)-$(command -p uname -m)"',
    `case "$system" in ${inits.join(" ")} *) echo "pdd-kit pins no rustup-init of rustup $version for this machine ($system), so nothing was installed: install rustup, then run this again" >&2; exit 1 ;; esac`,
    // Git for Windows' own folders hold no curl: Windows' is the system's own there.
    `case "$system" in MINGW* | MSYS*) exe=.exe; curl="$(command -p cygpath -u -S)/curl.exe" ;; *) exe=; curl="$(command -p -v curl)" || { echo "there is no curl in the system's folders, so nothing was installed" >&2; exit 1; } ;; esac`,
    'work="$(command -p mktemp -d)"',
    "trap 'command -p rm -rf \"$work\"' EXIT",
    'init="$work/rustup-init$exe"',
    // The address goes to curl on its standard input, as its configuration, quoted as curl's configuration quotes a value,
    // so no program's arguments ever hold any part of it.
    `url="$(printf '%s' "$root/archive/$version/$triple/rustup-init$exe$query" | command -p sed -e 's/[\\\\"]/\\\\&/g')"`,
    `printf 'url = "%s"\\n' "$url" | "$curl" --disable --config - --proto '=https,file' --tlsv1.2 -sSfL -o "$init"`,
    'sum="$(command -p sha256sum "$init" 2>/dev/null || command -p shasum -a 256 "$init")"',
    `[ "\${sum%% *}" = "$pinned" ] || { echo "rustup-init $version for $triple has SHA-256 \${sum%% *}, not the $pinned pdd-kit pins, so it didn't run" >&2; exit 1; }`,
    'command -p chmod +x "$init"',
    `"$init" -y --no-modify-path --default-toolchain ${defaultToolchain}`,
    // GitHub Actions reads GITHUB_PATH as Windows paths on a Windows runner.
    `if [ -n "\${GITHUB_PATH:-}" ]; then bin="\${CARGO_HOME:-$HOME/.cargo}/bin"; if [ -n "$exe" ]; then bin="$(command -p cygpath -w "$bin")"; fi; printf '%s\\n' "$bin" >> "$GITHUB_PATH"; fi`,
    ")",
  ];
}

/** {@link rustupInstallLines} as one command: rustup installed from the pinned `rustup-init` where `needs` isn't on PATH. */
export const rustupInstall = (needs: "rustup" | "cargo", defaultToolchain: string): Command => ({ argv: ["sh", "-c", rustupInstallLines(needs, defaultToolchain).join("\n")] });

/**
 * Stops `tool`'s install before any of its commands runs where it would need `rustup-init` and pdd-kit pins none for this
 * machine: `needs` isn't on PATH, and {@link rustupPin} has no `rustup-init` for the platform and architecture Node runs on.
 */
export function requirePinnedRustup(tool: string, version: string, needs: "rustup" | "cargo", env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, arch: string = process.arch, pin: RustupInitPin = rustupPin): void {
  if (pinnedRustupInit(platform, arch, pin) !== undefined || onPath(needs, env, platform) !== undefined) return;
  throw new ToolInstallStop(tool, version, `${tool} ${version} needs ${needs}, which isn't on PATH, and pdd-kit pins no rustup-init of rustup ${pin.version} for ${platform}-${arch}, so nothing was installed: install rustup, then run this again.`);
}
