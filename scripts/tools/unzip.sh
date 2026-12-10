#!/usr/bin/env bash
# unzip.sh <archive.zip> <folder>: installs one tool archive into <folder> the way pdd-kit installs it, with the core's
# own installer (packages/core/scripts/artifact-install.mjs: the archive's SHA-256 first, then Node's unzip, which reads
# the zstd entries the tool archives use).
set -euo pipefail
zip="$1"; to="$2"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
mkdir -p "$to"
# The installer refuses to unpack through a link, and macOS's temporary folders sit under one (/var), so the folder is
# named by its real path.
to="$(cd "$to" && pwd -P)"
native() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else printf '%s' "$1"; fi; }
# Hashed from stdin: sha256sum escapes its output line when the file name has a backslash, as a Windows path does.
sum="$( (sha256sum < "$zip" 2>/dev/null || shasum -a 256 < "$zip") | cut -d' ' -f1)"
url="file://$(native "$zip")"
case "$url" in file://[A-Za-z]:*) url="file:///${url#file://}" ;; esac
node "$(native "$root/packages/core/scripts/artifact-install.mjs")" "$url" "$sum" . "$(native "$to")"
