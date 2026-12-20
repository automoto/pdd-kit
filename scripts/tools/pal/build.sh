#!/usr/bin/env bash
# Builds PAL's archive for PLATFORM into OUT (see scripts/tools/README.md) the way PAL's own package workflow builds its
# packages (FStarLang/pal's .github/workflows/package.yml at palPin): `make package PACKAGE_OPTS="--fstar <F*>"`, that is
# opt/package.sh, a relocatable package with the LLVM and Clang libraries PAL loads and Clang's builtin headers bundled
# beside it, PAL's Pulse library checked, and F* with its z3 inside. The archive holds the package's own tree, so this row
# can turn into a download of PAL's published package with no other change.
#
# LLVM, of the major version the code pins (palLlvmMajor), comes on Linux from the pulse-c backend's own install
# (llvmInstall): the distribution's packages when it has them, else apt.llvm.org's archive, whose signing key must have
# the pinned SHA-256 (palLlvmAptKey) and is trusted for that archive alone. darwin-arm64 takes Homebrew's llvm, and
# Windows MSYS2 UCRT64's clang, llvm and rust. None of those keeps an older build to pin, so the build checks the major
# version and records the exact versions it installed in pdd-kit-build.json (builtWith). Homebrew builds no LLVM for Intel
# macOS, so darwin-x64 installs conda-forge's packages of it with micromamba, from the files the code pins
# (palLlvmDarwinX64): each one, micromamba too, must have its pinned SHA-256, and micromamba installs them from those
# files with no network, so nothing resolves a version. Each conda (darwin-x64) or MSYS2 (Windows) package under the
# LGPL that the package bundles a file of has its exact source pinned (palLlvmDarwinX64.sources, palWindowsSources;
# MSYS2's for exactly the version installed): the "any" runner downloads it into the release, and the package's
# licenses/ names it. The package's licenses/fstar/ is the fstar archive's, for F* and GMP. Rust is the tool set's own
# (the verus family's rust archive) on Linux and macOS, and MSYS2's on Windows, where PAL builds with the GNU toolchain.
# F* is the pinned F* release (the fstar family's archive).
#
# On Linux the build runs after the fetch in a network namespace of its own, so it can't download anything; with no
# namespace available, it doesn't run. Elsewhere cargo runs offline.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${PLATFORM:?}" "${OUT:?}" "${ZIPS:?}"
# Under Git Bash the workflow's folders arrive as Windows paths (D:\a\_temp/out), which tar reads as a remote host.
if command -v cygpath >/dev/null; then OUT="$(cygpath -u "$OUT")"; ZIPS="$(cygpath -u "$ZIPS")"; fi
eval "$(node "$here/pins.mjs" "$(cd "$here/../../.." && pwd)" "$PLATFORM")"
base="pal-$PAL_COMMIT-$PLATFORM"
work="${WORK:-$(mktemp -d)}"
src="$work/pal"
tools="$work/tools"
fail() { echo "build.sh ($PLATFORM): $*" >&2; exit 1; }
need() { [ -e "$1" ] || fail "PAL's build needs $1, $2"; }
# Downloads $2 to $1 and keeps it only when its SHA-256 is $3.
fetch_pinned() { # <file> <url> <sha256> [<mirror>]: from <url>, or from <mirror> when <url> doesn't answer, with the pinned SHA-256
  curl -sSfL --retry 3 --proto '=https' --tlsv1.2 -o "$1.part" "$2" || { [ -n "${4:-}" ] && curl -sSfL --retry 3 --proto '=https' --tlsv1.2 -o "$1.part" "$4"; }
  local found
  found="$(shasum -a 256 "$1.part" | cut -d' ' -f1)"
  [ "$found" = "$3" ] || { rm -f "$1.part"; fail "$2 has SHA-256 $found, not the pinned $3"; }
  mv "$1.part" "$1"
}
fetch_micromamba() {
  local archive="$1/micromamba.tar.bz2" executable="$1/micromamba" found
  fetch_pinned "$archive" "$MICROMAMBA_URL" "$MICROMAMBA_SHA256"
  tar -xOjf "$archive" bin/micromamba > "$executable.part"
  found="$(shasum -a 256 "$executable.part" | cut -d' ' -f1)"
  [ "$found" = "$MICROMAMBA_EXECUTABLE_SHA256" ] || { rm -f "$executable.part"; fail "bin/micromamba has SHA-256 $found, not the pinned $MICROMAMBA_EXECUTABLE_SHA256"; }
  chmod +x "$executable.part"
  mv "$executable.part" "$executable"
}
# The runner marked "any" stages what isn't one platform's: the exact source of each LGPL library a PAL package bundles
# (palLlvmDarwinX64.sources, palWindowsSources), which the release carries unchanged beside the tool set.
if [ "$PLATFORM" = any ]; then
  while read -r file url sha256 mirror; do fetch_pinned "$OUT/$file" "$url" "$sha256" "$mirror"; done <<<"$PAL_SOURCES"
  exit 0
