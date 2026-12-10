#!/usr/bin/env bash
# PAL's smoke test on the platform it runs on. It installs PAL's archive and the pinned F* release's archive from ZIPS into
# an empty tools folder under a temporary HOME, then runs the backend's own smoke check (palSmoke in
# packages/core/src/backends/pulse-c/index.ts) against them: PAL translates a smoke C file with no error, and F* verifies
# every module PAL wrote, with PAL's Pulse library from the archive. It also translates a file that includes Clang's
# builtin headers, which only the archive's lib/clang/20/include provides on a machine with no Clang of that version.
#
#   PLATFORM=<platform> ZIPS=<folder> smoke.sh
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${PLATFORM:?}" "${ZIPS:?}"
! command -v cygpath >/dev/null || ZIPS="$(cygpath -u "$ZIPS")"
eval "$(node "$here/pins.mjs" "$(cd "$here/../../.." && pwd)" "$PLATFORM")"
export HOME="$(mktemp -d)"
export PDD_KIT_TOOLS_HOME="$HOME/tools"
d="$PDD_KIT_TOOLS_HOME/pal/$PAL_COMMIT"
f="$PDD_KIT_TOOLS_HOME/fstar/$FSTAR_VERSION"
bash "$here/../unzip.sh" "$ZIPS/pal-$PAL_COMMIT-$PLATFORM.zip" "$d"
bash "$here/../unzip.sh" "$ZIPS/fstar-$FSTAR_VERSION-$PLATFORM.zip" "$f"
exe=""; case "$PLATFORM" in win32-*) exe=.exe ;; esac
pal="$d/bin/pal$exe"
[ -x "$pal" ] || { echo "no executable bin/pal$exe in PAL's archive" >&2; exit 1; }
native() { if command -v cygpath >/dev/null; then cygpath -w "$1"; else printf '%s' "$1"; fi; }
[ "$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).version' "$(native "$d/pdd-kit-build.json")")" = "$PAL_COMMIT" ] \
  || { echo "PAL's pdd-kit-build.json names another version" >&2; exit 1; }
export PATH="$f/bin:$PATH"
libs=Prims,FStar,Pulse.Nolib,Pulse.Class,Pulse.Lib,PulseCore
w="$(mktemp -d)"
cd "$w"
printf '%s\n' '#include "pal.h"' '#include <stdint.h>' 'int32_t inc(int32_t x) _requires(x < 100) _ensures(return == x + 1) { return x + 1; }' > smoke.c
"$pal" -I "$d/test" --outdir "$w/out" "$w/smoke.c"
[ "$(cat "$w/out/diagnostics.json")" = "{}" ] || { cat "$w/out/diagnostics.json" >&2; exit 1; }
n=0
for m in "$w"/out/*.fsti "$w"/out/*.fst; do
  [ -e "$m" ] || continue
  fstar.exe --cache_checked_modules --cache_dir "$w/cache" --already_cached "$libs" --include "$d/pulse" --include "$d/pulse/_cache" --include "$w/out" "$m"
  n=$((n + 1))
done
[ "$n" -gt 0 ] || { echo "PAL wrote no module" >&2; exit 1; }
# A false postcondition must not verify: F* refuses it, so the check above can't pass by verifying nothing.
printf '%s\n' '#include "pal.h"' '#include <stdint.h>' 'int32_t inc(int32_t x) _requires(x < 100) _ensures(return == x + 2) { return x + 1; }' > wrong.c
"$pal" -I "$d/test" --outdir "$w/wrong" "$w/wrong.c"
refused=no
for m in "$w"/wrong/*.fst; do
  [ -e "$m" ] || continue
  fstar.exe --cache_checked_modules --cache_dir "$w/cache2" --already_cached "$libs" --include "$d/pulse" --include "$d/pulse/_cache" --include "$w/wrong" "$m" >/dev/null 2>&1 || refused=yes
done
[ "$refused" = yes ] || { echo "F* verified a false postcondition" >&2; exit 1; }
printf '%s\n' '#include "pal.h"' '#include <stddef.h>' '#include <stdbool.h>' '#include <stdint.h>' '#include <limits.h>' \
  'size_t clamp(size_t x, size_t hi) _ensures(return <= hi) { return x < hi ? x : hi; }' > headers.c
"$pal" -I "$d/test" --outdir "$w/out2" "$w/headers.c"
[ "$(cat "$w/out2/diagnostics.json")" = "{}" ] || { cat "$w/out2/diagnostics.json" >&2; exit 1; }
echo "smoke ok: PAL $PAL_COMMIT on $PLATFORM translated, F* verified $n modules and refused a false postcondition"
