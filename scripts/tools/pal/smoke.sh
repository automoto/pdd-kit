#!/usr/bin/env bash
# PAL's smoke test, on the platform it runs on. It installs PAL's archive (PAL's own package, with its F* and z3 inside)
# with pdd-kit's installer into an empty tools folder under a temporary HOME. Then it runs PAL's own package test
# (opt/package-test.sh at palPin, with VERIFY=1, as PAL's package workflow runs it on fresh machines) twice:
# - on its default tests: no LLVM library comes from outside the package, and each test translates and verifies with the
#   package's F* and Pulse library;
# - on PAL's negative test return_refine_bad, whose `should-fail` file says verification must fail and how: so a false
#   statement is refused, and the run above can't pass by verifying nothing.
# On Windows the tests run in MSYS2's UCRT64 shell with its C library headers (PAL_SYSROOT), as PAL's own Windows test.
#
#   PLATFORM=<platform> ZIPS=<folder> smoke.sh
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${PLATFORM:?}" "${ZIPS:?}"
! command -v cygpath >/dev/null || ZIPS="$(cygpath -u "$ZIPS")"
eval "$(node "$here/pins.mjs" "$(cd "$here/../../.." && pwd)")"
fail() { echo "smoke.sh ($PLATFORM): $*" >&2; exit 1; }
native() { if command -v cygpath >/dev/null; then cygpath -w "$1"; else printf '%s' "$1"; fi; }
msys() { MSYSTEM=UCRT64 CHERE_INVOKING=1 /c/msys64/usr/bin/bash -lc "$1"; }
export HOME="$(mktemp -d)"
export PDD_KIT_TOOLS_HOME="$HOME/tools"
d="$PDD_KIT_TOOLS_HOME/pal/$PAL_COMMIT"
bash "$here/../unzip.sh" "$ZIPS/pal-$PAL_COMMIT-$PLATFORM.zip" "$d"
[ "$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).version' "$(native "$d/pdd-kit-build.json")")" = "$PAL_COMMIT" ] \
  || fail "PAL's pdd-kit-build.json names another version"
grep -q "^pal_commit: $PAL_COMMIT" "$d/BUILDINFO" || fail "PAL's BUILDINFO names another commit: $(grep '^pal_commit:' "$d/BUILDINFO")"

# The installed folder, packed again as PAL packs it (a pal-* folder in a .tar.gz), for PAL's package test.
w="$(mktemp -d)"
mkdir -p "$w/package"
cp -R "$d" "$w/package/pal-$PAL_COMMIT-$PLATFORM"
tar -czf "$w/pal-$PAL_COMMIT-$PLATFORM.tar.gz" -C "$w/package" "pal-$PAL_COMMIT-$PLATFORM"
git init -q "$w/pal"
git -C "$w/pal" config core.autocrlf false
git -C "$w/pal" fetch -q --depth 1 "$PAL_SOURCE" "$PAL_COMMIT"
git -C "$w/pal" -c advice.detachedHead=false checkout -q FETCH_HEAD
[ "$(git -C "$w/pal" rev-parse HEAD)" = "$PAL_COMMIT" ] || fail "PAL checked out another commit"

package_test() { # [test...]
  if [ "$PLATFORM" = win32-x64 ]; then
    msys "cd '$(cygpath -m "$w/pal")' && PAL_SYSROOT=\"\$(cygpath -m \"\$MINGW_PREFIX\")\" VERIFY=1 ./opt/package-test.sh '$(cygpath -m "$w")/pal-$PAL_COMMIT-$PLATFORM.tar.gz' $*"
  else
    (cd "$w/pal" && VERIFY=1 ./opt/package-test.sh "$w/pal-$PAL_COMMIT-$PLATFORM.tar.gz" "$@")
  fi
}
[ "$PLATFORM" != win32-x64 ] || msys "pacman -S --noconfirm --needed make unzip mingw-w64-ucrt-x86_64-headers"
package_test || fail "PAL's package test failed"
package_test return_refine_bad || fail "PAL's package verified return_refine_bad, whose should-fail says it must not, or failed it for another reason"
echo "smoke ok: PAL $PAL_COMMIT on $PLATFORM passed its package test and refused return_refine_bad"
