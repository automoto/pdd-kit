# Shared by build.sh's two phases and smoke.sh. Sourced after PLATFORM, here, repo and work are set and pins.mjs's
# output is evaluated. Every download goes through fetch, which stops unless its SHA-256 is the pinned one and records it
# as an input of the row being fetched ($row); write_outputs turns a row's inputs into pdd-kit-build.json and
# <asset>.inputs.json.

hash() { node "$here/sha256.mjs" file "$1"; }
tree_hash() { node "$here/sha256.mjs" tree "$(native "$1")"; }
native() { case "$PLATFORM" in win32-*) cygpath -w "$1" ;; *) printf '%s' "$1" ;; esac; }
check() { [ "$2" = "$3" ] || { echo "$1 isn't the pinned build: sha256 $2, pinned $3" >&2; exit 1; }; }
untar() { # <archive> <folder> [<member>...]: Windows' own tar.exe there, which reads xz and gzip; the system's elsewhere.
	local archive="$1" folder="$2"; shift 2
	case "$PLATFORM" in
		win32-*) "$SYSTEMROOT/System32/tar.exe" -xf "$(native "$archive")" -C "$(native "$folder")" "$@" ;;
		*) tar -xf "$archive" -C "$folder" "$@" ;;
	esac
}
record() { printf '%s\n' "$1" >>"$work/inputs-$row.txt"; }
download_from() { # <file> <url> [<mirror>]: from <url>, or from <mirror> when <url> doesn't answer. The caller checks the SHA-256.
	curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "$1" "$2" || { [ -n "${3:-}" ] && curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "$1" "$3"; }
}
fetch() { # <name> <url> <sha256> <file> [<mirror>]: downloaded once, checked, and recorded as an input of $row by <url>.
	if [ ! -f "$4" ] || [ "$(hash "$4")" != "$3" ]; then
		download_from "$4" "$2" "${5:-}"
	fi
	check "$1 ($2)" "$(hash "$4")" "$3"
	record "$1|$2|sha256|$3"
}
source_input() { # <name> <url> <commit>: a source checkout the build verified by its commit
	record "$1|$2|commit|$3"
}
download() { printf '%s' "$work/downloads/$1"; }

# The release archive, every license text, and the libraries a platform bundles, downloaded and checked for $row.
fetch_release_inputs() {
	mkdir -p "$work/downloads"
	fetch "FStarLang/FStar release $release_version" "$release_url" "$release_archive_sha256" "$(download "$release_asset")"
}
fetch_license_inputs() {
	local name url sha256
	while read -r name url sha256; do
		fetch "$name" "$url" "$sha256" "$(download "$name")"
	done <<<"$license_inputs"
}
library_source() { # <name> -> "version url sha256 dylib"
	printf '%s\n' "$darwin_libraries" | while read -r name rest; do [ "$name" = "$1" ] && printf '%s\n' "$rest"; done
}
library_mirror() { # <name> -> the mirror its source is fetched from when its own server doesn't answer, or nothing
	printf '%s\n' "$library_mirrors" | while read -r name mirror; do [ "$name" = "$1" ] && printf '%s\n' "$mirror"; done
}
fetch_library_inputs() { # GMP's source on Windows (its licenses) and macOS (built), zstd's on macOS (built).
	local name version url sha256 dylib
	case "$PLATFORM" in
		win32-*) read -r version url sha256 dylib <<<"$(library_source gmp)"; fetch "gmp $version source" "$url" "$sha256" "$(download gmp.tar.xz)" "$(library_mirror gmp)" ;;
		darwin-*)
			for name in gmp zstd; do
				read -r version url sha256 dylib <<<"$(library_source "$name")"
				fetch "$name $version source" "$url" "$sha256" "$(download "$name.tar.${url##*.tar.}")" "$(library_mirror "$name")"
			done
			;;
	esac
}

