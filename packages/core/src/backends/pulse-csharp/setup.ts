import { join } from "node:path";

import { sh } from "../../shell-lines.ts";
import { absolutePathLines } from "../path-program.ts";
import { posixSh } from "../sh.ts";
import { buildGuardLine, platformsText, systemLine, systemProgramLine } from "../system.ts";
import type { Command, ToolPin } from "../types.ts";

/** pal-csharp at the commit the design pins; it has no tags. */
export const palcsPin = { tool: "pal-csharp", version: "b569258c78f65366a5591f75f82b558d6f3f52db", source: "https://github.com/FStarLang/pal-csharp" } as const satisfies ToolPin;

/**
 * The F* pal-csharp builds from source by its own `tools/fstar-source.txt`: F* PR #4798 (native Pulse exceptions) at
 * `head`, with master's `merged` merged in by tools/install-fstar.sh under a fixed identity and date, the merge it
 * checks being `commit`, and Z3 5.3.0. `fstar.exe --version` names no nightly for it, which records the commit it built
 * in tools/fstar/version.txt. `z3Builds` is the Z3 5.3.0 build for each platform, as system.ts names it, that F*'s
 * `.scripts/get_fstar_z3.sh` at `head` downloads for that build, as pal-csharp's `make tools` runs it, with no `--kernel`
 * or `--arch`. There is none for a Linux whose C library is musl (its Linux builds need glibc), and none for Windows:
 * the script reads `uname -s` as Windows only under Cygwin, never under Git for Windows' sh, which pdd-kit runs, and has
 * no ARM64 Windows build. So pal-csharp can't be installed there.
 */
export const palcsFStar = {
    version: "pal-csharp's source build of F* PR #4798",
    commit: "b6b10e72d9cd42a56e5b09c25208de61119bf484",
    head: "dae442be92f59010232789ec9d4eb4ce6fce6a5e",
    merged: "b09d608ca5a580ceebbb3ffae3d8cad4bbbfaf69",
    z3: "5.3.0",
    z3Builds: {
        "linux-x64": "https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3_solver-5.3.0.0-py3-none-manylinux_2_27_x86_64.whl",
        "linux-arm64": "https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3-5.3.0-arm64-glibc-2.38.zip",
        "darwin-x64": "https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3-5.3.0-x64-osx-13.3.zip",
        "darwin-arm64": "https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3-5.3.0-arm64-osx-13.3.zip",
    },
} as const;

/**
 * The .NET SDK pdd-kit's own .NET projects build with (palcs, the trust account's TrustMarkers program, the il tool's stock
 * build, and the tool set's palcs), pinned in each one's global.json with no roll-forward. A user's own project builds
 * with whatever SDK its own global.json selects.
 */
export const palcsSdkPin = { tool: "dotnet-sdk", version: "10.0.405", source: "https://builds.dotnet.microsoft.com/dotnet/release-metadata/10.0/releases.json" } as const satisfies ToolPin;

/** The global.json pdd-kit writes in each .NET project of its own: `palcsSdkPin`'s SDK, and no other. */
export const sdkGlobalJson = `${JSON.stringify({ sdk: { version: palcsSdkPin.version, rollForward: "disable" } })}\n`;

/** Where pdd-setup and CI install the pinned SDK, as a shell word, for messages: its own folder in pdd-kit's tools folder, one per tool and version. */
export const dotnetSdkFolder = `"\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/${palcsSdkPin.tool}/${palcsSdkPin.version}"`;

/**
 * Shell lines that set `sdk` to that folder as tools-home.ts's `toolsHome` makes it: PDD_KIT_TOOLS_HOME without the
 * whitespace around it, else ~/.pdd-kit/tools when it is unset or blank, and absolute and normalized as `path.resolve` makes it;
 * and define `pinned_sdk`, which succeeds when `$sdk/dotnet --list-sdks`, run with the environment a build there gets
 * (`pinnedEnv`), exits 0 and lists the pinned SDK.
 */
