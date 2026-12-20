#!/usr/bin/env bash
# Installs PDD Kit on macOS and Linux, or updates it: downloads the release for this machine, with its native module
# built in, checks it against the release's SHA-256 sums, installs it in ~/.pdd-kit/app, puts the pdd-kit command in
# ~/.local/bin, and runs `pdd-kit setup`, which sets up PDD Kit for each coding agent on this machine.
#
#   curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash
#   curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash -s -- --minimal
#
# Run from a checkout, it installs that checkout in place instead.
set -euo pipefail
set +ax
unset release_token
release_token="${GH_TOKEN:-${GITHUB_TOKEN:-}}"
unset GH_TOKEN GITHUB_TOKEN
case "$release_token" in *[[:space:][:cntrl:]]*) release_token="" ;; esac

readonly REPO="githubnext/pdd-kit"
export GH_HOST=github.com
readonly PACKAGE_NAME="@githubnext/pdd-kit"
readonly BIN_DIR="$HOME/.local/bin"
readonly COMMAND_PATH="$BIN_DIR/pdd-kit"
readonly COMMAND_MARK="# Installed by PDD Kit's installer."
readonly MANAGED_APP="$HOME/.pdd-kit/app"
# The record of what this installer put in its copy of PDD Kit, a release it unpacked or a clone: it marks the copy as
# the installer's, and the installer's next update and pdd-kit uninstall remove only the files it lists.
readonly RELEASE_MARK=".pdd-kit-installer"
# The mark of a clone that an earlier installer made, which this one replaces with a release.
readonly CLONE_MARK=".git/pdd-kit-installer"
# The platforms each release has a build for, in its file names.
readonly PLATFORMS="darwin-x64, darwin-arm64, linux-x64, linux-arm64, linux-x64-musl, linux-arm64-musl, win32-x64 and win32-arm64"
readonly CONTRIBUTING_URL="https://github.com/$REPO/blob/main/CONTRIBUTING.md"

usage() {
  cat <<EOF
Usage: install.sh [--version TAG | --prerelease] [--minimal] [--agents LIST] [--dry-run] [--verbose]

Installs PDD Kit in ~/.pdd-kit/app and the pdd-kit command in $BIN_DIR, then runs pdd-kit setup, which sets up
PDD Kit for each coding agent on this machine. Running it again updates PDD Kit. It installs the latest stable
release, or the newest prerelease while there is no stable release.

Options:
  --version TAG  Installs this exact tag, such as 0.0.1, instead of the latest.
  --prerelease   Installs the newest release, even when it is a prerelease.
  --minimal      Installs only PDD Kit and the pdd-kit command, and sets up no agent.
  --agents LIST  Sets up only these agents, comma-separated (pdd-kit setup --help lists them).
  --dry-run      Prints what the installer would change, and changes nothing.
  --verbose      Shows installation paths, commands and checks for each agent.
  -h, --help     Shows this help.

To remove PDD Kit, run: pdd-kit uninstall
EOF
}

version=""
prerelease=0
minimal=0
agents=""
dry_run=0
install_mode=1
while [ $# -gt 0 ]; do
  case "$1" in
    --version | --agents)
      [ $# -ge 2 ] && [ -n "$2" ] || { echo "install.sh: $1 needs a value." >&2; exit 2; }
      if [ "$1" = --version ]; then version="$2"; else agents="$2"; fi
      shift 2
      ;;
    --version=) echo "install.sh: --version needs a value." >&2; exit 2 ;;
    --version=*) version="${1#--version=}"; shift ;;
    --agents=*) agents="${1#--agents=}"; shift ;;
    --prerelease) prerelease=1; shift ;;
    --minimal) minimal=1; shift ;;
    --dry-run) dry_run=1; shift ;;
    --verbose) install_mode=verbose; shift ;;
    -h | --help) usage; exit 0 ;;
    *) echo "install.sh: unknown option $1" >&2; usage >&2; exit 2 ;;
  esac
done
[ "$minimal" = 0 ] || [ -z "$agents" ] || { echo "install.sh: --minimal sets up no agent, so it takes no --agents." >&2; exit 2; }
[ "$prerelease" = 0 ] || [ -z "$version" ] || { echo "install.sh: --version names one release, so it takes no --prerelease." >&2; exit 2; }

