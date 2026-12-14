#!/usr/bin/env bash
# Smoke-tests pdd-kit's F* archives for one platform, as scripts/tools/README.md's family interface says. For each F* row
# whose zip is in ZIPS, it installs the zip the way pdd-kit installs a tool (packages/core/scripts/artifact-install.mjs:
# a file: URL, its SHA-256 checked, then unpacked with Node alone) into an empty tools folder under a temporary HOME,
# checks the installed files against <asset>.checks.json, and runs the row's tiny proof:
#   - `fstar.exe --version` names the pinned release (or, for pal-csharp's F*, the pinned commit),
#   - a Pulse function verifies, and a false postcondition is refused by Z3,
#   - the release row only: a Pulse function extracts through Custard and KaRaMeL to C that compiles and runs.
#
#   PLATFORM=<the archives' platform> ZIPS=<folder> [HOST_PLATFORM=<the runner's, when it differs>] bash smoke.sh
#
# On macOS it first removes Homebrew's gmp and zstd, so F* has to start from the libraries its archive carries, as it
# does on a Mac with no Homebrew.
set -euo pipefail
: "${PLATFORM:?set PLATFORM}" "${ZIPS:=${DIST:-}}"
[ -n "$ZIPS" ] || { echo "set ZIPS" >&2; exit 2; }

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
[ "$PLATFORM" != any ] || { echo "F* has no platform-independent archive; nothing to smoke for 'any'"; exit 0; }
ZIPS="$(cd "$ZIPS" && pwd -P)"
host="${HOST_PLATFORM:-$PLATFORM}"
windows=false; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) windows=true ;; esac
native() { if $windows; then cygpath -w "$1"; else printf '%s' "$1"; fi; }
fail() { echo "SMOKE FAIL ($PLATFORM on $host, $label): $*" >&2; exit 1; }
pass() { echo "SMOKE PASS ($PLATFORM on $host, $label): $*"; }
exe=""; $windows && exe=.exe

# By its real path: macOS's temporary folders are under the /var link, and the installer checks where its target is.
scratch="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$scratch"' EXIT
export HOME="$scratch/home" PDD_KIT_TOOLS_HOME="$scratch/tools"
mkdir -p "$HOME" "$PDD_KIT_TOOLS_HOME"
original_path="$PATH"

if [ "$(uname -s)" = Darwin ]; then
	if command -v brew >/dev/null; then brew uninstall --ignore-dependencies --force gmp zstd >/dev/null 2>&1 || true; fi
	for library in /opt/homebrew/opt/gmp /opt/homebrew/opt/zstd /usr/local/opt/gmp /usr/local/opt/zstd; do
		[ ! -e "$library" ] || { label=setup; fail "$library is still there, so this run can't show F* starts without Homebrew"; }
	done
fi

