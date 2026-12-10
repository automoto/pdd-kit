#!/usr/bin/env bash
# Installs the Lean family's archives with pdd-kit's own installer into an empty PDD_KIT_TOOLS_HOME under a temporary
# HOME, checks each installed folder, then runs each row's tiny proof with the network closed, each with a false
# statement that must be refused:
#   lean               Lean checks 2 + 2 = 4 and refuses 2 + 2 = 5
#   lemmascript        lsc translates a TypeScript function with its contract
#   lemmascript-lake   Lake proves that function's contract against the prebuilt LemmaScript, Velvet and mathlib,
#                      building or fetching none of them, and refuses a function whose contract is false. The function
#                      is in clamp.ts, named like one of LemmaScript's examples, which builds only because the archive's
#                      LemmaScript keeps its core library alone
#
# Environment: PLATFORM (the archives' platform), HOST_PLATFORM when the runner is another platform running them (such
# as win32-arm64 running win32-x64's under emulation), and ZIPS, the folder holding lean-<version>-<platform>.zip,
# lemmascript-<version>-<platform>.zip and lemmascript-lake-<commit>.part<N>.zip. Prints one line starting
# "SMOKE OK", or exits 1.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
: "${PLATFORM:?set PLATFORM}"
: "${ZIPS:?set ZIPS, the folder holding the archives}"
ZIPS="$(cd "$ZIPS" && pwd)"
host="${HOST_PLATFORM:-$PLATFORM}"

fail() { printf 'smoke.sh: %s\n' "$*" >&2; exit 1; }
family() { node "$here/family.mjs" "$@"; }
on_windows() { case "$host" in win32-*) return 0 ;; *) return 1 ;; esac; }
native() { if on_windows; then cygpath -w "$1"; else printf '%s' "$1"; fi; }
file_url() { node -e 'console.log(require("url").pathToFileURL(process.argv[1]).href)' "$(native "$1")"; }

if [ "$PLATFORM" = win32-arm64 ]; then
  printf 'SMOKE SKIPPED platform=%s: Lean and elan have no ARM64 Windows release\n' "$PLATFORM"
  exit 0
fi

json="$(family inputs "$PLATFORM")"
field() { node -e 'let v=JSON.parse(process.argv[1]);for(const k of process.argv[2].split("."))v=v?.[k];process.stdout.write(v==null?"":String(v))' "$json" "$1"; }
lean_version="$(field lean.version)"
lean_toolchain="$(field lean.toolchain)"
lsc_version="$(field lemmascript.version)"
lsc_commit="$(field lemmascript.commit)"

work="$(cd "$(mktemp -d)" && pwd -P)"
cleanup() { chmod -R u+w "$work" 2>/dev/null || true; rm -rf "$work"; }
trap cleanup EXIT
export HOME="$work/home"
export PDD_KIT_TOOLS_HOME="$work/tools"
mkdir -p "$HOME" "$PDD_KIT_TOOLS_HOME"

# Installs one archive into <tools home>/<tool>/<version> with pdd-kit's installer, which checks its SHA-256 first.
install() {
  [ -f "$1" ] || fail "no $1"
  mkdir -p "$PDD_KIT_TOOLS_HOME/$2"
  node "$repo/packages/core/scripts/artifact-install.mjs" "$(file_url "$1")" "$(family sha256 "$1")" . "$(native "$PDD_KIT_TOOLS_HOME/$2/$3")"
}

started="$(date +%s)"
install "$ZIPS/lean-$lean_version-$PLATFORM.zip" lean "$lean_version"
install "$ZIPS/lemmascript-$lsc_version-$PLATFORM.zip" lemmascript "$lsc_version"
parts=0
for part in "$ZIPS/lemmascript-lake-$lsc_commit".part*.zip; do
  [ -f "$part" ] || continue
  install "$part" lemmascript-lake "$lsc_commit"
  parts=$((parts + 1))
