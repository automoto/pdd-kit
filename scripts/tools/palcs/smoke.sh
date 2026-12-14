#!/usr/bin/env bash
# Smoke-tests the palcs family's archives for one platform (scripts/tools/README.md, "Families").
# Each zip is installed with the core's own installer into an empty PDD_KIT_TOOLS_HOME under a temporary HOME, and its
# pdd-kit-build.json is checked against the pins. Then each row's tiny proof:
#   dotnet-runtime: its dotnet lists Microsoft.NETCore.App at the pinned version from the tools folder, and nothing else.
#   pal-csharp: palcs translates a small C# method and the pinned F* verifies what it wrote against the shipped Pulse
#   library; the same method with a false postcondition must be refused.
# Env: PLATFORM (the archives' platform), HOST_PLATFORM (only when the runner is another platform, such as
# win32-arm64 running win32-x64's archives), ZIPS (or DIST): the folder with every zip of PLATFORM, including the
# fstar-<palcsNightly.commit>-<PLATFORM>.zip pal-csharp uses.
set -euo pipefail

: "${PLATFORM:?set PLATFORM}"
ZIPS="${ZIPS:-${DIST:?set ZIPS}}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
HERE="$ROOT/scripts/tools/palcs"
PINS="$(node "$HERE/pins.mjs")"
pin() { node -e 'let v = JSON.parse(process.argv[1]); for (const k of process.argv[2].split(".")) v = v?.[k]; if (v === undefined) process.exit(1); process.stdout.write(String(v));' "$PINS" "$1"; }
case "$PLATFORM" in
  any) echo "the palcs family has no platform-independent row"; exit 0 ;;
  linux-x64|linux-arm64|darwin-arm64|darwin-x64|win32-x64|win32-arm64) ;;
  *) echo "unknown PLATFORM $PLATFORM" >&2; exit 2 ;;
esac
exe=""; case "$PLATFORM" in win32-*) exe=".exe" ;; esac
echo "archives for $PLATFORM on ${HOST_PLATFORM:-$PLATFORM}"

runtime="$(pin dotnetRuntimePin.version)"
commit="$(pin palcsPin.version)"
fstar_commit="$(pin palcsNightly.commit)"
T="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$T"' EXIT
export HOME="$T/home" PDD_KIT_TOOLS_HOME="$T/tools"
mkdir -p "$HOME" "$PDD_KIT_TOOLS_HOME"

install_zip() {
  local tool="$1" version="$2" zip url sha256
  zip="$ZIPS/$tool-$version-$PLATFORM.zip"
  [ -f "$zip" ] || { echo "missing $zip" >&2; exit 1; }
  url="$(node -p 'require("node:url").pathToFileURL(require("node:path").resolve(process.argv[1])).href' "$zip")"
  sha256="$(node -p 'require("node:crypto").createHash("sha256").update(require("node:fs").readFileSync(process.argv[1])).digest("hex")' "$zip")"
  mkdir -p "$PDD_KIT_TOOLS_HOME/$tool"
  node "$ROOT/packages/core/scripts/artifact-install.mjs" "$url" "$sha256" . "$PDD_KIT_TOOLS_HOME/$tool/$version"
  echo "installed $tool $version ($sha256)"
}

# installed <folder> <tool> <version>: its pdd-kit-build.json names this tool, version and platform, and every input and
# use the pins name.
installed() {
  node -e '
    const fs = require("node:fs");
    const [folder, tool, version, platform, pinsJson] = process.argv.slice(1);
    const pins = JSON.parse(pinsJson);
    const build = JSON.parse(fs.readFileSync(`${folder}/pdd-kit-build.json`, "utf8"));
    const problems = [];
    if (build.tool !== tool || build.version !== version || build.platform !== platform) problems.push(`pdd-kit-build.json names ${build.tool} ${build.version} ${build.platform}`);
    if (tool === "dotnet-runtime") {
      const archive = pins.dotnetRuntimePin.archives[platform];
      if (!build.inputs.some(input => input.url === archive.url && input.sha256 === archive.sha256 && input.sha512 === archive.sha512)) problems.push(`its inputs don’t name ${archive.url} at the pinned digests`);
    } else {
      const uses = new Map(build.uses.map(use => [use.tool, use.version]));
      if (uses.get("fstar") !== pins.palcsNightly.commit) problems.push(`its Pulse library was checked by fstar ${uses.get("fstar")}, not ${pins.palcsNightly.commit}`);
      if (uses.get("dotnet-runtime") !== pins.dotnetRuntimePin.version) problems.push(`it runs on dotnet-runtime ${uses.get("dotnet-runtime")}, not ${pins.dotnetRuntimePin.version}`);
      for (const [name, commit] of [["FStarLang/pal-csharp", pins.palcsPin.version], ["FStarLang/pal-csharp/pulse", pins.palcsPulseCommit]]) {
        if (!build.inputs.some(input => input.name === name && input.url === pins.palcsPin.source && input.commit === commit)) problems.push(`its inputs don’t name ${name} at ${commit}`);
      }
      for (const pkg of pins.palcsPackages) if (!build.inputs.some(input => input.name === `nuget:${pkg.id}/${pkg.version}` && input.sha256 === pkg.sha256)) problems.push(`its inputs don’t name ${pkg.id} ${pkg.version} at the pinned SHA-256`);
    }
    if (problems.length) { console.error(`${folder}:\n${problems.join("\n")}`); process.exit(1); }
  ' "$1" "$2" "$3" "$PLATFORM" "$PINS"
  echo "installed($1) holds"
}