smoke_row() { # <row>
	local row="$1" pins zip checks sha256 root url libraries written compiler program
	pins="$(node "$here/pins.mjs" "$row" "$PLATFORM")" || fail "cannot load the $row pins"
	eval "$pins"
	label="fstar $version"
	zip="$ZIPS/$tool-$version-$PLATFORM.zip"
	if [ ! -f "$zip" ]; then
		if [ -n "${ROW:-}" ] || [ "$row" = release ]; then fail "ZIPS holds no $(basename "$zip")"; fi
		echo "SMOKE SKIP ($PLATFORM, $label): ZIPS holds no $(basename "$zip")"
		return 0
	fi
	checks="${zip%.zip}.checks.json"
	[ -f "$checks" ] || fail "ZIPS holds no $(basename "$checks")"
	sha256="$(node "$here/sha256.mjs" file "$(native "$zip")")"
	root="$PDD_KIT_TOOLS_HOME/$tool/$version"
	mkdir -p "$PDD_KIT_TOOLS_HOME/$tool"
	if $windows; then url="file:///$(cygpath -m "$zip")"; else url="file://$zip"; fi
	node "$repo/packages/core/scripts/artifact-install.mjs" "$url" "$sha256" . "$(native "$root")"
	pass "installed $(basename "$zip") (sha256 $sha256) into an empty tools folder"

	node --input-type=module - "$(native "$checks")" "$(native "$root")" "$(native "$repo/packages/core/scripts/sha256-tree.mjs")" <<'EOF' || fail "an installed file isn't the one the build recorded"
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const [checks, root, treeHasher] = process.argv.slice(2);
const { sha256Tree } = await import(pathToFileURL(treeHasher).href);
let bad = 0;
for (const [path, expected] of Object.entries(JSON.parse(readFileSync(checks, "utf8")))) {
	const found = path === "lib/krml" ? await sha256Tree(join(root, path)) : createHash("sha256").update(readFileSync(join(root, path))).digest("hex");
	console.log(`${found === expected ? "MATCH    " : "DIFFERENT"} ${path} ${found}`);
	if (found !== expected) bad++;
}
process.exit(bad ? 1 : 0);
EOF
	[ -f "$root/pdd-kit-build.json" ] || fail "the archive has no pdd-kit-build.json"
	[ -d "$root/licenses" ] || fail "the archive has no licenses/"
	pass "the installed $(node -e 'process.stdout.write(Object.keys(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))).join(", "))' "$(native "$checks")") are the ones the build recorded"

	if [ "$(uname -s)" = Darwin ]; then
		for program in "$root"/bin/*; do
			file "$program" | grep -q Mach-O || continue
			if otool -L "$program" | tail -n +2 | awk '{print $1}' | grep -Ev '^(/usr/lib/|/System/|@loader_path/\.\./lib/)'; then fail "bin/$(basename "$program") loads a library from outside the archive"; fi
		done
		pass "with Homebrew's gmp and zstd gone, every program in bin/ loads only the system's libraries and the archive's"
	fi

	export PATH="$root/bin:$original_path"
	[ "$(command -v fstar.exe)" = "$root/bin/fstar.exe" ] || fail "fstar.exe on PATH is $(command -v fstar.exe), not the installed one"
	fstar.exe --version | tee "$scratch/version.txt"
	if [ "$row" = release ]; then
		grep -q "^F\* $version" "$scratch/version.txt" || fail "fstar.exe --version doesn't name F* $version"
		pass "fstar.exe runs and names F* $version"
	else
		grep -Fxq "F* $nightly_tag" "$scratch/version.txt" || fail "fstar.exe --version doesn't name $nightly_tag"
		grep -Fxq "commit=$commit" "$scratch/version.txt" || fail "fstar.exe --version doesn't name commit $commit"
		[ "$(node "$here/sha256.mjs" file "$root/lib/fstar/z3-$z3/bin/z3")" = "$release_z3_sha256" ] || fail "the installed Z3 isn't the pinned $z3"
		[ "$(tr -d '\r\n' <"$root/version.txt")" = "$commit" ] || fail "version.txt doesn't name $commit"
		pass "fstar.exe runs and names commit $commit"
	fi

	local work="$scratch/work-$row"
	mkdir -p "$work"
	cp "$here"/fixtures/* "$work/"
	(
		cd "$work"
		libraries=Prims,FStar,Pulse.Nolib,Pulse.Class,Pulse.Lib,PulseCore
		fstar.exe --cache_dir cache --already_cached "$libraries" Smoke.fst || fail "the Pulse function in Smoke.fst didn't verify"
		pass "a Pulse function verifies"
		if fstar.exe --cache_dir cache --already_cached "$libraries" Canary.fst >canary.txt 2>&1; then fail "F* verified a function whose postcondition is False"; fi
		grep -q "Failed to prove: Prims.l_False" canary.txt || { cat canary.txt; fail "F* refused Canary.fst, but not because Z3 couldn't prove False"; }
		pass "a false postcondition is refused by Z3"
		[ "$row" = release ] || exit 0

		fstar.exe --cache_checked_modules --cache_dir cache --already_cached "$libraries" --include . Extract.fst
		fstar.exe --cache_dir cache --already_cached "$libraries" --include . --codegen KrmlC --custard_split --custard_entry_module Extract cache/Extract.fst.checked -o Extract.krml
		krml -warn-error @1..28 -skip-makefiles -skip-compilation -bundle 'Extract=*' -skip-linking Extract.krml -tmpdir out
		[ -f out/Extract.c ] && [ -f out/Extract.h ] || fail "KaRaMeL wrote no Extract.c and Extract.h"
		written="$(sed -n 's/^ *KaRaMeL version: *//p' out/Extract.c | tr -d '\r')"
		case "$written" in
			"$karamel") pass "a Pulse function extracts to C through Custard and KaRaMeL $karamel" ;;
			""|"<unknown>") pass "a Pulse function extracts to C through Custard and KaRaMeL, whose build names no version (\"$written\"; the pin is $karamel)" ;;
			*) fail "the extracted C was written by KaRaMeL $written, not the pinned $karamel" ;;
		esac
		compiler=""
		for program in cc gcc clang; do if command -v "$program" >/dev/null; then compiler="$program"; break; fi; done
		if [ -z "$compiler" ]; then
			echo "SMOKE NOTE ($PLATFORM on $host, $label): no C compiler on PATH, so the extracted C wasn't compiled"
		else
			"$compiler" -I out -I "$(native "$(krml -locate-include | tr -d '\r')")" -I "$(native "$(krml -locate-krmllib | tr -d '\r')/dist/minimal")" out/Extract.c main.c -o "main$exe" || fail "the extracted C doesn't compile with $compiler"
			"./main$exe" || fail "the extracted add1 doesn't return 42 for 41"
			pass "the extracted C compiles with $compiler and runs"
		fi
	)
	echo "SMOKE OK ($PLATFORM on $host): $label from $(basename "$zip")"
}

label=${ROW:-release}
case "${ROW:-}" in
	release|source) smoke_row "$ROW" ;;
	"")
		smoke_row release
		if ! $windows; then
			label=source
			smoke_row source
		fi
		;;
	*) fail "unknown F* row: $ROW" ;;
esac
