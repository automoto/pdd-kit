import { fileURLToPath } from "node:url";

import { shellQuote } from "../../workflows/lib/processes.ts";
import { patternsOf, platformsText, systemLineOf } from "../system.ts";
import type { Command, ToolPin } from "../types.ts";

/** The script that hashes a folder the way `krmllib`'s pins were taken, everywhere alike (scripts/sha256-tree.mjs). */
const treeHasher = fileURLToPath(new URL("../../../scripts/sha256-tree.mjs", import.meta.url));

/** An F* install a Pulse backend pins: the version line `fstar.exe --version` prints first, its commit, and the Z3 it bundles. */
export interface FStarPin { version: string; commit: string; z3: string }

/**
 * The F* release pulse-c pins, with the Z3 its `--z3version` defaults to and its bundle ships. The release, not a later
 * nightly: from nightly-2026-11-05 on, Pulse lets a refined erased implicit verify a false postcondition
 * (FStarLang/FStar#4890), and PAL's generated ArrayFill helpers take such implicits. PAL 5bff9b42 builds its Palow
 * library with this release, and its smoke check and the real-PAL tests pass with it.
 */
export const fstarPin = { version: "2026.10.25", commit: "362e792b3aa882f1766b95c7450e3fe63081163d", z3: "5.3.0" } as const satisfies FStarPin;

/** What pdd-kit pins about the F* release: the sha256 of its archive and of the files setup checks in the install. */
export type FStarChecksums = {
    /** The release's archive for the platform: `fstar-v<version>-Linux-x86_64.tar.gz` for Linux on x86_64. */
    archive: string;
    /** `bin/fstar.exe` inside it. */
    "fstar.exe": string;
    /** `bin/krml`, KaRaMeL as the release bundles it. */
    krml: string;
    /** `lib/krml`, the directory `krml -locate-krmllib` names, as one hash over every file's `<sha256>  ./<path>` line in bytewise path order, what `find . -type f | sort | sha256sum | sha256sum` writes on Linux (scripts/sha256-tree.mjs). */
    krmllib: string;
    /** `lib/fstar/z3-5.3.0/bin/z3` (`z3.exe` on Windows), the Z3 the release bundles, the one F* is handed with `--smt`. */
    z3: string;
};

/**
 * The checksums of F* 2026.10.25's Linux x86_64 release (https://github.com/FStarLang/FStar/releases/download/v2026.10.25/fstar-v2026.10.25-Linux-x86_64.tar.gz),
 * hashed from the archive itself and from what `tar xzf … --strip-components=2` of it holds. They live here, in pdd-kit's own source beside the version pin. Setup refuses an archive that isn't this
 * one and an extraction whose `fstar.exe`, `krml`, krmllib or Z3 aren't these, so no wrapper named `fstar.exe` or `krml`
 * gets installed by printing the right version, and no Z3 that answers `unsat` to every query takes the bundle's place.
 * Windows x86_64 has its own pins ({@link fstarWindows}); any other platform installs nothing.
 */
export const fstarChecksums: FStarChecksums = {
    archive: "a716153960545bc26b9d093f55614fedc716a202e4daa1665e5c63e4a2fb04e4",
    "fstar.exe": "360741f618a1882b3bb6273afc98e7d564b76448c7a96b00d60c71c0d3abb46a",
    krml: "c141dbf12494b95e1bc8176f3e02bb46f8f3f96dc654e1c1a34a93501f48a7fd",
    krmllib: "40bf75e7a5f4372391e33684385cc3f7a21626c6c9b7f39e8e3530a214c7234a",
    z3: "269b159f6e6a1d2d69fae19c5fa81c369d80ce663baac2410fffd754159dee48",
};

/** The release asset `fstarInstallCommand` downloads: F*'s own release archive for Linux on x86_64. */
export const fstarArchive = `https://github.com/FStarLang/FStar/releases/download/v${fstarPin.version}/fstar-v${fstarPin.version}-Linux-x86_64.tar.gz`;

/**
 * The same F* release for Windows on x86_64: its archive
 * (https://github.com/FStarLang/FStar/releases/download/v2026.10.25/fstar-v2026.10.25-Windows_NT-x86_64.zip, whose
 * SHA-256 is the digest the GitHub release lists) and the files in it, hashed from what the archive holds under its
 * `fstar` folder. The release's `krml` there is a Windows executable without the `.exe` its name needs on Windows.
 * Its krmllib is the Linux release's, file for file.
 */
