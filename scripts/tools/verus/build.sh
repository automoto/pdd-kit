#!/usr/bin/env bash
# Stages the verus family for one platform, as scripts/tools/README.md lays it out:
#   $OUT/verus-<version>-<platform>/   Verus's own release bundle, unchanged, under .verus/verus-<bundle>/
#   $OUT/rust-<version>-<platform>/    a RUSTUP_HOME (rustup/) with the toolchain Verus runs on, and bin/ with rustup
#                                      and its proxies
# each with pdd-kit-build.json and licenses/, and beside each <asset-base>.inputs.json. It doesn't pack.
#
#   PLATFORM=<linux-x64|linux-arm64|darwin-arm64|darwin-x64|win32-x64|win32-arm64|any> OUT=<folder> [ZIPS=<folder>] build.sh
#
# The family has no platform-independent row, so PLATFORM=any stages nothing, and it uses no other family's tool, so
# ZIPS is not read. The fetch phase downloads every input and checks it against the pins in the code
# (packages/core/src/backends/verus/release.ts, read through pins.mjs), the Rust components against the pinned channel
# manifest, and fetches license files by pinned commits. The build phase then runs with no network: on Linux in a new
# network namespace (unshare), and everywhere with rustup installing from a file: copy of the dist server while every
# proxy variable points at a closed port.
#
# Runs under bash on Linux and macOS, and under Git Bash on Windows.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="${ROOT:-$(git -C "$here" rev-parse --show-toplevel)}"
: "${PLATFORM:?set PLATFORM to the platform to build, or any}"
: "${OUT:?set OUT to the folder the staged folders go in}"

case "$PLATFORM" in
  any) echo "build.sh: the verus family has no platform-independent row, so nothing was staged for any"; exit 0 ;;
  win32-*) exe=.exe; windows=yes ;;
  *) exe=; windows=no ;;
esac

# A path as native programs on this machine take it: C:/... under Git Bash, unchanged elsewhere.
native() { if [ "$windows" = yes ]; then cygpath -m "$1"; else printf '%s' "$1"; fi; }
sha256() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
json() { node -e 'const v = process.argv[2].split(".").reduce((o, k) => o[k], JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))); process.stdout.write(typeof v === "string" ? v : JSON.stringify(v))' "$(native "$1")" "$2"; }
fail() { echo "build.sh ($PLATFORM): $*" >&2; exit 1; }

# Downloads <url> into <file> and stops unless its SHA-256 is <sha256>.
fetch() {
  local url="$1" sum="$2" file="$3" found
  mkdir -p "$(dirname "$file")"
  curl --proto '=https' --tlsv1.2 -sSfL --retry 3 -o "$file" "$url"
  found="$(sha256 "$file")"
  [ "$found" = "$sum" ] || fail "$url has SHA-256 $found, not the $sum pdd-kit pins"
}
# Downloads <file> of GitHub repository <repo> at the full commit <commit>.
fetch_at() {
  [[ "$3" =~ ^[0-9a-f]{40}$ ]] || fail "$1 is pinned at '$3', not a full commit"
  mkdir -p "$(dirname "$4")"
  curl --proto '=https' --tlsv1.2 -sSfL --retry 3 -o "$4" "https://raw.githubusercontent.com/$1/$3/$2"
}