# A legacy tag keeps its v in the download URL and certificate identity, but not in asset names.
is_release_tag() {
  local LC_ALL=C release="${1#v}"
  [[ "$release" != 0.0.0 && "$release" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?$ ]]
}
[ -z "$version" ] || is_release_tag "$version" || { echo "install.sh: --version takes a release tag, such as 0.0.1." >&2; exit 2; }

# Every program the installer runs comes from an absolute PATH folder: a relative entry resolves inside whatever folder
# the installer runs in, which could hold a program of the same name.
absolute_path() {
  local folder kept="" IFS=:
  set -f
  for folder in $PATH; do
    case "$folder" in
      /*) kept="${kept:+$kept:}$folder" ;;
    esac
  done
  set +f
  printf '%s' "$kept"
}
PATH="$(absolute_path)"
export PATH

say() { printf '%s\n' "$*"; }
detail() { if [ "$dry_run" = 1 ] || [ "$install_mode" = verbose ]; then say "$*"; fi; }
warn() { printf 'warning: %s\n' "$*" >&2; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }

run() {
  local output status
  if [ "$dry_run" = 1 ]; then
    say "  would run: $*"
  elif [ "$install_mode" = verbose ]; then
    say "  $*"
    "$@" </dev/null
  elif output="$("$@" </dev/null 2>&1)"; then
    printf '%s\n' "$output" | awk 'tolower($0) ~ /warn|error|loads, but|^pdd_kit_skip_native_build /' >&2
  else
    status=$?
    [ -z "$output" ] || printf '%s\n' "$output" >&2
    return "$status"
  fi
}

check_node() {
  local node
  node="$(absolute_command node)" || die "PDD Kit needs Node.js and npm on PATH. Install a current Node.js LTS from https://nodejs.org, then run this again."
  "$node" --input-type=module -e '
    import { registerHooks, stripTypeScriptTypes } from "node:module";
    if (!process.features.typescript || !import.meta.main || typeof registerHooks !== "function" || typeof stripTypeScriptTypes !== "function") process.exit(1);
  ' </dev/null 2>/dev/null || die "PDD Kit needs Node.js with built-in TypeScript support and module hooks. Check $node and NODE_OPTIONS, or install a current Node.js LTS."
  absolute_command npm >/dev/null || die "npm is not on PATH. It comes with Node.js; put Node.js's bin folder on PATH, then run this again."
}

# $1 as one shell word that sh reads back unchanged, whatever quotes, dollars or spaces it holds.
sh_quote() {
  local escaped="'\\''"
  printf "'%s'" "${1//\'/$escaped}"
}

# The first program named $1 in an absolute PATH folder: never one that a relative PATH entry finds in the current folder.
absolute_command() {
  local folder IFS=:
  set -f
  for folder in $PATH; do
    case "$folder" in
      /*) if [ -x "$folder/$1" ] && [ ! -d "$folder/$1" ]; then
        set +f
        printf '%s\n' "$folder/$1"
        return 0
      fi ;;
    esac
  done
  set +f
  return 1
}

# The checkout this script belongs to, when it runs from one.
checkout_root() {
  local source="${BASH_SOURCE[0]:-}"
  [ -n "$source" ] && [ -f "$source" ] || return 1
  local root
  root="$(cd "$(dirname "$source")/.." && pwd)"
  grep -q "\"name\": \"$PACKAGE_NAME\"" "$root/package.json" 2>/dev/null || return 1
  printf '%s\n' "$root"
}

# Whether $MANAGED_APP is the copy of PDD Kit this installer made: a release it unpacked, or a clone an earlier one made.
own_app() {
  [ ! -L "$MANAGED_APP" ] && [ -d "$MANAGED_APP" ] && { [ -f "$MANAGED_APP/$RELEASE_MARK" ] || [ -f "$MANAGED_APP/$CLONE_MARK" ]; }
}

# The processor of the node that runs PDD Kit, as Node names it: x64, arm64 or another. The native module a release
# carries loads into that node, so it, not uname -m, picks the build: a terminal that Rosetta runs on an ARM64 Mac says
# x86_64, while its node can run on ARM64.
# Asks the node that the pdd-kit command runs, the first in an absolute PATH folder, never a shell function or alias of
# that name. Fails when it can't say, so a probe that fails is never read as an answer.
node_arch() {
  local node arch
  node="$(absolute_command node)" || return 1
  arch="$("$node" -p process.arch 2>/dev/null </dev/null)" || return 1
  printf '%s\n' "$arch"
}

# This machine's name in release file names, for a node on processor $1, or nothing when no release is built for it:
# FreeBSD, for one, or a node for a processor no release is built for. Linux with musl, such as Alpine, has a release of
# its own, named with -musl.
platform_name() {
  local os arch libc=""
  case "$(uname -s)" in
    Linux)
      # musl's ldd prints its version on stderr and exits 1, so its words are read, not its exit status.
      case "$(ldd --version 2>&1 || true)" in *musl*) libc=-musl ;; esac
      os=linux
      ;;
    Darwin) os=darwin ;;
    *) return 0 ;;
  esac
  case "$1" in
    x64) arch=x64 ;;
    arm64) arch=arm64 ;;
    *) return 0 ;;
  esac
  printf '%s-%s%s\n' "$os" "$arch" "$libc"
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

download() {
  detail "Downloading $1"
  curl -q -fsSL --proto '=https' --retry 3 -o "$2" "$1" </dev/null
}

release_metadata() {
  local url="https://api.github.com/repos/$REPO/releases$1" status
  if [ -n "$release_token" ]; then
    status="$(printf 'Authorization: Bearer %s\n' "$release_token" |
      curl -q -s --header @- -o "$2" -w '%{http_code}' "$url")" || status=""
    if [ "$status" = 200 ]; then
      printf '%s' "$status"
      return
    fi
  fi
  curl -q -sS --retry 3 -o "$2" -w '%{http_code}' "$url" </dev/null
}

latest_found=0
latest=""
latest_stable() {
  local releases="https://github.com/$REPO/releases" location status body
  if location="$(curl -q -fsSI --retry 3 -o /dev/null -w '%{redirect_url}' "$releases/latest" </dev/null 2>/dev/null)"; then
    case "$location" in
      "$releases/tag/"*)
        latest="${location#"$releases/tag/"}"
        latest_found=1
        return ;;
    esac
  fi
  body="$(mktemp)" || return 1
  status="$(release_metadata /latest "$body")" || status=""
  if [ "$status" = 200 ]; then
    latest="$(node -e '
      const tag = JSON.parse(require("node:fs").readFileSync(0, "utf8")).tag_name;
      if (typeof tag === "string" && !tag.includes("\n")) process.stdout.write(tag);' < "$body" 2>/dev/null)" || latest=""
  fi
  rm -f "$body"
  case "$status" in
    200) latest_found=1 ;;
    404) latest_found=0 ;;
    *) [ -z "$status" ] || warn "GitHub returned HTTP $status for the latest release."
       return 1 ;;
  esac
}

newest_release() {
  local body status newest
  body="$(mktemp)" || return 1
  status="$(release_metadata '?per_page=100' "$body")" || status=""
  if [ "$status" = 200 ]; then
    newest="$(node -e '
      const releases = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
      const release = releases.find(release => release && !release.draft && !release.tag_name?.startsWith("tools-"));
      if (release) console.log(release.tag_name + " " + (release.prerelease === true ? "prerelease" : "stable"));
    ' < "$body" 2>/dev/null)" || status=""
  fi
  rm -f "$body"
  [ "$status" = 200 ] || return 1
  printf '%s' "$newest"
}

# Sets tag to the release to install: the one --version names; else the latest stable release, unless --prerelease asks
# for the newest; else the newest release, a prerelease. Says so when it is a prerelease no --version named.
release_tag() {
  local lookup="Could not look up the releases of $REPO. Check your connection or choose a tag from https://github.com/$REPO/releases and run the installer with --version TAG."
  local notag="The release of $REPO to install has no release tag, such as 0.0.1, so nothing was installed."
  if [ -n "$version" ]; then
    tag="$version"
    return
  fi
  if [ "$prerelease" = 0 ]; then
    latest_stable || die "$lookup"
    if [ "$latest_found" = 1 ]; then
      tag="$latest"
      is_release_tag "$tag" || die "$notag"
      return
    fi
  fi
  local newest
  newest="$(newest_release)" || die "$lookup"
  [ -n "$newest" ] || die "$REPO has no release to install yet."
  tag="${newest% *}"
  is_release_tag "$tag" || die "$notag"
  if [ "${newest##* }" = prerelease ]; then
    if [ "$prerelease" = 1 ]; then
      say "$tag, the newest release of $REPO, is a prerelease."
    else
      say "$REPO has no stable release yet, so this installs its newest prerelease, $tag."
    fi
  fi
}

# The SHA-256 that the SHA256SUMS in folder $2 lists for file $1, or nothing when it lists none.
listed_sum() {
  awk -v name="$1" '{ sub(/^\*/, "", $2) } $2 == name { print $1 }' "$2/SHA256SUMS"
}

