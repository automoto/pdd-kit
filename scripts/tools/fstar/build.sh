#!/usr/bin/env bash
# Stages pdd-kit's F* archives for one platform, as scripts/tools/README.md's family interface says: every row of the
# family in one call, each as $OUT/<asset>/ with pdd-kit-build.json and licenses/, plus $OUT/<asset>.inputs.json and
# $OUT/<asset>.checks.json (the SHA-256 of the files an install checks, as this archive holds them). tools-family.yml
# packs each staged folder.
#
#   PLATFORM=<linux-x64|linux-arm64|darwin-arm64|darwin-x64|win32-x64|any> OUT=<folder> [ZIPS=<folder>] [ROW=release|source] bash build.sh
#
# Rows:
#   fstar/<release>  pulse-c's F*: F*'s own release, checked against pdd-kit's pins and repackaged (build-release.sh).
#   fstar/<commit>   pal-csharp's F*: built from source at the pinned merge (build-source.sh). Not on win32 yet.
# F* uses no other tool, so ZIPS is unused, and it has no platform-independent row. PLATFORM=any stages GMP's source,
# which the release carries unchanged because the Windows and macOS archives bundle GMP, under the LGPL.
#
# A fetch phase downloads and checks every input; the stage phase that follows reads only those, with no network (on
# Linux in a network namespace of its own). The fetch phase also installs what the runner must provide to build from
# source, when it is missing: GMP's headers and pkg-config on Linux, and GNU make, sed, coreutils, getopt and bash, GMP,
# zstd and pkg-config from Homebrew on macOS. That is build environment; what an archive ships comes only from pinned
# inputs. BUILD_CACHE, a folder kept between runs (empty on a tag's run), keeps pal-csharp's F* build by its pins.
set -euo pipefail
: "${PLATFORM:?set PLATFORM}" "${OUT:?set OUT}"

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
if [ "$PLATFORM" = any ]; then
	mkdir -p "$OUT"
	eval "$(node "$here/pins.mjs" sources)"
	while read -r file url sha256; do
		curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "$OUT/$file.part" "$url"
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

export BUILD_CACHE="${BUILD_CACHE:-}"
if [ "${FSTAR_PHASE:-fetch}" = fetch ]; then
	case " $rows " in *" source "*)
		case "$PLATFORM" in
			linux-*)
				missing=""
				for package in libgmp-dev pkg-config; do dpkg -s "$package" >/dev/null 2>&1 || missing="$missing $package"; done
				if [ -n "$missing" ]; then echo "installing the build environment:$missing"; sudo apt-get update -q >/dev/null; sudo apt-get install -y -q $missing >/dev/null; fi
				;;
			darwin-*)
				missing=""
				for formula in bash gnu-getopt coreutils gnu-sed make gmp zstd pkg-config; do brew list --versions "$formula" >/dev/null 2>&1 || missing="$missing $formula"; done
				# Homebrew builds no packages of some formulae's newest versions for Intel macOS 26, which it supports at Tier 3:
				# what it couldn't pour is built from source.
				if [ -n "$missing" ]; then
					echo "installing the build environment:$missing"
					if ! brew install $missing >/dev/null; then
						unpoured=""
						for formula in $missing; do brew list --versions "$formula" >/dev/null 2>&1 || unpoured="$unpoured $formula"; done
						if [ -n "$unpoured" ]; then echo "building from source what Homebrew has no package of for this Mac:$unpoured"; brew install --build-from-source $unpoured >/dev/null; fi
					fi
				fi
				for formula in make coreutils gnu-sed; do PATH="$(brew --prefix "$formula")/libexec/gnubin:$PATH"; done
				export PATH="$(brew --prefix gnu-getopt)/bin:$PATH"
				;;
		esac
	;; esac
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