export const fstarWindows = {
    archive: `https://github.com/FStarLang/FStar/releases/download/v${fstarPin.version}/fstar-v${fstarPin.version}-Windows_NT-x86_64.zip`,
    checksums: {
        archive: "438582d5986b68c827cb1b16e7dea5002c7eab8c0a2ce4d30a4f076effd19711",
        "fstar.exe": "d632801deb0aff4f86bf9a8df46287da2b796f7fb2895f5cabf665991ea7f706",
        krml: "3ee4f3964f6e4634d6e26dcda7d099f18e467622ec194ce02bd590b665ea8bad",
        krmllib: "40bf75e7a5f4372391e33684385cc3f7a21626c6c9b7f39e8e3530a214c7234a",
        z3: "05c9a1ef2dc17a38e034d5efc0b0ff123da4c10a602ac569f71dda950068a0a5",
    } satisfies FStarChecksums,
} as const;

/** A platform as Node names it, `${process.platform}-${process.arch}`, for the platforms the F* release ships. */
export type FStarPlatform = "linux-x64" | "linux-arm64" | "darwin-arm64" | "darwin-x64" | "win32-x64";

/**
 * F* 2026.10.25's release archive for every platform it ships, with the SHA-256 the GitHub release lists for that asset,
 * and the files inside it the install checks, hashed from what the archive holds under its `fstar` folder. krmllib is
 * the same tree on every platform. The release has no archive for Windows on Arm.
 */
export const fstarReleases: Readonly<Record<FStarPlatform, { asset: string; checksums: FStarChecksums }>> = {
    "linux-x64": { asset: `fstar-v${fstarPin.version}-Linux-x86_64.tar.gz`, checksums: fstarChecksums },
    "linux-arm64": {
        asset: `fstar-v${fstarPin.version}-Linux-aarch64.tar.gz`,
        checksums: {
            archive: "38050095f5027fa1a81f2d4416683b95323a2849c4a29f619a46770b9038177c",
            "fstar.exe": "8ad7d91fc624f00ca0134647a1d365b4aaf105400815a9e79aeda0d8a5036c5c",
            krml: "63d8c46de3f05ef55a683dbcac1191726a4a06203a162c065a1a241ef934ba2a",
            krmllib: fstarChecksums.krmllib,
            z3: "6dce083a0e4c40c58f1e7b00f675ff817ec44aec62543e980f9a41277ee80789",
        },
    },
    "darwin-arm64": {
        asset: `fstar-v${fstarPin.version}-Darwin-arm64.tar.gz`,
        checksums: {
            archive: "cdd215b977380b7b0b3c8a5e628a556042789406d8684128e4e074a3d2ecf1e1",
            "fstar.exe": "5ebb04c2ee5df30726fd52a86710900dc5f6488337c8b40a2772f806f59d24c5",
            krml: "dec0375223a9914f985130d59a97fff435a388b4745f317d07f6e452ed87bdb6",
            krmllib: fstarChecksums.krmllib,
            z3: "e1d8f06248cd2affc311e3218efe79c930e76c9d0b7905544a22218dbe771970",
        },
    },
    "darwin-x64": {
        asset: `fstar-v${fstarPin.version}-Darwin-x86_64.tar.gz`,
        checksums: {
            archive: "0f9bcbbca4e9e3cc6dda0bf70bfaef0775f7891dfb7da4b8964e066cb835a40d",
            "fstar.exe": "9723f8fa496e9055d1b7dd20a4a4bb24a62fdf376267c8a76f2884cc4ba4d7ae",
            krml: "559498135447c8ede1f7d7be0ef51227aa08d012fd28ea64f633e9d0e5f481ac",
            krmllib: fstarChecksums.krmllib,
            z3: "da0a90783ab1c28b5921b7c4ab4b573339fc91861ff303feefbf773abd0d32c0",
        },
    },
    "win32-x64": { asset: `fstar-v${fstarPin.version}-Windows_NT-x86_64.zip`, checksums: fstarWindows.checksums },
};

