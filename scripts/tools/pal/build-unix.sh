#!/usr/bin/env bash
# Builds PAL at its pinned commit for one platform, statically linked with LLVM and Clang 20.1.8 built from LLVM's own
# release source, and stages the tool folder: bin/pal, Clang's builtin headers where PAL looks for them
# (<bin>/../lib/clang/20/include), PAL's test/pal.h, and its Pulse library checked by the pinned F*.
#
# PAL's own source is built unchanged. Only its build environment differs: the llvm-config PAL's build.rs runs answers
# for a static LLVM, and the clang-cpp library it links is one static archive of Clang's and LLVM's libraries.
#
# Env: PLATFORM (linux-x64, linux-arm64, darwin-arm64, darwin-x64), OUT (output folder), RUSTUP_HOME and PATH with
# the tool set's Rust toolchain (build.sh sets them), FSTAR_HOME (the unpacked
# pinned F* release's tool folder, with bin/fstar.exe). Network is used only in the fetch phase.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
# The pins: PAL_COMMIT, PAL_SOURCE, LLVM_*, RUST_VERSION and FSTAR_VERSION, read from the code.
eval "$(node "$here/pins.mjs" "$(cd "$here/../../.." && pwd)" "${PLATFORM:?}")"
LLVM_SRC="${LLVM_URL##*/}"
RUST_TOOLCHAIN="$RUST_VERSION"

: "${PLATFORM:?}" "${OUT:?}" "${FSTAR_HOME:?}"
case "$PLATFORM" in
  linux-x64|linux-arm64) os=linux ;;
  darwin-arm64|darwin-x64) os=darwin; export MACOSX_DEPLOYMENT_TARGET=11.0 ;;
  *) echo "build.sh: no PAL build for $PLATFORM" >&2; exit 1 ;;
esac
base="pal-$PAL_COMMIT-$PLATFORM"
# PHASE=fetch downloads and checks the inputs into WORK; PHASE=build builds from WORK with no network, and build.sh
# runs it in a network namespace of its own on Linux. With neither, one call does both in a folder of its own.
phase="${PHASE:-all}"
if [ -n "${WORK:-}" ]; then W="$WORK"; mkdir -p "$W"; else W="$(mktemp -d)"; fi
[ "$phase" = fetch ] || trap 'rm -rf "$W"' EXIT
sha256() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
jobs="$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)"

# --- Fetch: the only phase with network. ---
if [ "$phase" != build ]; then
curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "$W/$LLVM_SRC" "$LLVM_URL"
got="$(sha256 "$W/$LLVM_SRC")"
[ "$got" = "$LLVM_SHA256" ] || { echo "$LLVM_SRC has sha256 $got, not the pinned $LLVM_SHA256" >&2; exit 1; }
git init -q "$W/pal"
git -C "$W/pal" fetch -q --depth 1 "$PAL_SOURCE" "$PAL_COMMIT"
git -C "$W/pal" -c advice.detachedHead=false checkout -q FETCH_HEAD
[ "$(git -C "$W/pal" rev-parse HEAD)" = "$PAL_COMMIT" ] || { echo "PAL checkout isn't $PAL_COMMIT" >&2; exit 1; }
[ -z "$(git -C "$W/pal" submodule status)" ] || { echo "PAL now has submodules; check them before building" >&2; exit 1; }
(cd "$W/pal" && cargo +"$RUST_TOOLCHAIN" fetch --locked)
[ "$("$FSTAR_HOME/bin/fstar.exe" --version | head -1)" = "F* $FSTAR_VERSION" ] || { echo "$FSTAR_HOME/bin/fstar.exe isn't F* $FSTAR_VERSION" >&2; exit 1; }
fi
[ "$phase" != fetch ] || exit 0