# The F* release archive, checked again and unpacked into <folder>: what the release's `fstar` folder holds.
unpack_release() { # <folder>
	local exe="" archive release="$work/release"
	case "$PLATFORM" in win32-*) exe=.exe ;; esac
	archive="$(download "$release_asset")"
	check "the F* release archive" "$(hash "$archive")" "$release_archive_sha256"
	rm -rf "$release"
	mkdir -p "$release"
	case "$release_asset" in
		*.tar.gz) untar "$archive" "$release" ;;
		*.zip) node "$repo/packages/core/scripts/image-unpack.mjs" unzip "$(native "$archive")" "$(native "$release")" ;;
	esac
	release="$release/fstar"
	check "the release's bin/fstar.exe" "$(hash "$release/bin/fstar.exe")" "$release_fstar_sha256"
	check "the release's bin/krml" "$(hash "$release/bin/krml")" "$release_krml_sha256"
	check "the release's lib/krml" "$(tree_hash "$release/lib/krml")" "$release_krmllib_sha256"
	check "the release's lib/fstar/z3-$z3/bin/z3$exe" "$(hash "$release/lib/fstar/z3-$z3/bin/z3$exe")" "$release_z3_sha256"
	mkdir -p "$1"
	cp -R "$release/." "$1/"
}

keep_only_pinned_z3() { # <lib/fstar folder>: another Z3 would be a second, unpinned way for a proof to pass.
	local solver
	for solver in "$1"/z3-*; do
		[ "$(basename "$solver")" = "z3-$z3" ] || rm -rf "$solver"
	done
}