/**
 * The sources of the two libraries the macOS builds of fstar.exe and krml load from Homebrew's folders by absolute path
 * (`/opt/homebrew/opt/gmp/lib/libgmp.10.dylib`, `…/zstd/lib/libzstd.1.dylib`, `/usr/local/…` on Intel), the versions
 * whose library versions they record (GMP 16.0.0, zstd 1.5.7). pdd-kit's build compiles these and ships them beside the
 * binaries, so F* starts on a Mac without Homebrew's. Linux loads the distribution's own libgmp.so.10 and libzstd.so.1;
 * Windows' archive carries its libgmp-10.dll. GMP's source comes from GNU's own server, or from `mirror`, a mirror of it
 * the build tries when GNU's doesn't answer; the file must have the pinned SHA-256 from either.
 */
export const fstarDarwinLibraries = [
    { name: "gmp", version: "6.3.0", url: "https://ftp.gnu.org/gnu/gmp/gmp-6.3.0.tar.xz", mirror: "https://mirrors.kernel.org/gnu/gmp/gmp-6.3.0.tar.xz", sha256: "a3c2b80201b89e68616f4ad30bc66aee4927c3ce50e33929ca819d5c43538898", dylib: "libgmp.10.dylib" },
    { name: "zstd", version: "1.5.7", url: "https://github.com/facebook/zstd/releases/download/v1.5.7/zstd-1.5.7.tar.gz", sha256: "eb33e51f49a15e023950cd7825ca74a4a2b43db8354825ac24fc1b7ee09e6fa3", dylib: "libzstd.1.dylib" },
] as const;

/** An F* release archive pdd-kit installs from, and the checksums of it and of the files in it. */
export type FStarBuild = { readonly archive: string; readonly checksums: FStarChecksums };

/**
 * Each platform pdd-kit installs the pinned F* on, as system.ts names it, with the release's archive for it: Linux with
 * glibc on x86_64, and Windows on x86_64. The release ships no build for a Linux whose C library is musl (its Linux
 * programs need glibc), so there it installs none, and a build added here is installed with no other change.
 */
export const fstarBuilds: Readonly<Record<string, FStarBuild>> = {
    "linux-x64": { archive: fstarArchive, checksums: fstarChecksums },
    "win32-x64": fstarWindows,
};

/**
 * The command that installs the pinned F* from its release archive into ~/.local/fstar, with its binaries linked into
 * ~/.local/bin, the layout `https://aka.ms/install-fstar` makes, but through the pinned archive instead of whatever
 * that installer fetches: the archive's sha256 must be the pinned one, and its `fstar.exe`, `krml`, krmllib and Z3 the
 * pinned ones, before anything the installed F* has is replaced. On Windows, which runs it in Git Bash's sh, it is the
 * release's Windows archive and checksums (`windows`), unpacked by Windows' own tar.exe, as Git Bash has no unzip; its
 * `krml` gets the `.exe` Windows runs it by, and nothing is linked, since a Windows program needs the files beside it:
 * its `bin` goes on PATH. A machine `builds` has no archive for, such as a Linux whose C library is musl, installs
 * nothing: it stops before anything is downloaded, naming the platforms there are builds for. `before` are lines it runs
 * first, such as the guard of the backend F* is installed for (see system.ts's buildGuardLine).
 * krmllib's hash is Node's (scripts/sha256-tree.mjs): Git Bash's sha256sum writes `<sha256> *./<path>`, which hashes
 * differently from the Linux lines the pin was taken over.
 */
