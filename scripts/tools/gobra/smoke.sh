#!/usr/bin/env bash
# Smoke-tests the Gobra family's archives (scripts/tools/README.md, "Families"):
#
#   ZIPS=<folder holding the zips> PLATFORM=<the archives' platform> [HOST_PLATFORM=<this runner's>] scripts/tools/gobra/smoke.sh
#
# Installs gobra-<commit>.zip, gobra-z3-<v>-<PLATFORM>.zip, and temurin-jre-<v>-<PLATFORM>.zip (from the tla family)
# into an empty PDD_KIT_TOOLS_HOME under a temporary HOME, then proves one Go unit and refutes one overflowing unit.
set -euo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
ZIPS=${ZIPS:-${DIST:-}}
: "${ZIPS:?set ZIPS to the folder holding the zips}" "${PLATFORM:?set PLATFORM to the platform key of the archives}"
jre_version=$(node --input-type=module -e '
  import { pathToFileURL } from "node:url";
  const { javaRuntimePin } = await import(pathToFileURL(process.argv[1]).href);
  process.stdout.write(javaRuntimePin.version);
' "$root/packages/core/src/backends/java-kit/pins.ts")
[ -f "$ZIPS/temurin-jre-$jre_version-$PLATFORM.zip" ] || { echo "missing $ZIPS/temurin-jre-$jre_version-$PLATFORM.zip" >&2; exit 1; }
exec node "$root/scripts/tools/gobra/smoke.mjs" "$ZIPS" "$PLATFORM" "${HOST_PLATFORM:-$PLATFORM}"