stage_license_files() { # <stage> [<name prefix>...]: the downloaded license texts the F* release doesn't carry.
	local stage="$1" name url sha256; shift
	mkdir -p "$stage/licenses"
	while read -r name url sha256; do
		if [ $# -eq 0 ] || printf '%s\n' "$@" | grep -qx "${name%%-*}"; then cp "$(download "$name")" "$stage/licenses/$name"; fi
	done <<<"$license_inputs"
}
gmp_licenses() { # <unpacked gmp source> <stage>: GMP is LGPL-3.0-or-later or GPL-2.0-or-later.
	cp "$1/COPYING.LESSERv3" "$2/licenses/gmp-COPYING.LESSERv3"
	cp "$1/COPYINGv2" "$2/licenses/gmp-COPYINGv2"
	cp "$1/COPYINGv3" "$2/licenses/gmp-COPYINGv3"
}

# What the LGPL asks a GMP library the archive carries to come with: where its source is, which the tool set release
# carries unchanged (build.sh's "any" phase), and that the person may relink.
gmp_source_note() { # <library file> <version> <url> <sha256> [<how the programs find it>]
	printf '%s is GMP %s (LGPL-3.0-or-later OR GPL-2.0-or-later). Its source: %s (sha256 %s).\n' "$1" "$2" "$3" "$4"
	printf 'The same pdd-kit tool set release carries that source, unchanged, as %s.\n' "${3##*/}"
	printf 'You may modify GMP and relink: build %s from this source, changed or not, and put your build in its place.\n' "${1##*/}"
	printf 'The programs here load it as a shared library%s, so they use yours with no other change.\n' "${5:-}"
}

# Windows: the bin/libgmp-10.dll beside fstar.exe is GMP; the archive carries its licenses and where its source is.
windows_gmp_licenses() { # <stage>
	local gmp_version gmp_url gmp_sha256 _
	read -r gmp_version gmp_url gmp_sha256 _ <<<"$(library_source gmp)"
	untar "$(download gmp.tar.xz)" "$work" "gmp-$gmp_version/COPYING.LESSERv3" "gmp-$gmp_version/COPYINGv2" "gmp-$gmp_version/COPYINGv3"
	gmp_licenses "$work/gmp-$gmp_version" "$1"
	gmp_source_note bin/libgmp-10.dll "$gmp_version" "$gmp_url" "$gmp_sha256" >"$1/licenses/gmp-SOURCE.txt"
}

# macOS: F*'s binaries load GMP and zstd from Homebrew's folders by absolute path. Builds both from their pinned
# sources (once per build) into <stage>/lib, points each program at them (@loader_path/../lib), signs again ad hoc on
# Apple silicon, and stops if a program still loads anything but the system's libraries and the archive's.
bundle_darwin_libraries() { # <stage> <program, relative to stage>...
	local stage="$1"; shift
	local prefix="$work/prefix" jobs fat="" gmp_version gmp_url gmp_sha256 gmp_dylib zstd_version zstd_url zstd_sha256 zstd_dylib program dependency dylib
	jobs="$(sysctl -n hw.ncpu)"
	read -r gmp_version gmp_url gmp_sha256 gmp_dylib <<<"$(library_source gmp)"
	read -r zstd_version zstd_url zstd_sha256 zstd_dylib <<<"$(library_source zstd)"
	if [ ! -f "$prefix/lib/$gmp_dylib" ] || [ ! -f "$prefix/lib/$zstd_dylib" ]; then
		export MACOSX_DEPLOYMENT_TARGET=13.0
		check "gmp $gmp_version source" "$(hash "$(download gmp.tar.xz)")" "$gmp_sha256"
		check "zstd $zstd_version source" "$(hash "$(download zstd.tar.gz)")" "$zstd_sha256"
		untar "$(download gmp.tar.xz)" "$work"
		[ "$PLATFORM" = darwin-x64 ] && fat=--enable-fat
		(cd "$work/gmp-$gmp_version" && ./configure --prefix="$prefix" --enable-shared --disable-static $fat >/dev/null && make -j"$jobs" >/dev/null && make install >/dev/null)
		untar "$(download zstd.tar.gz)" "$work"
		make -C "$work/zstd-$zstd_version/lib" -j"$jobs" lib-release >/dev/null
		make -C "$work/zstd-$zstd_version/lib" install-shared PREFIX="$prefix" >/dev/null
	fi
	mkdir -p "$stage/licenses"
	gmp_licenses "$work/gmp-$gmp_version" "$stage"
	cp "$work/zstd-$zstd_version/LICENSE" "$stage/licenses/zstd-LICENSE"
	{
		gmp_source_note "lib/$gmp_dylib" "$gmp_version" "$gmp_url" "$gmp_sha256" " (on Apple silicon, sign your build ad hoc: codesign -s -)"
		printf 'lib/%s is zstd %s, built from %s (sha256 %s).\n' "$zstd_dylib" "$zstd_version" "$zstd_url" "$zstd_sha256"
	} >"$stage/licenses/SOURCES.txt"
	for dylib in "$gmp_dylib" "$zstd_dylib"; do
		cp -L "$prefix/lib/$dylib" "$stage/lib/$dylib"
		chmod 0755 "$stage/lib/$dylib"
		install_name_tool -id "@loader_path/../lib/$dylib" "$stage/lib/$dylib"
	done
	for program in "$@"; do
		otool -L "$stage/$program" | tail -n +2 | awk '{print $1}' | while read -r dependency; do
			case "$dependency" in
				/usr/lib/*|/System/*) ;;
				*/"$gmp_dylib"|*/"$zstd_dylib") install_name_tool -change "$dependency" "@loader_path/../lib/$(basename "$dependency")" "$stage/$program" ;;
				*) echo "$program loads $dependency, which the archive doesn't carry" >&2; exit 1 ;;
			esac
		done
	done
	if [ "$PLATFORM" = darwin-arm64 ]; then
		for program in "$@" "lib/$gmp_dylib" "lib/$zstd_dylib"; do codesign --force --sign - "$stage/$program"; done
	fi
	for program in "$@" "lib/$gmp_dylib" "lib/$zstd_dylib"; do
		if otool -L "$stage/$program" | tail -n +2 | awk '{print $1}' | grep -Ev '^(/usr/lib/|/System/|@loader_path/\.\./lib/)'; then
			echo "$program still loads a library from outside the archive" >&2
			exit 1
		fi
	done
}