# --- build phase: no network ----------------------------------------------------------------------------------------
build_phase() {
  local work="$1" verus_stage rust_stage toolchain bundle
  verus_version="$(json "$work/pins.json" verus.version)"
  bundle="$(json "$work/pins.json" verus.bundle)"
  rust_version="$(json "$work/pins.json" rust.version)"
  toolchain="$(json "$work/pins.json" rust.toolchain)"

  # verus: the release bundle, unchanged.
  verus_stage="$OUT/verus-$verus_version-$PLATFORM"
  rm -rf "$verus_stage"
  mkdir -p "$verus_stage/.verus"
  node "$(native "$root/packages/core/scripts/image-unpack.mjs")" unzip "$(native "$work/verus.zip")" "$(native "$verus_stage/.verus")"
  [ -f "$verus_stage/.verus/verus-$bundle/verus$exe" ] || fail "the Verus zip holds no verus-$bundle/verus$exe"
  [ "$windows" = yes ] || [ -x "$verus_stage/.verus/verus-$bundle/verus" ] || fail "verus-$bundle/verus isn't executable"
  [ "$(json "$verus_stage/.verus/verus-$bundle/version.json" verus.commit)" = "$(json "$work/pins.json" verus.commit)" ] \
    || fail "verus-$bundle/version.json names another commit than the pinned one"
  case "$(json "$verus_stage/.verus/verus-$bundle/version.json" verus.toolchain)" in
    "$toolchain"*) ;;
    *) fail "verus-$bundle/version.json names another toolchain than $toolchain" ;;
  esac
  cp -R "$work/licenses/verus" "$verus_stage/licenses"
  node -e '