const pinnedEnv = 'DOTNET_ROOT="$sdk" DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1';
const pinnedSdkLines = [
    'tools="${PDD_KIT_TOOLS_HOME:-}"',
    'tools="${tools#"${tools%%[![:space:]]*}"}"',
    'tools="${tools%"${tools##*[![:space:]]}"}"',
    '[ -n "$tools" ] || tools="$HOME/.pdd-kit/tools"',
    // Absolute from the real folder the script runs in, as Node's process.cwd() is, then as Node's path.resolve makes it:
    // each empty or `.` part dropped and each `..` taking away the part before it, never by following a link.
    'case "$tools" in (/*) ;; (*) tools="$(pwd -P)/$tools";; esac',
    `tools="$(IFS=/; set -f; norm=""; for part in $tools; do case "$part" in ("" | .) ;; (..) norm="\${norm%/*}";; (*) norm="$norm/$part";; esac; done; printf '%s' "\${norm:-/}")"`,
    `sdk="$tools/${palcsSdkPin.tool}/${palcsSdkPin.version}"`,
    // The listing read whole, as readers/dotnet-sdks.ts reads it: each line, trimmed, either blank or `<version> [<folder>]`,
    // and one of them the pinned version's; a line that is neither means the listing isn't taken.
    `listed_sdk() { awk '{ sub(/^[[:space:]]+/, ""); sub(/[[:space:]]+$/, "") } $0 != "" { if ($0 !~ /^[^[:space:]]+ \\[.+\\]$/) bad = 1; else if (index($0, "${palcsSdkPin.version} ") == 1) found = 1 } END { exit !(found && !bad) }'; }`,
    `pinned_sdk() { sdks="$(${pinnedEnv} "$sdk/dotnet" --list-sdks 2>/dev/null)" && printf '%s\\n' "$sdks" | listed_sdk; }`,
];

/**
 * Shell lines that set `dotnet` to the program pdd-kit's own .NET builds run: the pinned folder's, when it lists the
 * pinned SDK (`pinned_sdk`), with DOTNET_ROOT on that folder and no telemetry or first-run setup, so no other
 * installation's SDKs or workloads mix in; else `dotnet` from PATH, whose SDK the build's global.json then checks.
 */
const pinnedDotnetLines = [
    ...pinnedSdkLines,
    "if pinned_sdk; then",
    '    dotnet="$sdk/dotnet"',
    `    ${pinnedEnv}`,
    "    export DOTNET_ROOT DOTNET_CLI_TELEMETRY_OPTOUT DOTNET_SKIP_FIRST_TIME_EXPERIENCE",
    "else",
    "    dotnet=dotnet",
    "fi",
];

/**
 * Shell lines, after `d` names a pal-csharp checkout, that define `palcs`: palcs.dll run by the tools folder's dotnet when
 * that folder has the pinned SDK (`pinned_sdk`), so the framework-dependent program runs on the .NET runtime that folder
 * holds, whatever DOTNET_ROOT or an architecture's DOTNET_ROOT_<arch> names; else palcs's own launcher, on the
 * machine's runtime, as before.
 */
export const palcsLines = [
    ...pinnedSdkLines,
    'if pinned_sdk; then palcs_dotnet="$sdk/dotnet"; else palcs_dotnet=""; fi',
    'palcs() { if [ -n "$palcs_dotnet" ]; then "$palcs_dotnet" "$d/src/Pal.Tool/bin/Debug/net10.0/palcs.dll" "$@"; else "$d/src/Pal.Tool/bin/Debug/net10.0/palcs" "$@"; fi; }',
];

/**
 * The lines that stop pal-csharp's install first, before it downloads anything, on a machine its Z3 has no build for
 * (see palcsFStar), such as a Linux whose C library is musl.
 */
const palcsGuard = [systemProgramLine, systemLine, buildGuardLine(`pal-csharp's Z3 ${palcsFStar.z3}`, Object.keys(palcsFStar.z3Builds))];

/** Where pdd-setup checks pal-csharp out and builds it, under the project, git-ignored. */
export const palcsCheckout = ".pdd-kit/vendor/pal-csharp";

/** The opam switch pal-csharp's F* source build runs in, with the packages its CI installs. */
export const opamSwitch = "pal-csharp";
const opamPackages = ["ocamlfind", "batteries", "pprint", "ppx_deriving", "ppx_deriving_yojson", "stdint", "yojson", "zarith"];

/** The pieces of a pal-csharp checkout the commands use: the built `palcs`, the annotations assembly, the Pulse library with its checked files, the F* `make tools` installs and the Z3 in that install. */
export const palcsPaths = (home: string) => ({
    palcs: join(home, "src", "Pal.Tool", "bin", "Debug", "net10.0", "palcs"),
    palcsDll: join(home, "src", "Pal.Tool", "bin", "Debug", "net10.0", "palcs.dll"),
    annotations: join(home, "src", "Pal.Annotations", "bin", "Debug", "net10.0", "Pal.Annotations.dll"),
    library: join(home, "pulse"),
    libraryCache: join(home, "pulse", "_cache"),
    fstar: join(home, "tools", "fstar", "bin", "fstar.exe"),
    fstarVersion: join(home, "tools", "fstar", "version.txt"),
    z3: join(home, "tools", "fstar", "lib", "fstar", `z3-${palcsFStar.z3}`, "bin", "z3"),
});