install_zip dotnet-runtime "$runtime"
DOTNET="$PDD_KIT_TOOLS_HOME/dotnet-runtime/$runtime/dotnet$exe"
installed "$PDD_KIT_TOOLS_HOME/dotnet-runtime/$runtime" dotnet-runtime "$runtime"
runtimes="$("$DOTNET" --list-runtimes | tr -d '\r')"
echo "$runtimes"
[ "$(printf '%s\n' "$runtimes" | grep -c .)" = 1 ] && printf '%s\n' "$runtimes" | grep -q "^Microsoft.NETCore.App $runtime " || { echo "dotnet should list Microsoft.NETCore.App $runtime alone" >&2; exit 1; }
echo "PASS: dotnet-runtime $runtime starts from the tools folder"

if [ ! -f "$ZIPS/pal-csharp-$commit-$PLATFORM.zip" ]; then
  case "$PLATFORM" in
    win32-*) echo "pal-csharp has no $PLATFORM row"; echo "smoke ok: dotnet-runtime $runtime on $PLATFORM"; exit 0 ;;
    *) echo "missing $ZIPS/pal-csharp-$commit-$PLATFORM.zip" >&2; exit 1 ;;
  esac
fi
install_zip fstar "$fstar_commit"
install_zip pal-csharp "$commit"
FSTAR="$PDD_KIT_TOOLS_HOME/fstar/$fstar_commit/bin/fstar.exe"
PALCS="$PDD_KIT_TOOLS_HOME/pal-csharp/$commit"
installed "$PALCS" pal-csharp "$commit"
[ "$(tr -d '[:space:]' < "$PDD_KIT_TOOLS_HOME/fstar/$fstar_commit/version.txt")" = "$fstar_commit" ] || { echo "fstar's version.txt isn't $fstar_commit" >&2; exit 1; }
"$FSTAR" --version

# check <name> <ensures>: palcs translates Inc with that postcondition, then F* checks each module it wrote.
check() {
  local w="$T/$1" f modules=0
  mkdir -p "$w"
  printf '%s\n' 'using PalLang;' 'public static class Smoke {' '  [Requires("x < 100")]' "  [Ensures(\"$2\")]" '  public static int Inc(int x) => x + 1;' '}' > "$w/Smoke.cs"
  "$DOTNET" "$PALCS/palcs/palcs.dll" -o "$w/out" "$w/Smoke.cs" || { echo "palcs failed on the smoke method" >&2; exit 1; }
  if grep -q '"error"' "$w/out/diagnostics.json"; then cat "$w/out/diagnostics.json"; echo "palcs refused the smoke method" >&2; exit 1; fi
  for f in "$w"/out/*.fsti "$w"/out/*.fst; do
    [ -e "$f" ] || continue
    modules=$((modules + 1))
    "$FSTAR" --cache_checked_modules --cache_dir "$w/cache" --already_cached Prims,FStar,Pulse,Pulse.Main,Pulse.Nolib,Pulse.Class,Pulse.Lib,PulseCore --include "$PALCS/pulse" --include "$PALCS/pulse/_cache" --include "$w/out" "$f" > "$w/fstar.log" 2>&1 || { cat "$w/fstar.log"; return 1; }
    cat "$w/fstar.log"
  done
  [ "$modules" -gt 0 ] || { echo "palcs wrote no F* module" >&2; exit 1; }
}

check good "Result == x + 1"
echo "PASS: Inc with Ensures(Result == x + 1) verified"
if check bad "Result == x + 2"; then
  echo "FAIL: Inc with the false Ensures(Result == x + 2) verified too" >&2
  exit 1
fi
grep -q "Failed to prove" "$T/bad/fstar.log" || { echo "FAIL: F* refused the false Ensures(Result == x + 2), but not for an unproved property" >&2; exit 1; }
echo "PASS: Inc with the false Ensures(Result == x + 2) was refused: F* could not prove its postcondition"
echo "smoke ok: pal-csharp $commit, fstar $fstar_commit, dotnet-runtime $runtime, archives for $PLATFORM on ${HOST_PLATFORM:-$PLATFORM}"
