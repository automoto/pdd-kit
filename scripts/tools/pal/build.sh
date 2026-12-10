#!/usr/bin/env bash
# Builds PAL's archive for PLATFORM into OUT (see scripts/tools/README.md). From ZIPS it takes two archives of the same
# tool set run: the pinned F* release, which checks PAL's Pulse library, and the pinned Rust toolchain (the verus
# family's rust archive), which builds PAL. On Linux the build runs after the fetch in a network namespace of its own,
# so it can't download anything; with no namespace available, it doesn't run.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${PLATFORM:?}" "${OUT:?}" "${ZIPS:?}"
# Under Git Bash the workflow's folders arrive as Windows paths (D:\a\_temp/out), which tar reads as a remote host.
if command -v cygpath >/dev/null; then
  OUT="$(cygpath -u "$OUT")"; ZIPS="$(cygpath -u "$ZIPS")"
  [ -z "${BUILD_CACHE:-}" ] || BUILD_CACHE="$(cygpath -u "$BUILD_CACHE")"
  export OUT ZIPS BUILD_CACHE
fi
[ "$PLATFORM" != any ] || exit 0
eval "$(node "$here/pins.mjs" "$(cd "$here/../../.." && pwd)" "$PLATFORM")"
need() { [ -e "$1" ] || { echo "PAL's build needs $1, $2" >&2; exit 1; }; }
tools="$(mktemp -d)"
need "$ZIPS/fstar-$FSTAR_VERSION-$PLATFORM.zip" "the F* it checks its library with"
bash "$here/../unzip.sh" "$ZIPS/fstar-$FSTAR_VERSION-$PLATFORM.zip" "$tools/fstar"
need "$ZIPS/rust-$RUST_VERSION-$PLATFORM.zip" "the Rust toolchain it builds with"
bash "$here/../unzip.sh" "$ZIPS/rust-$RUST_VERSION-$PLATFORM.zip" "$tools/rust"
export FSTAR_HOME="$tools/fstar" PATH="$tools/rust/bin:$PATH" TOOLS_DIR="$tools"
if command -v cygpath >/dev/null; then export RUSTUP_HOME="$(cygpath -w "$tools/rust/rustup")"; else export RUSTUP_HOME="$tools/rust/rustup"; fi
case "$PLATFORM" in
  win32-x64) exec bash "$here/build-win32.sh" ;;
  darwin-*)
    echo "build.sh: macOS has no network namespace; the build passes --offline to cargo and downloads nothing else"
    exec bash "$here/build-unix.sh" ;;
  linux-*)
    WORK="$(mktemp -d)"; export WORK
    PHASE=fetch bash "$here/build-unix.sh"
    if unshare -rn true 2>/dev/null; then
      echo "build.sh: building with no network (unshare -rn)"
      exec unshare -rn env PHASE=build bash "$here/build-unix.sh"
    elif sudo -n unshare -n true 2>/dev/null; then
      echo "build.sh: building with no network (sudo unshare -n, back to $(id -un), with no way to gain privileges again)"
      exec sudo -n -E unshare -n -- setpriv --reuid="$(id -u)" --regid="$(id -g)" --init-groups --no-new-privs -- env "PATH=$PATH" "HOME=$HOME" PHASE=build bash "$here/build-unix.sh"
    fi
    echo "build.sh: neither unshare -rn nor sudo unshare -n works here, so the build doesn't run" >&2
    exit 1 ;;
  *) echo "build.sh: no PAL build for $PLATFORM" >&2; exit 1 ;;
esac
