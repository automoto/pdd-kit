#!/usr/bin/env bash
# Stages the TLA+ family's tool folders, laid out as scripts/tools/README.md says, for pack-zip.mjs to pack
# (scripts/tools/README.md, "Families"):
#
#   PLATFORM=<platform key> OUT=<folder> scripts/tools/tla/build.sh
#     temurin-jre for that platform: $OUT/temurin-jre-<version>-<platform>/ and its .inputs.json. win32-arm64 has no row
#     of its own: Temurin ships no Windows on Arm JRE at the pinned release, so win32-arm64 is served the win32-x64 asset.
#   PLATFORM=any OUT=<folder> scripts/tools/tla/build.sh
#     tla2tools and apalache, which run on every platform: $OUT/tla2tools-<version>/, $OUT/apalache-<version>/ and their
#     .inputs.json; and the JRE release's source archive, unchanged, as $OUT/temurin-jre-<version>-sources.tar.gz
#
# ZIPS is not read: the family uses no other tool. First every input is downloaded with curl and kept only when its
# SHA-256 is the one packages/core/src/backends/tla/pins.ts pins; then the folders are staged with no network, under
# `unshare -rn` on Linux (or `sudo unshare -n` as this user when user namespaces are off), and with only tar, unzip, cp
# and node elsewhere. Needs bash, curl, tar, unzip and Node 24 (which reads the pins' TypeScript as it is).
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
: "${PLATFORM:?set PLATFORM to a platform key or any}" "${OUT:?set OUT to the folder to stage into}"
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)

# A path as the platform's own programs take it: Windows form under Git Bash, unchanged elsewhere.
native() { if command -v cygpath >/dev/null; then cygpath -w "$1"; else printf '%s' "$1"; fi; }

# Reads a value from the pins: `pin <expression over m, the pins module>`, printed as text (objects as JSON).
pin() {
  node --input-type=module -e '
    import { pathToFileURL } from "node:url";
    const m = await import(pathToFileURL(process.argv[1]).href);
    const value = new Function("m", `return (${process.argv[2]});`)(m);
    process.stdout.write(typeof value === "string" ? value : JSON.stringify(value ?? null));
  ' "$root/packages/core/src/backends/tla/pins.ts" "$1"
}

# The SHA-256 of a file. GNU sha256sum starts its line with a backslash when the name holds one (a Windows path).
sha256_of() { (sha256sum "$1" 2>/dev/null || shasum -a 256 "$1") | cut -d' ' -f1 | tr -d '\\'; }

# Downloads $2 to $1 and keeps it only when its SHA-256 is $3.
fetch() {
  curl -sSfL --retry 3 --proto '=https' --tlsv1.2 -o "$1.part" "$2"
  local found
  found=$(sha256_of "$1.part")
  if [ "$found" != "$3" ]; then
    echo "$2 has SHA-256 $found, not the pinned $3" >&2
    rm -f "$1.part"
    exit 1
  fi
  mv "$1.part" "$1"
}

# Writes the staged folder's pdd-kit-build.json and its <folder>.inputs.json: tool $2, version $3, platform $4 (JSON),
# inputs $5 (a JSON array), for the staged folder $1.
describe() {
  node -e '
    const [folder, tool, version, platform, inputs] = process.argv.slice(1);
    const fs = require("node:fs");
    const build = { tool, version, platform: JSON.parse(platform), inputs: JSON.parse(inputs), uses: [] };
    fs.writeFileSync(`${folder}/pdd-kit-build.json`, `${JSON.stringify(build, null, 2)}\n`);
    fs.writeFileSync(`${folder}.inputs.json`, `${JSON.stringify({ inputs: build.inputs, uses: build.uses }, null, 2)}\n`);
  ' "$1" "$2" "$3" "$4" "$5"
}

jre_url() { pin "m.javaRuntimePin.archives['$PLATFORM']?.url ?? ''"; }

# The fetch phase: every input this PLATFORM stages from, into the folder $1 (the source archive straight into $OUT).
fetch_inputs() {
  case "$PLATFORM" in
    any)
      fetch "$1/tla2tools.jar" "$(pin m.tlaToolsPin.url)" "$(pin m.tlaToolsPin.sha256)"
      fetch "$1/apalache.tgz" "$(pin m.apalachePin.url)" "$(pin m.apalachePin.sha256)"
      fetch "$OUT/temurin-jre-$(pin m.javaRuntimePin.version)-sources.tar.gz" "$(pin m.javaRuntimePin.sources.url)" "$(pin m.javaRuntimePin.sources.sha256)"
      ;;
    *)
      local url
      url=$(jre_url)
      if [ -z "$url" ]; then
        echo "Temurin $(pin m.javaRuntimePin.version) ships no JRE for $PLATFORM; the pins have JREs for $(pin 'Object.keys(m.javaRuntimePin.archives).join(", ")')" >&2
        exit 1
      fi
      fetch "$1/${url##*/}" "$url" "$(pin "m.javaRuntimePin.archives['$PLATFORM'].sha256")"
      ;;
  esac
}

