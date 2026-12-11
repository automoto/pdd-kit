#!/usr/bin/env bash
# pack-staged.sh <staged folder root> <dist> <dist-any>: packs every tool folder a family's build.sh staged into one
# archive each, with pack-zip.mjs (PACK_ZIP_METHOD and PACK_ZIP_LEVEL choose the entries' compression). Before packing a
# Linux or platform-independent tool, it records in the folder's pdd-kit-build.json the newest glibc symbol version its binaries need, as
# "glibc", which the core compares with the machine's glibc before it downloads. A platform-independent tool goes to
# <dist-any>, the rest to <dist>, each with the .json files its build wrote beside it. A source archive a license
# requires the release to carry, staged as a .tar.gz, .tar.xz or .tar.zst file, goes to <dist-any> unchanged.
set -euo pipefail
out="$1"; dist="$2"; dist_any="$3"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
mkdir -p "$dist" "$dist_any"
# An empty level means the packer's own default.
[ -n "${PACK_ZIP_LEVEL:-}" ] || unset PACK_ZIP_LEVEL
native() { if command -v cygpath >/dev/null; then cygpath -w "$1"; else printf '%s' "$1"; fi; }
for staged in "$out"/*/; do
  [ -d "$staged" ] || continue
  staged="${staged%/}"
  [ -e "$staged/pdd-kit-build.json" ] || { echo "$staged has no pdd-kit-build.json" >&2; exit 1; }
  [ -e "$staged.inputs.json" ] || { echo "$staged has no .inputs.json beside it" >&2; exit 1; }
  platform="$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).platform ?? "any"' "$(native "$staged/pdd-kit-build.json")")"
  # Linux tools, and platform-independent ones (a jar's JNI libraries): what glibc they need on Linux.
  case "$platform" in
    linux-*|any) command -v readelf >/dev/null && node "$(native "$here/glibc-floor.mjs")" "$(native "$staged")" ;;
  esac
  to="$dist"; [ "$platform" = any ] && to="$dist_any"
  node "$(native "$here/pack-zip.mjs")" "$(native "$staged")" "$(native "$to/$(basename "$staged").zip")" "$platform"
  cp "$staged".*.json "$to/"
done
for src in "$out"/*.tar.gz "$out"/*.tar.xz "$out"/*.tar.zst; do
  if [ -e "$src" ]; then cp "$src" "$dist_any/"; fi
done