const [file, inputsFile, pinsFile, platform] = process.argv.slice(1);
const fs = require("fs");
const { verus, rust } = JSON.parse(fs.readFileSync(pinsFile, "utf8"));
const inputs = [
  { name: `verus-${verus.version}-${verus.bundle}.zip`, url: verus.url, sha256: verus.sha256 },
  { name: "verus-lang/verus (its license, and the Z3 version it names)", url: "https://github.com/verus-lang/verus", commit: verus.commit },
  { name: `Z3Prover/z3 ${verus.z3.version} (its license)`, url: "https://github.com/Z3Prover/z3", commit: verus.z3.commit },
];
const uses = [{ tool: "rust", version: rust.version }];
fs.writeFileSync(file, JSON.stringify({ tool: "verus", version: verus.version, platform, inputs, uses }, null, 2) + "\n");
fs.writeFileSync(inputsFile, JSON.stringify({ inputs, uses }, null, 2) + "\n");
' "$(native "$verus_stage/pdd-kit-build.json")" "$(native "$OUT/verus-$verus_version-$PLATFORM.inputs.json")" "$(native "$work/pins.json")" "$PLATFORM"

  # rust: a RUSTUP_HOME rustup fills from the local copy of the dist server.
  rust_stage="$OUT/rust-$rust_version-$PLATFORM"
  rm -rf "$rust_stage"
  mkdir -p "$rust_stage/bin"
  cp "$work/rustup-init$exe" "$rust_stage/bin/rustup$exe"
  chmod 755 "$rust_stage/bin/rustup$exe"
  local mirror_url="file:///$(native "$work/mirror" | sed 's|^/||')"
  local rustup=(env -u RUSTUP_TOOLCHAIN "RUSTUP_HOME=$(native "$rust_stage/rustup")" "CARGO_HOME=$(native "$work/cargo")"
    "RUSTUP_DIST_SERVER=$mirror_url" "RUSTUP_UPDATE_ROOT=$mirror_url/rustup"
    HTTPS_PROXY=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9
    https_proxy=http://127.0.0.1:9 http_proxy=http://127.0.0.1:9 all_proxy=http://127.0.0.1:9)
  echo "build.sh ($PLATFORM): offline: rustup installs from $mirror_url, and every proxy variable points at 127.0.0.1:9"
  "${rustup[@]}" "$rust_stage/bin/rustup$exe" toolchain install "$toolchain" --profile minimal --component rust-src,rustfmt,clippy --no-self-update
  "${rustup[@]}" "$rust_stage/bin/rustup$exe" default "$toolchain"
  "${rustup[@]}" "$rust_stage/bin/rustup$exe" set profile minimal
  "${rustup[@]}" "$rust_stage/bin/rustup$exe" set auto-self-update disable
  rm -rf "$rust_stage/rustup/downloads" "$rust_stage/rustup/tmp"
  # rustup records the first 20 hex digits of the SHA-256 of the channel manifest it installed from.
  [ "$(cat "$rust_stage/rustup/update-hashes/$toolchain")" = "$(json "$work/pins.json" rust.channel.sha256 | cut -c1-20)" ] \
    || fail "rustup installed $toolchain from another channel manifest than the pinned one"
  # The binary is the release the pinned tag commit names: `rustup --version` reports that commit's first digits.
  local reported
  reported="$("${rustup[@]}" "$rust_stage/bin/rustup$exe" --version 2>/dev/null | sed -n 's/^rustup [^ ]* (\([0-9a-f]*\) .*/\1/p')"
  [ -n "$reported" ] && [[ "$(json "$work/pins.json" rust.rustup.commit)" == "$reported"* ]] \
    || fail "rustup reports commit '$reported', which isn't the pinned $(json "$work/pins.json" rust.rustup.commit)"

  # The proxies pdd-kit and Verus run: symlinks to rustup on Linux and macOS, copies of it on Windows, where a link
  # needs a privilege. rustdoc is cargo test's, for doctests.
  local proxy
  if [ "$windows" = yes ]; then
    for proxy in cargo rustc rustdoc; do cp "$rust_stage/bin/rustup.exe" "$rust_stage/bin/$proxy.exe"; done
  else
    for proxy in cargo rustc rustdoc rustfmt cargo-fmt cargo-clippy clippy-driver; do ln -s rustup "$rust_stage/bin/$proxy"; done
  fi
  "${rustup[@]}" "PATH=$rust_stage/bin:$PATH" "$rust_stage/bin/rustc$exe" --version
  "${rustup[@]}" "PATH=$rust_stage/bin:$PATH" "$rust_stage/bin/cargo$exe" --version

  # Licenses: rustup's, fetched at its pinned commit, and the ones the toolchain itself ships.
  cp -R "$work/licenses/rust" "$rust_stage/licenses"
  local doc="$rust_stage/rustup/toolchains/$toolchain/share/doc" part file
  for part in rust cargo clippy rustfmt; do
    for file in "$doc/$part"/COPYRIGHT* "$doc/$part"/LICENSE*; do
      [ -f "$file" ] && cp "$file" "$rust_stage/licenses/$part-$(basename "$file")"
    done
  done
  [ -f "$rust_stage/licenses/rust-COPYRIGHT.html" ] || fail "the toolchain ships no share/doc/rust/COPYRIGHT.html"
  node -e '
const [file, inputsFile, pinsFile, rustFile, platform] = process.argv.slice(1);
const fs = require("fs");
const pins = JSON.parse(fs.readFileSync(pinsFile, "utf8")).rust;
const components = JSON.parse(fs.readFileSync(rustFile, "utf8")).rust.components;
const inputs = [
  { name: `rustup-init ${pins.rustup.version}`, url: pins.rustup.url, sha256: pins.rustup.sha256 },
  { name: "rust-lang/rustup (its license)", url: "https://github.com/rust-lang/rustup", commit: pins.rustup.commit },
  { name: `channel-rust-${pins.version}.toml`, url: pins.channel.url, sha256: pins.channel.sha256 },
  ...components.map(c => ({ name: c.name, url: c.url, sha256: c.sha256 })),
];
fs.writeFileSync(file, JSON.stringify({ tool: "rust", version: pins.version, platform, inputs, uses: [] }, null, 2) + "\n");
fs.writeFileSync(inputsFile, JSON.stringify({ inputs, uses: [] }, null, 2) + "\n");
' "$(native "$rust_stage/pdd-kit-build.json")" "$(native "$OUT/rust-$rust_version-$PLATFORM.inputs.json")" "$(native "$work/pins.json")" "$(native "$work/rust.json")" "$PLATFORM"

  echo "build.sh ($PLATFORM): staged $verus_stage and $rust_stage"
}

