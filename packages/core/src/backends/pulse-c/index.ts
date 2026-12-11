import { join } from "node:path";

import { shellQuote } from "../../workflows/lib/processes.ts";
import { fstarSkills, pulseLibraries } from "../fstar-kit/index.ts";
import { unitSource } from "../layout.ts";
import { isBuiltCheckout, pinnedCheckout, requireBuild, type PinnedTool } from "../install.ts";
import { filesOnDisk } from "../planned.ts";
import { requirePinnedRustup, rustupInstall } from "../rustup.ts";
import type { Command, ProjectLayout, ProofBackend, Support, ToolPin, Unit } from "../types.ts";
import { extractionFolder, extractionModule, extractorCommand, referenceCommand } from "./extraction.ts";
import { cFiles, palCheckout, palHome, palPaths, palPin, survey } from "./pal.ts";
import { pulseCTerms } from "./terms.ts";
import { pulseCTools } from "./tools.ts";
import { fstarBuilds, fstarInstallCommand, fstarPin, fstarArchive, fstarChecksums, karamelPin } from "./toolchain.ts";
import { specQualityTools } from "../spec-quality-tools.ts";
import { buildGuardLine, systemLine, systemProgramLine } from "../system.ts";
import { sourceTool } from "../source.ts";
import { trustGateFile, trustGateFolder } from "../trust-kit/file.ts";
import { databaseCopyScript, databaseSameScript, databaseScript, palArgvFile } from "./build.ts";
import { palIrFile } from "./trust.ts";
import { palLlvmAptKey, palLlvmMajor, palLlvmPackages, palLlvmReady } from "./llvm.ts";
import { pulseCSources } from "./sources.ts";

/** A library's one spec header, beside its C: annotated prototypes of the outside functions its files call, preincluded for verification only. */
export const specHeader = "pal_specs.h";

/**
 * Shell functions pulse-c's commands share. Each list of files is a file of its own in `$lists`, one name a line, so a
 * name reaches every program as one argument, whatever characters it has.
 * - `fail <message>` prints the message and stops the run.
 * - `tracked <list>` writes the files git tracks, each name as `git ls-files -z` gives it, verbatim; a name that starts
 *   with `-` is written `./-…`, so no program reads it as an option. A listing git can't give stops the run, and so does
 *   a name with a line break, which a line can't hold. Outside a git work tree the list is empty.
 * - `holds <text> <file>` says whether the file holds the text, and `includes <file> <names>` whether it has an
 *   `#include "…"` or `<…>` of a header whose name, the path's last part, is a line of the list `names`. A file either
 *   can't read stops the run.
 * - `run_with <list> <command>…` runs the command with each line of the list as one more argument.
 * - `canon <path>` prints the path's real path: its folder's, then each link the file itself is followed through.
 * - `absolute <path>` prints the path from the folder the command runs in, when it isn't absolute already.
 * - `windows_path <path>` prints the path as the shell's own tools spell it: under Git for Windows' sh, a Windows path
 *   (`C:\…`, `C:/…`, any `\`) as `cygpath -u` gives it, `/c/…`; elsewhere the path as it is, so `C:/x` stays relative.
 *   A path cygpath can't spell stops the run. `uname` and `cygpath` run through {@link systemProgramLine}'s `system_run`,
 *   so each is the system's own, never one PATH names.
 * - `pal_dirs <list>` prints, one a line, the folders PAL needs on its include path for the C files in the list: each
 *   file's own folder, and the folder each header a quoted `#include "…"` names is found from, followed through the
 *   headers it finds: `include/` for `#include "ringbuf.h"` when the project tracks `include/ringbuf.h`, as a Makefile's
 *   `-Iinclude` has it. A path relative to the including file needs nothing, since PAL looks beside the file first.
 *   Headers are looked for among `$lists/tracked`.
 */
const palShellFunctions = [
    'fail() { echo "$*" >&2; exit 1; }',
    "tracked() {",
    '    : > "$1"',
    "    git rev-parse --is-inside-work-tree > /dev/null 2>&1 || return 0",
    `    git ls-files -z > "$1.z" || fail "git can't list the files it tracks, so pulse-c can't tell which C files to translate"`,
    `    n="$(tr -cd '\\n' < "$1.z" | wc -c)"`,
    `    [ $n -eq 0 ] || fail "a file git tracks has a line break in its name, which pulse-c can't pass on as one name: rename it"`,
    `    tr '\\000' '\\n' < "$1.z" | sed 's#^-#./-#' > "$1"`,
    "}",
    `holds() { r=0; grep -Fq -e "$1" "$2" || r=$?; [ "$r" -le 1 ] || fail "$2 can't be read, so pulse-c can't tell whether it holds $1"; return "$r"; }`,
    "includes() {",
    `    sed -n -e 's/^[[:space:]]*#[[:space:]]*include[[:space:]]*"\\([^"]*\\)".*/\\1/p' -e t -e 's/^[[:space:]]*#[[:space:]]*include[[:space:]]*<\\([^>]*\\)>.*/\\1/p' "$1" > "$lists/included" || fail "$1 can't be read, so pulse-c can't tell which headers it includes"`,
    '    while IFS= read -r included; do grep -Fxq -e "${included##*/}" "$2" && return 0; done < "$lists/included"',
    "    return 1",
    "}",
    'run_with() { with="$1"; shift; while IFS= read -r one; do set -- "$@" "$one"; done < "$with"; "$@"; }',
    // Git for Windows' sh, whose own tools spell a drive path /c/…; anywhere else a path is POSIX's.
    systemProgramLine,
    `pal_os="$(system_run uname -s)" || fail "uname can't say which system this is, so pulse-c's check can't tell how it spells a path"`,
    'case "$pal_os" in (MINGW* | MSYS* | CYGWIN*) pal_windows=1;; (*) pal_windows="";; esac',
    "windows_path() {",
    `    if [ -z "$pal_windows" ]; then printf '%s\\n' "$1"; return 0; fi`,
    `    system_run cygpath -u -- "$1" || fail "Git for Windows' cygpath can't spell $1 as its sh does, so pulse-c's check can't tell which file PAL reads"`,
    "}",
    // A file as PAL makes its input absolute, by Rust's std::path::absolute on POSIX: the real folder the check runs in
    // before a relative path, no empty or `.` part, each `..` kept, and a leading `//`, but not `///`, kept as it is.
    "pal_absolute() (",
    '    p="$(windows_path "$1")" || exit 1',
    '    case "$p" in (/*) ;; (*) p="$(pwd -P)/$p";; esac',
    '    case "$p" in (///*) lead="";; (//*) lead=/;; (*) lead="";; esac',
    '    out=""; IFS=/; set -f',
    '    for part in $p; do case "$part" in ("" | .) ;; (*) out="$out/$part";; esac; done',
    `    printf '%s\\n' "$lead\${out:-/}"`,
    ")",
    'absolute() ( p="$(windows_path "$1")" || exit 1; case "$p" in (/*) printf \'%s\\n\' "$p";; (*) printf \'%s/%s\\n\' "$PWD" "$p";; esac )',
    // A file by its real path: its folder's, then each link the file itself is followed through, so each name PAL opens a
    // header by is that header.
    "canon() {",
    '    c="$1"; n=0',
    "    while :; do",
    `        case "$c" in (*/*) q="\${c%/*}";; (*) q=.;; esac`,
    `        q="$(cd -P -- "\${q:-/}" 2>/dev/null && pwd -P)" || return 1`,
    `        c="\${q%/}/\${c##*/}"`,
    '        [ -L "$c" ] || break',
    '        n=$((n + 1)); [ "$n" -le 40 ] || return 1',
    '        t="$(readlink -- "$c")" || return 1',
    `        case "$t" in (/*) c="$t";; (*) c="\${q%/}/$t";; esac`,
    "    done",
    `    printf '%s\\n' "$c"`,
    "}",
    "pal_dirs() {",
    `    : > "$lists/dirs"; : > "$lists/dirs-seen"; cp "$1" "$lists/dirs-todo"`,
    `    while IFS= read -r f; do case "$f" in (*/*) printf '%s\\n' "\${f%/*}";; (*) echo .;; esac; done < "$1" >> "$lists/dirs"`,
    '    while [ -s "$lists/dirs-todo" ]; do',
    '        : > "$lists/dirs-next"',
    "        while IFS= read -r f; do",
    `            sed -n 's/^[[:space:]]*#[[:space:]]*include[[:space:]]*"\\([^"]*\\)".*/\\1/p' "$f" > "$lists/dirs-quoted" || fail "$f can't be read, so pulse-c can't tell the folders of the headers it includes"`,
    "            while IFS= read -r p; do",
    '                [ -n "$p" ] || continue',
    '                grep -Fxq -e "$p" "$lists/dirs-seen" && continue',
    `                printf '%s\\n' "$p" >> "$lists/dirs-seen"`,
    `                grep -F -e "$p" "$lists/tracked" > "$lists/dirs-found" || [ $? -eq 1 ] || fail "grep can't read the list of tracked files"`,
    "                while IFS= read -r h; do",
    '                    case "$h" in ("$p") r=.;; (*/"$p") r="${h%/"$p"}";; (*) continue;; esac',
    `                    printf '%s\\n' "$r" >> "$lists/dirs"; printf '%s\\n' "$h" >> "$lists/dirs-next"`,
    '                done < "$lists/dirs-found"',
    '            done < "$lists/dirs-quoted"',
    '        done < "$lists/dirs-todo"',
    '        mv "$lists/dirs-next" "$lists/dirs-todo"',
    "    done",
    '    sort -u "$lists/dirs"',
    "}",
];

