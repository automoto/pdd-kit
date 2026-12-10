#!/usr/bin/env bash
# Builds PAL at its pinned commit for win32-x64, plus the patches pdd-kit carries for Windows, in the order palBuild pins
# them (0001: PAL finds Clang's resource directory beside pal.exe; 0002: PAL's C++ makes zngur's rust::Unit with
# braces, which MSVC's C++ library needs). PAL is statically
# linked with LLVM and Clang 20.1.8, built from LLVM's release source with MSVC, plus clang++ from LLVM 20.1.8's own Windows
# release, against MSVC's static C runtime. The C++ compiler PAL's build.rs asks for (clang++ 20) is that release's,
# which compiles PAL's C++ against the runner's newer MSVC library with that library's documented version override.
# The llvm-config that build.rs runs is a small program that answers in the GNU style build.rs parses, for a static LLVM.
#
# Runs under Git Bash on windows-latest. Env: OUT, FSTAR_HOME (the unpacked tool folder of the pinned F* release).
# Network is used only in the fetch phase.
set -euo pipefail

PLATFORM=win32-x64
here="$(cd "$(dirname "$0")" && pwd)"
# The pins: PAL_COMMIT, PAL_SOURCE, LLVM_*, RUST_VERSION, FSTAR_VERSION and PATCHES, read from the code.
eval "$(node "$here/pins.mjs" "$(cygpath -m "$(cd "$here/../../.." && pwd)")" "$PLATFORM")"
LLVM_SRC="${LLVM_URL##*/}"
LLVM_WIN="${LLVM_WIN_URL##*/}"
[ -n "$PATCHES" ] || { echo "the code pins no patches for $PLATFORM" >&2; exit 1; }
RUST_TOOLCHAIN="$RUST_VERSION-x86_64-pc-windows-msvc"

: "${OUT:?}" "${FSTAR_HOME:?}"
base="pal-$PAL_COMMIT-$PLATFORM"
W="$(cygpath -u "${RUNNER_TEMP:-$TEMP}")/pal-build"
rm -rf "$W"; mkdir -p "$W"
sha256() { sha256sum "$1" | cut -d' ' -f1; }
check() { local got; got="$(sha256 "$1")"; [ "$got" = "$2" ] || { echo "$1 has sha256 $got, not the pinned $2" >&2; exit 1; }; }
jobs="${NUMBER_OF_PROCESSORS:-4}"

# MSVC's environment (headers, libraries, link.exe), from the newest Visual Studio with the C++ tools.
vswhere="/c/Program Files (x86)/Microsoft Visual Studio/Installer/vswhere.exe"
vs="$("$vswhere" -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath)"
vcvars="$vs\\VC\\Auxiliary\\Build\\vcvars64.bat"
printf '@call "%s" >nul && set\r\n' "$vcvars" > "$W/vcvars.bat"
while IFS='=' read -r k v; do
  case "$k" in PATH|Path) export PATH="$(cygpath -p -u "$v"):$PATH" ;; INCLUDE|LIB|LIBPATH|VCToolsInstallDir|VCINSTALLDIR|WindowsSdkDir|WindowsSDKVersion|UCRTVersion|UniversalCRTSdkDir) export "$k=$v" ;; esac
