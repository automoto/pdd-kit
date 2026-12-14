#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
work="$FSTAR_BUILD_WORK"
row=source
pins="$(node "$here/pins.mjs" source "$PLATFORM")"
eval "$pins"
. "$here/lib.sh"

archive="$(download "$nightly_asset")"
if [ "$1" = fetch ]; then
	mkdir -p "$work/downloads"
	fetch "FStarLang/FStar-nightly $nightly_tag" "$nightly_url" "$nightly_archive_sha256" "$archive"
	source_input "FStarLang/FStar $nightly_tag" "https://github.com/FStarLang/FStar" "$commit"
	source_input "FStarLang/karamel (F*'s submodule)" "https://github.com/FStarLang/karamel" "$karamel"
	if [ "$nightly_z3_sha256" != "$release_z3_sha256" ]; then fetch_release_inputs; fi
	fetch_license_inputs
	fetch_library_inputs
	exit 0
fi

base="$tool-$version-$PLATFORM"
stage="$OUT/$base"
check "the F* nightly archive" "$(hash "$archive")" "$nightly_archive_sha256"
rm -rf "$stage" "$work/nightly"
mkdir -p "$work/nightly"
untar "$archive" "$work/nightly"
mv "$work/nightly/fstar" "$stage"
library="$stage/lib/fstar/pulse/pulse/lib"
if [ -d "$library/effects" ] && ! grep -qx effects "$library/fstar.include"; then echo effects >>"$library/fstar.include"; fi

keep_only_pinned_z3 "$stage/lib/fstar"
solver="$stage/lib/fstar/z3-$z3"
check "the nightly's Z3 $z3" "$(hash "$solver/bin/z3")" "$nightly_z3_sha256"
if [ "$nightly_z3_sha256" != "$release_z3_sha256" ]; then
	unpack_release "$work/release-fstar"
	rm -rf "$solver"
	cp -R "$work/release-fstar/lib/fstar/z3-$z3" "$solver"
fi

stage_license_files "$stage"
cp "$stage/LICENSE" "$stage/licenses/fstar-LICENSE"
cp "$stage/LICENSE-fsharp.txt" "$stage/licenses/fstar-LICENSE-fsharp.txt"
cp "$stage/lib/fstar/z3-$z3/LICENSE.txt" "$stage/licenses/z3-LICENSE.txt"
case "$PLATFORM" in darwin-*) bundle_darwin_libraries "$stage" bin/fstar.exe bin/krml ;; esac

"$stage/bin/fstar.exe" --version | tee "$work/nightly-version.txt"
grep -Fxq "F* $nightly_tag" "$work/nightly-version.txt" || { echo "fstar.exe --version doesn't name $nightly_tag" >&2; exit 1; }
grep -Fxq "commit=$commit" "$work/nightly-version.txt" || { echo "fstar.exe --version doesn't name commit $commit" >&2; exit 1; }
printf '%s\n' "$commit" >"$stage/version.txt"
FSTAR_BUILD_EXTRA='{"admit":true}' write_outputs "$stage" "$base" "$version" bin/fstar.exe "lib/fstar/z3-$z3/bin/z3" version.txt
echo "staged $base"