fi
# Windows: a command in MSYS2's UCRT64 shell, which reads Windows paths (C:/…) as Git Bash's own folders aren't its own.
msys() { MSYSTEM=UCRT64 CHERE_INVOKING=1 /c/msys64/usr/bin/bash -lc "$1"; }
mixed() { cygpath -m "$1"; }

fetch() {
  need "$ZIPS/fstar-$FSTAR_VERSION-$PLATFORM.zip" "the F* it bundles and checks its library with"
  bash "$here/../unzip.sh" "$ZIPS/fstar-$FSTAR_VERSION-$PLATFORM.zip" "$tools/fstar"
  case "$PLATFORM" in
    linux-*)
      need "$ZIPS/rust-$RUST_VERSION-$PLATFORM.zip" "the Rust toolchain it builds with"
      bash "$here/../unzip.sh" "$ZIPS/rust-$RUST_VERSION-$PLATFORM.zip" "$tools/rust"
      # The pulse-c backend's own install: the distribution's LLVM when it has this major version, else apt.llvm.org's
      # archive with its signing key checked against the pin and trusted for that archive alone (Signed-By).
      sh -c "$LLVM_INSTALL"
      sudo apt-get install -y "clang-tools-$LLVM_MAJOR" g++ patchelf
      llvm_config="llvm-config-$LLVM_MAJOR"
      llvm_packages="$(dpkg-query -W -f '${Package}=${Version}\n' "clang-$LLVM_MAJOR" "llvm-$LLVM_MAJOR-dev" "libclang-cpp$LLVM_MAJOR-dev" "libclang-$LLVM_MAJOR-dev")" ;;
    darwin-*)
      need "$ZIPS/rust-$RUST_VERSION-$PLATFORM.zip" "the Rust toolchain it builds with"
      bash "$here/../unzip.sh" "$ZIPS/rust-$RUST_VERSION-$PLATFORM.zip" "$tools/rust"
      # package.sh bundles the dylibs fstar.exe and z3 link from where their install names say, as with F*'s nightly and
      # Homebrew's libraries. The pinned F* release keeps them in its lib/, named from the program (@loader_path/../lib):
      # name them by their path here, so package.sh finds and bundles them.
      # The path is short, as the new name has to fit where the old one was in the program's header.
      dylibs="$(mktemp -d /tmp/pf.XXXX)"
      cp "$tools"/fstar/lib/*.dylib "$dylibs/"
      for program in "$tools"/fstar/bin/* "$tools"/fstar/lib/fstar/z3-*/bin/z3; do
        file "$program" | grep -q Mach-O || continue
        changed=no
        for ref in $(otool -L "$program" | tail -n +2 | awk '{ print $1 }' | grep '^@loader_path/\.\./lib/' || true); do
          [ -f "$dylibs/${ref#@loader_path/../lib/}" ] || fail "$program links $ref, which the F* archive doesn't hold"
          install_name_tool -change "$ref" "$dylibs/${ref#@loader_path/../lib/}" "$program"
          changed=yes
        done
        [ "$changed" = no ] || codesign -f -s - "$program"
      done
      if [ "$PLATFORM" = darwin-x64 ]; then
        mkdir -p "$work/conda/pkgs"
        fetch_micromamba "$work/conda"
        echo @EXPLICIT > "$work/conda/explicit.txt"
        while read -r url sha256; do
          fetch_pinned "$work/conda/pkgs/${url##*/}" "$url" "$sha256"
          echo "file://$work/conda/pkgs/${url##*/}#$sha256" >> "$work/conda/explicit.txt"
        done <<<"$LLVM_CONDA"
        "$work/conda/micromamba" create --no-rc -r "$work/conda/root" -y --offline -p "$tools/llvm" --file "$work/conda/explicit.txt"
        llvm_config="$tools/llvm/bin/llvm-config"
        llvm_packages="$(node -e 'const fs = require("node:fs"); const meta = `${process.argv[1]}/conda-meta`; for (const f of fs.readdirSync(meta).filter(f => f.endsWith(".json")).sort()) { const p = JSON.parse(fs.readFileSync(`${meta}/${f}`, "utf8")); process.stdout.write(`${p.name}=${p.version}=${p.build}\n`); }' "$tools/llvm")"
      else
        HOMEBREW_NO_AUTO_UPDATE=1 brew install llvm
        llvm_config="$(brew --prefix llvm)/bin/llvm-config"
        llvm_packages="$(brew info --json=v2 --installed llvm | node -e 'let s = ""; process.stdin.on("data", d => s += d).on("end", () => { for (const f of JSON.parse(s).formulae) for (const i of f.installed) process.stdout.write(`${f.name}=${i.version}\n`); })')"
      fi ;;
    win32-x64)
      # An update of MSYS2's core ends every MSYS2 process, its own shell too, so it runs alone, and once more after.
      msys "pacman -Syuu --noconfirm" || true
      msys "pacman -Syuu --noconfirm"
      msys "pacman -S --noconfirm --needed make git python zip unzip mingw-w64-ucrt-x86_64-rust mingw-w64-ucrt-x86_64-clang mingw-w64-ucrt-x86_64-llvm mingw-w64-ucrt-x86_64-clang-tools-extra"
      llvm_config=/ucrt64/bin/llvm-config
      llvm_packages="$(msys "pacman -Q mingw-w64-ucrt-x86_64-rust mingw-w64-ucrt-x86_64-clang mingw-w64-ucrt-x86_64-llvm mingw-w64-ucrt-x86_64-clang-tools-extra" | tr -d '\r' | tr ' ' '=')" ;;
    *) fail "no PAL build for $PLATFORM" ;;
  esac
  git init -q "$src"
  git -C "$src" config core.autocrlf false
  git -C "$src" config core.symlinks true
  git -C "$src" fetch -q --depth 1 "$PAL_SOURCE" "$PAL_COMMIT"
  git -C "$src" -c advice.detachedHead=false checkout -q FETCH_HEAD
  [ "$(git -C "$src" rev-parse HEAD)" = "$PAL_COMMIT" ] || fail "PAL checked out $(git -C "$src" rev-parse HEAD), not $PAL_COMMIT"
  [ -z "$(git -C "$src" submodule status)" ] || fail "PAL now has submodules; check them before building"
  printf '%s\n' "$llvm_config" > "$work/llvm-config"
  printf '%s\n' "$llvm_packages" > "$work/llvm-packages"
  if [ "$PLATFORM" = win32-x64 ]; then msys "cd '$(mixed "$src")' && cargo fetch --locked"
  else (cd "$src" && PATH="$tools/rust/bin:$PATH" RUSTUP_HOME="$tools/rust/rustup" cargo fetch --locked); fi
}

