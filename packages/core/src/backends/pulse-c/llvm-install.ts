import type { Command } from "../types.ts";
import { palLlvmPackages, palLlvmReady } from "./llvm.ts";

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
