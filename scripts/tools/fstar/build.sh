#!/usr/bin/env bash
# Stages pdd-kit's F* archives for one platform, as scripts/tools/README.md's family interface says: every row of the
# family in one call, each as $OUT/<asset>/ with pdd-kit-build.json and licenses/, plus $OUT/<asset>.inputs.json and
# $OUT/<asset>.checks.json (the SHA-256 of the files an install checks, as this archive holds them). tools-family.yml
# packs each staged folder.
#
#   PLATFORM=<linux-x64|linux-arm64|darwin-arm64|darwin-x64|win32-x64|any> OUT=<folder> [ZIPS=<folder>] [ROW=release|source] bash build.sh
set -euo pipefail
: "${PLATFORM:?set PLATFORM}" "${OUT:?set OUT}"

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
if [ "$PLATFORM" = any ]; then
	mkdir -p "$OUT"
	eval "$(node "$here/pins.mjs" sources)"
	. "$here/lib.sh"
	while read -r file url sha256 mirror; do
		download_from "$OUT/$file.part" "$url" "$mirror"
		found="$(node "$here/sha256.mjs" file "$OUT/$file.part")"
		[ "$found" = "$sha256" ] || { echo "$url has SHA-256 $found, not the pinned $sha256" >&2; rm -f "$OUT/$file.part"; exit 1; }
		mv "$OUT/$file.part" "$OUT/$file"
	done <<<"$sources"
	exit 0
fi

rows="${ROW:-release source}"
case "$PLATFORM" in win32-*) [ "${ROW:-}" = source ] || rows="release" ;; esac
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
work="${FSTAR_BUILD_WORK:-}"
if [ -z "$work" ]; then work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT; fi
mkdir -p "$work"
export PLATFORM OUT FSTAR_BUILD_WORK="$work" FSTAR_ROWS="$rows"
export SOURCE_DATE_EPOCH="${SOURCE_DATE_EPOCH:-$(git -C "$repo" log -1 --format=%ct)}"

if [ "${FSTAR_PHASE:-fetch}" = fetch ]; then
	for row in $rows; do
		rm -f "$work/inputs-$row.txt"
		"$BASH" "$here/build-$row.sh" fetch
	done
	. "$here/lib.sh"
	run_offline env FSTAR_PHASE=stage "$BASH" "$here/build.sh"
	exit 0
fi
for row in $rows; do
	"$BASH" "$here/build-$row.sh" stage
done