/** Shell lines that list the files git tracks (see `tracked`) in `$lists/tracked`, and its C files and headers apart. */
const palTrackedFiles = [
    'tracked "$lists/tracked"',
    `grep '\\.c$' "$lists/tracked" > "$lists/c-files" || [ $? -eq 1 ] || fail "grep can't read the list of tracked files"`,
    `grep '\\.h$' "$lists/tracked" > "$lists/h-files" || [ $? -eq 1 ] || fail "grep can't read the list of tracked files"`,
];

/**
 * Shell lines that put into "$@" an `-I` for each folder `pal_dirs` gives for the files in `list` (a shell word naming a
 * list), and a `--include` of the library spec header any of them holds, so only verification reads it; none when the
 * shell condition `noSpecs` holds. Each is an absolute path: PAL reads them in the folder of a file's compilation
 * database command, where its ClangTool runs, which can be another folder than the one PAL started in.
 * `$lists/incs` gets the folders, and `$lists/spec-headers` each spec header preincluded, one a line.
 */
const palArguments = (list: string, noSpecs?: string) => [
    "set --",
    ': > "$lists/incs"; : > "$lists/spec-headers"',
    `pal_dirs ${list} > "$lists/pal-dirs"`,
    "while IFS= read -r dir; do",
    '    dir="$(absolute "$dir")"',
    `    set -- "$@" -I "$dir"; printf '%s\\n' "$dir" >> "$lists/incs"`,
    `    ${noSpecs === undefined ? "" : `${noSpecs} || `}[ ! -e "$dir/${specHeader}" ] || { set -- "$@" --include "$dir/${specHeader}"; printf '%s\\n' "$dir/${specHeader}" >> "$lists/spec-headers"; }`,
    'done < "$lists/pal-dirs"',
];

/**
 * Shell lines that list in `$lists/pal-names` pal.h and every tracked header that includes it, directly or through a
 * header that does, however deep: the headers are followed by name until no new one includes a header found so far. A
 * library's own header with its annotated prototypes includes pal.h, and a C file that includes only that header is
 * still PAL's to check. A file that includes a header of the same name as one of those is checked too, which costs a
 * translation and hides nothing.
 */
const palNames = [
    'echo pal.h > "$lists/pal-names"',
    "while :; do",
    "    more=",
    `    while IFS= read -r h; do grep -Fxq -e "\${h##*/}" "$lists/pal-names" && continue; includes "$h" "$lists/pal-names" || continue; printf '%s\\n' "\${h##*/}" >> "$lists/pal-names"; more=1; done < "$lists/h-files"`,
    '    [ -n "$more" ] || break',
    "done",
];

/**
 * Shell lines that fail when a library's copy of pal.h, which its plain build includes, isn't the pinned PAL's own
 * `test/pal.h` (in `$d`): a copy that defines an annotation another way would let the build and the proof read the code
 * differently.
 */
const palHeaderCopies = [
    `grep -e '^pal\\.h$' -e '/pal\\.h$' "$lists/tracked" > "$lists/pal-copies" || [ $? -eq 1 ] || fail "grep can't read the list of tracked files"`,
    `while IFS= read -r h; do cmp -s "$h" "$d/test/pal.h" || fail "$h is not the pinned PAL's own test/pal.h: copy it again from $d/test/pal.h"; done < "$lists/pal-copies"`,
];

/** A name as a list holds it: one that starts with `-` as `./-…`, so no program reads it as an option. */
const listed = (name: string) => name.startsWith("-") ? `./${name}` : name;

/** A shell line that writes `names` to the list file `list` (a shell word), one a line. */
const listOf = (list: string, names: readonly string[]) => names.length ? `printf '%s\\n' ${names.map(shellQuote).join(" ")} > ${list}` : `: > ${list}`;

export const pulseCLayout = {
    root: "<library>",
    model: "<library>/<Module>/<Module>.fst, beside the original C, for a unit PAL can't annotate",
    spec: unitSource,
    specModule: `<library>/${specHeader}`,
    env: "<library>/pal.h, a copy of the pinned PAL's own, which the plain build includes",
    spots: "<library>'s own C tests: a function marked pdd_spot that calls the code and assert()s its answer",
    clients: "<library>'s own C tests, as the SPOTs",
    crosscheck: "<library>/<Module>/crosscheck, beside the rewrite, for a unit PAL can't annotate; otherwise <library>'s own C tests",
} as const satisfies ProjectLayout;

/**
 * The F* builds pulse-c installs: those of the pinned F* (`fstarBuilds`) for a platform where PAL's Clang install works,
 * that is a Linux, where {@link llvmInstall} installs Clang from apt.
 */
const pulseCBuilds = Object.fromEntries(Object.entries(fstarBuilds).filter(([platform]) => platform.startsWith("linux-")));

/** The platforms pulse-c installs on: those of {@link pulseCBuilds}. */
const pulseCPlatforms = Object.keys(pulseCBuilds);

/** pulse-c's toolchain, as its refusal names it. */
const pulseCToolchain = `pulse-c's toolchain (F* ${fstarPin.version}, and Clang ${palLlvmMajor} from apt)`;