stage_jre() {
  local version url sha file stage home work
  version=$(pin m.javaRuntimePin.version)
  url=$(jre_url)
  sha=$(pin "m.javaRuntimePin.archives['$PLATFORM'].sha256")
  file="$1/${url##*/}"
  work=$(mktemp -d)
  case "$file" in
    # Windows' JRE is a zip, and a Windows runner may have no unzip: the core's own Node unzip reads it everywhere.
    *.zip) node "$root/packages/core/scripts/image-unpack.mjs" unzip "$(native "$file")" "$(native "$work")" ;;
    *) tar --no-same-owner -xzf "$file" -C "$work" ;;
  esac
  home=$(find "$work" -mindepth 1 -maxdepth 1 -type d)
  case "$PLATFORM" in darwin-*) home="$home/Contents/Home" ;; esac
  grep -q "^JAVA_RUNTIME_VERSION=\"$version" "$home/release" || { echo "$url holds no JRE $version: its release file says $(grep '^JAVA_RUNTIME_VERSION=' "$home/release")" >&2; exit 1; }
  grep -qx 'IMAGE_TYPE="JRE"' "$home/release" || { echo "$url is not a JRE" >&2; exit 1; }
  stage="$OUT/temurin-jre-$version-$PLATFORM"
  rm -rf "$stage" "$stage.inputs.json"
  mv "$home" "$stage"
  rm -rf "$work"
  mkdir -p "$stage/licenses/temurin-jre"
  cp -R "$stage/legal/." "$stage/licenses/temurin-jre/"
  printf 'Eclipse Temurin %s, built from adoptium/jdk21u at %s.\nIts source: %s (SHA-256 %s).\n' \
    "$version" "$(pin m.javaRuntimePin.commit)" "$(pin m.javaRuntimePin.sources.url)" "$(pin m.javaRuntimePin.sources.sha256)" > "$stage/licenses/temurin-jre/SOURCE.txt"
  describe "$stage" temurin-jre "$version" "\"$PLATFORM\"" "[{\"name\":\"temurin-jre\",\"url\":\"$url\",\"sha256\":\"$sha\"}]"
  echo "staged $stage"
}

stage_tla2tools() {
  local version url sha stage
  version=$(pin m.tlaToolsPin.version)
  url=$(pin m.tlaToolsPin.url)
  sha=$(pin m.tlaToolsPin.sha256)
  stage="$OUT/tla2tools-$version"
  rm -rf "$stage" "$stage.inputs.json"
  mkdir -p "$stage/licenses/tla2tools"
  cp "$1/tla2tools.jar" "$stage/tla2tools.jar"
  (cd "$stage/licenses/tla2tools" && unzip -q -o "$stage/tla2tools.jar" License.txt META-INF/LICENSE.txt)
  describe "$stage" tla2tools "$version" null "[{\"name\":\"tla2tools\",\"url\":\"$url\",\"sha256\":\"$sha\"}]"
  echo "staged $stage"
}

stage_apalache() {
  local version url sha stage
  version=$(pin m.apalachePin.version)
  url=$(pin m.apalachePin.url)
  sha=$(pin m.apalachePin.sha256)
  stage="$OUT/apalache-$version"
  rm -rf "$stage" "$stage.inputs.json"
  mkdir -p "$stage/licenses/apalache"
  tar --no-same-owner -xzf "$1/apalache.tgz" -C "$stage"
  [ -f "$stage/apalache-$version/lib/apalache.jar" ] && [ -x "$stage/apalache-$version/bin/apalache-mc" ] || { echo "$url holds no apalache-$version/bin/apalache-mc and lib/apalache.jar" >&2; exit 1; }
  chmod 0755 "$stage/apalache-$version/bin/apalache-mc" "$stage/apalache-$version/bin/apalache-mc.bat"
  cp "$stage/apalache-$version/LICENSE" "$stage/licenses/apalache/LICENSE"
  describe "$stage" apalache "$version" null "[{\"name\":\"apalache\",\"url\":\"$url\",\"sha256\":\"$sha\"}]"
  echo "staged $stage"
}

# The stage phase, run by this script on itself with no network: `build.sh stage <folder the fetch phase filled>`.
stage() {
  case "$PLATFORM" in
    any) stage_tla2tools "$1"; stage_apalache "$1" ;;
    *) stage_jre "$1" ;;
  esac
}

# Runs "$@" with no network: in a network namespace of its own on Linux, which CI must have; elsewhere as it is, since
# staging runs only tar, unzip, cp and node.
offline() {
  case "$(uname -s)" in
    Linux)
      if unshare -rn true 2>/dev/null; then
        echo "staging with no network: unshare -rn"
        unshare -rn "$@"
      elif sudo -n unshare -n -S "$(id -u)" -G "$(id -g)" true 2>/dev/null; then
        echo "staging with no network: sudo unshare -n as $(id -un)"
        sudo -n unshare -n -- setpriv --reuid="$(id -u)" --regid="$(id -g)" --init-groups --no-new-privs -- env "PATH=$PATH" "HOME=$HOME" "PLATFORM=$PLATFORM" "OUT=$OUT" "$@"
      elif [ -n "${CI:-}" ]; then
        echo "neither unshare -rn nor sudo unshare -n works here, and CI stages with no network" >&2
        exit 1
      else
        echo "staging without a network namespace (none is available here): only tar, unzip, cp and node run" >&2
        "$@"
      fi
      ;;
    *)
      echo "staging offline on $(uname -s): only tar, unzip, cp and node run, and none of them reaches the network"
      "$@"
      ;;
  esac
}

case "$PLATFORM" in
  any | linux-x64 | linux-arm64 | darwin-arm64 | darwin-x64 | win32-x64 | win32-arm64) ;;
  *) echo "PLATFORM=$PLATFORM is neither a platform key nor any" >&2; exit 2 ;;
esac

if [ "${1:-}" = stage ]; then
  stage "$2"
  exit 0
fi

inputs=$(mktemp -d)
trap 'rm -rf "$inputs"' EXIT
fetch_inputs "$inputs"
offline bash "${BASH_SOURCE[0]}" stage "$inputs"
