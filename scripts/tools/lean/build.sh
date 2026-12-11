#!/usr/bin/env bash
# Stages the Lean family's tool-set rows for one platform, from the inputs the code pins. tools-family.yml packs each
# staged folder afterwards; this script doesn't pack.
#
# PLATFORM=<key> (linux-x64, linux-arm64, darwin-x64, darwin-arm64, win32-x64) stages:
#   $OUT/lean-<version>-<platform>/             an ELAN_HOME: elan, its proxies and the pinned Lean toolchain
#   $OUT/lemmascript-<version>-<platform>/      lsc's npm package, installed from the recorded lockfile
# PLATFORM=win32-arm64 stages nothing: neither Lean nor elan has an ARM64 Windows release.
#
# PLATFORM=any stages the platform-independent row, in parts of at most PART_BYTES of files each (default 1.75 GiB),
# so no part's archive reaches 2 GiB:
#   $OUT/lemmascript-lake-<commit>.part<N>/     LemmaScript and Velvet at their pinned commits, with every Lake package
#                                               LemmaScript's manifest pins, built from source with the pinned Lean.
#                                               LemmaScript's lakefile keeps only its core library (step
#                                               core-library-only in pdd-kit-build.json).
#                                               Lean writes the same olean bytes wherever it runs, so one build serves
#                                               every platform, and nothing in it is a link.
# It uses lean: ZIPS must hold lean-<version>-<this runner's platform>.zip, which it installs with pdd-kit's installer.
#
# Each staged folder holds pdd-kit-build.json and licenses/; beside it, <folder>.inputs.json.
# Environment: PLATFORM, OUT, and ZIPS for PLATFORM=any. Runs with bash 3.2 or later, and under Git Bash on Windows.
# Every input is fetched and checked first; the build after that runs with no network: under unshare -rn on Linux
# when the kernel allows it, and elsewhere with every proxy set to a closed port and Lake's own --no-cache.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
: "${PLATFORM:?set PLATFORM, a platform key or any}"
: "${OUT:?set OUT, the folder the staged folders go to}"
PART_BYTES="${PART_BYTES:-1879048192}"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"

fail() { printf 'build.sh: %s\n' "$*" >&2; exit 1; }
family() { node "$here/family.mjs" "$@"; }
host="$(node -p 'process.platform + "-" + process.arch')"
on_windows() { case "$host" in win32-*) return 0 ;; *) return 1 ;; esac; }
# A path as the platform's own programs take it: Windows' form under Git Bash, as it is elsewhere.
native() { if on_windows; then cygpath -w "$1"; else printf '%s' "$1"; fi; }
exe() { if on_windows; then printf '%s.exe' "$1"; else printf '%s' "$1"; fi; }

json="$(family inputs "$([ "$PLATFORM" = any ] && printf '%s' "$host" || printf '%s' "$PLATFORM")")"
field() { node -e 'let v=JSON.parse(process.argv[1]);for(const k of process.argv[2].split("."))v=v?.[k];process.stdout.write(v==null?"":String(v))' "$json" "$1"; }
lean_version="$(field lean.version)"
lean_toolchain="$(field lean.toolchain)"
lean_folder="$(field lean.folder)"
lsc_version="$(field lemmascript.version)"
lsc_commit="$(field lemmascript.commit)"

work="$(cd "$(mktemp -d)" && pwd -P)"
cleanup() { chmod -R u+w "$work" 2>/dev/null || true; rm -rf "$work"; }
trap cleanup EXIT

# The build phase's guard: no network. A command run through `offline` gets none: on Linux it runs in a network
# namespace of its own, a user namespace's where the kernel allows one, else one that passwordless sudo makes (Ubuntu
# 24.04 refuses unprivileged user namespaces), dropping back to this user before the command runs, and with neither the
# build doesn't run; elsewhere, and in every case, each proxy names a closed port.
offline_mode=proxies
case "$host" in linux-*)
  if unshare -rn true 2>/dev/null; then offline_mode="unshare -rn"
  elif sudo -n true 2>/dev/null && command -v setpriv >/dev/null && sudo -n unshare -n true 2>/dev/null; then offline_mode="sudo unshare -n"
  else echo "build.sh: neither unshare -rn nor sudo unshare -n works here, so the build doesn't run" >&2; exit 1
  fi ;;
esac
offline() {
  set -- env http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 \
    ALL_PROXY=http://127.0.0.1:9 all_proxy=http://127.0.0.1:9 "$@"
  case "$offline_mode" in
    "unshare -rn") unshare -rn "$@" ;;
    "sudo unshare -n") sudo -n -E unshare -n -- setpriv --reuid="$(id -u)" --regid="$(id -g)" --init-groups --no-new-privs -- env PATH="$PATH" "$@" ;;
    *) "$@" ;;
  esac
}