/**
 * Installs the pinned F* from its release archive, which must have the sha256 pdd-kit pins for it (`fstarChecksums`), and
 * holds the `fstar.exe`, `krml`, krmllib and Z3 it pins. It's pulse-c's first install, so on a machine pulse-c doesn't
 * install on (see pulseCPlatforms), such as Windows, where F* has a build but Clang has no apt, it stops first, before
 * anything is downloaded. It picks the archive from pulse-c's builds alone, so a later look at the machine that says
 * otherwise, such as a uname on PATH, finds no archive for it either and stops there.
 */
const fstarInstall: Command = { ...fstarInstallCommand(pulseCBuilds, [systemProgramLine, systemLine, buildGuardLine(pulseCToolchain, pulseCPlatforms)]), lock: { tool: "fstar", version: fstarPin.version } };

/**
 * Installs Clang 23 and the LLVM and libclang development packages PAL links ({@link palLlvmPackages}), unless they are
 * there and work ({@link palLlvmReady}). They come from the distribution's own apt packages when it has them, after an
 * apt-get update when apt has no candidate for them yet. Only when the distribution has none does it add apt.llvm.org's
 * archive for this release, as PAL's own CI installs Clang 23, and leave the install to apt: LLVM's signing key must have
 * the SHA-256 pdd-kit pins (palLlvmAptKey, llvm.ts) before anything runs as root, the archive's entry names that key
 * alone (`Signed-By`, so no other archive is trusted with it), and apt checks every package it installs from there
 * against it. The packages are pinned by their major version only: apt.llvm.org replaces each build in place. The key
 * and the source are each written whole, as root, to a file of the install's own beside its name: the key is checked
 * against the pinned SHA-256 there, in the copy root wrote, and the source's text is made there from the release name
 * and the key's path. Only then does each get its name with `ln -T`, which never replaces a file and never links into a
 * folder: a name holds a whole file or none, of
 * two installs at once only one gives it, and an install removes only what it gave itself. When the install fails,
 * the source and key it added are removed, and the command stops naming Clang 23, what failed and apt.llvm.org.
 */
export const llvmInstall: Command = {
    argv: ["sh", "-c", [
        `p="${palLlvmPackages}"`,
        `! ${palLlvmReady} 2>/dev/null || exit 0`,
        'candidate() { apt-get install --simulate $p >/dev/null 2>&1; }',
        "if candidate || { sudo apt-get update; candidate; }; then exec sudo apt-get install -y $p; fi",
        `fail() { echo "Clang 23 isn't installed: apt has no $p here, and $1. That install downloads from apt.llvm.org: allow it, or install those packages, then run this again." >&2; exit 1; }`,
        `eval "$(apt-config shell parts Dir::Etc::sourceparts/d etc Dir::Etc/d)" && [ -d "\${parts:-}" ] && [ -d "\${etc:-}" ] || fail "apt-config can't say where apt's sources are, so apt.llvm.org's archive can't be added"`,
        `codename="$(. /etc/os-release && printf %s "\${VERSION_CODENAME:-}")" && case "$codename" in ("" | *[!a-z0-9]*) false;; esac || fail "/etc/os-release names no release codename apt.llvm.org could have, so no archive can be named for this system"`,
        'w="$(mktemp -d)" && [ -d "$w" ] || fail "mktemp couldn\'t make a scratch folder for apt.llvm.org\'s key, so nothing was added"',
        "trap 'rm -rf \"$w\"' EXIT",
        `curl -fsSL https://apt.llvm.org/llvm-snapshot.gpg.key -o "$w/key.asc" || fail "apt.llvm.org's signing key couldn't be downloaded"`,
        `[ "$(sha256sum "$w/key.asc" | cut -d " " -f 1)" = 8b2a587ffd672c4687e7581dad4b2f6c1bb2ad6b480cd9771ba2ff48e0b8c75d ] || fail "apt.llvm.org's signing key isn't the one pdd-kit pins (sha256 8b2a587ffd672c4687e7581dad4b2f6c1bb2ad6b480cd9771ba2ff48e0b8c75d), so nothing was added"`,
        'ring="${etc}keyrings/apt.llvm.org.asc"; src="${parts}apt.llvm.org-23.sources"',
        'sudo install -d -m 755 "${etc}keyrings" || fail "${etc}keyrings couldn\'t be made, so nothing was added"',
        `publish_key() { sudo sh -c 'set -C && umask 022 && t="$1.$$.tmp" && exec 3>"$t" || exit 1; cat >&3 && exec 3>&- && [ "$(sha256sum "$t" | cut -d " " -f 1)" = 8b2a587ffd672c4687e7581dad4b2f6c1bb2ad6b480cd9771ba2ff48e0b8c75d ] && ln -T "$t" "$1"; s=$?; rm -f "$t"; exit $s' sh "$1" < "$2"; }`,
        `publish_source() { sudo sh -c 'case "$2" in ("" | *[!a-z0-9]*) exit 1;; esac; set -C && umask 022 && t="$1.$$.tmp" && exec 3>"$t" || exit 1; printf "Types: deb\\nURIs: https://apt.llvm.org/%s/\\nSuites: llvm-toolchain-%s-23\\nComponents: main\\nSigned-By: %s\\n" "$2" "$2" "$3" >&3 && exec 3>&- && ln -T "$t" "$1"; s=$?; rm -f "$t"; exit $s' sh "$1" "$2" "$3"; }`,
        "publish_key \"$ring\" \"$w/key.asc\" || fail \"$ring is there already, or couldn't be written as the key pdd-kit pins, so nothing was added\"",
        "publish_source \"$src\" \"$codename\" \"$ring\" || { sudo rm -f \"$ring\"; fail \"$src is there already, or couldn't be written, so nothing was added\"; }",
        'sudo apt-get update && sudo apt-get install -y $p && exit 0',
        "s=$?",
        'sudo rm -f "$src" "$ring"',
        `fail "installing them from apt.llvm.org's archive failed (exit $s), so the source and key it added are removed"`,
    ].join("\n")],
};
const rustup: Command = rustupInstall("cargo", "stable");

/** Where the commands find PAL: PDD_KIT_PAL_HOME when set, else the checkout pdd-setup makes in the project, as `palHome` resolves it. */
const home = `\${PDD_KIT_PAL_HOME:-${palCheckout}}`;

/**
 * Clones PAL at its pinned commit under .pdd-kit/vendor/pal, or into PDD_KIT_PAL_HOME when that is set, and builds `pal` and the Palow library's checked files.
 * PAL's build script runs `clang++` and `llvm-config` by those names and needs both from one LLVM, so the build sees
 * Clang 23's under them, from a directory of links in the checkout's git-ignored target/ (PAL's build.rs asks
 * `clang++-23` and `llvm-config-23` first, and the links keep a plain `clang` on PATH from mixing in).
 */
export const palInstall: Command = {
    lock: palPin,
    argv: ["sh", "-c", [
        "set -eu",
        `d="${home}"`,
        `[ -d "$d/.git" ] || git clone https://github.com/FStarLang/pal "$d"`,
        `git -C "$d" fetch --quiet origin ${palPin.version}`,
        `git -C "$d" checkout --quiet --detach ${palPin.version}`,
        `mkdir -p "$d/target/llvm-23-bin"`,
        `for tool in clang clang++ llvm-config; do ln -sf "$(command -v "$tool-23")" "$d/target/llvm-23-bin/$tool"; done`,
        `PATH="$(cd "$d" && pwd)/target/llvm-23-bin:$PATH:\${CARGO_HOME:-$HOME/.cargo}/bin" make -C "$d" rust lib`,
    ].join("\n")],
};