done
[ "$parts" -gt 0 ] || fail "no lemmascript-lake-$lsc_commit.part*.zip in $ZIPS"
installed="$(( $(date +%s) - started ))"

lean_home="$PDD_KIT_TOOLS_HOME/lean/$lean_version"
lsc_home="$PDD_KIT_TOOLS_HOME/lemmascript/$lsc_version"
lake_home="$PDD_KIT_TOOLS_HOME/lemmascript-lake/$lsc_commit"

# Each installed folder holds what the code pins: elan with the pinned toolchain, built from the pinned archives; the
# lsc pdd-kit's own check accepts; and every part of the Lake packages, built from the pinned commits.
node -e '
  const [file, inputs] = process.argv.slice(1);
  const build = JSON.parse(require("fs").readFileSync(file, "utf8"));
  const pins = JSON.parse(inputs);
  const sha = name => build.inputs.find(input => input.name === name)?.sha256;
  if (build.tool !== "lean" || sha("leanprover/lean4") !== pins.lean.archive.sha256 || sha("leanprover/elan") !== pins.elan.archive.sha256) {
    console.error(`the lean folder was built from other inputs than the code pins: ${file}`); process.exit(1);
  }' "$lean_home/pdd-kit-build.json" "$json"
node --input-type=module -e '
  const { lscTool } = await import(process.argv[1]);
  if (!(await lscTool.installed(process.argv[2]))) { console.error(`the pdd-kit check refuses ${process.argv[2]}`); process.exit(1); }
' "$(file_url "$repo/packages/core/src/backends/lemmascript/lsc.ts")" "$(native "$lsc_home")"
node -e '
  const [file, inputs, parts] = process.argv.slice(1);
  const build = JSON.parse(require("fs").readFileSync(file, "utf8"));
  const pins = JSON.parse(inputs).lemmascript;
  const commit = name => build.inputs.find(input => input.name === name)?.commit;
  if (build.tool !== "lemmascript-lake" || commit("midspiral/LemmaScript") !== pins.commit || commit("namin/velvet") !== pins.velvetCommit || commit("mathlib") !== pins.mathlib) {
    console.error(`lemmascript-lake was built from other commits than the code pins: ${file}`); process.exit(1);
  }
  if (build.parts !== Number(parts)) { console.error(`lemmascript-lake has ${build.parts} parts, and ${parts} were installed`); process.exit(1); }
' "$lake_home/pdd-kit-build.json" "$json" "$parts"

export ELAN_HOME="$(native "$lean_home")"
export PATH="$lean_home/bin:$lsc_home/node_modules/.bin:$PATH"
elan toolchain list | grep -qx "$lean_toolchain" || fail "elan lists no $lean_toolchain: $(elan toolchain list)"
[ "$(lsc version)" = "$lsc_version" ] || fail "lsc version printed $(lsc version), not $lsc_version"

# A TypeScript package set up as pdd-kit's LemmaScript setup sets one up, with .pdd-kit/vendor naming the installed
# Lake packages: a link on Linux and macOS, a junction on Windows.
project="$work/project"
mkdir -p "$project/src" "$project/refuted" "$project/.pdd-kit"
cp "$here/smoke/package.json" "$here/smoke/lakefile.lean" "$project/"
printf '%s\n' "$lean_toolchain" > "$project/lean-toolchain"
cp "$here/smoke/clamp.ts" "$here/smoke/clamp.proof.lean" "$project/src/"
cp "$here/smoke/pddKitRefuted.ts" "$here/smoke/pddKitRefuted.proof.lean" "$project/refuted/"
cp "$here/smoke/true.lean" "$here/smoke/false.lean" "$work/"
if on_windows; then MSYS_NO_PATHCONV=1 cmd.exe /c mklink /J "$(native "$project/.pdd-kit/vendor")" "$(native "$lake_home")" >/dev/null
else ln -s "$lake_home" "$project/.pdd-kit/vendor"; fi
# Nothing under the tools home may change: on Linux and macOS it is made read-only.
on_windows || chmod -R a-w "$PDD_KIT_TOOLS_HOME"