# Downloads url into file and stops unless its SHA-256 is the pinned one.
fetch() {
  curl --proto '=https' --tlsv1.2 -fsSL --retry 3 --retry-delay 5 -o "$1" "$2"
  family check "$1" "$3"
}

# Unpacks an upstream archive (.zip, .tar.gz or .tar.zst) into an empty folder.
unpack() {
  mkdir -p "$2"
  case "$1" in
    *.zip)
      if on_windows; then "$(cygpath -u "$SYSTEMROOT")/System32/tar.exe" -xf "$(native "$1")" -C "$(native "$2")"
      else unzip -q "$1" -d "$2"; fi ;;
    *.tar.gz) tar -xzf "$1" -C "$2" ;;
    *.tar.zst) family unzstd "$1" | tar -xf - -C "$2" ;;
    *) fail "no way to unpack $1" ;;
  esac
}

# The one folder an archive holds at its root.
only_child() {
  local found
  found="$(ls -A "$1")"
  [ "$(printf '%s\n' "$found" | wc -l | tr -d ' ')" = 1 ] || fail "$1 holds more than one entry: $found"
  printf '%s/%s' "$1" "$found"
}

# Checks out url at its full commit rev into dir with only that commit, and stops unless HEAD is rev or the checkout
# has submodules, which nothing here pins.
git_at() {
  local dir="$1" url="$2" rev="$3"
  printf '%s' "$rev" | grep -Eq '^[0-9a-f]{40}$' || fail "$url is pinned by $rev, not a full commit"
  rm -rf "$dir"
  mkdir -p "$dir"
  git -C "$dir" init -q
  git -C "$dir" config core.autocrlf false
  git -C "$dir" config core.longpaths true
  git -C "$dir" remote add origin "$url"
  git -C "$dir" fetch -q --depth 1 origin "$rev"
  git -C "$dir" -c advice.detachedHead=false checkout -q FETCH_HEAD
  [ "$(git -C "$dir" rev-parse HEAD)" = "$rev" ] || fail "$url checked out $(git -C "$dir" rev-parse HEAD), not $rev"
  [ ! -e "$dir/.gitmodules" ] || fail "$url at $rev has submodules, which nothing pins"
}