/**
 * The F* flags that check one generated module the way PAL's own tests do: its libraries from their checked files, PAL's
 * library and the generated modules, in `out` (a shell word), searched.
 */
const fstarFlagsIn = (out: string) => `--cache_checked_modules --cache_dir "$w/cache" --already_cached ${pulseLibraries.join(",")} --include "$d/pulse" --include "$d/pulse/_cache" --include ${out}`;
const fstarFlags = fstarFlagsIn('"$w/out"');

/**
 * F* on every module PAL wrote into `out` (a shell word, `$w/out` unless given), interfaces first, with `flags`: each
 * module's JSON messages are kept in `<module file>.messages`, which the trust gate reads, and printed.
 */
const fstarEachModule = (flags: string, indent = "", out = '"$w"/out') => [
    `${indent}for f in ${out}/*.fsti ${out}/*.fst; do`,
    `${indent}  [ -e "$f" ] || continue`,
    `${indent}  s=0; fstar.exe ${flags} --report_assumes warn --message_format json "$f" > "$f.messages" 2>&1 || s=$?`,
    `${indent}  cat "$f.messages"`,
    `${indent}  [ "$s" -eq 0 ] || exit "$s"`,
    `${indent}done`,
];

/**
 * PAL over a unit's C, then F* on every module it wrote, interfaces first, the way the pinned PAL's own test makefile
 * does. Each library's spec header, `pal_specs.h` beside its C, is preincluded with `--include`, so only verification
 * reads the annotated prototypes of the outside functions its files call. PAL exits 0 even when it reports errors, so a
 * diagnostics.json other than `{}` is printed and stops the run, with exit status 125: PAL refused to translate the files,
 * so no contract was checked. `--report_assumes warn` has F* print each escape hatch
 * it sees. The check stops there; prove then runs the trust gate (`pdd-kit tool pulse-c trust`, see trust.ts) on what PAL
 * and F* wrote, and under CI (the CI variable set to anything but empty, 0 or false) fails unless the committed trust
 * gate is the one this pdd-kit writes, since the CI step decides with it. Every file reaches PAL, F* and the trust gate
 * as one argument of its own (see `palShellFunctions`).
 */
function palAndFStar(unit: Pick<Unit, "files" | "spots">, strict: boolean): Command {
    const files = unit.files.filter(file => file.endsWith(".c")).map(listed);
    const headerFiles = unit.files.filter(file => file.endsWith(".h")).map(listed);
    const headers = [...new Set(headerFiles.map(file => file.split("/").pop()!))];
    const spots = (unit.spots ?? []).filter(file => file.endsWith(".c")).map(listed);
    // A list holds one name a line, so a name with a line break can't be one.
    const broken = [...files, ...headerFiles, ...spots].filter(name => name.includes("\n"));
    if (broken.length) return { argv: ["sh", "-c", `echo ${shellQuote(`${broken.join(", ")}: a name with a line break can't be passed on as one name by pulse-c's check: rename ${broken.length === 1 ? "it" : "them"}.`)} >&2; exit 1`] };
    const fstarIn = (out: string, indent: string) => strict
        ? fstarEachModule(fstarFlagsIn(`"${out}"`), indent, `"${out}"`)
        : [`${indent}for f in "${out}"/*.fsti "${out}"/*.fst; do [ -e "$f" ] || continue; fstar.exe ${fstarFlagsIn(`"${out}"`)} --report_assumes warn "$f"; done`];
    // A diagnostic is PAL refusing to translate what it was given, so no contract was checked: exit 125, as a check that
    // can't test what it was given does (mutate counts such a mutant unviable, never killed). PAL exits 0 on every
    // refusal it reports, so its own failure (1 to 125, as a panic's 101) is a crash on the files: 125 too (after each
    // PAL run below). 126 and 127, a PAL that can't run, and a signal pass through.
    const diagnostics = (out: string) => `  [ "$(cat "${out}/diagnostics.json")" = "{}" ] || { cat "${out}/diagnostics.json"; exit 125; }`;
    return {
        argv: ["sh", "-c", [
            "set -eu",
            `d="${home}"`,
            'w="$(mktemp -d)"',
            "trap 'rm -rf \"$w\"' EXIT",
            'lists="$w/lists"; mkdir "$lists"',
            ...palShellFunctions,
            ...palTrackedFiles,
            ...palHeaderCopies,
            // The sources: the unit's C, and each tracked C file that includes one of its headers, never a SPOT, and never a
            // test, by its folder or its name as a unit's tests are told: its main calls the code as no specification can.
            listOf('"$lists/sources"', files),
            ...headers.length ? [
                listOf('"$lists/unit-names"', headers),
                // A tracked header that is the same file as one of the unit's, through a link either way (include/ring.h →
                // ring_impl.h), names it too: a C file that includes it reads the unit's header. git tracks a link as a file of
                // its own, never the files through a link to a folder, so only a header that is a link, or one that a link
                // of the unit's leads to, can be one.
                listOf('"$lists/unit-headers"', headerFiles),
                ': > "$lists/unit-real"; unit_links=""',
                `while IFS= read -r u; do [ ! -L "$u" ] || unit_links=1; r="$(canon "$u")" && printf '%s\\n' "$r" >> "$lists/unit-real"; done < "$lists/unit-headers"`,
                `while IFS= read -r h; do grep -Fxq -e "\${h##*/}" "$lists/unit-names" && continue; [ -L "$h" ] || [ -n "$unit_links" ] || continue; r="$(canon "$h")" || continue; grep -Fxq -e "$r" "$lists/unit-real" || continue; printf '%s\\n' "\${h##*/}" >> "$lists/unit-names"; done < "$lists/h-files"`,
                `while IFS= read -r c; do grep -Fxq -e "$c" "$lists/sources" && continue; case "/$c" in (*/test/* | */tests/* | */__tests__/* | */test_*.c | *_test.c | *.test.c | *.spec.c) continue;; esac; includes "$c" "$lists/unit-names" || continue; holds pdd_spot "$c" && continue; printf '%s\\n' "$c" >> "$lists/sources"; done < "$lists/c-files"`,
            ] : [],
            // The SPOTs: the unit's, and each one the CI step translates, every tracked C file holding pdd_spot that includes
            // pal.h, directly or through a header that does, each once.
            listOf('"$lists/spots"', spots),
            ...palNames,
            `while IFS= read -r c; do holds pdd_spot "$c" || continue; includes "$c" "$lists/pal-names" || continue; grep -Fxq -e "$c" "$lists/spots" && continue; grep -Fxq -e "$c" "$lists/sources" && continue; printf '%s\\n' "$c" >> "$lists/spots"; done < "$lists/c-files"`,
            '[ -s "$lists/sources" ] || [ -s "$lists/spots" ] || fail "no C file to check: the unit names none, and no tracked C file includes its headers or holds a SPOT"',
            ...namedAsGiven,
            ...headerFiles.length ? headersRead(headerFiles) : [],
            ': > "$lists/trust"',
            'if [ -s "$lists/sources" ]; then',
            ...palArguments('"$lists/sources"').map(line => `  ${line}`),
            "  s=0",
            '  databases_unchanged "Before PAL translates the sources"',
            '  run_with "$lists/sources" "$d/target/debug/pal" -I "$d/test" "$@" --outdir "$w/out" || s=$?',
            '  databases_unchanged "While PAL translated the sources"',
            '  if [ "$s" -ne 0 ]; then if [ "$s" -lt 126 ]; then exit 125; fi; exit "$s"; fi',
            diagnostics("$w/out"),
            ...fstarIn("$w/out", "  "),
            ...strict ? [...trustGateInputs('"$lists/sources"', "  ", "$w/out", true), `  { printf '%s\\n' --run "$w/out"; cat "$lists/sources" "$lists/spec-gate"; } >> "$lists/trust"`] : [],
            "fi",
            // Each SPOT alone, as the CI step translates one: with the library's headers, never a preincluded spec header,
            // so its assert stays PAL's. The list is read on its own descriptor, so no program in the loop reads it.
            "i=0",
            "while IFS= read -r c <&3; do",
            '  i=$((i + 1)); o="$w/spot$i"',
            `  printf '%s\\n' "$c" > "$lists/spot"`,
            ...palArguments('"$lists/spot"', "true").map(line => `  ${line}`),
            "  s=0",
            '  databases_unchanged "Before PAL translates $c"',
            '  "$d/target/debug/pal" -I "$d/test" "$@" --outdir "$o" "$c" || s=$?',
            '  databases_unchanged "While PAL translated $c"',
            '  if [ "$s" -ne 0 ]; then if [ "$s" -lt 126 ]; then exit 125; fi; exit "$s"; fi',
            diagnostics("$o"),
            ...fstarIn("$o", "  "),
            ...strict ? [...trustGateInputs('"$lists/spot"', "  ", "$o", true), `  { printf '%s\\n' --run "$o" "$c"; cat "$lists/spec-gate"; } >> "$lists/trust"`] : [],
            'done 3< "$lists/spots"',
            ...strict ? [
                'run_with "$lists/trust" pdd-kit tool pulse-c trust',
                `case "\${CI:-}" in "" | 0 | false) ;; *) pdd-kit tool pulse-c trust-gate --check --dir "$(git rev-parse --show-toplevel 2>/dev/null || pwd)/${trustGateFolder}" ;; esac`,
            ] : [],
        ].join("\n")],
    };
}