# Stops unless file $2 in folder $3 has the SHA-256 that release $1's SHA256SUMS, in $3, lists for it.
check_sum() {
  local tag="$1" file="$2" into="$3" expected actual
  expected="$(listed_sum "$file" "$into")"
  actual="$(sha256_of "$into/$file")"
  [ -n "$expected" ] || die "Release $tag's SHA256SUMS lists no $file."
  [ "$expected" = "$actual" ] || die "$file does not match its SHA-256 in release $tag's SHA256SUMS. Nothing was installed."
}

download_release() {
  local tag="$1" file="$2" into="$3" platform="$4" name gh
  local base="https://github.com/$REPO/releases/download/$tag"
  for name in SHA256SUMS "$file"; do
    download "$base/$name" "$into/$name" ||
      die "Could not download $name from release $tag of $REPO. Check your connection and the release tag."
    if [ "$name" = SHA256SUMS ] && [ -z "$(listed_sum "$file" "$into")" ]; then
      die "Release $tag has no build for this machine ($platform), so nothing was installed. To build PDD Kit from source here, see $CONTRIBUTING_URL."
    fi
  done
  check_sum "$tag" "$file" "$into"
  local why help bundle="pdd-kit-${tag#v}-provenance.sigstore.json"
  local identity="https://github.com/$REPO/.github/workflows/release.yml@refs/tags/$tag"
  local -a verify=(attestation verify "$into/$file" -R "$REPO" --cert-identity "$identity")
  gh="$(absolute_command gh)" || gh=""
  [ -z "$gh" ] || help="$("$gh" attestation verify --help 2>/dev/null </dev/null)" || help=""
  if [ -z "$gh" ]; then
    why="gh, the GitHub CLI, isn't on PATH"
  elif case "$help" in *--cert-identity*) false ;; *) true ;; esac; then
    why="this gh can't check it (gh attestation verify --cert-identity needs gh 2.52 or later)"
  elif [ -n "$(listed_sum "$bundle" "$into")" ]; then
    download "$base/$bundle" "$into/$bundle" ||
      die "Could not download $bundle, the attestation bundle that release $tag's SHA256SUMS lists. Nothing was installed."
    check_sum "$tag" "$bundle" "$into"
    run "$gh" "${verify[@]}" --bundle "$into/$bundle" ||
      die "$file has no build provenance from $REPO that gh can verify with release $tag's attestation bundle. Nothing was installed."
    return
  elif "$gh" auth token --hostname github.com >/dev/null 2>&1 </dev/null; then
    run "$gh" "${verify[@]}" ||
      die "$file has no build provenance from $REPO that gh can verify. Nothing was installed."
    return
  else
    why="gh isn't signed in, and release $tag has no attestation bundle"
  fi
  warn "$file's build provenance wasn't checked, because $why; it was checked only against its SHA-256 in release $tag's SHA256SUMS. To check build provenance, see https://github.com/$REPO/blob/main/docs/reference/verifying-your-install.md#check-a-release-download"
}

