#!/usr/bin/env bash
# pal-csharp's F*, the fstar/<commit> row, built from source the way pal-csharp's tools/install-fstar.sh builds it at the
# commit pdd-kit pins (palcsFStar): F* PR #4798's head with master's commit merged in under a fixed identity and date,
# checked to be the pinned merge, built with `make 3` and copied out of `out` with every link followed. build.sh runs
# `fetch`, then `stage` with no network.
#
# What it compiles against is pinned: opam's release binary (by SHA-256), the opam-repository commit every package
# resolves from, OCaml <ocaml>, and the Z3s the build hands F*, which come from F*'s own release archive for this
# platform (by SHA-256). On linux-x64 the build verifies the whole library (no ADMIT), as pal-csharp's own build does:
# that build is the verification gate for this source tree. Every other platform builds the same tree, checked by its
# hash (source_tree), with ADMIT=1, and its pdd-kit-build.json says so ("admit": true, "verified_on": "linux-x64"); the verifying build says "admit": false.
#
# The runner provides a C toolchain, git, GMP's headers (zarith) and, on macOS, GNU make, sed, coreutils and getopt.
# There is no win32 build: OCaml there needs Cygwin, whose packages can't be pinned.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
work="$FSTAR_BUILD_WORK"
row=source
pins="$(node "$here/pins.mjs" source "$PLATFORM")"
eval "$pins"
. "$here/lib.sh"
case "$PLATFORM" in
	win32-*) echo "pal-csharp's F* has no $PLATFORM build: OCaml there needs Cygwin, whose packages can't be pinned" >&2; exit 1 ;;
	darwin-*) jobs="$(sysctl -n hw.ncpu)" ;;
	*) jobs="$(nproc)" ;;
esac
verified_on=linux-x64
src="$work/FStar"
export PATH="$work/bin:$PATH" OPAMROOT="$work/opam-root" OPAMYES=1 OPAMCONFIRMLEVEL=unsafe-yes OPAMCOLOR=never OPAMJOBS="$jobs"
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
# Everything the switch compiles with, beside F*'s own fstar.opam: OCaml, and the packages pal-csharp's build installs.
deps="$work/deps/pdd-kit-fstar-build.opam"
base="$tool-$version-$PLATFORM"

# BUILD_CACHE (never on a tag's run) keeps this row's staged archive under a key over everything that decides it: the
# pins and these scripts. A hit stages the kept copy and fetches nothing for this row.
cache=""
if [ -n "${BUILD_CACHE:-}" ]; then
	key="$({ printf '%s\n' "$pins"; cat "$here/build-source.sh" "$here/lib.sh"; } | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(require("crypto").createHash("sha256").update(s).digest("hex")))')"
	cache="$BUILD_CACHE/fstar-source-$PLATFORM"
	[ "$(cat "$cache/.complete" 2>/dev/null)" = "$key" ] || cache_miss=1
fi
if [ -n "$cache" ] && [ -z "${cache_miss:-}" ]; then
	if [ "$1" = fetch ]; then
		cp "$cache/inputs.txt" "$work/inputs-$row.txt"
		echo "pal-csharp's F* for $PLATFORM comes from BUILD_CACHE (key $key)"
	else
		rm -rf "$OUT/$base"
		cp -R "$cache/$base" "$OUT/$base"
		cp "$cache/$base.inputs.json" "$cache/$base.checks.json" "$OUT/"
		echo "staged $base from BUILD_CACHE"
	fi
	exit 0
fi

if [ "$1" = fetch ]; then
	fetch_release_inputs
	fetch_license_inputs
	fetch_library_inputs
	mkdir -p "$work/bin"
	fetch "opam $opam_version" "$opam_url" "$opam_sha256" "$work/bin/opam"
	chmod +x "$work/bin/opam"

	if [ ! -d "$work/opam-repository/.git" ]; then
		git init -q "$work/opam-repository"
		git -C "$work/opam-repository" fetch -q --depth 1 "$opam_repository" "$opam_repository_commit"
		git -C "$work/opam-repository" -c advice.detachedHead=false checkout -q FETCH_HEAD
	fi
	[ "$(git -C "$work/opam-repository" rev-parse HEAD)" = "$opam_repository_commit" ] || { echo "opam-repository isn't at $opam_repository_commit" >&2; exit 1; }
	source_input "ocaml/opam-repository" "$opam_repository" "$opam_repository_commit"

	if [ ! -d "$src/.git" ]; then
		git init -q "$src"
		git -C "$src" fetch -q "$fstar_repository" "$head" "$merged"
	fi
	if [ "$(git -C "$src" rev-parse HEAD 2>/dev/null)" != "$commit" ]; then
		git -C "$src" -c advice.detachedHead=false checkout -q --force "$head"
		GIT_AUTHOR_DATE=2000-01-01T00:00:00Z GIT_COMMITTER_DATE=2000-01-01T00:00:00Z \
			git -C "$src" -c user.name=pal-csharp -c user.email=pal-csharp@invalid merge --quiet --no-edit --no-ff "$merged"
	fi
	[ "$(git -C "$src" rev-parse HEAD)" = "$commit" ] || { echo "the merge is $(git -C "$src" rev-parse HEAD), not the pinned $commit" >&2; exit 1; }
	source_input "FStarLang/FStar PR #4798 head" "$fstar_repository" "$head"
	source_input "FStarLang/FStar master, merged" "$fstar_repository" "$merged"
	git -C "$src" submodule update --init --quiet karamel
	karamel_commit="$(git -C "$src" ls-tree HEAD karamel | awk '{print $3}')"
	[ "$(git -C "$src/karamel" rev-parse HEAD)" = "$karamel_commit" ] || { echo "karamel isn't at the commit the merged tree names, $karamel_commit" >&2; exit 1; }
	[ -z "$(git -C "$src/karamel" submodule status --recursive)" ] || { echo "karamel has submodules of its own, which this build doesn't check" >&2; exit 1; }
	source_input "FStarLang/karamel (F*'s submodule)" "https://github.com/FStarLang/karamel" "$karamel_commit"

	mkdir -p "$(dirname "$deps")"
	printf 'opam-version: "2.0"\nmaintainer: "pdd-kit"\nsynopsis: "What pdd-kit'"'"'s build of pal-csharp'"'"'s F* compiles with"\ndepends: [ "ocaml-base-compiler" {= "%s"} "ocamlfind" "batteries" "pprint" "ppx_deriving" "ppx_deriving_yojson" "stdint" "yojson" "zarith" ]\n' "$ocaml" >"$deps"
	[ -d "$OPAMROOT" ] || opam init --bare --disable-sandboxing --no-setup default "$work/opam-repository"
	opam switch list --short | grep -qx fstar || opam switch create fstar --empty
	opam install --switch fstar --download-only --deps-only "$deps" "$src/fstar.opam"
	exit 0