/**
 * Shell lines that stop the check for a source or SPOT whose compile_commands.json command compiles it any other way
 * than as the absolute path PAL is given, `pal_absolute`'s. The driver of the clang PAL is built with says which file
 * the command compiles, as PAL's ClangTool runs that driver in the command's folder, so an option's operand that names
 * the same file never counts. PAL keeps nothing of a file clang names otherwise (src/vfs.rs, src/main.rs and
 * src/pass/prune.rs, at the pinned commit), so the check stops for it, as the trust account does. A database of either
 * form whose command the reader can't rebuild as clang reads it stops the check too, before PAL or any clang runs on
 * it, whether or not the unit has a header to probe. Node.js reads the database and asks the driver, with build.ts's
 * own code.
 *
 * The check reads each database once, into a copy of its own (`snapshot`), and keeps the command it checked for each
 * file, which the header probe takes; it never reads the project's database again. PAL reads that database itself, as
 * clang's autoDetectFromSource finds it, with no option to be given another, so `databases_unchanged` stops the check
 * unless each database it read is still the very file it read, by its bytes and its identity, right before and right
 * after each PAL run. A database rewritten during a PAL run and written back before it ends is the one change that can
 * go unseen, until PAL can be given the check's own copy.
 */
const namedAsGiven = [
    // The scripts Node.js reads, copies and compares a database with, build.ts's own code, as files of the check's own.
    listOf('"$lists/database.cjs"', databaseScript().split("\n")),
    listOf('"$lists/database-copy.cjs"', databaseCopyScript().split("\n")),
    listOf('"$lists/database-same.cjs"', databaseSameScript().split("\n")),
    // A program by its absolute path from PATH's absolute folders, never one a relative folder names from wherever it runs.
    `on_path() { ( IFS=:; set -f; for p in $PATH; do case "$p" in (/*) [ -f "$p/$1" ] && [ -x "$p/$1" ] && { printf '%s\\n' "$p/$1"; exit 0; };; esac; done; exit 1 ); }`,
    // The clang PAL is built with, in $cc, by its absolute path, since a database's command runs in a folder of its own;
    // found once, when the check first needs it.
    'cc=""',
    "pal_clang() {",
    '    [ -z "$cc" ] || return 0',
    '    cc="$d/target/llvm-23-bin/clang"; [ -x "$cc" ] || cc=clang-23',
    `    case "$cc" in (/*) ;; (*/*) cc="$(cd -P -- "\${cc%/*}" && pwd -P)/\${cc##*/}";; (*) cc="$(on_path "$cc")" || fail "no folder PATH names by its absolute path holds $cc, the clang PAL is built with, so pulse-c's check can't run PAL's preprocessor or driver";; esac`,
    "}",
    // Node.js, in $nodejs, from PATH's absolute folders only, never a node a relative PATH entry finds in the project;
    // found once, when the check first reads a database. $1 says why the check needs it.
    'nodejs=""',
    "pal_node() {",
    '    [ -z "$nodejs" ] || return 0',
    `    nodejs="$(on_path node)" || fail "$1, and pulse-c's check reads it with Node.js, which no folder PATH names by its absolute path holds: put node on PATH"`,
    "}",
    // The databases the check read, one a line, the k-th copied to $lists/db/k. The files PAL translates that the check
    // looked up a database for, one a line, the n-th's database in the n-th line of $lists/selected (empty for none) and
    // its command, as the reader prints it, in $lists/command-n (empty for none, or for a file the check runs no
    // command of, as a spec header PAL translates on its own).
    'mkdir "$lists/db"; : > "$lists/databases"; : > "$lists/checked"; : > "$lists/selected"',
    // The database PAL reads for the absolute file $1, as clang's autoDetectFromSource finds one: the nearest
    // compile_commands.json, else compile_flags.txt, in the file's folder or above; nothing when there is none.
    "selected() {",
    '    q="${1%/*}"',
    "    while :; do",
    `        if [ -e "$q/compile_commands.json" ]; then printf '%s\\n' "$q/compile_commands.json"; return 0; fi`,
    `        if [ -e "$q/compile_flags.txt" ]; then printf '%s\\n' "$q/compile_flags.txt"; return 0; fi`,
    '        [ -n "$q" ] || return 0',
    '        q="${q%/*}"',
    "    done",
    "}",
    // The check's own copy of the database $1, taken the first time the check reads it.
    "snapshot() {",
    `    k="$(grep -Fxn -e "$1" "$lists/databases" | sed -n '1s/:.*//p')"`,
    '    if [ -z "$k" ]; then',
    `        printf '%s\\n' "$1" >> "$lists/databases"; k="$(wc -l < "$lists/databases" | tr -d ' ')"`,
    `        "$nodejs" "$lists/database-copy.cjs" "$1" "$lists/db/$k" || fail "pulse-c's check can't read $1, the compilation database PAL reads"`,
    "    fi",
    `    printf '%s\\n' "$lists/db/$k"`,
    "}",
    // Notes the file $1, which PAL translates, once: the database PAL reads for it, and that database's copy, in $db and
    // $copy (both empty for none), its line in $lists/checked in $n.
    "noted() {",
    '    a="$(pal_absolute "$1")"',
    `    n="$(grep -Fxn -e "$a" "$lists/checked" | sed -n '1s/:.*//p')"`,
    '    if [ -n "$n" ]; then db="$(sed -n "\${n}p" "$lists/selected")"; copy=""; [ -z "$db" ] || copy="$(snapshot "$db")"; return 0; fi',
    '    db="$(selected "$a")"; copy=""',
    `    printf '%s\\n' "$a" >> "$lists/checked"; printf '%s\\n' "$db" >> "$lists/selected"; n="$(wc -l < "$lists/checked" | tr -d ' ')"; : > "$lists/command-$n"`,
    '    [ -n "$db" ] || return 0',
    `    pal_node "$1 has a compilation database above it, whose command PAL compiles it with"`,
    '    copy="$(snapshot "$db")"',
    "}",
    "as_given() {",
    '    noted "$1"',
    '    [ -n "$db" ] || return 0',
    "    pal_clang",
    `    "$nodejs" "$lists/database.cjs" "$a" "$a" "$cc" "$db" "$copy" > "$lists/command-$n" || fail "PAL translates none of $1 with the command its compilation database gives, so pulse-c's check stops"`,
    "}",
    // Stops the check unless PAL would still read, for each file the check noted, the database the check read for it, or
    // none where it read none, and each database the check read is still the file it read; $1 says when.
    "databases_unchanged() {",
    "    while IFS= read -r a <&5 && IFS= read -r was <&6; do",
    '        now="$(selected "$a")"',
    `        [ "$now" = "$was" ] || fail "$1, PAL would read \${now:-no compilation database} for $a, where pulse-c's check read \${was:-none}, and PAL reads it itself, so what PAL compiles can't be told: the check stops"`,
    '    done 5< "$lists/checked" 6< "$lists/selected"',
    '    [ -s "$lists/databases" ] || return 0',
    `    "$nodejs" "$lists/database-same.cjs" "$lists/databases" "$lists/db" || fail "$1, a compilation database PAL reads is no longer the one pulse-c's check read and checked, and PAL reads it itself, so what PAL compiles can't be told: the check stops"`,
    "}",
    'while IFS= read -r c <&3; do as_given "$c"; done 3< "$lists/sources"',
    'while IFS= read -r c <&3; do as_given "$c"; done 3< "$lists/spots"',
];