# Stops unless ~/.pdd-kit, which holds the installer's copy, is a folder or not there yet: never a link to a folder
# somewhere else, where the installer would replace and remove files it can't call its own.
check_data_dir() {
  local data_dir
  data_dir="$(dirname "$MANAGED_APP")"
  if [ -L "$data_dir" ] || { [ -e "$data_dir" ] && [ ! -d "$data_dir" ]; }; then
    die "$data_dir is a link, or not a folder, so the installer won't put PDD Kit in it. Make it a folder, or move it away, then run this again."
  fi
}

# Records everything in the folder $1, which this installer has just filled, as what it put there.
record_copy() {
  { node "$1/packages/setup/src/installed-copy.ts" record "$1" </dev/null && [ -f "$1/$RELEASE_MARK" ]; } ||
    die "Could not record the files of the new PDD Kit in $1."
}

# Moves the folder $1 into place as the installer's copy of PDD Kit, replacing the one it made before.
replace_app() {
  check_data_dir
  # The installed copy steps aside into a folder this run creates. Only the files its record lists leave it, so a file
  # someone put there stays, in that folder, and the installer names it.
  local aside=""
  if [ -e "$MANAGED_APP" ] || [ -L "$MANAGED_APP" ]; then
    own_app || die "$MANAGED_APP exists and this installer did not create it. Move it away, then run this again."
    aside="$(mktemp -d "$MANAGED_APP.old-XXXXXX")"
    mv "$MANAGED_APP" "$aside/app"
  fi
  if ! mv "$1" "$MANAGED_APP"; then
    [ -z "$aside" ] || mv "$aside/app" "$MANAGED_APP"
    die "Could not move the new PDD Kit into $MANAGED_APP."
  fi
  [ -z "$aside" ] || node "$MANAGED_APP/packages/setup/src/installed-copy.ts" remove "$aside/app" </dev/null || warn "Could not remove the previous PDD Kit in $aside."
  [ -z "$aside" ] || rmdir "$aside" 2>/dev/null || true
}

