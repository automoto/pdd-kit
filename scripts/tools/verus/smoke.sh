#!/usr/bin/env bash
# The verus family's smoke test on the platform it runs on. It installs verus-<version>-<platform>.zip and
# rust-<version>-<platform>.zip from ZIPS with pdd-kit's own install (packages/core/scripts/artifact-install.mjs: SHA-256
# first, then Node's unzip) into an empty PDD_KIT_TOOLS_HOME under a temporary HOME. Then, with nothing on PATH but the
# bundle, the Rust home's bin, git and the system's own folders, and with Rust's dist server pointed at a closed port so
# no toolchain can be downloaded, it:
#   - checks each folder the way the core does (version.json names the pinned commit; rustup lists the toolchain)
#   - proves a tiny lemma with verus, and refutes a false one
#   - verifies a crate `cargo verus new --lib` makes (its vstd comes from crates.io), and refutes a false lemma in it
#
#   PLATFORM=<the archives' platform> [HOST_PLATFORM=<this runner's, when it differs>] ZIPS=<folder> smoke.sh
#
# ZIPS (or DIST, the same folder) may hold every family's zips; this reads only verus-* and rust-* of PLATFORM.
# Runs under bash on Linux and macOS, and under Git Bash on Windows.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="${ROOT:-$(git -C "$here" rev-parse --show-toplevel)}"
: "${PLATFORM:?set PLATFORM to the platform of the archives}"
ZIPS="${ZIPS:-${DIST:-}}"
: "${ZIPS:?set ZIPS to the folder holding the packed zips}"
ZIPS="$(cd "$ZIPS" && pwd)"
work="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$work"' EXIT

case "${HOST_PLATFORM:-$PLATFORM}" in
  win32-*) exe=.exe; windows=yes ;;
  *) exe=; windows=no ;;
esac
native() { if [ "$windows" = yes ]; then cygpath -m "$1"; else printf '%s' "$1"; fi; }
sha256() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
json() { node -e 'const v = process.argv[2].split(".").reduce((o, k) => o[k], JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))); process.stdout.write(typeof v === "string" ? v : JSON.stringify(v))' "$(native "$1")" "$2"; }
fail() { echo "smoke.sh ($PLATFORM): $*" >&2; exit 1; }

node "$here/pins.mjs" "$(native "$root")" "$PLATFORM" > "$work/pins.json"
verus_version="$(json "$work/pins.json" verus.version)"
verus_commit="$(json "$work/pins.json" verus.commit)"
bundle="$(json "$work/pins.json" verus.bundle)"
rust_version="$(json "$work/pins.json" rust.version)"
toolchain="$(json "$work/pins.json" rust.toolchain)"

tools="$work/tools"
mkdir -p "$work/home" "$tools"
install() {
  local tool="$1" version="$2" zip="$ZIPS/$1-$2-$PLATFORM.zip"
  [ -f "$zip" ] || fail "there is no $zip"
  mkdir -p "$tools/$tool"
  node "$(native "$root/packages/core/scripts/artifact-install.mjs")" "file:///$(native "$zip" | sed 's|^/||')" "$(sha256 "$zip")" . "$(native "$tools/$tool/$version")"
}
install verus "$verus_version"
install rust "$rust_version"

verus_dir="$tools/verus/$verus_version/.verus/verus-$bundle"
rust_dir="$tools/rust/$rust_version"
[ -f "$verus_dir/verus$exe" ] || fail "the installed verus folder has no verus-$bundle/verus$exe"
[ "$windows" = yes ] || [ -x "$verus_dir/verus" ] || fail "verus-$bundle/verus isn't executable after the install"
[ "$(json "$verus_dir/version.json" verus.commit)" = "$verus_commit" ] || fail "verus-$bundle/version.json names another commit than $verus_commit"
[ ! -e "$tools/verus/$verus_version/.pdd-kit-tool.json" ] || fail "the archive carried a .pdd-kit-tool.json"

# The machine's own folders, git's, and nothing that holds another Rust or Verus.
git_dir="$(dirname "$(command -v git)")"
if [ "$windows" = yes ]; then
  system="/usr/bin:/c/Windows/System32:/c/Windows:/c/Windows/System32/Wbem"
else
  system="/usr/bin:/bin:/usr/sbin:/sbin"
fi
run() {
  env -u RUSTUP_TOOLCHAIN -u RUSTC -u RUSTC_WRAPPER -u CARGO -u VERUS_Z3_PATH -u RUSTFLAGS \
    "HOME=$(native "$work/home")" "PATH=$verus_dir:$rust_dir/bin:$git_dir:$system" \
    "RUSTUP_HOME=$(native "$rust_dir/rustup")" "CARGO_HOME=$(native "$work/cargo")" \
    RUSTUP_DIST_SERVER=https://127.0.0.1:9 RUSTUP_UPDATE_ROOT=https://127.0.0.1:9/rustup "$@"
}

run rustup toolchain list | tee "$work/toolchains.txt"
grep -q "^$toolchain" "$work/toolchains.txt" || fail "rustup lists no $toolchain"
run verus --version | tee "$work/version.txt"
grep -q "$verus_version" "$work/version.txt" || fail "verus --version names no $verus_version"
grep -q "$toolchain" "$work/version.txt" || fail "verus --version names no $toolchain"

printf 'use vstd::prelude::*;\nverus! {\nproof fn tiny(x: u32) ensures x + 1 > x {}\nfn main() {}\n}\n' > "$work/tiny.rs"
printf 'use vstd::prelude::*;\nverus! {\nproof fn wrong(x: u32) ensures x + 1 < x {}\nfn main() {}\n}\n' > "$work/false.rs"
run verus "$(native "$work/tiny.rs")" 2>&1 | tee "$work/tiny.txt" || fail "verus failed on a true lemma"
grep -q "verification results:: 2 verified, 0 errors" "$work/tiny.txt" || fail "verus didn't prove the tiny lemma"
if run verus "$(native "$work/false.rs")" > "$work/false.txt" 2>&1; then cat "$work/false.txt"; fail "verus accepted a false lemma"; fi
cat "$work/false.txt"
grep -q "verification results:: 1 verified, 1 errors" "$work/false.txt" || fail "verus didn't refute the false lemma for the right reason"

(cd "$work" && run cargo verus new --lib probe)
(cd "$work/probe" && run cargo verus verify) 2>&1 | tee "$work/crate.txt" || fail "cargo verus verify failed on a new crate"
grep -q "verification results:: 1 verified, 0 errors" "$work/crate.txt" || fail "cargo verus verify didn't verify the new crate"
printf '\nverus! {\nproof fn wrong(x: u32) ensures x + 1 < x {}\n}\n' >> "$work/probe/src/lib.rs"
if (cd "$work/probe" && run cargo verus verify) > "$work/crate-false.txt" 2>&1; then cat "$work/crate-false.txt"; fail "cargo verus verify accepted a false lemma"; fi
cat "$work/crate-false.txt"
grep -q "verification results:: 1 verified, 1 errors" "$work/crate-false.txt" || fail "cargo verus verify didn't refute the false lemma for the right reason"

echo "smoke.sh ($PLATFORM): verus $verus_version and rust $rust_version installed from their zips, a tiny lemma proved, a false one refuted, a crate verified"