/**
 * Shell lines that stop the check unless PAL reads each of `headers`, the unit's, as it translates the sources and each
 * SPOT: each must be among the headers PAL's preprocessor, the clang PAL is built with, opens for one of them with PAL's
 * arguments (`-H` prints each, one a line), or a spec header PAL preincludes for one. A SPOT of other code, or a run of
 * no file at all, would otherwise pass for a header nothing reads, such as a spec header no C file sits beside. Files
 * are compared by their real paths, every link followed, so each name of one is one.
 */
const headersRead = (headers: readonly string[]) => [
    "pal_clang",
    ': > "$lists/opened"',
    // PAL's compilation database for a file, as it finds one (clang's autoDetectFromSource): the nearest
    // compile_commands.json or compile_flags.txt in the file's folder or above, whose command `namedAsGiven` read and
    // checked once.
    "opened() {",
    '    f="$1"; shift',
    '    a="$(pal_absolute "$f")"',
    // The command the check read and checked for it, never the database read again.
    `    n="$(grep -Fxn -e "$a" "$lists/checked" | sed -n '1s/:.*//p')"`,
    `    [ -n "$n" ] || fail "pulse-c's check read no compilation database for $f before it probed the headers PAL reads"`,
    '    cp "$lists/command-$n" "$lists/database"',
    '    if [ -s "$lists/database" ]; then',
    // As PAL runs it: in the database's folder, with PAL's own arguments, from the project's folder, before the
    // database's flags.
    '        dir="$(sed -n 1p "$lists/database")"; mode="$(sed -n 2p "$lists/database")"; prev=""',
    // In the driver mode the command runs in, its last --driver-mode= or the one its program's name gives (clang++ reads a
    // .c file as C++), with PAL's clang, never the database's program. A mode whose options aren't GCC's can't be probed so.
    `        case "$mode" in ("" | --driver-mode=gcc | --driver-mode=g++ | --driver-mode=cpp) ;; (*) fail "$f's compilation database runs it in clang's $mode, where pulse-c's check can't run PAL's preprocessor with its own options, so it can't tell which headers PAL reads";; esac`,
    // PAL's -I folders come before the database's flags and its spec headers after them, each from the project's folder,
    // as cpp/impl.cpp's parse_file inserts them: a database's own -include then comes first. Every flag goes before a
    // command's --, as clang's argument adjusters insert one, and the file after it.
    `        { printf '%s\\n' "$cc" $mode; for x in -I "$d/test" "$@"; do if [ "$prev" = -I ]; then abs_x="$(absolute "$x")" || exit 1; printf -- '-I\\n%s\\n' "$abs_x"; fi; prev="$x"; done; printf '%s\\n' -DC2PULSE -fno-builtin -D_FORTIFY_SOURCE=0; sed '1,2d; /^--$/,$d' "$lists/database"; printf '%s\\n' -E -H; prev=""; for x in "$@"; do if [ "$prev" = --include ]; then abs_x="$(absolute "$x")" || exit 1; printf -- '-include\\n%s\\n' "$abs_x"; fi; prev="$x"; done; sed '1,2d' "$lists/database" | sed -n '/^--$/,$p'; printf '%s\\n' "$a"; } > "$lists/probe"`,
    `        (cd "$dir" && run_with "$lists/probe") < /dev/null > /dev/null 2> "$lists/heard" || { cat "$lists/heard" >&2; fail "PAL's preprocessor fails on $f, so pulse-c's check can't tell that PAL reads the unit's headers"; }`,
    `        sed -n 's/^\\.\\{1,\\} //p' "$lists/heard" | while IFS= read -r x; do case "$x" in (/*) printf '%s\\n' "$x";; (*) printf '%s/%s\\n' "$dir" "$x";; esac; done >> "$lists/opened"`,
    "    else",
    `        "$cc" -DC2PULSE -fno-builtin -D_FORTIFY_SOURCE=0 -I "$d/test" "$@" -E -H "$f" < /dev/null > /dev/null 2> "$lists/heard" || { cat "$lists/heard" >&2; fail "PAL's preprocessor fails on $f, so pulse-c's check can't tell that PAL reads the unit's headers"; }`,
    `        sed -n 's/^\\.\\{1,\\} //p' "$lists/heard" >> "$lists/opened"`,
    "    fi",
    '    cat "$lists/spec-headers" >> "$lists/opened"',
    "}",
    'if [ -s "$lists/sources" ]; then',
    ...palArguments('"$lists/sources"').map(line => `  ${line}`),
    '  while IFS= read -r c <&3; do opened "$c" "$@"; done 3< "$lists/sources"',
    "fi",
    "while IFS= read -r c <&3; do",
    `  printf '%s\\n' "$c" > "$lists/spot"`,
    ...palArguments('"$lists/spot"', "true").map(line => `  ${line}`),
    '  opened "$c" "$@"',
    'done 3< "$lists/spots"',
    'sort -u "$lists/opened" > "$lists/opened-names"',
    ': > "$lists/opened-real"',
    `while IFS= read -r p; do r="$(canon "$p")" && printf '%s\\n' "$r" >> "$lists/opened-real"; done < "$lists/opened-names"`,
    listOf('"$lists/unit-headers"', headers),
    "while IFS= read -r h <&3; do",
    '  want="$(canon "$h")" || want=""',
    `  [ -n "$want" ] && grep -Fxq -e "$want" "$lists/opened-real" || fail "$h is read by no C file pulse-c's check translates, so the check would pass without it: name a C file that reads it among the unit's files (with mutate, an --input), one that includes it or, for ${specHeader}, one beside it or that includes a header beside it"`,
    'done 3< "$lists/unit-headers"',
];

