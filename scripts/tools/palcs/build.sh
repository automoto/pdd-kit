#!/usr/bin/env bash
# Stages every row of the palcs family for one platform (scripts/tools/README.md, "Families"):
#   dotnet-runtime-<version>-<platform>: Microsoft.NETCore.App from Microsoft's own archive, on all six platforms.
#   pal-csharp-<commit>-<platform>: palcs, framework-dependent, and pal-csharp's Pulse library checked by
#   fstar/<palcsNightly.commit>, on the platforms that F* row has: linux-x64, linux-arm64, darwin-arm64 and darwin-x64.
# Env: PLATFORM (a platform key, or `any`: this family has no platform-independent row), OUT, ZIPS (holds
# fstar-<palcsNightly.commit>-<platform>.zip for a platform with a pal-csharp row), JOBS (F* processes at once).
# It fetches everything first, then builds with no network: under a network namespace on Linux, and with dotnet's
# --no-restore and F*'s local-only checks elsewhere. It doesn't pack. pal-csharp builds with the .NET SDK palcsSdkPin
# names, from Microsoft's archive of it, checked by its SHA-256 and SHA-512 before it's unpacked: never a dotnet the
# runner has.
set -euo pipefail

: "${PLATFORM:?set PLATFORM}" "${OUT:?set OUT}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
HERE="$ROOT/scripts/tools/palcs"
PINS="$(node "$HERE/pins.mjs")"
pin() { node -e 'let v = JSON.parse(process.argv[1]); for (const k of process.argv[2].split(".")) v = v?.[k]; if (v === undefined) process.exit(1); process.stdout.write(String(v));' "$PINS" "$1"; }
case "$PLATFORM" in
  any) echo "the palcs family has no platform-independent row"; exit 0 ;;
  linux-x64|linux-arm64|darwin-arm64|darwin-x64|win32-x64|win32-arm64) ;;
  *) echo "unknown PLATFORM $PLATFORM" >&2; exit 2 ;;
esac
pal_csharp_platforms=" linux-x64 linux-arm64 darwin-arm64 darwin-x64 "
exe=""; case "$PLATFORM" in win32-*) exe=".exe" ;; esac

mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
WORK="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$WORK"' EXIT
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1 DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1 NUGET_PACKAGES="$WORK/nuget"
# The pinned SDK, unpacked into $sdk_home below, with no other installation's SDKs or workloads. MSBuild reads every
# environment variable as a property, so PLATFORM would become $(Platform) and change the build.
dotnet() { env -u PLATFORM -u HOST_PLATFORM DOTNET_ROOT="$sdk_home" DOTNET_MULTILEVEL_LOOKUP=0 "$sdk_home/dotnet" "$@"; }

# offline <command>…: runs the command with no network. Linux drops it with a network namespace (unprivileged, or
# through sudo and back to this user); elsewhere the command's own offline flags are what keep it offline.
offline() {
  case "$PLATFORM" in
    linux-*)
      if unshare -rn true 2>/dev/null; then
        echo "offline in a network namespace (unshare -rn): $*"
        unshare -rn "$@"
      elif sudo -n true 2>/dev/null; then
        echo "offline in a network namespace (sudo unshare -n, back to $(id -un)): $*"
        sudo -E unshare -n -- setpriv --reuid="$(id -u)" --regid="$(id -g)" --clear-groups --no-new-privs -- env "PATH=$PATH" "$@"
      else
        echo "no network namespace is available here, so the build doesn't run" >&2
        return 1
      fi ;;
    *) echo "offline by the command's own flags: $*"; "$@" ;;
  esac
}

# write_build <stage> <base> <tool> <version> <inputs json> <uses json> [extra json]
write_build() {
  node -e '
    const [stage, base, out, tool, version, platform, inputs, uses, extra] = process.argv.slice(1);
    const fs = require("node:fs");
    const record = { tool, version, platform, inputs: JSON.parse(inputs), uses: JSON.parse(uses), ...JSON.parse(extra || "{}") };
    fs.writeFileSync(`${stage}/pdd-kit-build.json`, `${JSON.stringify(record, null, 2)}\n`);
    fs.writeFileSync(`${out}/${base}.inputs.json`, `${JSON.stringify({ inputs: record.inputs, uses: record.uses }, null, 2)}\n`);
  ' "$1" "$2" "$OUT" "$3" "$4" "$PLATFORM" "$5" "$6" "${7:-}"
}

