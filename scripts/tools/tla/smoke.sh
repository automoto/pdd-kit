#!/usr/bin/env bash
# Smoke-tests the TLA+ family's archives (scripts/tools/README.md, "Families"):
#
#   ZIPS=<folder holding the zips> PLATFORM=<the archives' platform> [HOST_PLATFORM=<this runner's>] scripts/tools/tla/smoke.sh
#
# DIST is read when ZIPS is unset. HOST_PLATFORM is set only when the runner is another platform running PLATFORM's
# archives, as win32-arm64 runs win32-x64's under emulation. It installs tla2tools-<v>.zip, apalache-<v>.zip and
# temurin-jre-<v>-<PLATFORM>.zip with pdd-kit's own installer (packages/core/scripts/artifact-install.mjs) into an empty
# PDD_KIT_TOOLS_HOME under a temporary HOME, checks each folder as the core does, then runs the tiny proofs on the
# installed JRE alone: the backend's own TLC ready check (tlaReady), a TLC run that must find a violated invariant, and
# an Apalache check that must pass and one that must find the violation. See smoke.mjs.
set -euo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
zips=${ZIPS:-${DIST:-}}
: "${zips:?set ZIPS to the folder holding the zips}" "${PLATFORM:?set PLATFORM to the platform key of the archives}"
exec node "$root/scripts/tools/tla/smoke.mjs" "$zips" "$PLATFORM" "${HOST_PLATFORM:-$PLATFORM}"