/**
 * Shell lines, after PAL has translated the files in `list` (a shell word naming a list) into `out` and F* has checked
 * it, that keep what the trust gate reads beside it: PAL's command line, one argument a line, from which it runs PAL's
 * preprocessor and the build's on each file; PAL's IR (`--print-ir`); and PAL's translation of each preincluded spec
 * header on its own, which places each contract the header states. `$lists/spec-gate` gets the gate's arguments for
 * those headers, one a line. "$@" is PAL's arguments, which the spec headers' runs then replace. With `bound`, each PAL
 * run is checked before and after against the compilation databases the check read (`databases_unchanged`).
 */
const trustGateInputs = (list: string, indent = "", out = "$w/out", bound = false) => [
    `printf '%s\\n' "$d/target/debug/pal" -I "$d/test" "$@" > "${out}/${palArgvFile}"`,
    ...bound ? ['databases_unchanged "Before PAL prints its IR"'] : [],
    `run_with ${list} "$d/target/debug/pal" -I "$d/test" "$@" --print-ir > "${out}/${palIrFile}"`,
    ...bound ? ['databases_unchanged "While PAL printed its IR"'] : [],
    ': > "$lists/spec-gate"',
    "s=0",
    "while IFS= read -r h <&4; do",
    "    s=$((s + 1))",
    '    set --; while IFS= read -r dir; do set -- "$@" -I "$dir"; done < "$lists/incs"',
    // A spec header PAL translates on its own reads the database above it, which the check notes when it first meets it.
    ...bound ? ['    noted "$h"', '    databases_unchanged "Before PAL translates $h"'] : [],
    '    "$d/target/debug/pal" -I "$d/test" "$@" --outdir "$w/spec$s" "$h" >/dev/null 2>&1 || true',
    ...bound ? ['    databases_unchanged "While PAL translated $h"'] : [],
    `    printf '%s\\n' --spec "$h" --spec-out "$w/spec$s" >> "$lists/spec-gate"`,
    'done 4< "$lists/spec-headers"',
].map(line => `${indent}${line}`);

/** setup is done when the pinned PAL translates a smoke C file with no error and the pinned F* verifies every module it wrote. */
export const palSmoke: Command = {
    argv: ["sh", "-c", [
        "set -eu",
        `d="${home}"`,
        'w="$(mktemp -d)"',
        "trap 'rm -rf \"$w\"' EXIT",
        `printf '%s\\n' '#include "pal.h"' '#include <stdint.h>' 'int32_t inc(int32_t x) _requires(x < 100) _ensures(return == x + 1) { return x + 1; }' > "$w/smoke.c"`,
        `"$d/target/debug/pal" -I "$d/test" --outdir "$w/out" "$w/smoke.c"`,
        `[ "$(cat "$w/out/diagnostics.json")" = "{}" ]`,
        `for f in "$w"/out/*.fsti "$w"/out/*.fst; do fstar.exe --cache_checked_modules --cache_dir "$w/cache" --already_cached ${pulseLibraries.join(",")} --include "$d/pulse" --include "$d/pulse/_cache" --include "$w/out" "$f"; done`,
    ].join("\n")],
};

const pins: readonly ToolPin[] = [
    palPin,
    { tool: "fstar", version: fstarPin.version, source: `${fstarArchive}, sha256 ${fstarChecksums.archive}` },
    { tool: "z3", version: fstarPin.z3, source: `bundled with the F* release, the version its --z3version defaults to; sha256 ${fstarChecksums.z3}` },
    karamelPin,
    { tool: "clang", version: `${palLlvmMajor}.x with libclang-${palLlvmMajor}-dev, libclang-cpp${palLlvmMajor}-dev and llvm-config`, source: `the distribution's own apt packages, else https://apt.llvm.org's archive, signed by the key with sha256 ${palLlvmAptKey.sha256}` },
    { tool: "rust", version: "stable, crates pinned by PAL's Cargo.lock", source: "https://rustup.rs" },
];

/** The pinned PAL as pdd-kit installs it for itself: its checkout, built by the same setup commands pdd-setup runs, in a folder of its own. */
export const palTool: PinnedTool = {
    tool: "pal",
    version: palPin.version,
    installed: async dir => isBuiltCheckout(dir, palPin.version, palPaths(dir).pal),
    install: () => {
        // PAL is built to run with the pinned F* and links Clang from apt: where pulse-c doesn't install, it stops before it
        // downloads anything.
        requireBuild({ tool: "pal", version: palPin.version }, pulseCToolchain, pulseCPlatforms);
        requirePinnedRustup("pal", palPin.version, "cargo");
        return [fstarInstall, llvmInstall, rustup, palInstall];
    },
    env: dir => ({ PDD_KIT_PAL_HOME: dir }),
    hosts: ["github.com", "release-assets.githubusercontent.com", "apt.llvm.org", "static.rust-lang.org", "index.crates.io", "static.crates.io"],
    relocatable: false,
};

/**
 * How the unit is verified, by the C-path rule. The survey, `pal` over its translation units (see `survey`), comes
 * first: with no construct PAL can't translate, the unit is verified in place and erasure is compiling the same C
 * without C2PULSE. Otherwise it is a Pulse rewrite extracted with KaRaMeL, the original C kept as the reference, and
 * `why` quotes the survey. When PAL can't survey the unit at all, neither path applies, and it names no fallback. A PAL
 * that isn't built at the pinned commit is installed first (see `pinnedCheckout`), and one that can't be installed stops
 * resolution instead of sending the unit elsewhere. PAL surveys only the C the project has: C
 * the plan will create isn't there to translate, and is written in what PAL annotates, so a unit with only new C is
 * verified in place.
 */
async function supports(unit: Unit, signal: AbortSignal, project?: string): Promise<Support> {
    const cwd = project ?? process.cwd();
    const { existing, planned } = await filesOnDisk(unit.files, cwd);
    const files = cFiles({ files: existing }, cwd);
    if (files.length) await pinnedCheckout(palHome(cwd), "PDD_KIT_PAL_HOME", palTool, home => palPaths(home).pal, signal);
    const result = await survey(files, cwd, signal);
    if (!result.setUp) throw new Error(`pulse-c can't survey ${unit.name}: ${result.problems.join("; ")}`);
    if (result.lines.length) {
        return { ok: true, relation: { kind: "extraction", extractor: extractorCommand(unit), reference: referenceCommand(unit) }, why: `PAL can't annotate it in place, so it is a Pulse rewrite, ${extractionFolder(unit)}/${extractionModule(unit)}.fst, extracted to C with KaRaMeL and tested against the original: ${result.lines.join("; ")}.` };
    }
    const onlyNewC = !files.length && planned.some(file => file.endsWith(".c"));
    if (result.problems.length && !onlyNewC) return { ok: false, reasons: result.problems.map(problem => `PAL can't survey it, so neither PAL nor a Pulse rewrite applies: ${problem}`) };
    const header = join(palPaths(palHome(cwd)).header, "..");
    return { ok: true, relation: { kind: "in-place", erasure: { argv: ["cc", "-c", "-o", "/dev/null", "-I", header, ...unit.files.filter(file => file.endsWith(".c"))] } } };
}