build() {
  local llvm_config version
  llvm_config="$(cat "$work/llvm-config")"
  case "$PLATFORM" in
    win32-x64) version="$(msys "$llvm_config --version" | tr -d '\r')" ;;
    *) version="$("$llvm_config" --version)" ;;
  esac
  [ "${version%%.*}" = "$LLVM_MAJOR" ] || fail "$llvm_config is LLVM $version, not the pinned major $LLVM_MAJOR"
  rm -rf "$src/dist"
  if [ "$PLATFORM" = win32-x64 ]; then
    msys "cd '$(mixed "$src")' && CARGO_NET_OFFLINE=true make package PACKAGE_OPTS=\"--fstar $(mixed "$tools/fstar")\""
  else
    (cd "$src" && PATH="$tools/rust/bin:$PATH" RUSTUP_HOME="$tools/rust/rustup" CARGO_NET_OFFLINE=true LLVM_CONFIG="$llvm_config" \
      make package PACKAGE_OPTS="--fstar $tools/fstar")
  fi
}

# The license of each library the package bundles, from the package that installed it on the build machine: Debian's
# copyright file on Linux, the formula's license files on darwin-arm64, the conda package's on darwin-x64 (Clang's
# builtin headers too), MSYS2's licenses folder on Windows. A bundled library whose license can't be found stops the build.
bundled_licenses() { # <stage>
  local stage="$1" lib name path pkg found missing=""
  case "$PLATFORM" in
    darwin-x64) node "$here/conda-licenses.mjs" "$tools/llvm" "$stage" "$LLVM_CONDA_SOURCES_JSON" || fail "a file the package bundles has no license, or no pinned source the license asks for" ;;
    linux-*)
      for lib in "$stage"/lib/*.so*; do
        [ -f "$lib" ] || continue
        name="$(basename "$lib")"
        path="$(ldd "$src/target/release/pal" | awk -v n="$name" '$1 == n { print $3; exit }')"
        pkg=""
        if [ -n "$path" ]; then
          real="$(readlink -f "$path")"
          # dpkg knows a file by the path its package installed it at: /lib or /usr/lib, which merged /usr makes one folder.
          for candidate in "$path" "$real" "${real/#\/usr\/lib\//\/lib\/}" "${real/#\/lib\//\/usr\/lib\/}"; do
            pkg="$(dpkg -S "$candidate" 2>/dev/null | head -1 | cut -d: -f1 || true)"
            [ -z "$pkg" ] || break
          done
        fi
        if [ -n "$pkg" ] && [ -f "/usr/share/doc/$pkg/copyright" ]; then cp "/usr/share/doc/$pkg/copyright" "$stage/licenses/$pkg-copyright"
        else missing="$missing $name"; fi
      done ;;
    darwin-*)
      for lib in "$stage"/lib/*.dylib; do
        [ -f "$lib" ] || continue
        name="$(basename "$lib")"
        found=""
        for path in "$(brew --prefix)"/opt/*/lib/"$name"; do
          [ -e "$path" ] || continue
          pkg="$(basename "$(dirname "$(dirname "$path")")")"
          for license in "$(brew --prefix "$pkg")"/LICENSE* "$(brew --prefix "$pkg")"/COPYING*; do
            [ -f "$license" ] && cp "$license" "$stage/licenses/$pkg-$(basename "$license")" && found=yes
          done
          break
        done
        [ -n "$found" ] || missing="$missing $name"
      done ;;
    win32-x64)
      # One MSYS2 shell for every DLL: the package that installed /ucrt64/bin/<name>, and the files it installed under
      # share/licenses/.
      missing="$(msys "cd '$(mixed "$stage")' && for lib in bin/*.dll; do
          [ -f \"\$lib\" ] || continue
          name=\"\${lib#bin/}\"
          pkg=\"\$(pacman -Qqo /ucrt64/bin/\$name 2>/dev/null | head -1)\"
          files=\"\$( [ -n \"\$pkg\" ] && pacman -Qlq \"\$pkg\" | grep '/share/licenses/.*[^/]\$' )\"
          if [ -z \"\$files\" ]; then printf ' %s' \"\$name\"; continue; fi
          mkdir -p \"licenses/\$pkg\"
          for f in \$files; do cp \"\$f\" \"licenses/\$pkg/\"; done
        done" | tr -d '\r')" ;;
  esac
  [ -z "$missing" ] || fail "no license found for the bundled$missing"
  # MSYS2 keeps no pinned install: each LGPL package a DLL comes from must be the version whose source the code pins and
  # the release carries (palWindowsSources), and licenses/<package>/SOURCE.txt names it.
  if [ "$PLATFORM" = win32-x64 ]; then
    msys "bash '$(mixed "$here/msys2-packages.sh")' '$(mixed "$stage")'" | tr -d '\r' | node "$here/msys2-sources.mjs" "$stage" "$PAL_WINDOWS_SOURCES_JSON" \
      || fail "a DLL the package bundles needs its source in the release, and the code pins none for the installed version"
  fi
}

stage() {
  local package stage=$OUT/$base rust
  package=""
  for candidate in "$src"/dist/pal-*.tar.gz "$src"/dist/pal-*.zip; do [ -f "$candidate" ] && { package="$candidate"; break; }; done
  [ -n "$package" ] || fail "make package wrote no package into dist/"
  rm -rf "$work/unpacked" "$stage" "$OUT/$base.inputs.json"
  mkdir -p "$work/unpacked" "$OUT"
  # Windows' package is a zip, and Git Bash may have no unzip: the core's own Node unzip reads it.
  case "$package" in
    *.zip) node "$here/../../../packages/core/scripts/image-unpack.mjs" unzip "$(cygpath -w "$package")" "$(cygpath -w "$work/unpacked")" ;;
    *) tar -xzf "$package" -C "$work/unpacked" ;;
  esac
  mv "$work/unpacked"/pal-*/ "$stage"
  mkdir -p "$stage/licenses"
  cp "$src/LICENSE" "$stage/licenses/pal-LICENSE"
  # The package bundles F* and the libraries beside it (GMP on Windows and macOS) from the fstar archive, whose licenses/
  # holds their licenses and names their source.
  cp -R "$tools/fstar/licenses" "$stage/licenses/fstar"
  printf '%s\n' "These are the licenses of F* and the libraries it loads, from pdd-kit's fstar archive, whose notes name each" \
    "file by its place in that archive. In this package, F* is in fstar/, and the libraries fstar.exe loads are beside it in fstar/bin/." \
    > "$stage/licenses/fstar/IN-THIS-PACKAGE.txt"
  bundled_licenses "$stage"
  if [ "$PLATFORM" = win32-x64 ]; then rust="$(msys "rustc --version" | tr -d '\r')"
  else rust="$("$tools/rust/bin/rustc" --version)"; fi
  if [ "$PLATFORM" = win32-x64 ]; then
    msys "cd '$(mixed "$src")' && cargo metadata --offline --locked --format-version 1" | node "$here/crate-licenses.mjs" "$stage/licenses"
  else
    (cd "$src" && PATH="$tools/rust/bin:$PATH" RUSTUP_HOME="$tools/rust/rustup" cargo metadata --offline --locked --format-version 1) | node "$here/crate-licenses.mjs" "$stage/licenses"
  fi
  node -e '
    const [stage, out, base, commit, source, platform, fstar, llvmMajor, scriptUrl, scriptSha, packages, rust, conda] = process.argv.slice(1);
    const fs = require("node:fs");
    const inputs = [{ name: "FStarLang/pal", url: source, commit }];
    if (scriptUrl) inputs.push({ name: "apt.llvm.org signing key", url: scriptUrl, sha256: scriptSha });
    for (const line of conda.split("\n").filter(Boolean)) {
      const [url, sha256] = line.split(" ");
      inputs.push({ name: url.slice(url.lastIndexOf("/") + 1), url, sha256 });
    }
    const record = { tool: "pal", version: commit, platform, inputs, uses: [{ tool: "fstar", version: fstar }],
      builtWith: { recipe: "FStarLang/pal opt/package.sh (make package)", llvm: { major: Number(llvmMajor), installed: packages.split("\n").filter(Boolean) }, rust } };
    fs.writeFileSync(`${stage}/pdd-kit-build.json`, `${JSON.stringify(record, null, 2)}\n`);
    fs.writeFileSync(`${out}/${base}.inputs.json`, `${JSON.stringify({ inputs: record.inputs, uses: record.uses }, null, 2)}\n`);
  ' "$stage" "$OUT" "$base" "$PAL_COMMIT" "$PAL_SOURCE" "$PLATFORM" "$FSTAR_VERSION" "$LLVM_MAJOR" \
    "$( [ "${PLATFORM%%-*}" = linux ] && printf '%s' "$LLVM_KEY_URL" )" "$LLVM_KEY_SHA256" "$(cat "$work/llvm-packages")" "$rust" \
    "$( [ "$PLATFORM" = darwin-x64 ] && printf '%s %s\n%s' "$MICROMAMBA_URL" "$MICROMAMBA_SHA256" "$LLVM_CONDA" )"
  echo "staged $stage"
}

case "${PHASE:-all}" in
  fetch) fetch ;;
  build) build; stage ;;
  all)
    case "$PLATFORM" in
      linux-*)
        fetch
        export WORK="$work"
        if unshare -rn true 2>/dev/null; then
          echo "build.sh: building with no network (unshare -rn)"
          exec unshare -rn env PHASE=build bash "$here/build.sh"
        elif sudo -n unshare -n true 2>/dev/null; then
          echo "build.sh: building with no network (sudo unshare -n, back to $(id -un), with no way to gain privileges again)"
          exec sudo -n -E unshare -n -- setpriv --reuid="$(id -u)" --regid="$(id -g)" --init-groups --no-new-privs -- env "PATH=$PATH" "HOME=$HOME" PHASE=build bash "$here/build.sh"
        fi
        fail "neither unshare -rn nor sudo unshare -n works here, so the build doesn't run" ;;
      *)
        echo "build.sh: $PLATFORM has no network namespace; cargo runs offline after the fetch"
        fetch; build; stage ;;
    esac ;;
esac
