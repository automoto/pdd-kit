#!/usr/bin/env bash
# In MSYS2's UCRT64 shell, for msys2-sources.mjs: for each DLL in <stage>/bin, the MSYS2 package that installed
# /ucrt64/bin/<DLL>, its installed version and its licenses (pacman's local record, joined by |), one tab-separated line
# each. A DLL whose package pacman can't name stops it, so no bundled DLL escapes the check of its source.
#
#   bash msys2-packages.sh <stage>
set -euo pipefail
cd "$1"
for lib in bin/*.dll; do
  [ -f "$lib" ] || continue
  pkg="$(pacman -Qqo "/ucrt64/$lib" 2>/dev/null)" || { echo "msys2-packages.sh: no MSYS2 package owns /ucrt64/$lib" >&2; exit 1; }
  pkg="${pkg%%$'\n'*}"
  [ -n "$pkg" ] || { echo "msys2-packages.sh: pacman named no package for /ucrt64/$lib" >&2; exit 1; }
  version="$(pacman -Q "$pkg" | cut -d' ' -f2)"
  licenses="$(sed -n '/^%LICENSE%$/,/^$/p' "/var/lib/pacman/local/$pkg-$version/desc" | sed '1d;/^$/d' | paste -sd'|' -)"
  [ -n "$licenses" ] || { echo "msys2-packages.sh: pacman records no license for $pkg $version" >&2; exit 1; }
  printf '%s\t%s\t%s\t%s\n' "$lib" "$pkg" "$version" "$licenses"
done