export const pins: readonly ToolPin[] = [
    palcsPin,
    palcsSdkPin,
    { tool: "ocaml", version: "5.3.0, with opam's ocamlfind batteries pprint ppx_deriving ppx_deriving_yojson stdint yojson zarith", source: "https://opam.ocaml.org" },
    { tool: "fstar", version: palcsFStar.commit, source: "pal-csharp's tools/fstar-source.txt: FStarLang/FStar PR #4798 merged with master, built by make tools with its own libraries' proofs admitted (ADMIT=1), as F*'s release builds are" },
    { tool: "z3", version: palcsFStar.z3, source: "pal-csharp's tools/fstar-source.txt" },
];

/**
 * The .NET SDK pdd-kit pins (`palcsSdkPin`), for setup and CI alike, through Microsoft's install script when that exact
 * SDK isn't installed: the first of pal-csharp's installs, so on a machine its Z3 has no build for it stops first (see
 * palcsGuard). It goes into its own folder in pdd-kit's tools folder (`dotnetSdkFolder`), where palcs's build and
 * pdd-kit's own .NET projects take it from, never onto PATH: a system dotnet without it can stay first there.
 */
export const dotnetInstall: Command = {
    argv: [posixSh, "-c", [
        ...palcsGuard,
        ...absolutePathLines,
        ...pinnedSdkLines,
        "pinned_sdk && exit 0",
        `sdks="$(command dotnet --list-sdks 2>/dev/null)" && printf '%s\\n' "$sdks" | listed_sdk && exit 0`,
        // Microsoft's script, in a file of this run's own, asked for the pinned SDK and no other.
        'script="$(mktemp)"',
        `trap 'rm -f "$script"' EXIT`,
        `curl -fsSL https://dot.net/v1/dotnet-install.sh -o "$script" && bash "$script" --version ${palcsSdkPin.version} --install-dir "$sdk" --no-path`,
    ].join("\n")],
};

/**
 * opam's own release binary for each platform pal-csharp's Z3 has a build for (see palcsFStar), by its SHA-256: what
 * pdd-kit downloads, checks and runs where a machine has no opam. Each file's SHA-512 is the one opam's own install
 * script lists for it (shell/install.sh at 670a1898880ff856291536db9c108f4aaa3bc34b). `commit` is the commit its tag names.
 */
export const opamPin = {
    tool: "opam",
    version: "2.3.0",
    commit: "e13109411952d4f723a165c2a24b8c03c4945041",
    source: "https://github.com/ocaml/opam/releases/tag/2.3.0",
    binaries: {
        "linux-x64": { url: "https://github.com/ocaml/opam/releases/download/2.3.0/opam-2.3.0-x86_64-linux", sha256: "324e78e3f33efeba279aacf9f9610cfec7b2df7d7e0e1640f75f09de85f96cc9" },
        "linux-arm64": { url: "https://github.com/ocaml/opam/releases/download/2.3.0/opam-2.3.0-arm64-linux", sha256: "c363d070b1771b6830c6806eb9fd5ff1a54d0fe97bf389cd2dff20b6d203b2ad" },
        "darwin-x64": { url: "https://github.com/ocaml/opam/releases/download/2.3.0/opam-2.3.0-x86_64-macos", sha256: "9cf6031b599c862f0a0886f2b0354bb80cd8cad21a349c7894e55fac54209c83" },
        "darwin-arm64": { url: "https://github.com/ocaml/opam/releases/download/2.3.0/opam-2.3.0-arm64-macos", sha256: "b35efa25668996f8df807b57b571aaccb5a6f78395cbefd32a3860df6d3eef39" },
    },
} as const;

const opamBinary = (platform: keyof typeof opamPin.binaries) => opamPin.binaries[platform];