done < <(cmd //c "$(cygpath -w "$W/vcvars.bat")" | tr -d '\r')
[ -n "${VCToolsInstallDir:-}" ] && [ -n "${INCLUDE:-}" ] || { echo "vcvars64.bat set no MSVC environment" >&2; exit 1; }
echo "MSVC: $VCToolsInstallDir"

# --- Fetch: the only phase with network. ---
curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "$W/$LLVM_SRC" "$LLVM_URL"; check "$W/$LLVM_SRC" "$LLVM_SHA256"
curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "$W/$LLVM_WIN" "$LLVM_WIN_URL"; check "$W/$LLVM_WIN" "$LLVM_WIN_SHA256"
for p in $PATCHES; do check "$here/${p%%:*}" "${p#*:}"; done
git init -q "$W/pal"
git -C "$W/pal" -c core.symlinks=false fetch -q --depth 1 "$PAL_SOURCE" "$PAL_COMMIT"
git -C "$W/pal" -c core.symlinks=false -c core.autocrlf=false -c advice.detachedHead=false checkout -q FETCH_HEAD
[ "$(git -C "$W/pal" rev-parse HEAD)" = "$PAL_COMMIT" ] || { echo "PAL checkout isn't $PAL_COMMIT" >&2; exit 1; }
[ -z "$(git -C "$W/pal" submodule status)" ] || { echo "PAL now has submodules; check them before building" >&2; exit 1; }
for p in $PATCHES; do
  git -C "$W/pal" apply --check "$here/${p%%:*}"
  git -C "$W/pal" apply "$here/${p%%:*}"
done
(cd "$W/pal" && cargo +"$RUST_TOOLCHAIN" fetch --locked)
[ "$("$FSTAR_HOME/bin/fstar.exe" --version | head -1 | tr -d '\r')" = "F* $FSTAR_VERSION" ] || { echo "$FSTAR_HOME isn't F* $FSTAR_VERSION" >&2; exit 1; }

# --- Build: offline from here. ---
7z x -y -o"$(cygpath -w "$W/llvm-win")" "$(cygpath -w "$W/$LLVM_WIN")" >/dev/null
T="$W/llvm-win/bin"
[ "$("$T/clang++.exe" -dumpversion | tr -d '\r' | cut -d. -f1)" = 20 ] || { echo "LLVM's Windows release has no clang++ 20" >&2; exit 1; }
# LLVM and Clang's static libraries, built in LLVM_BASE: a cache folder kept between pull request and nightly runs when
# the workflow gives one (BUILD_CACHE), else the work folder, as a release build always does.
LB="${BUILD_CACHE:+$BUILD_CACHE/llvm-$LLVM_VERSION}"; LB="${LB:-$W/llvm}"
S="$LB/src/llvm-project-$LLVM_VERSION.src"
L="$LB/build"
clang_libs="clangTooling clangFormat clangToolingInclusions clangToolingCore clangRewrite clangFrontend clangDriver
  clangSerialization clangParse clangSema clangAPINotes clangEdit clangAnalysis clangASTMatchers clangAST clangSupport
  clangLex clangBasic"
components="core frontendopenmp frontendhlsl option mc mcparser bitreader bitstreamreader binaryformat profiledata
  support targetparser windowsdriver demangle object"
if [ -e "$LB/.complete" ] && [ "$(cat "$LB/.complete")" = "$LLVM_SHA256" ]; then
  echo "build-win32.sh: LLVM $LLVM_VERSION's libraries from the cache"
else
  rm -rf "$LB"; mkdir -p "$LB/src"
  # Only what a clang library build reads: no tests, docs or other projects, which hold links Windows' tar can't make.
  tar xJf "$W/$LLVM_SRC" -C "$LB/src" --exclude='*/test' --exclude='*/unittests' --exclude='*/docs' \
    "llvm-project-$LLVM_VERSION.src/llvm" "llvm-project-$LLVM_VERSION.src/clang" "llvm-project-$LLVM_VERSION.src/cmake" "llvm-project-$LLVM_VERSION.src/third-party"
  # LLVM's libraries build with MSVC's own compiler: the runner's MSVC library accepts no Clang older than its own.
  # -Brepro leaves no timestamps in the objects. MSVC's tools take their options with a dash here, which Git Bash
# passes on as it is; a slash would be turned into a path.
  cmake -G Ninja -S "$S/llvm" -B "$L" -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_C_COMPILER=cl -DCMAKE_CXX_COMPILER=cl -DCMAKE_C_FLAGS=-Brepro -DCMAKE_CXX_FLAGS=-Brepro \
    -DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded \
    -DLLVM_ENABLE_PROJECTS=clang -DLLVM_TARGETS_TO_BUILD="X86;AArch64" \
    -DLLVM_ENABLE_ZLIB=OFF -DLLVM_ENABLE_ZSTD=OFF -DLLVM_ENABLE_LIBXML2=OFF -DLLVM_ENABLE_LIBEDIT=OFF \
    -DLLVM_ENABLE_LIBPFM=OFF -DLLVM_ENABLE_TERMINFO=OFF -DLLVM_ENABLE_ASSERTIONS=OFF -DLLVM_ENABLE_DIA_SDK=OFF \
    -DLLVM_INCLUDE_TESTS=OFF -DLLVM_INCLUDE_BENCHMARKS=OFF -DLLVM_INCLUDE_EXAMPLES=OFF -DLLVM_INCLUDE_DOCS=OFF \
    -DCLANG_INCLUDE_TESTS=OFF -DCLANG_INCLUDE_DOCS=OFF -DLLVM_BUILD_TOOLS=OFF -DCLANG_BUILD_TOOLS=OFF \
    -DCLANG_ENABLE_ARCMT=OFF -DCLANG_ENABLE_STATIC_ANALYZER=OFF >/dev/null
  ninja -C "$L" -j"$jobs" $clang_libs llvm-config clang-resource-headers
  printf '%s' "$LLVM_SHA256" > "$LB/.complete"
fi
# One static library named clang-cpp holding Clang's libraries and the LLVM libraries they need.
libs=""; for l in $clang_libs; do libs="$libs $(cygpath -m "$L/lib/$l.lib")"; done
for l in $("$L/bin/llvm-config.exe" --link-static --libnames $components | tr -d '\r'); do libs="$libs $(cygpath -m "$L/lib/$l")"; done
lib.exe -nologo -OUT:"$(cygpath -m "$L/lib/clang-cpp.lib")" $libs
syslibs="$("$L/bin/llvm-config.exe" --link-static --system-libs $components | tr -d '\r')"
# What build.rs asks llvm-config, answered in the GNU style it parses: -I for the C++ compiler, -L and -l for rustc.
# CLANG_BUILD_STATIC is what Clang's CMake gives every consumer of its static libraries with MSVC: without it, Clang's
# headers declare some classes' members __declspec(dllimport), which no static library provides.
cxxflags="-I$(cygpath -m "$S/llvm/include") -I$(cygpath -m "$L/include") -I$(cygpath -m "$S/clang/include") -I$(cygpath -m "$L/tools/clang/include") -DCLANG_BUILD_STATIC -std=c++17 -fno-exceptions -fno-rtti -D_CRT_SECURE_NO_DEPRECATE -D_CRT_SECURE_NO_WARNINGS -D_CRT_NONSTDC_NO_DEPRECATE -D_CRT_NONSTDC_NO_WARNINGS -D_SCL_SECURE_NO_DEPRECATE -D_SCL_SECURE_NO_WARNINGS -DUNICODE -D_UNICODE -D__STDC_CONSTANT_MACROS -D__STDC_FORMAT_MACROS -D__STDC_LIMIT_MACROS"
ldlibs="-L$(cygpath -m "$L/lib")"
for s in $syslibs; do ldlibs="$ldlibs -l${s%.lib}"; done
mkdir -p "$W/llvm-bin"
cat > "$W/llvm-bin/llvm-config.c" <<EOF
#include <stdio.h>
#include <string.h>
int main(int argc, char **argv) {
  for (int i = 1; i < argc; i++) {
    if (!strcmp(argv[i], "--version")) { puts("$LLVM_VERSION"); return 0; }
    if (!strcmp(argv[i], "--cxxflags")) { puts("$cxxflags"); return 0; }
    if (!strcmp(argv[i], "--libs") || !strcmp(argv[i], "--ldflags")) { puts("$ldlibs"); return 0; }
  }
  fprintf(stderr, "llvm-config: unexpected arguments\n");
  return 1;
}
EOF
"$T/clang-cl.exe" -nologo -O2 -MT "$(cygpath -w "$W/llvm-bin/llvm-config.c")" -Fe"$(cygpath -w "$W/llvm-bin/llvm-config.exe")" -Fo"$(cygpath -w "$W/llvm-bin/")" >/dev/null
cp "$W/llvm-bin/llvm-config.exe" "$W/llvm-bin/llvm-config-20.exe"
# Every check PAL's tests build with stays on: the release profile keeps debug assertions and overflow checks.
# The work folder's name is mapped away, so two builds of the same inputs give the same binary.
( cd "$W/pal" && PATH="$W/llvm-bin:$T:$PATH" RUSTFLAGS="-C target-feature=+crt-static --remap-path-prefix=$(cygpath -m "$W")=/pal-build --remap-path-prefix=$(cygpath -m "${TOOLS_DIR:-$W}")=/pal-tools --remap-path-prefix=$(cygpath -m "${CARGO_HOME:-$USERPROFILE/.cargo}")=/cargo" \
    CXXFLAGS="-ffile-prefix-map=$(cygpath -m "$W")=/pal-build -D_ALLOW_COMPILER_AND_STL_VERSION_MISMATCH" \
    CARGO_PROFILE_RELEASE_DEBUG_ASSERTIONS=true CARGO_PROFILE_RELEASE_OVERFLOW_CHECKS=true \
    cargo +"$RUST_TOOLCHAIN" build --release --offline --locked )
# PAL's Pulse library, checked with pulse/Makefile's F* options and with no make: F*'s own dependency rules (--dep full,
# the .depend the Makefile includes) give the order, each module after the library's modules it depends on.
( cd "$W/pal/pulse"
  fstar=("$FSTAR_HOME/bin/fstar.exe" --cache_checked_modules --cache_dir _cache --already_cached Prims,FStar,Pulse.Nolib,Pulse.Class,Pulse.Lib,PulseCore)
  "${fstar[@]}" --dep full *.fst *.fsti --output_deps_to .depend
  order="$(node "$(cygpath -m "$here/check-order.mjs")" .depend | tr -d '\r')"
  for f in $order; do "${fstar[@]}" "$f"; done )

# --- Stage the tool folder. ---
D="$OUT/$base"
rm -rf "$D"; mkdir -p "$D/bin" "$D/lib/clang/20" "$D/test" "$D/pulse/_cache" "$D/licenses" "$D/patches"
cp "$W/pal/target/release/pal.exe" "$D/bin/pal.exe"
cp -R "$L/lib/clang/20/include" "$D/lib/clang/20/"
cp "$W/pal/examples/pal.h" "$D/test/pal.h"
cp "$W/pal/pulse/"*.fst "$W/pal/pulse/"*.fsti "$D/pulse/" 2>/dev/null || true
cp "$W/pal/pulse/_cache/"*.checked "$D/pulse/_cache/"
patch_inputs=""
for p in $PATCHES; do
  cp "$here/${p%%:*}" "$D/patches/${p%%:*}"
  patch_inputs="$patch_inputs
    { \"name\": \"${p%%:*}\", \"url\": \"patches/${p%%:*}\", \"sha256\": \"${p#*:}\" },"
done
cp "$W/pal/LICENSE" "$D/licenses/pal-LICENSE"
cp "$S/llvm/LICENSE.TXT" "$D/licenses/llvm-LICENSE.TXT"
cp "$S/clang/LICENSE.TXT" "$D/licenses/clang-LICENSE.TXT"
( cd "$W/pal" && cargo +"$RUST_TOOLCHAIN" metadata --offline --locked --format-version 1 ) | node "$here/crate-licenses.mjs" "$D/licenses"
cat > "$D/pdd-kit-build.json" <<EOF
{
  "tool": "pal",
  "version": "$PAL_COMMIT",
  "platform": "$PLATFORM",
  "inputs": [
    { "name": "FStarLang/pal", "url": "$PAL_SOURCE", "commit": "$PAL_COMMIT" },$patch_inputs
    { "name": "llvm-project", "url": "$LLVM_URL", "sha256": "$LLVM_SHA256" },
    { "name": "llvm-windows-release", "url": "$LLVM_WIN_URL", "sha256": "$LLVM_WIN_SHA256" }
  ],
  "uses": [ { "tool": "fstar", "version": "$FSTAR_VERSION" }, { "tool": "rust", "version": "$RUST_VERSION" } ]
}
EOF
node -e 'const b = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); delete b.tool; delete b.version; delete b.platform; process.stdout.write(JSON.stringify(b, null, 2) + "\n")' "$(cygpath -w "$D/pdd-kit-build.json")" > "$OUT/$base.inputs.json"
echo "staged $D"