fi

# Stage, with no network: the switch from opam's download cache, F*'s make, then the archive's layout.
stage="$OUT/$base"
rm -rf "$stage"
[ "$(git -C "$src" rev-parse HEAD)" = "$commit" ] || { echo "the F* checkout isn't at $commit" >&2; exit 1; }
[ -z "$(git -C "$src" status --porcelain --untracked-files=no)" ] && [ -z "$(git -C "$src/karamel" status --porcelain --untracked-files=no)" ] \
	|| { echo "the F* checkout has changes to tracked files" >&2; exit 1; }
source_tree="sha256:$({ git -C "$src" ls-tree -r --full-tree HEAD; git -C "$src/karamel" ls-tree -r --full-tree HEAD; } | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(require("crypto").createHash("sha256").update(s).digest("hex")))')"
echo "source tree $source_tree (F* $commit, karamel $(git -C "$src/karamel" rev-parse HEAD))"

unpack_release "$work/release-fstar"
rm -rf "$work/z3"
mkdir -p "$work/z3"
for solver in "$work"/release-fstar/lib/fstar/z3-*; do
	cp "$solver/bin/z3" "$work/z3/$(basename "$solver")"
done

start="$(date +%s)"
opam install --switch fstar --deps-only "$deps" "$src/fstar.opam"
eval "$(opam env --switch fstar --set-switch)"
echo "opam took $(( $(date +%s) - start ))s"
admit=""
[ "$PLATFORM" = "$verified_on" ] || admit="ADMIT=1"
start="$(date +%s)"
PATH="$work/z3:$PATH" make -C "$src" -j"$jobs" 3 $admit
echo "make 3 $admit took $(( $(date +%s) - start ))s"

mkdir -p "$stage"
cp -RL "$src/out/." "$stage/"
library="$stage/lib/fstar/pulse/pulse/lib"
if [ -d "$library/effects" ] && ! grep -qx effects "$library/fstar.include"; then echo effects >>"$library/fstar.include"; fi
keep_only_pinned_z3 "$stage/lib/fstar"
rm -rf "$stage/lib/fstar/z3-$z3"
cp -R "$work/release-fstar/lib/fstar/z3-$z3" "$stage/lib/fstar/z3-$z3"
printf '%s\n' "$commit" >"$stage/version.txt"

stage_license_files "$stage" ocaml
cp "$src/LICENSE" "$stage/licenses/fstar-LICENSE"
cp "$src/karamel/LICENSE-APACHE" "$stage/licenses/karamel-LICENSE-APACHE"
cp "$src/karamel/LICENSE-MIT" "$stage/licenses/karamel-LICENSE-MIT"
cp "$stage/lib/fstar/z3-$z3/LICENSE.txt" "$stage/licenses/z3-LICENSE.txt"
opam list --switch fstar --installed --columns=name,version,license: >"$stage/licenses/opam-packages.txt"
case "$PLATFORM" in darwin-*)
	programs=()
	for program in "$stage"/bin/*; do
		if file "$program" | grep -q Mach-O; then programs+=("bin/$(basename "$program")"); fi
	done
	bundle_darwin_libraries "$stage" "${programs[@]}"
;; esac

if [ -n "$admit" ]; then
	FSTAR_BUILD_EXTRA="{\"admit\":true,\"verified_on\":\"$verified_on\",\"source_tree\":\"$source_tree\"}"
else
	FSTAR_BUILD_EXTRA="{\"admit\":false,\"source_tree\":\"$source_tree\"}"
fi
FSTAR_BUILD_EXTRA="$FSTAR_BUILD_EXTRA" write_outputs "$stage" "$base" "$version" bin/fstar.exe "lib/fstar/z3-$z3/bin/z3" version.txt
echo "staged $base"
if [ -n "$cache" ]; then
	rm -rf "$cache"
	mkdir -p "$cache"
	cp -R "$stage" "$cache/$base"
	cp "$OUT/$base.inputs.json" "$OUT/$base.checks.json" "$cache/"
	cp "$work/inputs-$row.txt" "$cache/inputs.txt"
	printf '%s' "$key" >"$cache/.complete"
	echo "kept $base in BUILD_CACHE (key $key)"
fi