# pdd-kit-build.json in the stage, and <asset>.inputs.json and <asset>.checks.json beside it, from $row's inputs.
# FSTAR_BUILD_EXTRA, a JSON object, adds its fields to pdd-kit-build.json (the source row's admit and source_tree).
write_outputs() { # <stage> <base> <version> <checked file, relative to stage>...
	local stage="$1" base="$2" row_version="$3" extra="${FSTAR_BUILD_EXTRA:-}"; shift 3
	[ -n "$extra" ] || extra='{}'
	node --input-type=module - "$PLATFORM" "$(native "$OUT")" "$base" "$tool" "$row_version" "$(native "$stage")" "$(native "$work/inputs-$row.txt")" "$(native "$repo/packages/core/scripts/sha256-tree.mjs")" "$extra" "$@" <<'EOF'
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const [platform, out, base, tool, version, stage, inputsFile, treeHasher, extra, ...checked] = process.argv.slice(2);
const inputs = readFileSync(inputsFile, "utf8").split("\n").filter(Boolean).map(line => {
	const [name, url, kind, value] = line.split("|");
	return { name, url, [kind]: value };
});
const entry = { tool, version, platform, ...JSON.parse(extra), inputs, uses: [] };
writeFileSync(join(stage, "pdd-kit-build.json"), `${JSON.stringify(entry, null, 2)}\n`);
writeFileSync(join(out, `${base}.inputs.json`), `${JSON.stringify({ inputs: entry.inputs, uses: entry.uses }, null, 2)}\n`);
const { sha256Tree } = await import(pathToFileURL(treeHasher).href);
const checks = {};
for (const path of checked) checks[path] = path === "lib/krml" ? await sha256Tree(join(stage, path)) : createHash("sha256").update(readFileSync(join(stage, path))).digest("hex");
writeFileSync(join(out, `${base}.checks.json`), `${JSON.stringify(checks, null, 2)}\n`);
EOF
}

# Runs the stage phase with no network. On Linux that is a network namespace of its own (`unshare -rn`, or through sudo
# where unprivileged ones are off); macOS and Windows have none, so the phase only reads what the fetch phase downloaded.
run_offline() { # <command>...
	case "$PLATFORM" in
		linux-*)
			if unshare -rn true 2>/dev/null; then
				echo "offline: the stage phase runs in a network namespace of its own (unshare -rn)"
				# Root there maps to this user alone, so tar mustn't try to give files their archive's owners.
				TAR_OPTIONS=--no-same-owner OPAMROOTISOK=1 unshare -rn "$@"
			elif sudo -n true 2>/dev/null; then
				# Where unprivileged namespaces are off (Ubuntu 24.04's AppArmor), root makes the namespace and the phase
				# runs in it as this user again, with this environment's own settings.
				local settings=() name
				while IFS= read -r name; do settings+=("$name=${!name}"); done < <(compgen -e | grep -E '^(PATH|HOME|PLATFORM|OUT|ZIPS|ROW|SOURCE_DATE_EPOCH|FSTAR_[A-Z_]+|OPAM[A-Z_]+|GIT_CONFIG_[A-Z_]+)$')
				echo "offline: the stage phase runs in a network namespace of its own (sudo unshare -n, as $(id -un))"
				sudo -n unshare -n setpriv --reuid="$(id -u)" --regid="$(id -g)" --init-groups --no-new-privs --reset-env -- env "${settings[@]}" "$@"
			else
				echo "the stage phase must run without network, and neither unshare -rn nor sudo is available here" >&2
				exit 1
			fi
			;;
		*)
			echo "offline: $PLATFORM has no network namespace; the stage phase reads only what the fetch phase downloaded and checked"
			"$@"
			;;
	esac
}