/**
 * The lines that put opam in ~/.local/bin and on PATH where there is none: `opamPin`'s binary for the machine they run
 * on, read from `uname` and, on Linux, its C library (systemLine). A machine `opamPin` has no binary for stops them
 * before anything is downloaded, and so does a folder named ~/.local/bin/opam. Every program they run is the system's
 * own, found by system.ts's `system_program` and `system_run`, never by PATH. They download it with curl, reading no
 * curl configuration file (`--disable`, which curl takes only as its first argument), over https, into a new file
 * beside where it goes; check its SHA-256; and only when it is the one `opamPin` lists, rename it to ~/.local/bin/opam
 * with perl. Its rename is rename(2)'s, which replaces a file of that name whole and fails on a folder there, as `mv`
 * doesn't: `mv` moves a file into a folder. perl runs with an empty environment and no sitecustomize.pl (`env -i`,
 * `-f`), so no PERL5OPT, library path or startup file of the caller's runs any code.
 */
const opamLines = [
    "if ! command -v opam >/dev/null 2>&1; then",
    systemProgramLine,
    systemLine,
    sh`case "$system" in (Linux-x86_64) url=${opamBinary("linux-x64").url} pinned=${opamBinary("linux-x64").sha256} ;; (Linux-aarch64 | Linux-arm64) url=${opamBinary("linux-arm64").url} pinned=${opamBinary("linux-arm64").sha256} ;; (Darwin-x86_64) url=${opamBinary("darwin-x64").url} pinned=${opamBinary("darwin-x64").sha256} ;; (Darwin-arm64) url=${opamBinary("darwin-arm64").url} pinned=${opamBinary("darwin-arm64").sha256} ;; (*) printf '%s (%s)%s\\n' ${`opam ${opamPin.version} has no build for this machine`} "$system" ${`, so nothing was installed: pdd-kit installs it on ${platformsText(Object.keys(opamPin.binaries))}. Install opam yourself, then run this again`} >&2; exit 1 ;; esac`.text,
    `perl="$(system_program perl)" || { echo "there is no perl in the system's folders, which installs opam by its exact name, so opam was not installed" >&2; exit 1; }`,
    'bin="$HOME/.local/bin"',
    `[ ! -d "$bin/opam" ] || { printf '%s is a folder, so opam was not installed there\\n' "$bin/opam" >&2; exit 1; }`,
    'system_run mkdir -p "$bin"',
    'new="$(system_run mktemp "$bin/.opam.XXXXXX")"',
    `trap 'system_run rm -f "$new"' EXIT`,
    `system_run curl --disable --proto '=https' --tlsv1.2 -sSfL -o "$new" "$url"`,
    'sum="$(system_run sha256sum "$new" 2>/dev/null || system_run shasum -a 256 "$new")"',
    `[ "\${sum%% *}" = "$pinned" ] || { printf '%s has SHA-256 %s, not the %s pdd-kit pins, so it was not installed\\n' "$url" "\${sum%% *}" "$pinned" >&2; exit 1; }`,
    'system_run chmod +x "$new"',
    `system_run env -i "$perl" -f -e 'rename $ARGV[0], $ARGV[1] or die "$ARGV[1]: $!, so opam was not installed there\\n"' "$new" "$bin/opam" || exit 1`,
    'export PATH="$bin:$PATH"',
    "fi",
];

/**
 * The lines, after `d` names pal-csharp's checkout, that define `fstar_built`, which succeeds when pal-csharp's F* at the
 * pin is built there: its fstar.exe, an executable file, and the commit install-fstar.sh recorded in
 * tools/fstar/version.txt is palcsFStar's.
 * Then `make tools` builds nothing (install-fstar.sh checks the same), so neither OCaml nor opam is needed: in another
 * install in the same project, or in CI that restored tools/fstar from its cache (see index.ts's CI steps).
 */
const fstarBuiltLines = [
    sh`fstar_built() { [ -f "$d/tools/fstar/bin/fstar.exe" ] && [ -x "$d/tools/fstar/bin/fstar.exe" ] && [ "$(cat "$d/tools/fstar/version.txt" 2>/dev/null)" = ${palcsFStar.commit} ]; }`.text,
];

/**
 * opam (see opamLines), a switch with OCaml 5.3.0, and the packages pal-csharp's CI installs before its F* source build;
 * nothing where pal-csharp's F* at the pin is already built (see fstarBuiltLines), which needs no OCaml.
 */
