#!/usr/bin/env bash
# pulse-c's F*, the fstar/<release> row: F*'s own release archive for this platform, checked against pdd-kit's pins and
# laid out as pdd-kit installs it. build.sh runs `fetch`, then `stage` with no network.
#
# The archive holds the release's `fstar` folder: bin/fstar.exe and bin/krml (with a bin/krml.exe copy on Windows, which
# runs a program by that name, beside the release's bin/libgmp-10.dll), lib/fstar with only the Z3 F* is handed
# (z3-<z3>), lib/krml, include, share, and licenses/. On macOS the release's fstar.exe and krml load GMP and zstd from
# Homebrew's folders by absolute path, so GMP and zstd are built from their pinned sources into lib/ and the binaries are
# pointed at them.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
work="$FSTAR_BUILD_WORK"
row=release
pins="$(node "$here/pins.mjs" release "$PLATFORM")"
eval "$pins"
. "$here/lib.sh"

if [ "$1" = fetch ]; then
	fetch_release_inputs
	fetch_license_inputs
	fetch_library_inputs
	exit 0
fi

base="$tool-$version-$PLATFORM"
stage="$OUT/$base"
rm -rf "$stage"
unpack_release "$stage"
[ "$(tr -d '\r\n' <"$stage/version.txt")" = "$version" ] || { echo "version.txt names $(cat "$stage/version.txt"), not $version" >&2; exit 1; }
keep_only_pinned_z3 "$stage/lib/fstar"
exe=""
case "$PLATFORM" in win32-*) exe=.exe; cp "$stage/bin/krml" "$stage/bin/krml.exe" ;; esac

stage_license_files "$stage"
cp "$stage/LICENSE" "$stage/licenses/fstar-LICENSE"
cp "$stage/LICENSE-fsharp.txt" "$stage/licenses/fstar-LICENSE-fsharp.txt"
cp "$stage/lib/fstar/z3-$z3/LICENSE.txt" "$stage/licenses/z3-LICENSE.txt"
case "$PLATFORM" in
	win32-*) windows_gmp_licenses "$stage" ;;
	darwin-*) bundle_darwin_libraries "$stage" bin/fstar.exe bin/krml ;;
esac

write_outputs "$stage" "$base" "$version" bin/fstar.exe bin/krml lib/krml "lib/fstar/z3-$z3/bin/z3$exe"
echo "staged $base"