# No network from here on: every proxy names a closed port, and on Linux every command runs in a network namespace of
# its own: a user namespace's where the kernel allows one, else one that passwordless sudo makes, dropping back to this
# user before the command runs.
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9 all_proxy=http://127.0.0.1:9
offline_mode=proxies
case "$host" in linux-*)
  if unshare -rn true 2>/dev/null; then offline_mode="unshare -rn"
  elif sudo -n true 2>/dev/null && command -v setpriv >/dev/null && sudo -n unshare -n true 2>/dev/null; then offline_mode="sudo unshare -n"
  fi ;;
esac
offline() {
  case "$offline_mode" in
    "unshare -rn") unshare -rn "$@" ;;
    "sudo unshare -n") sudo -n -E unshare -n -- setpriv --reuid="$(id -u)" --regid="$(id -g)" --init-groups --no-new-privs -- env PATH="$PATH" "$@" ;;
    *) "$@" ;;
  esac
}
export LSC_RUN_LOG=false MATHLIB_NO_CACHE_ON_UPDATE=1

# lean: a true statement checks, a false one is refused.
(cd "$work" && offline lean true.lean) || fail "Lean refused 2 + 2 = 4"
if (cd "$work" && offline lean false.lean) > "$work/false.log" 2>&1; then fail "Lean accepted 2 + 2 = 5"; fi
grep -q 'pddKitFalse\|decide' "$work/false.log" || fail "Lean refused 2 + 2 = 5 without saying why: $(cat "$work/false.log")"

# lemmascript: lsc translates both functions with their contracts.
cd "$project"
offline lsc gen --backend=lean src/clamp.ts
offline lsc gen --backend=lean refuted/pddKitRefuted.ts
[ -f src/clamp.def.lean ] && [ -f refuted/pddKitRefuted.def.lean ] || fail "lsc wrote no .def.lean"

# lemmascript-lake: the true contract proves with no prebuilt module built again, and the false one is refused.
proved="$(date +%s)"
set +e
offline lake build Src > "$work/build.log" 2>&1
status=$?
set -e
grep -v -E '^(trace|  )' "$work/build.log" | grep -v 'Try these' | tail -12
[ "$status" = 0 ] || fail "lake build exited $status"
! grep -q 'declaration uses .sorry.' "$work/build.log" || fail "the proof uses sorry"
rebuilt="$(grep -E '^[^ ]+ \[[0-9]+/[0-9]+\] Built ' "$work/build.log" | grep -v -c 'clamp\.' || true)"
[ "$rebuilt" = 0 ] || fail "Lake built $rebuilt modules of the prebuilt packages again: $(grep -E '^[^ ]+ \[[0-9]+/[0-9]+\] Built ' "$work/build.log" | grep -v 'clamp\.' | head -5)"
grep -q 'Built «clamp.proof»' "$work/build.log" || fail "Lake did not build clamp.proof"
proof_seconds="$(( $(date +%s) - proved ))"
if offline lake build Refuted > "$work/refuted.log" 2>&1; then fail "Lake proved clampAbove's false contract"; fi
grep -q 'pddKitRefuted.proof' "$work/refuted.log" || fail "Lake refused the false contract somewhere else: $(tail -20 "$work/refuted.log")"
rebuilt="$(grep -E '^[^ ]+ \[[0-9]+/[0-9]+\] Built ' "$work/refuted.log" | grep -v -c 'pddKitRefuted\.' || true)"
[ "$rebuilt" = 0 ] || fail "Lake built $rebuilt modules of the prebuilt packages again for the false contract"

printf 'SMOKE OK platform=%s host=%s install=%ss proof=%ss parts=%s offline=%s refused=lean,lemmascript-lake\n' \
  "$PLATFORM" "$host" "$installed" "$proof_seconds" "$parts" "$offline_mode"