# --- Build: offline from here. ---
# LLVM and Clang's static libraries, built in LLVM_BASE: a cache folder kept between pull request and nightly runs when
# the workflow gives one (BUILD_CACHE), else the work folder, as a release build always does. Both build paths are mapped
# away, so a binary built from a cached LLVM is the same as one built from scratch.
LB="${BUILD_CACHE:+$BUILD_CACHE/llvm-$LLVM_VERSION}"; LB="${LB:-$W/llvm}"
SRC="$LB/src/llvm-project-$LLVM_VERSION.src"
L="$LB/build"
if [ -e "$LB/.complete" ] && [ "$(cat "$LB/.complete")" = "$LLVM_SHA256" ]; then
  echo "build-unix.sh: LLVM $LLVM_VERSION's libraries from the cache"
else
  rm -rf "$LB"; mkdir -p "$LB/src"
  # Only what a clang library build reads: no tests, docs or other projects.
  tar xJf "$W/$LLVM_SRC" -C "$LB/src" --exclude='*/test' --exclude='*/unittests' --exclude='*/docs' \
    "llvm-project-$LLVM_VERSION.src/llvm" "llvm-project-$LLVM_VERSION.src/clang" "llvm-project-$LLVM_VERSION.src/cmake" "llvm-project-$LLVM_VERSION.src/third-party"
  cmake -G Ninja -S "$SRC/llvm" -B "$L" -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_C_FLAGS="-ffile-prefix-map=$LB=/llvm" -DCMAKE_CXX_FLAGS="-ffile-prefix-map=$LB=/llvm" \
    -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++ \
    -DLLVM_ENABLE_PROJECTS=clang -DLLVM_TARGETS_TO_BUILD="X86;AArch64" \
    -DLLVM_ENABLE_ZLIB=OFF -DLLVM_ENABLE_ZSTD=OFF -DLLVM_ENABLE_LIBXML2=OFF -DLLVM_ENABLE_LIBEDIT=OFF \
    -DLLVM_ENABLE_LIBPFM=OFF -DLLVM_ENABLE_TERMINFO=OFF -DLLVM_ENABLE_ASSERTIONS=OFF \
    -DLLVM_INCLUDE_TESTS=OFF -DLLVM_INCLUDE_BENCHMARKS=OFF -DLLVM_INCLUDE_EXAMPLES=OFF -DLLVM_INCLUDE_DOCS=OFF \
    -DCLANG_INCLUDE_TESTS=OFF -DCLANG_INCLUDE_DOCS=OFF -DLLVM_BUILD_TOOLS=OFF -DCLANG_BUILD_TOOLS=OFF \
    -DCLANG_ENABLE_ARCMT=OFF -DCLANG_ENABLE_STATIC_ANALYZER=OFF >/dev/null
fi
clang_libs="clangTooling clangFormat clangToolingInclusions clangToolingCore clangRewrite clangFrontend clangDriver
  clangSerialization clangParse clangSema clangAPINotes clangEdit clangAnalysis clangASTMatchers clangAST clangSupport
  clangLex clangBasic"
components="core frontendopenmp frontendhlsl option mc mcparser bitreader bitstreamreader binaryformat profiledata
  support targetparser windowsdriver demangle object"
if [ ! -e "$LB/.complete" ]; then
  ninja -C "$L" -j"$jobs" $clang_libs llvm-config clang-resource-headers
  printf '%s' "$LLVM_SHA256" > "$LB/.complete"
fi
real="$L/bin/llvm-config"
# One static archive named clang-cpp holding Clang's libraries and the LLVM libraries they need, so PAL's
# `-lclang-cpp` links statically, in any order the linker reads libraries.
llvm_libs="$("$real" --link-static --libnames $components)"
archives=""; for l in $clang_libs; do archives="$archives $L/lib/lib$l.a"; done
for l in $llvm_libs; do archives="$archives $L/lib/$l"; done
mkdir -p "$W/llvm-bin"
case "$os" in
  linux) { echo "CREATE $L/lib/libclang-cpp.a"; for a in $archives; do echo "ADDLIB $a"; done; echo SAVE; echo END; } | ar -M ;;
  darwin) libtool -static -o "$L/lib/libclang-cpp.a" $archives 2>/dev/null ;;