export const ocamlInstall: Command = {
    argv: [posixSh, "-c", [
        "set -eu",
        sh`d=${palcsCheckout}`.text,
        ...fstarBuiltLines,
        "if fstar_built; then exit 0; fi",
        ...opamLines,
        "[ -d \"${OPAMROOT:-$HOME/.opam}\" ] || opam init --bare --yes --disable-sandboxing --no-setup",
        `opam switch list --short | grep -qx ${opamSwitch} || opam switch create ${opamSwitch} 5.3.0 --yes`,
        // `unsafe-yes` lets opam install the system packages they need (libgmp-dev for zarith) through the system's package manager instead of stopping to ask.
        `opam install --switch ${opamSwitch} --yes --confirm-level=unsafe-yes ${opamPackages.join(" ")}`,
    ].join("\n")],
};

/** git's variables that name a repository or its config, as `git rev-parse --local-env-vars` lists them. */
const gitRepositoryVariables = ["GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_CONFIG", "GIT_CONFIG_PARAMETERS", "GIT_CONFIG_COUNT", "GIT_OBJECT_DIRECTORY", "GIT_DIR", "GIT_WORK_TREE", "GIT_IMPLICIT_WORK_TREE", "GIT_GRAFT_FILE", "GIT_INDEX_FILE", "GIT_NO_REPLACE_OBJECTS", "GIT_REPLACE_REF_BASE", "GIT_PREFIX", "GIT_SHALLOW_FILE", "GIT_COMMON_DIR"];