/** pulse-c: C verified in place, annotated with pal.h, translated by PAL into Pulse and checked by F*; or, where PAL can't annotate it, a Pulse rewrite extracted to C with KaRaMeL. */
export const pulseC = {
    id: "pulse-c",
    title: "Pulse through PAL, verifying the C in place, or extracted with KaRaMeL",
    languages: ["c"],
    supports,
    ensureTool: async (cwd, signal) => { await pinnedCheckout(palHome(cwd), "PDD_KIT_PAL_HOME", palTool, home => palPaths(home).pal, signal); },
    setup: { pins, layout: pulseCLayout, install: [fstarInstall, llvmInstall, rustup, palInstall], ready: palSmoke },
    translators: [{
        id: "pal",
        tool: "pal",
        repository: palPin.source,
        pin: palPin,
        direction: "to-formal",
        preference: "preferred",
        languages: ["c"],
        run: (unit, out) => {
            const files = unit.files.filter(file => file.endsWith(".c")).map(listed);
            const broken = files.filter(name => name.includes("\n"));
            if (broken.length) return { argv: ["sh", "-c", `echo ${shellQuote(`${broken.join(", ")}: a name with a line break can't be passed on as one name to PAL: rename ${broken.length === 1 ? "it" : "them"}.`)} >&2; exit 1`] };
            return { argv: ["sh", "-c", [
                "set -eu",
                `d="${home}"`,
                'lists="$(mktemp -d)"',
                "trap 'rm -rf \"$lists\"' EXIT",
                ...palShellFunctions,
                ...palTrackedFiles,
                listOf('"$lists/files"', files),
                ...palArguments('"$lists/files"'),
                `run_with "$lists/files" "$d/target/debug/pal" -I "$d/test" "$@" --outdir ${shellQuote(out)}`,
            ].join("\n")] };
        },
        notes: "One Pulse module per C declaration. PAL exits 0 even when it reports errors; they are diagnostics.json's error entries, and TranslationErrors.fst then holds `let _ = assert False`, so F* fails too.",
    }, {
        id: "karamel",
        tool: "krml",
        repository: "https://github.com/FStarLang/karamel",
        pin: karamelPin,
        direction: "to-source",
        preference: "alternative",
        languages: ["c"],
        via: { tool: "F* Custard (--codegen KrmlC)", repository: "https://github.com/FStarLang/FStar" },
        run: unit => extractorCommand(unit),
        notes: "Only for a unit PAL can't annotate in place: its Pulse rewrite is extracted with F*'s Custard and KaRaMeL, every KaRaMeL warning fatal, into <Module>/ beside the original C, the rewrite's own folder. Extracting again writes the same bytes, so a diff against the committed C shows a hand edit; crosscheck runs that C against the original.",
    }],
    commands: {
        check: unit => palAndFStar(unit, false),
        prove: unit => palAndFStar(unit, true),
        extract: unit => extractorCommand(unit),
        checksTogether: true,
    },
    ci: {
        install: [
            { name: "Install the pinned F* from its release archive, checked against pdd-kit's checksum; it bundles Pulse, KaRaMeL and its Z3", run: fstarInstall, cacheKey: [fstarPin.version, fstarChecksums.archive] },
            { name: `Install Clang ${palLlvmMajor} with libclang's development packages, which PAL links`, run: llvmInstall, cacheKey: [`llvm-${palLlvmMajor}`] },
            { name: "Install Rust, which builds PAL, where the runner has none, from rustup's pinned rustup-init, checked against pdd-kit's SHA-256", run: rustup },
            { name: "Check out PAL at its pinned commit and build it and the Palow library", run: palInstall, cacheKey: [fstarPin.version, palPin.version] },
        ],
        files: [{
            path: `${trustGateFolder}/${trustGateFile}`,
            write: { argv: ["pdd-kit", "tool", "pulse-c", "trust-gate"] },
            describe: "the trust gate `pdd-kit tool pulse-c trust` runs, as one script that runs with Node.js 18 or later: over what PAL and F* wrote for every C file, reading only PAL's and F*'s output, it exits 1 on an escape F* reports beyond PAL's three target facts, on any assume or admit in the generated F* beyond what PAL itself writes, on `_pal_admit` in the C PAL's preprocessor prints, on a repository file the build's preprocessor prints otherwise, on a line directive in one or a C standard the build reads that PAL doesn't, on a proved function with external linkage the build's objects don't show is the one strong definition, on a C file whose compilation database command names it any other way than as the absolute path PAL is given, of which PAL keeps nothing, and unless each outside function PAL assumes (but one another file's run proves with the same contract, which the build's objects show is the one definition the link binds), each `_include_pulse` module and each `_inline_pulse` in PAL's IR carries its own `// TRUSTED: <why>` comment where PAL places it, with no TRUSTED comment elsewhere. Write it again whenever pdd-kit changes",
        }],
        steps: [{
            name: `Check each library's copy of pal.h is the pinned PAL's, then translate every C file that includes pal.h, directly or through a header, with PAL, its library's pal_specs.h preincluded, check each module with F*, and run the committed ${trustGateFolder}/${trustGateFile} over all of it`,
            run: {
                argv: ["sh", "-c", [
                    "set -eu",
                    `d="${home}"`,
                    'top="$(mktemp -d)"',
                    "trap 'rm -rf \"$top\"' EXIT",
                    'lists="$top/lists"; mkdir "$lists"',
                    ...palShellFunctions,
                    ...palTrackedFiles,
                    ...palHeaderCopies,
                    ...palNames,
                    `{ while IFS= read -r c; do ! includes "$c" "$lists/pal-names" || printf '%s\\n' "$c"; done < "$lists/c-files"; } > "$lists/pal-files"`,
                    ': > "$lists/trust"',
                    "i=0",
                    // Each C file on its own, the list read on its own descriptor, so no program in the loop reads it.
                    "while IFS= read -r c <&3; do",
                    '  i=$((i + 1)); w="$top/$i"',
                    `  printf '%s\\n' "$c" > "$lists/one"`,
                    // A proof-oriented test (pdd_spot) gets no preincluded spec header: pal.h's checked `assert` would
                    // come first, and the test's own <assert.h> would put the C library's back, which PAL doesn't check.
                    ...palArguments('"$lists/one"', 'holds pdd_spot "$c"').map(line => `  ${line}`),
                    `  "$d/target/debug/pal" -I "$d/test" "$@" --outdir "$w/out" "$c"`,
                    '  [ "$(cat "$w/out/diagnostics.json")" = "{}" ] || { cat "$w/out/diagnostics.json"; exit 1; }',
                    ...fstarEachModule(fstarFlags, "  "),
                    ...trustGateInputs('"$lists/one"', "  "),
                    '  rm -rf "$w/cache"',
                    `  { printf '%s\\n' --run "$w/out" "$c"; cat "$lists/spec-gate"; } >> "$lists/trust"`,
                    'done 3< "$lists/pal-files"',
                    `[ ! -s "$lists/trust" ] || run_with "$lists/trust" node ${trustGateFolder}/${trustGateFile} pulse-c --whole`,
                ].join("\n")],
            },
        }],
    },
    skills: ["pulse-c", "pal-proving", ...fstarSkills],
    tools: { ...pulseCTools, ...specQualityTools("in-place", pins), source: sourceTool("pulse-c", pulseCSources) },
    terms: pulseCTerms,
} satisfies ProofBackend;