stage_lean() {
  local stage="$OUT/lean-$lean_version-$PLATFORM" elan_url elan_sha lean_url lean_sha elan_commit elan_init proxy file
  elan_url="$(field elan.archive.url)"; elan_sha="$(field elan.archive.sha256)"; elan_commit="$(field elan.commit)"
  lean_url="$(field lean.archive.url)"; lean_sha="$(field lean.archive.sha256)"
  rm -rf "$stage"
  mkdir -p "$stage/licenses/lean4" "$stage/licenses/elan"

  # Fetch: both release archives, checked against the code's digests, and elan's license files at its tag's commit.
  fetch "$work/$(basename "$elan_url")" "$elan_url" "$elan_sha"
  fetch "$work/$(basename "$lean_url")" "$lean_url" "$lean_sha"
  for file in LICENSE LICENSE-APACHE LICENSE-MIT; do
    curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "$stage/licenses/elan/$file" "https://raw.githubusercontent.com/leanprover/elan/$elan_commit/$file"
  done

  # Build, offline: elan-init installs elan and its proxies with no toolchain, the release becomes the toolchain elan
  # keeps for the pinned name, and elan makes it the default.
  unpack "$work/$(basename "$elan_url")" "$work/elan"
  elan_init="$work/elan/$(exe elan-init)"
  [ -f "$elan_init" ] || fail "the elan archive holds no $(exe elan-init)"
  chmod +x "$elan_init"
  ELAN_HOME="$(native "$stage")" offline "$elan_init" -y --no-modify-path --default-toolchain none >/dev/null
  unpack "$work/$(basename "$lean_url")" "$work/lean"
  mkdir -p "$stage/toolchains"
  mv "$(only_child "$work/lean")" "$stage/toolchains/$lean_folder"
  ELAN_HOME="$(native "$stage")" offline "$stage/bin/$(exe elan)" default "$lean_toolchain" >/dev/null
  # elan-init writes an env script naming this folder's absolute path; the proxies it installs as hard links of elan
  # are kept as relative links where an archive can hold one, and as copies on Windows.
  rm -f "$stage/env" "$stage/env.ps1"
  if ! on_windows; then
    for proxy in "$stage"/bin/*; do
      [ "$(basename "$proxy")" = elan ] && continue
      rm "$proxy"
      ln -s elan "$proxy"
    done
  fi
  cp "$stage/toolchains/$lean_folder/LICENSE" "$stage/licenses/lean4/"
  [ ! -d "$stage/toolchains/$lean_folder/LICENSES" ] || cp -R "$stage/toolchains/$lean_folder/LICENSES" "$stage/licenses/lean4/"

  family record "$stage" "$stage.inputs.json" "$(node -e '
    const [p, v, lu, ls, lc, eu, es, ec] = process.argv.slice(1);
    console.log(JSON.stringify({ tool: "lean", version: v, platform: p, inputs: [
      { name: "leanprover/lean4", url: lu, sha256: ls }, { name: "leanprover/lean4 source", url: "https://github.com/leanprover/lean4", commit: lc },
      { name: "leanprover/elan", url: eu, sha256: es }, { name: "leanprover/elan source", url: "https://github.com/leanprover/elan", commit: ec },
    ], uses: [] }));' "$PLATFORM" "$lean_version" "$lean_url" "$lean_sha" "$(field lean.commit)" "$elan_url" "$elan_sha" "$elan_commit")"
}

stage_lemmascript() {
  local stage="$OUT/lemmascript-$lsc_version-$PLATFORM" lock="$here/lemmascript-$lsc_version.package-lock.json"
  [ -f "$lock" ] || fail "no lockfile for lemmascript $lsc_version: write $lock with npm install --package-lock-only from lemmascript-package.json"
  node -e '
    const lock = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    const found = lock.packages["node_modules/lemmascript"]?.version;
    if (found !== process.argv[2]) { console.error(`the lockfile holds lemmascript ${found}, not the pinned ${process.argv[2]}`); process.exit(1); }
  ' "$lock" "$lsc_version"
  rm -rf "$stage"
  mkdir -p "$stage"
  node -e '
    const pkg = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    pkg.dependencies = { lemmascript: process.argv[3] };
    require("fs").writeFileSync(process.argv[2], JSON.stringify(pkg, null, 2) + "\n");
  ' "$here/lemmascript-package.json" "$stage/package.json" "$lsc_version"
  cp "$lock" "$stage/package-lock.json"
  # Fetch and install in one: npm ci takes every package from the lockfile, each checked against its integrity, and
  # runs none of their scripts.
  (cd "$stage" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error)
  rm "$stage/package.json" "$stage/package-lock.json"
  if on_windows; then [ -f "$stage/node_modules/.bin/lsc.cmd" ] || fail "npm installed no lsc.cmd"
  else [ -x "$stage/node_modules/.bin/lsc" ] || fail "npm installed no lsc"; fi
  mkdir -p "$stage/licenses/npm"
  family npm-licenses "$stage"
  family record "$stage" "$stage.inputs.json" "$(node -e '
    const [p, v, lock, sha] = process.argv.slice(1);
    console.log(JSON.stringify({ tool: "lemmascript", version: v, platform: p, inputs: [
      { name: lock, url: "https://github.com/githubnext/pdd-kit/blob/main/scripts/tools/lean/" + lock, sha256: sha },
    ], uses: [] }));' "$PLATFORM" "$lsc_version" "$(basename "$lock")" "$(family sha256 "$lock")")"
}

stage_lake() {
  local full="$work/lake" lean_zip deps name url rev found inputs tools started
  : "${ZIPS:?set ZIPS, the folder holding lean-$lean_version-$host.zip}"
  lean_zip="$ZIPS/lean-$lean_version-$host.zip"
  [ -f "$lean_zip" ] || fail "lemmascript-lake builds with lean: no $lean_zip"
  tools="$work/tools"
  mkdir -p "$tools/lean"
  node "$repo/packages/core/scripts/artifact-install.mjs" \
    "$(node -e 'console.log(require("url").pathToFileURL(process.argv[1]).href)' "$(native "$lean_zip")")" \
    "$(family sha256 "$lean_zip")" . "$(native "$tools/lean/$lean_version")"

  # Fetch: LemmaScript and Velvet at the code's commits, and every git package LemmaScript's manifest pins, mathlib's
  # commit checked against the code's.
  mkdir -p "$full"
  git_at "$full/LemmaScript" https://github.com/midspiral/LemmaScript "$lsc_commit"
  # LemmaScript's lakefile keeps only its core library, as pdd-kit's own LemmaScript checkout does: the core's checkout
  # lines trim it, so a user's unit named like one of LemmaScript's examples (clamp.ts) builds. pdd-kit-build.json
  # records the trim as a step.
  node -e 'import(process.argv[1]).then(m => process.stdout.write(["set -eu", ...m.lemmascriptCheckoutLines(process.argv[2], { repository: "https://github.com/midspiral/LemmaScript", commit: process.argv[3] })].join("\n")))' \
    "$repo/packages/core/src/backends/lemmascript/checkout.ts" "$full" "$lsc_commit" | sh
  git_at "$full/velvet" https://github.com/namin/velvet "$(field lemmascript.velvetCommit)"
  deps="$(family git-deps "$full/LemmaScript/lake-manifest.json")"
  found="$(printf '%s\n' "$deps" | awk -F '\t' '$1 == "mathlib" { print $3 }')"
  [ "$found" = "$(field lemmascript.mathlib)" ] || fail "LemmaScript's manifest pins mathlib $found, not the $(field lemmascript.mathlib) pdd-kit pins"
  inputs="[{\"name\":\"midspiral/LemmaScript\",\"url\":\"https://github.com/midspiral/LemmaScript\",\"commit\":\"$lsc_commit\"},{\"name\":\"namin/velvet\",\"url\":\"https://github.com/namin/velvet\",\"commit\":\"$(field lemmascript.velvetCommit)\"}"
  while IFS="$(printf '\t')" read -r name url rev; do
    [ -n "$name" ] || continue
    git_at "$full/LemmaScript/.lake/packages/$name" "$url" "$rev"
    inputs="$inputs,{\"name\":\"$name\",\"url\":\"$url\",\"commit\":\"$rev\"}"
  done <<EOF
$deps
EOF
  inputs="$inputs]"

  # Build, offline, from source: --no-cache keeps Lake from fetching Reservoir's builds, MATHLIB_NO_CACHE_ON_UPDATE
  # keeps mathlib's post-update hook from fetching its cache, and every package is already where its manifest says.
  printf 'build.sh: lake build --no-cache, offline (%s)\n' "$offline_mode"
  started="$(date +%s)"
  (cd "$full/LemmaScript" && ELAN_HOME="$(native "$tools/lean/$lean_version")" PATH="$tools/lean/$lean_version/bin:$PATH" \
    MATHLIB_NO_CACHE_ON_UPDATE=1 offline lake build --no-cache LemmaScript)
  printf 'build.sh: built in %ss\n' "$(( $(date +%s) - started ))"
  # The root package's configuration cache: a project that requires LemmaScript keeps its own. A checkout's few links
  # (mathlib's benchmark scripts, batteries' docs) become copies of the file they name, so the archive unpacks on
  # Windows too.
  rm -rf "$full/LemmaScript/.lake/config"
  family copy-links "$full"
  mkdir -p "$full/licenses"
  family lake-licenses "$full"
  family record "$full" "$work/lake.inputs.json" "$(node -e '
    const [v, inputs, lean] = process.argv.slice(1);
    console.log(JSON.stringify({ tool: "lemmascript-lake", version: v, platform: null, inputs: JSON.parse(inputs), uses: [{ tool: "lean", version: lean }], steps: [{ step: "core-library-only", file: "LemmaScript/lakefile.lean" }] }));
  ' "$lsc_commit" "$inputs" "$lean_version")"

  rm -rf "$OUT/lemmascript-lake-$lsc_commit".part*
  node "$here/split.mjs" "$full" "$PART_BYTES" "$OUT/lemmascript-lake-$lsc_commit"
  for part in "$OUT/lemmascript-lake-$lsc_commit".part*; do
    case "$part" in *.json) continue ;; esac
    cp "$work/lake.inputs.json" "$part.inputs.json"
  done
}

started="$(date +%s)"
case "$PLATFORM" in
  any)
    stage_lake
    printf 'lemmascript-lake %s: staged in %ss\n' "$lsc_commit" "$(( $(date +%s) - started ))" ;;
  win32-arm64)
    printf 'build.sh: Lean and elan have no ARM64 Windows release, so the family stages nothing for %s\n' "$PLATFORM" ;;
  *)
    [ -n "$(field lean.archive.url)" ] && [ -n "$(field elan.archive.url)" ] || fail "the code pins no Lean or elan archive for $PLATFORM"
    stage_lean
    printf 'lean %s: staged in %ss\n' "$lean_version" "$(( $(date +%s) - started ))"
    stage_lemmascript
    printf 'lemmascript %s: staged in %ss\n' "$lsc_version" "$(( $(date +%s) - started ))" ;;
esac