if [ "${1:-}" = --build-phase ]; then
  build_phase "$2"
  exit 0
fi

# --- fetch phase ----------------------------------------------------------------------------------------------------
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

node "$here/pins.mjs" "$(native "$root")" "$PLATFORM" > "$work/pins.json"
verus_commit="$(json "$work/pins.json" verus.commit)"
z3_version="$(json "$work/pins.json" verus.z3.version)"

fetch "$(json "$work/pins.json" verus.url)" "$(json "$work/pins.json" verus.sha256)" "$work/verus.zip"
fetch_at verus-lang/verus source/cargo-verus-toolchains/src/external_deps.rs "$verus_commit" "$work/external_deps.rs"
grep -qx "pub const Z3_VERSION: &str = \"$z3_version\";" "$work/external_deps.rs" \
  || fail "Verus's source at $verus_commit names another Z3 than the pinned $z3_version"
fetch_at verus-lang/verus LICENSE "$verus_commit" "$work/licenses/verus/verus-LICENSE"
fetch_at Z3Prover/z3 LICENSE.txt "$(json "$work/pins.json" verus.z3.commit)" "$work/licenses/verus/z3-LICENSE.txt"

fetch "$(json "$work/pins.json" rust.rustup.url)" "$(json "$work/pins.json" rust.rustup.sha256)" "$work/rustup-init$exe"
for file in LICENSE-APACHE LICENSE-MIT; do
  fetch_at rust-lang/rustup "$file" "$(json "$work/pins.json" rust.rustup.commit)" "$work/licenses/rust/rustup-$file"
done
rust_version="$(json "$work/pins.json" rust.version)"
channel="$work/mirror/dist/channel-rust-$rust_version.toml"
fetch "$(json "$work/pins.json" rust.channel.url)" "$(json "$work/pins.json" rust.channel.sha256)" "$channel"
(cd "$work/mirror/dist" && printf '%s  %s\n' "$(sha256 "channel-rust-$rust_version.toml")" "channel-rust-$rust_version.toml" > "channel-rust-$rust_version.toml.sha256")
node "$here/pins.mjs" "$(native "$root")" "$PLATFORM" "$(native "$channel")" > "$work/rust.json"
node -e 'for (const c of JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).rust.components) console.log(`${c.url} ${c.sha256}`)' "$(native "$work/rust.json")" > "$work/components.txt"
while read -r url sum; do
  fetch "$url" "$sum" "$work/mirror/dist/${url#https://static.rust-lang.org/dist/}"
done < "$work/components.txt"

# --- build phase, with no network -----------------------------------------------------------------------------------
case "$PLATFORM" in
  linux-*)
    if unshare -rn true 2>/dev/null; then
      echo "build.sh ($PLATFORM): build phase in a new network namespace (unshare -rn)"
      unshare -rn env "OUT=$OUT" "PLATFORM=$PLATFORM" "ROOT=$root" bash "$here/build.sh" --build-phase "$work"
    elif sudo -n true 2>/dev/null; then
      echo "build.sh ($PLATFORM): build phase in a new network namespace (sudo unshare -n, then back to $(id -un))"
      sudo -n unshare -n -- setpriv --reuid="$(id -u)" --regid="$(id -g)" --init-groups --no-new-privs -- \
        env "HOME=$HOME" "PATH=$PATH" "OUT=$OUT" "PLATFORM=$PLATFORM" "ROOT=$root" bash "$here/build.sh" --build-phase "$work"
    else
      fail "can't start the build phase in a network namespace: neither unshare -rn nor sudo unshare -n works here"
    fi
    ;;
  *)
    echo "build.sh ($PLATFORM): build phase without a network namespace; the only tool that could download, rustup, installs from a file: URL with every proxy variable at a closed port"
    env "OUT=$OUT" "PLATFORM=$PLATFORM" "ROOT=$root" bash "$here/build.sh" --build-phase "$work"
    ;;
esac