# install_used <tool> <version>: installs a zip from ZIPS with the core's installer and prints where.
install_used() {
  local zip="$ZIPS/$1-$2-$PLATFORM.zip" folder="$WORK/tools/$1/$2" url sha256
  [ -f "$zip" ] || { echo "ZIPS has no $1-$2-$PLATFORM.zip" >&2; return 1; }
  url="$(node -p 'require("node:url").pathToFileURL(require("node:path").resolve(process.argv[1])).href' "$zip")"
  sha256="$(node -p 'require("node:crypto").createHash("sha256").update(require("node:fs").readFileSync(process.argv[1])).digest("hex")' "$zip")"
  mkdir -p "$(dirname "$folder")"
  node "$ROOT/packages/core/scripts/artifact-install.mjs" "$url" "$sha256" . "$folder" >&2
  printf '%s' "$folder"
}

# Fetch: everything from the network, each checked against the pins.
runtime_version="$(pin dotnetRuntimePin.version)"
runtime_url="$(pin "dotnetRuntimePin.archives.$PLATFORM.url")"
runtime_sha256="$(pin "dotnetRuntimePin.archives.$PLATFORM.sha256")"
runtime_sha512="$(pin "dotnetRuntimePin.archives.$PLATFORM.sha512")"
runtime_archive="$WORK/${runtime_url##*/}"
node "$HERE/fetch.mjs" "$runtime_url" "$runtime_archive" "$runtime_sha256" "$runtime_sha512"

with_pal_csharp=false
case "$pal_csharp_platforms" in *" $PLATFORM "*) with_pal_csharp=true ;; esac
if $with_pal_csharp; then
  fstar_commit="$(pin palcsNightly.commit)"
  : "${ZIPS:?set ZIPS to the folder holding fstar-$fstar_commit-$PLATFORM.zip}"
  commit="$(pin palcsPin.version)"
  pulse_commit="$(pin palcsPulseCommit)"
  sdk_version="$(pin palcsSdkPin.version)"
  sdk_url="$(pin "palcsSdkPin.archives.$PLATFORM.url")"
  sdk_sha256="$(pin "palcsSdkPin.archives.$PLATFORM.sha256")"
  sdk_sha512="$(pin "palcsSdkPin.archives.$PLATFORM.sha512")"
  sdk_archive="$WORK/${sdk_url##*/}"
  node "$HERE/fetch.mjs" "$sdk_url" "$sdk_archive" "$sdk_sha256" "$sdk_sha512"
  sdk_home="$WORK/dotnet-sdk"
  mkdir -p "$sdk_home"
  tar -xzf "$sdk_archive" -C "$sdk_home"
  [ -x "$sdk_home/dotnet" ] || { echo "$sdk_url has no dotnet at its root" >&2; exit 1; }
  fstar_home="$(install_used fstar "$fstar_commit")"
  [ "$(tr -d '[:space:]' < "$fstar_home/version.txt")" = "$fstar_commit" ] || { echo "fstar's version.txt isn't $fstar_commit" >&2; exit 1; }
  src="$WORK/pal-csharp"
  git init -q "$src"
  git -C "$src" config core.autocrlf false
  git -C "$src" fetch -q --depth 1 "$(pin palcsPin.source)" "$commit" "$pulse_commit"
  git -C "$src" -c advice.detachedHead=false checkout -q "$commit"
  git -C "$src" diff --exit-code --name-only "$commit" "$pulse_commit" -- LICENSE pulse/fstar.include 'pulse/*.fsti' || { echo "the Pulse library and translator must have the same interfaces, includes and license" >&2; exit 1; }
  [ "$(git -C "$src" rev-parse HEAD)" = "$commit" ] || { echo "pal-csharp checked out at $(git -C "$src" rev-parse HEAD), not $commit" >&2; exit 1; }
  [ -z "$(git -C "$src" submodule status --recursive)" ] || { echo "pal-csharp $commit has submodules, which this build doesn't check" >&2; exit 1; }
  printf '{ "sdk": { "version": "%s", "rollForward": "disable" } }\n' "$sdk_version" > "$src/global.json"
  sdk="$(cd "$src" && dotnet --version)"
  [ "$sdk" = "$sdk_version" ] || { echo "dotnet in $src is SDK $sdk, not the pinned $sdk_version" >&2; exit 1; }
  for project in Pal.Annotations Pal.Compiler Pal.Tool; do cp "$HERE/nuget-locks/$project.packages.lock.json" "$src/src/$project/packages.lock.json"; done
  (cd "$src" && dotnet restore src/Pal.Tool/Pal.Tool.csproj --locked-mode -p:RestorePackagesWithLockFile=true --source https://api.nuget.org/v3/index.json)
fi

# Build: no network from here on.
runtime_base="dotnet-runtime-$runtime_version-$PLATFORM"
runtime_stage="$OUT/$runtime_base"
rm -rf "$runtime_stage"
mkdir -p "$runtime_stage/licenses"
case "$runtime_archive" in
  *.zip) node --input-type=module -e 'const [m, a, b] = process.argv.slice(1); (await import(m)).unzip(a, b);' "$(node -p 'require("node:url").pathToFileURL(process.argv[1]).href' "$ROOT/packages/core/scripts/image-unpack.mjs")" "$runtime_archive" "$runtime_stage" ;;
  *.tar.gz) tar -xzf "$runtime_archive" -C "$runtime_stage" ;;