# The folder a release is unpacked in, removed when the installer stops.
STAGING=""

# Installs release $1: unpacks it next to the installed copy, installs its dependencies there, checks that its native
# module loads, and only then replaces the installed copy, so a failure leaves the working install as it was.
install_release() {
  local tag="$1" platform="$2"
  local file="pdd-kit-${tag#v}-$platform.tar.gz"
  check_data_dir
  detail "Installing PDD Kit $tag ($platform) in $MANAGED_APP"
  if [ "$dry_run" = 1 ]; then
    say "  would download $file and SHA256SUMS from release $tag of $REPO, check the file's SHA-256, and unpack it"
    return
  fi
  mkdir -p "$(dirname "$MANAGED_APP")"
  STAGING="$(mktemp -d "$MANAGED_APP.new-XXXXXX")"
  trap 'rm -rf "$STAGING"' EXIT
  download_release "$tag" "$file" "$STAGING" "$platform"
  tar -xzf "$STAGING/$file" -C "$STAGING" || die "Could not unpack $file."
  local unpacked="$STAGING/pdd-kit"
  [ -f "$unpacked/package.json" ] || die "$file holds no pdd-kit folder."
  run npm --prefix "$unpacked" ci --omit=dev --ignore-scripts --no-audit --no-fund --no-update-notifier --loglevel=error ||
    die "Installing PDD Kit's dependencies failed; the output above says why. Nothing was replaced."
  # The workspace goes by its name: npm reads a workspace path against the folder it runs in, which can be anywhere.
  # The release carries its native module, built for this platform; ensure only checks that it loads, and says why not.
  run npm --prefix "$unpacked" run --loglevel=error ensure --workspace @githubnext/pdd-kit-natives ||
    die "PDD Kit $tag wasn't installed: its native module for $platform doesn't load on this machine, as the message above says. Nothing was replaced."
  run node "$unpacked/bin/pdd-kit.mjs" --version ||
    die "PDD Kit $tag could not start with this Node.js. Nothing was replaced."
  record_copy "$unpacked"
  replace_app "$unpacked"
  rm -rf "$STAGING"
  trap - EXIT
}

# Installs a checkout's dependencies, and builds its native module when nothing loadable is there.
build_checkout() {
  local checkout="$1"
  local marker="$checkout/node_modules/.package-lock.json"
  if [ ! -f "$marker" ] || [ "$checkout/package-lock.json" -nt "$marker" ]; then
    detail "Installing dependencies in $checkout"
    run npm --prefix "$checkout" ci --no-audit --no-fund --no-update-notifier --loglevel=error ||
      die "Installing PDD Kit's dependencies failed; the output above says why."
  fi
  detail "Checking the native module that ast_grep uses"
  run npm --prefix "$checkout" run --loglevel=error ensure --workspace @githubnext/pdd-kit-natives ||
    warn "ast_grep is unavailable: the native module in $checkout didn't build. Building it needs Rust and a C compiler; $checkout/CONTRIBUTING.md says how to install them. Then run this again."
}

