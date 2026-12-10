#!/usr/bin/env bash
# PAL's own test suite (make -C test, as PAL's CI runs it) against the PAL in an archive: every test folder's C is
# translated by the archive's pal and verified by the pinned F*, with PAL's Pulse library and checked files from the
# archive. It needs PAL's source at the pinned commit for the tests, and make, python3 and a C compiler for the tests'
# own compile checks; on Windows it runs in MSYS2's UCRT64 environment for those.
#
#   PLATFORM=<platform> ZIPS=<folder> suite.sh
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
: "${PLATFORM:?}" "${ZIPS:?}"
! command -v cygpath >/dev/null || ZIPS="$(cygpath -u "$ZIPS")"
# On Windows the tests' make, python3 and C compiler come from MSYS2's UCRT64 environment, as PAL's own Windows setup
# has them: this script runs again there, with the rest of PATH (Node, Git) kept.
case "$PLATFORM" in
  win32-*)
    if [ -z "${MSYSTEM:-}" ]; then
      msys=/c/msys64
      [ -x "$msys/usr/bin/bash.exe" ] || { echo "PAL's suite on Windows needs MSYS2 at C:\\msys64" >&2; exit 1; }
      "$msys/usr/bin/bash.exe" -lc "pacman -S --noconfirm --needed make python mingw-w64-ucrt-x86_64-gcc >/dev/null"
      exec env MSYSTEM=UCRT64 CHERE_INVOKING=1 MSYS2_PATH_TYPE=inherit "$msys/usr/bin/bash.exe" -l "$0" "$@"
    fi ;;
esac
native() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else printf '%s' "$1"; fi; }
eval "$(node "$(native "$here/pins.mjs")" "$(native "$root")" "$PLATFORM")"
w="$(mktemp -d)"
tools="$w/tools"
d="$tools/pal/$PAL_COMMIT"
f="$tools/fstar/$FSTAR_VERSION"
bash "$here/../unzip.sh" "$ZIPS/pal-$PAL_COMMIT-$PLATFORM.zip" "$d"
bash "$here/../unzip.sh" "$ZIPS/fstar-$FSTAR_VERSION-$PLATFORM.zip" "$f"
exe=""; case "$PLATFORM" in win32-*) exe=.exe ;; esac
git init -q "$w/pal"
git -C "$w/pal" -c core.symlinks=true fetch -q --depth 1 "$PAL_SOURCE" "$PAL_COMMIT"
git -C "$w/pal" -c core.symlinks=true -c core.autocrlf=false -c advice.detachedHead=false checkout -q FETCH_HEAD
# The tests read PAL's Pulse library and its checked files from pulse/: the archive's, so nothing is checked again.
mkdir -p "$w/pal/pulse/_cache" && cp "$d/pulse/_cache/"*.checked "$w/pal/pulse/_cache/"
jobs="$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo "${NUMBER_OF_PROCESSORS:-4}")"
start=$(date +%s)
PATH="$f/bin:$PATH" make -C "$w/pal/test" -k -j"$jobs" C2PULSE="$(native "$d/bin/pal$exe")" > "$w/suite.log" 2>&1 && status=0 || status=$?
tail -40 "$w/suite.log"
echo "PAL's test suite with $(native "$d/bin/pal$exe"): exit $status in $(( $(date +%s) - start )) s"
exit "$status"