export const fstarInstallCommand = (builds: Readonly<Record<string, FStarBuild>> = fstarBuilds, before: readonly string[] = []): Command => ({
    argv: ["sh", "-c", [
        "set -eu",
        ...before,
        systemLineOf(""),
        `case "$system" in`,
        ...patternsOf(Object.keys(builds)).map(([platform, patterns]) => {
            const { archive, checksums: pins } = builds[platform]!;
            const windows = platform.startsWith("win32-");
            return `  ${patterns}) os=${windows ? "windows" : "linux"}; a=${archive}; s=${pins.archive}; f=${pins["fstar.exe"]}; k=${pins.krml}; kl=${pins.krmllib}; z=${pins.z3}; zb=${windows ? "z3.exe" : "z3"} ;;`;
        }),
        `  *) echo "F* ${fstarPin.version} has no build for this machine ($system), so nothing was installed: pdd-kit installs it on ${platformsText(Object.keys(builds))}" >&2; exit 1 ;;`,
        "esac",
        'd="$HOME/.local/fstar"',
        'l="$HOME/.local/bin"',
        'w="$(mktemp -d)"',
        "trap 'rm -rf \"$w\" \"$d.new\"' EXIT",
        `check() { [ "$2" = "$3" ] || { echo "$1 isn't the pinned build: sha256 $2, pinned $3" >&2; exit 1; }; }`,
        `native() { if [ "$os" = windows ]; then cygpath -w "$1"; else printf '%s' "$1"; fi; }`,
        'curl -fsSL -o "$w/fstar.archive" "$a"',
        'check "the F* release archive" "$(sha256sum "$w/fstar.archive" | cut -d\' \' -f1)" "$s"',
        'rm -rf "$d.new"',
        'mkdir -p "$d.new"',
        'if [ "$os" = linux ]; then tar xzf "$w/fstar.archive" --strip-components=2 -C "$d.new"; else "$SYSTEMROOT/System32/tar.exe" -xf "$(cygpath -w "$w/fstar.archive")" --strip-components=1 -C "$(cygpath -w "$d.new")"; fi',
        'check fstar.exe "$(sha256sum "$d.new/bin/fstar.exe" | cut -d\' \' -f1)" "$f"',
        'check krml "$(sha256sum "$d.new/bin/krml" | cut -d\' \' -f1)" "$k"',
        `check krmllib "$(node ${shellQuote(treeHasher)} "$(native "$d.new/lib/krml")")" "$kl"`,
        `check z3 "$(sha256sum "$d.new/lib/fstar/z3-${fstarPin.z3}/bin/$zb" | cut -d' ' -f1)" "$z"`,
        'rm -rf "$d"',
        'mv "$d.new" "$d"',
        'if [ "$os" = windows ]; then cp "$d/bin/krml" "$d/bin/krml.exe"; echo "Note: put $d/bin on PATH so fstar.exe and krml are found" >&2; exit 0; fi',
        'mkdir -p "$l"',
        'for bin in "$d"/bin/*; do if [ -f "$bin" ]; then ln -sf "$(readlink -f "$bin")" "$l/$(basename "$bin")"; fi; done',
        'case ":$PATH:" in *":$l:"*) ;; *) echo "Note: $l is not on PATH; add it so fstar.exe and krml are found" >&2 ;; esac',
    ].join("\n")],
});

/**
 * KaRaMeL as the pinned F* release bundles it, beside fstar.exe: the build whose input format that F*'s Custard
 * extraction writes. The design named KaRaMeL master at 4c27cd3f6d5096d92aec133b43d9e93b08a2a5cb, 16 commits newer,
 * which only a source build provides; the bundled one is the pair the release was built and tested with.
 */
export const karamelPin = { tool: "krml", version: "98ffca53b25c8ac50f303dae87c083de65cc1db8", source: "bundled with F* 2026.10.25 (https://github.com/FStarLang/karamel)" } as const satisfies ToolPin;

/** The license texts the F* release doesn't carry for what it holds: KaRaMeL's at the commit it bundles, and the OCaml runtime's at the 5.3.0 tag `fstar.exe --version` names. */
export const fstarLicenseInputs = [
    { name: "karamel-LICENSE-APACHE", url: `https://raw.githubusercontent.com/FStarLang/karamel/${karamelPin.version}/LICENSE-APACHE`, sha256: "1e54497733fe1359a5d075ed8e8e1f922cb8ece55fa9932b9e0c1e31ba9a5400" },
    { name: "karamel-LICENSE-MIT", url: `https://raw.githubusercontent.com/FStarLang/karamel/${karamelPin.version}/LICENSE-MIT`, sha256: "508cb713f716a2fbcd19b69ee96675bdfe06336d1c6e4d4f5b6e409186acc076" },
    { name: "ocaml-LICENSE", url: "https://raw.githubusercontent.com/ocaml/ocaml/1ccb919e35f8378834060c503ae953897fe0fb7f/LICENSE", sha256: "65f47d3bf5a921011ac7fa30f23d54f9dffbe7683921eeb116d5ce8dc26ff0c1" },
] as const;