esac
[ -f "$runtime_stage/dotnet$exe" ] || { echo "$runtime_url has no dotnet$exe at its root" >&2; exit 1; }
[ -d "$runtime_stage/shared/Microsoft.NETCore.App/$runtime_version" ] || { echo "$runtime_url has no shared/Microsoft.NETCore.App/$runtime_version" >&2; exit 1; }
cp "$runtime_stage/LICENSE.txt" "$runtime_stage/ThirdPartyNotices.txt" "$runtime_stage/licenses/"
write_build "$runtime_stage" "$runtime_base" dotnet-runtime "$runtime_version" \
  "$(node -e 'process.stdout.write(JSON.stringify([{ name: "Microsoft.NETCore.App", url: process.argv[1], sha256: process.argv[2], sha512: process.argv[3] }]))' "$runtime_url" "$runtime_sha256" "$runtime_sha512")" "[]"
echo "staged $runtime_stage"

if $with_pal_csharp; then
  base="pal-csharp-$commit-$PLATFORM"
  stage="$OUT/$base"
  rm -rf "$stage"
  mkdir -p "$stage/pulse" "$stage/licenses/pal-csharp"
  (cd "$src" && offline env -u PLATFORM -u HOST_PLATFORM DOTNET_ROOT="$sdk_home" DOTNET_MULTILEVEL_LOOKUP=0 "$sdk_home/dotnet" publish src/Pal.Tool/Pal.Tool.csproj -c Debug --no-restore --self-contained false -p:UseAppHost=false -p:ContinuousIntegrationBuild=true -o "$stage/palcs")
  [ -f "$stage/palcs/palcs.dll" ] && [ -f "$stage/palcs/Pal.Annotations.dll" ] || { echo "dotnet publish wrote no palcs.dll or Pal.Annotations.dll" >&2; exit 1; }
  nuget_inputs="$(node "$HERE/nuget.mjs" "$NUGET_PACKAGES" "$stage/licenses")"
  git -C "$src" archive "$pulse_commit" 'pulse/*.fst' 'pulse/*.fsti' pulse/fstar.include | tar -xf - -C "$stage"
  offline node "$ROOT/scripts/tools/check-fstar-lib.mjs" --fstar "$fstar_home/bin/fstar.exe" --library "$stage/pulse" --include "$stage/pulse" \
    --already-cached "Prims,FStar,Pulse.Nolib,Pulse.Class,Pulse.Lib,PulseCore" ${JOBS:+--jobs "$JOBS"}
  cp "$src/LICENSE" "$stage/licenses/pal-csharp/LICENSE"
  write_build "$stage" "$base" pal-csharp "$commit" \
    "$(node -e '
      const [url, commit, pulse, sdk, sha256, sha512, nuget] = process.argv.slice(1);
      process.stdout.write(JSON.stringify([
        { name: "FStarLang/pal-csharp", url, commit },
        { name: "FStarLang/pal-csharp/pulse", url, commit: pulse },
        { name: "Microsoft .NET SDK", url: sdk, sha256, sha512 },
        ...JSON.parse(nuget),
      ]));
    ' "$(pin palcsPin.source)" "$commit" "$pulse_commit" "$sdk_url" "$sdk_sha256" "$sdk_sha512" "$nuget_inputs")" \
    "$(node -e 'process.stdout.write(JSON.stringify([{ tool: "fstar", version: process.argv[1] }, { tool: "dotnet-runtime", version: process.argv[2] }]))' "$fstar_commit" "$runtime_version")" \
    "$(node -e 'process.stdout.write(JSON.stringify({ builtWith: { "dotnet-sdk": process.argv[1] } }))' "$sdk")"
  echo "staged $stage"
fi