esac
cat > "$W/llvm-bin/llvm-config" <<EOF
#!/bin/sh
# llvm-config for PAL's build.rs: a static LLVM, and Clang's headers beside LLVM's.
case " \$* " in
  *" --libs "*) exec "$real" --link-static "\$@" --system-libs $(echo $components) ;;
  *" --cxxflags "*) echo "\$("$real" "\$@") -I$SRC/clang/include -I$L/tools/clang/include" ;;
  *) exec "$real" "\$@" ;;
esac
EOF
chmod +x "$W/llvm-bin/llvm-config"
ln -s llvm-config "$W/llvm-bin/llvm-config-20"
# Every check PAL's tests build with stays on: the release profile keeps debug assertions and overflow checks.
# The work, LLVM and tool folders' names (the Rust toolchain's rust-src among them) are mapped away (the last matching map wins, so LLVM's, which may sit inside the
# work folder, comes last), and two builds of the same inputs give the same binary.
( cd "$W/pal" && PATH="$W/llvm-bin:$PATH" CARGO_PROFILE_RELEASE_DEBUG_ASSERTIONS=true CARGO_PROFILE_RELEASE_OVERFLOW_CHECKS=true \
    RUSTFLAGS="--remap-path-prefix=$W=/pal-build --remap-path-prefix=$LB=/llvm --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/cargo --remap-path-prefix=${TOOLS_DIR:-$W}=/pal-tools" CXXFLAGS="-ffile-prefix-map=$W=/pal-build -ffile-prefix-map=$LB=/llvm" \
    cargo +"$RUST_TOOLCHAIN" build --release --offline --locked )
PATH="$FSTAR_HOME/bin:$PATH" make -s -C "$W/pal/pulse" -j"$jobs"

# --- Stage the tool folder. ---
S="$OUT/$base"
rm -rf "$S"; mkdir -p "$S/bin" "$S/lib/clang/20" "$S/test" "$S/pulse/_cache" "$S/licenses"
cp "$W/pal/target/release/pal" "$S/bin/pal"
strip "$S/bin/pal" 2>/dev/null || strip -S "$S/bin/pal"
cp -R "$L/lib/clang/20/include" "$S/lib/clang/20/"
cp "$W/pal/examples/pal.h" "$S/test/pal.h"
cp "$W/pal/pulse/"*.fst "$W/pal/pulse/"*.fsti "$S/pulse/" 2>/dev/null || true
cp "$W/pal/pulse/_cache/"*.checked "$S/pulse/_cache/"
cp "$W/pal/LICENSE" "$S/licenses/pal-LICENSE"
cp "$SRC/llvm/LICENSE.TXT" "$S/licenses/llvm-LICENSE.TXT"
cp "$SRC/clang/LICENSE.TXT" "$S/licenses/clang-LICENSE.TXT"
# The license of every crate compiled into pal, from the sources cargo fetched with Cargo.lock's checksums.
( cd "$W/pal" && cargo +"$RUST_TOOLCHAIN" metadata --offline --locked --format-version 1 ) | node "$here/crate-licenses.mjs" "$S/licenses"
cat > "$S/pdd-kit-build.json" <<EOF
{
  "tool": "pal",
  "version": "$PAL_COMMIT",
  "platform": "$PLATFORM",
  "inputs": [
    { "name": "FStarLang/pal", "url": "$PAL_SOURCE", "commit": "$PAL_COMMIT" },
    { "name": "llvm-project", "url": "$LLVM_URL", "sha256": "$LLVM_SHA256" }
  ],
  "uses": [ { "tool": "fstar", "version": "$FSTAR_VERSION" }, { "tool": "rust", "version": "$RUST_VERSION" } ]
}
EOF
node -e 'const b = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); delete b.tool; delete b.version; delete b.platform; process.stdout.write(JSON.stringify(b, null, 2) + "\n")' "$S/pdd-kit-build.json" > "$OUT/$base.inputs.json"
echo "staged $S"