# Whether $COMMAND_PATH is the regular file this installer writes; it never writes a symbolic link there.
own_command() {
  [ -f "$COMMAND_PATH" ] && [ ! -L "$COMMAND_PATH" ] && grep -qF "$COMMAND_MARK" "$COMMAND_PATH"
}

check_command() {
  if { [ -e "$COMMAND_PATH" ] || [ -L "$COMMAND_PATH" ]; } && ! own_command; then
    die "$COMMAND_PATH exists and this installer did not write it. Move it away, then run this again."
  fi
}

install_command() {
  local app="$1"
  check_command
  detail "Installing the pdd-kit command in $COMMAND_PATH"
  [ "$dry_run" = 1 ] && return
  mkdir -p "$BIN_DIR"
  local staged
  staged="$(mktemp "$BIN_DIR/.pdd-kit.XXXXXX")"
  # The command takes node only from an absolute PATH folder: a relative one resolves inside whatever project the command
  # starts in, and a project could put its own node there.
  cat >"$staged" <<EOF
#!/bin/sh
$COMMAND_MARK
set -f
node=
IFS=:
for folder in \$PATH; do
  case "\$folder" in
    /*) if [ -x "\$folder/node" ] && [ ! -d "\$folder/node" ]; then node="\$folder/node"; break; fi ;;
  esac
done
unset IFS
set +f
if [ -z "\$node" ]; then
  echo "pdd-kit: no node in an absolute PATH folder. Install Node.js, then try again." >&2
  exit 1
fi
exec "\$node" $(sh_quote "$app/bin/pdd-kit.mjs") "\$@"
EOF
  chmod 755 "$staged"
  mv -f "$staged" "$COMMAND_PATH"
}

path_has_bin_dir() {
  case ":$PATH:" in
    *":$BIN_DIR:"*) return 0 ;;
    *) return 1 ;;
  esac
}

# How to put $BIN_DIR on PATH in the person's login shell, which agents and new terminals start from.
path_advice() {
  say "$BIN_DIR is not on PATH, and agents need pdd-kit there. To add it, run:"
  case "$(basename "${SHELL:-sh}")" in
    zsh) say "  echo 'export PATH=\"\$HOME/.local/bin:\$PATH\"' >> ~/.zshrc" ;;
    bash) say "  echo 'export PATH=\"\$HOME/.local/bin:\$PATH\"' >> ~/.bashrc" ;;
    fish) say "  fish_add_path ~/.local/bin" ;;
    *) say "  echo 'export PATH=\"\$HOME/.local/bin:\$PATH\"' >> ~/.profile" ;;
  esac
  say "Then open a new terminal."
}

main() {
  check_node
  check_command
  local app checkout platform processor tag
  if checkout="$(checkout_root)"; then
    app="$checkout"
    detail "Installing PDD Kit from the checkout $checkout"
    build_checkout "$checkout"
  else
    app="$MANAGED_APP"
    processor="$(node_arch)" ||
      die "Could not ask node which processor it runs on (node -p process.arch failed), so nothing was installed."
    platform="$(platform_name "$processor")"
    [ -n "$platform" ] ||
      die "No release of PDD Kit is built for this machine ($(uname -s), with a node for $processor), so nothing was installed. Releases are built for $PLATFORMS. To build PDD Kit from source here, see $CONTRIBUTING_URL."
    release_tag
    unset release_token
    install_release "$tag" "$platform"
  fi
  install_command "$app"

  if [ "$dry_run" = 0 ]; then path_has_bin_dir || path_advice; fi

  local setup_status=0
  if [ "$minimal" = 0 ]; then
    local -a setup=(setup)
    [ -z "$agents" ] || setup+=(--agents "$agents")
    [ "$dry_run" = 0 ] || setup+=(--dry-run)
    if [ "$dry_run" = 1 ] && [ ! -x "$COMMAND_PATH" ]; then
      say "  would run: pdd-kit ${setup[*]}"
    else
      PDD_KIT_INSTALL="$install_mode" "$COMMAND_PATH" "${setup[@]}" </dev/null || setup_status=$?
    fi
  fi

  if [ "$dry_run" = 1 ]; then
    say "Dry run: nothing changed."
  elif [ "$minimal" = 1 ]; then
    say "PDD Kit installed. To set up your coding agents, run: pdd-kit setup"
  fi
  return "$setup_status"
}

main