/** pal-csharp at its pinned commit under .pdd-kit/vendor/pal-csharp, its F* built from source (`make tools`, about 35 minutes on a 4-core runner, and nothing when it is already built there), `palcs` (`dotnet build Pal.slnx`) and its Pulse library (`make lib`). */
export const palcsInstall: Command = {
    argv: [posixSh, "-c", [
        "set -eu",
        // Every program below comes from PATH's absolute folders, so after the cd into the checkout a `dotnet` there never
        // runs; and with no CDPATH, that cd enters the checkout and no folder of the same name elsewhere.
        ...absolutePathLines,
        "unset CDPATH",
        `d=${palcsCheckout}`,
        // git reads the repository these name, wherever the folder it runs in is (git rev-parse --local-env-vars lists them):
        // none of them reaches git here.
        sh`unset ${gitRepositoryVariables}`.text,
        // Every write below goes into the checkout: none of the folders on the way to it, or to what git and F*'s install
        // write there, is a link that could take a write elsewhere.
        `stop_at_links() { for p in .pdd-kit .pdd-kit/vendor "$d" "$d/.git" "$d/tools" "$d/tools/fstar" "$d/tools/fstar/bin" "$d/tools/fstar/bin/fstar.exe" "$d/tools/fstar/version.txt" "$d/tools/fstar-src"; do if [ -L "$p" ]; then printf '%s is a link, so the install stopped before it wrote anything through it\\n' "$p" >&2; exit 1; fi; done; }`,
        "stop_at_links",
        // A .git that isn't a folder, such as a file naming another repository's, would have git write there.
        `[ ! -e "$d/.git" ] || [ -d "$d/.git" ] || { printf '%s is not a folder, so the install stopped before git wrote through it\\n' "$d/.git" >&2; exit 1; }`,
        // A repository made in place, not a clone, so a tools/fstar that CI restored from its cache into the folder first
        // stays: git ignores it, and a clone refuses a folder that isn't empty.
        `[ -d "$d/.git" ] || git init --quiet "$d"`,
        // The repository git finds in a folder is the folder's own: its work tree is the folder, and its git folder and
        // common folder are the folder's .git, so no core.worktree, commondir or .git file takes git's writes elsewhere.
        // Every path is absolute, so CDPATH plays no part: git's relative common folder is read from the folder's own path,
        // as `--path-format=absolute` (git 2.31 on) would print it.
        `git_own() { top="$(cd "$PWD/$1" && pwd -P)" && common="$(git -C "$PWD/$1" rev-parse --git-common-dir)" && case "$common" in (/*) ;; (*) common="$PWD/$1/$common" ;; esac && [ "$(git -C "$PWD/$1" rev-parse --show-toplevel)" = "$top" ] && [ "$(git -C "$PWD/$1" rev-parse --absolute-git-dir)" = "$top/.git" ] && [ "$(cd "$common" && pwd -P)" = "$top/.git" ] || { printf '%s is not a git repository of its own, so the install stopped before git wrote to it\\n' "$1" >&2; exit 1; }; }`,
        'git_own "$d"',
        `git -C "$d" remote get-url origin >/dev/null 2>&1 || git -C "$d" remote add origin https://github.com/FStarLang/pal-csharp`,
        `git -C "$d" fetch --quiet origin ${palcsPin.version}`,
        `git -C "$d" checkout --quiet --detach ${palcsPin.version}`,
        ...fstarBuiltLines,
        // make tools and install-fstar.sh write in the checkout's tools/fstar and build in its tools/fstar-src, after git
        // wrote the checkout: none of the folders on the way is a link that could take a write elsewhere (checked again
        // now that the checkout's files are there).
        "stop_at_links",
        // OCaml is needed only to build F*.
        "if ! fstar_built; then",
        `eval "$(opam env --switch ${opamSwitch} --set-switch)"`,
        "fi",
        // FSTAR_SRC, which would name another build folder, and git's variables are unset after opam's environment, which
        // could set them; and the F* source repository install-fstar.sh builds in again is the folder's own.
        "unset FSTAR_SRC",
        sh`unset ${gitRepositoryVariables}`.text,
        // opam's environment rewrites PATH: keep only its absolute folders again before anything else runs.
        ...absolutePathLines,
        '[ ! -e "$d/tools/fstar-src/.git" ] || git_own "$d/tools/fstar-src"',
        // pal-csharp's F* build makes a merge commit with a fixed identity and date, so `fstar.exe --version` names the
        // pinned result; it runs without the user's global or system git configuration, which could sign the merge and
        // change its hash.
        // FSTAR_OPAM_DEPS=1 has pal-csharp's script install F*'s own opam dependencies (memtrace and the rest) first.
        // ADMIT=1 has F*'s build skip the proofs of its own libraries (ulib and Pulse's, `--admit_smt_queries true`), as the
        // F* team builds its release and nightly binaries (`make package ADMIT=1`): those libraries are trusted as F*
        // ships them. Every proof of the project's own, and of pal-csharp's Pulse library (`make lib`), is still checked.
        // make would decide by timestamps alone, and leave an F* that isn't the pinned build but is newer than the pin file.
        // `-W tools/install-fstar.sh` (which make never passes to the makes it starts) has it run install-fstar.sh each
        // time, which decides by the pinned commit: it builds nothing when F* at the pin is there, and the pinned F* when it
        // isn't.
        'FSTAR_OPAM_DEPS=1 OPAMCONFIRMLEVEL=unsafe-yes GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 ADMIT=1 make -C "$d" -W tools/install-fstar.sh tools',
        `fstar_built || { echo "pal-csharp's F* in $d/tools/fstar isn't the pinned build after make tools, so nothing more was installed" >&2; exit 1; }`,
        // palcs builds with the pinned SDK alone: its global.json in the checkout, read from there, by the pinned folder's
        // dotnet when it has that SDK.
        `printf '%s\\n' '${sdkGlobalJson.trim()}' > "$d/global.json"`,
        ...pinnedDotnetLines,
        // `command` runs the dotnet program itself, never a shell function of that name. No MSBuild node or compiler
        // server outlives the build (MSBuild reads UseSharedCompilation from the environment, as a property): the
        // install would wait for one, which holds what the install gives its commands.
        '(cd "$d" && export MSBUILDDISABLENODEREUSE=1 UseSharedCompilation=false && command "$dotnet" build Pal.slnx)',
        'make -C "$d" lib',
    ].join("\n")],
};

/** setup is done when `palcs` translates a smoke C# file with no error and pal-csharp's F* verifies every module it wrote. */
export const palcsSmoke: Command = {
    argv: [posixSh, "-c", [
        "set -eu",
        `d=${palcsCheckout}`,
        ...palcsLines,
        'w="$(mktemp -d)"',
        "trap 'rm -rf \"$w\"' EXIT",
        "printf '%s\\n' 'using PalLang;' 'public static class Smoke {' '  [Requires(\"x < 100\")]' '  [Ensures(\"Result == x + 1\")]' '  public static int Inc(int x) => x + 1;' '}' > \"$w/Smoke.cs\"",
        'palcs -o "$w/out" "$w/Smoke.cs"',
        `for f in "$w"/out/*.fsti "$w"/out/*.fst; do [ -e "$f" ] || continue; "$d/tools/fstar/bin/fstar.exe" --cache_checked_modules --cache_dir "$w/cache" --already_cached Prims,FStar,Pulse,Pulse.Main,Pulse.Nolib,Pulse.Class,Pulse.Lib,PulseCore --include "$d/pulse" --include "$d/pulse/_cache" --include "$w/out" "$f"; done`,
    ].join("\n")],
};
