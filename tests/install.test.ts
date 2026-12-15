import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { platformName } from "../packages/core/src/backends/verus/platform-rules.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";

// install.sh, in a temporary HOME, against fake releases, a fake gh, npm and git, and a fake PDD Kit whose command
// records how it was called.
const skip = process.platform === "win32" ? "install.sh runs on macOS and Linux" : false;

const repo = fileURLToPath(new URL("..", import.meta.url));
const installer = join(repo, "scripts", "install.sh");
const scratch = temporary("pdd-kit-install-");
after(() => rmSync(scratch, { recursive: true, force: true }));

/** A command that records how it was called in calls.log, then runs `body`. */
function fakeCommand(bin: string, name: string, body = "") {
  writeFileSync(join(bin, name), `#!/bin/sh\necho "${name} $*" >> "$CALLS"\n${body}\nexit 0\n`);
  chmodSync(join(bin, name), 0o755);
}

/** npm that installs nothing but the marker `npm ci` leaves, and fails `ensure` when told to. */
const fakeNpm = `
prefix=""
previous=""
for arg in "$@"; do
  [ "$previous" = "--prefix" ] && prefix="$arg"
  previous="$arg"
done
case " $* " in
  *" ci "*) echo 'added 12 packages in 1s'
    [ -z "$NPM_WARNING" ] || echo "npm warn $NPM_WARNING" >&2
    mkdir -p "$prefix/node_modules" && echo '{}' > "$prefix/node_modules/.package-lock.json"
    [ -z "$LINK_DATA_TO" ] || { mv "$HOME/.pdd-kit" "$LINK_DATA_TO" && ln -s "$LINK_DATA_TO" "$HOME/.pdd-kit"; } ;;
  *" ensure "*) [ -z "$NATIVE_FAILS" ] || { echo 'Load errors: ERR_DLOPEN_FAILED' >&2; exit 1; }
    if [ -n "$STALE_BUILD" ]; then echo "PDD Kit's native module loads, but it is older than its Rust sources. Rebuild it." >&2
    else echo "PDD Kit's native module loads." >&2; fi ;;
esac`;

/**
 * gh, signed in unless $GH_SIGNED_OUT: the latest stable release is $LATEST, answered with its status line as `gh api
 * --include` prints it, or none, a 404, when $LATEST is empty; $LATEST_NO_TAG answers 200 with no tag, and with
 * $LOOKUP_FAILS no lookup reaches GitHub. The list of releases, newest first, is $RELEASE_LIST, and release files
 * come from $RELEASES/<tag>. With $GH_OLD it has no gh attestation, as a gh before 2.49, and with $GH_NO_SIGNER its gh
 * attestation verify has no --cert-identity, as a gh before 2.52. With $GH_STATUS_FAILS it holds a sign-in that gh auth
 * status can't confirm, as when GitHub can't be reached, and with $GH_NO_AUTH_TOKEN it has no gh auth token, as a gh
 * before 2.17. It refuses to run for any host but github.com. gh attestation verify with --bundle checks the bundle
 * offline: it passes only for the release's own one, which says "attested".
 */
const fakeGh = `
[ "$GH_HOST" = github.com ] || { echo "gh ran for GH_HOST=$GH_HOST" >> "$CALLS"; exit 3; }
case "$1 $2" in
  "auth status") [ -z "$GH_SIGNED_OUT" ] && [ -z "$GH_STATUS_FAILS" ] || exit 1 ;;
  "auth token")
    [ -z "$GH_NO_AUTH_TOKEN" ] || { echo 'unknown command "token" for "gh auth"' >&2; exit 1; }
    [ -z "$GH_SIGNED_OUT" ] || exit 1; echo fake-token ;;
  "api --include")
    [ "$3 $4 $5" = "repos/githubnext/pdd-kit/releases/latest --jq .tag_name" ] || exit 2
    [ -z "$LOOKUP_FAILS" ] || { echo "error connecting to api.github.com" >&2; exit 1; }
    if [ -n "$LATEST_NO_TAG" ]; then printf 'HTTP/2.0 200 OK\\nContent-Type: application/json\\r\\n\\r\\n\\n'
    elif [ -n "$LATEST" ]; then printf 'HTTP/2.0 200 OK\\nContent-Type: application/json\\r\\n\\r\\n%s\\n' "$LATEST"
    else printf 'HTTP/2.0 404 Not Found\\nContent-Type: application/json\\r\\n\\r\\n{"message":"Not Found","status":"404"}'; echo "gh: Not Found (HTTP 404)" >&2; exit 1; fi ;;
  "api repos/githubnext/pdd-kit/releases?per_page=100") [ -z "$LOOKUP_FAILS" ] || exit 1; echo "$RELEASE_LIST" ;;
  "release download")
    tag="$3"; shift 3; into=""; files=""
    while [ $# -gt 0 ]; do case "$1" in -p) files="$files $2"; shift 2 ;; -D) into="$2"; shift 2 ;; *) shift ;; esac; done
    for file in $files; do cp "$RELEASES/$tag/$file" "$into/" || exit 1; done
    echo 'Downloaded release asset' ;;
  "attestation verify")
    if [ "$3" = --help ]; then
      [ -z "$GH_OLD" ] || exit 1
      echo "      --bundle string"; [ -n "$GH_NO_SIGNER" ] || echo "      --cert-identity string"
    else
      echo 'Loaded digest' >&2
      [ -z "$GH_WARNING" ] || echo "Warning: $GH_WARNING" >&2
      bundle=""; identity=""; previous=""
      for arg in "$@"; do [ "$previous" = --bundle ] && bundle="$arg"; [ "$previous" = --cert-identity ] && identity="$arg"; previous="$arg"; done
      # A bundle passes only when its release workflow ran at the tag --cert-identity names.
      if [ -n "$bundle" ]; then grep -q "\\"attested\\": \\"\${identity##*@refs/tags/}\\"" "$bundle" || exit 1; else [ -z "$ATTESTATION_FAILS" ] || { echo 'No matching certificate'; exit 1; }; fi
    fi ;;
esac`;

/**
 * curl, as the installer runs it without a signed-in gh: GitHub's API names the latest stable release, $LATEST, or answers
 * 404 when it is empty, lists the releases, $RELEASE_LIST, and release files come from $RELEASES/<tag>.
 */
const fakeCurl = `
out=""; url=""; said=""
while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift 2 ;; -w) said="$2"; shift 2 ;; --retry) shift 2 ;; -*) shift ;; *) url="$1"; shift ;; esac; done
case "$url" in
  https://api.github.com/repos/githubnext/pdd-kit/releases/latest)
    [ -z "$LOOKUP_FAILS" ] || { printf 000; exit 7; }
    if [ -n "$LATEST_NO_TAG" ]; then echo '{"name": "v0.9.0"}' > "$out"; code=200
    elif [ -n "$LATEST" ]; then printf '{"tag_name":"%s"}\\n' "$LATEST" > "$out"; code=200
    else echo '{"message":"Not Found"}' > "$out"; code=404; fi
    [ "$said" != "%{http_code}" ] || printf %s "$code" ;;
  "https://api.github.com/repos/githubnext/pdd-kit/releases?per_page=100") printf '%s\\n' "$RELEASE_LIST" ;;
  https://github.com/githubnext/pdd-kit/releases/download/*) cp "$RELEASES/\${url#https://github.com/githubnext/pdd-kit/releases/download/}" "$out" || exit 22 ;;
  *) exit 22 ;;
esac`;

/** A PDD Kit whose command records its version and arguments. */
function fakePddKit(dir: string, version: string) {
  mkdirSync(join(dir, "bin"), { recursive: true });
  mkdirSync(join(dir, "packages", "natives"), { recursive: true });
  mkdirSync(join(dir, "scripts"), { recursive: true });
  writeFileSync(join(dir, "package.json"), `{\n  "name": "@githubnext/pdd-kit",\n  "version": "${version}",\n  "type": "module"\n}\n`);
  writeFileSync(join(dir, "package-lock.json"), "{}\n");
  writeFileSync(join(dir, "packages", "natives", "package.json"), "{}\n");
  writeFileSync(
    join(dir, "bin", "pdd-kit.mjs"),
    `import { appendFileSync } from "node:fs";
appendFileSync(process.env.CALLS, ["pdd-kit ${version}", ...process.argv.slice(2)].join(" ") + "\\n");
console.log("pdd-kit ${version}", ...process.argv.slice(2));
if (process.argv[2] === "setup") {
  if (process.env.SETUP_FAILS) { console.error("Could not set up Claude Code."); process.exit(2); }
  console.log("setup mode:", process.env.PDD_KIT_INSTALL);
}
`,
  );
  cpSync(installer, join(dir, "scripts", "install.sh"));
  for (const file of ["installed-copy.ts", "copy-plan.ts"]) cpSync(join(repo, "packages", "setup", "src", file), join(dir, "packages", "setup", "src", file));
}

const sha256 = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

let worlds = 0;
/**
 * A temporary HOME, a checkout, two releases for linux-x64, linux-x64-musl and linux-arm64-musl, and the
 * fakes on a PATH with no real agent. With `gh: false` no gh is on the PATH at all: the system's folders are links to
 * each of their programs but gh.
 */
function world({ gh = true, latest = "v0.3.0", previous = "v0.2.0" } = {}) {
  const root = join(scratch, `world-${worlds++}`);
  // A home whose path has a space and letters outside ASCII.
  const home = join(root, "home Ñ é");
  const bin = join(root, "fakebin");
  const checkout = join(root, "pdd-kit");
  const releases = join(root, "releases");
  for (const folder of [home, bin, releases]) mkdirSync(folder, { recursive: true });
  fakePddKit(checkout, "0.1.0");
  for (const name of [previous, latest]) {
    const version = name.replace(/^v/, "");
    const unpacked = join(root, `unpacked-${version}`, "pdd-kit");
    fakePddKit(unpacked, version);
    const tag = join(releases, name);
    mkdirSync(tag);
    const files = ["linux-x64", "linux-x64-musl", "linux-arm64-musl"].map(platform => `pdd-kit-${version}-${platform}.tar.gz`);
    for (const file of files) spawnSync("tar", ["-czf", join(tag, file), "-C", dirname(unpacked), "pdd-kit"]);
    // The release's attestation bundle, which the fake gh attestation verify --bundle accepts.
    files.push(`pdd-kit-${version}-provenance.sigstore.json`);
    writeFileSync(join(tag, files.at(-1)!), `{"attested": "${name}"}\n`);
    writeFileSync(join(tag, "SHA256SUMS"), files.map(file => `${sha256(join(tag, file))}  ${file}\n`).join(""));
  }
  fakeCommand(bin, "npm", fakeNpm);
  if (gh) fakeCommand(bin, "gh", fakeGh);
  fakeCommand(bin, "curl", fakeCurl);
  let system = "/usr/bin:/bin";
  if (!gh) {
    system = join(root, "system");
    mkdirSync(system);
    const linked = new Set(["gh"]);
    for (const folder of ["/usr/bin", "/bin"]) {
      for (const name of readdirSync(folder)) {
        if (!linked.has(name)) symlinkSync(join(folder, name), join(system, name));
        linked.add(name);
      }
    }
  }
  fakeCommand(bin, "git", `case "$*" in *"remote get-url origin") echo https://github.com/githubnext/pdd-kit.git ;; esac`);
  fakeCommand(bin, "uname", `case "$1" in -s) echo "\${FAKE_OS:-Linux}" ;; -m) echo "\${FAKE_ARCH:-x86_64}" ;; esac`);
  // A node that says it runs on another processor, as an ARM64 node in a Rosetta terminal does: the installer picks the
  // build by it, not by uname -m.
  const archPreload = join(root, "node-arch.cjs");
  writeFileSync(archPreload, 'if (process.env.FAKE_NODE_ARCH === "fail") {\n  // A probe that prints an answer and then fails.\n  if (process.execArgv.includes("process.arch")) { process.stdout.write("arm64\\n"); process.exit(3); }\n} else if (process.env.FAKE_NODE_ARCH) Object.defineProperty(process, "arch", { value: process.env.FAKE_NODE_ARCH });\n');
  // musl's ldd prints its version on stderr and exits 1, as Alpine's does.
  fakeCommand(bin, "ldd", `[ -z "$FAKE_MUSL" ] && echo "ldd (GNU libc) 2.39" || { echo "musl libc (x86_64)" >&2; exit 1; }`);
  const calls = join(root, "calls.log");
  const env = (extra: Record<string, string> = {}) => ({
    HOME: home,
    PATH: `${bin}:${dirname(process.execPath)}:${system}`,
    CALLS: calls,
    RELEASES: releases,
    LATEST: latest,
    RELEASE_LIST: releaseList([latest, false], [previous, previous.includes("-")]),
    // Every node the installer starts runs on x64 unless a test says otherwise, whatever the runner's processor.
    NODE_OPTIONS: `--require ${JSON.stringify(archPreload)}`,
    FAKE_NODE_ARCH: "x64",
    ...extra,
  });
  const result = (spawned: ReturnType<typeof spawnSync>) => ({ status: spawned.status, out: `${spawned.stdout}${spawned.stderr}` });
  return {
    root,
    home,
    bin,
    checkout,
    releases,
    app: join(home, ".pdd-kit", "app"),
    command: join(home, ".local", "bin", "pdd-kit"),
    path: env().PATH,
    calls: () => (existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n") : []),
    /** install.sh piped to bash, as the one-line install runs it. */
    pipe: (args: string[] = [], extra: Record<string, string> = {}, cwd = root) =>
      result(spawnSync("bash", ["--norc", "--noprofile", "-s", "--", ...args], { cwd, env: env(extra), input: readFileSync(installer, "utf8"), encoding: "utf8" })),
    /** install.sh piped to bash, its output and errors in one stream, in the order a person sees them. */
    inOrder: (args: string[] = [], extra: Record<string, string> = {}) =>
      result(spawnSync("bash", ["--norc", "--noprofile", "-c", 'exec 2>&1; exec bash --norc --noprofile -s -- "$@"', "bash", ...args], { cwd: root, env: env(extra), input: readFileSync(installer, "utf8"), encoding: "utf8" })),
    /** install.sh run from the checkout. */
    /** The environment that makes every node the installer starts say it runs on processor `arch`. */
    nodeArch: (arch: string) => ({ FAKE_NODE_ARCH: arch }),
    run: (args: string[] = [], extra: Record<string, string> = {}) =>
      result(spawnSync("bash", ["--norc", "--noprofile", join(checkout, "scripts", "install.sh"), ...args], { env: env(extra), encoding: "utf8" })),
  };
}

type World = ReturnType<typeof world>;

/** The releases API's list of releases, newest first: each tag, and whether it is a prerelease. */
function releaseList(...releases: [string, boolean][]) {
  return JSON.stringify(releases.map(([tag, prerelease]) => ({ tag_name: tag, draft: false, prerelease })));
}

function pddKit(w: World, ...args: string[]) {
  return spawnSync(w.command, args, { env: { PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, CALLS: join(w.root, "calls.log") }, encoding: "utf8" }).stdout.trim();
}

test("installs the latest release for this machine, puts the command in ~/.local/bin, and runs pdd-kit setup", { skip }, () => {
  const w = world();
  const { status, out } = w.inOrder([], { PATH: `${dirname(w.command)}:${w.path}` });
  assert.equal(status, 0, out);
  const record = JSON.parse(readFileSync(join(w.app, ".pdd-kit-installer"), "utf8")) as { files: Record<string, string> };
  assert.equal(record.files["bin/pdd-kit.mjs"], `sha256:${sha256(join(w.app, "bin", "pdd-kit.mjs"))}`);
  assert.equal(record.files["node_modules/.package-lock.json"], `sha256:${sha256(join(w.app, "node_modules", ".package-lock.json"))}`);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.3.0 --version");
  const calls = w.calls();
  const into = calls.find(call => call.startsWith("gh release download"))!.split(" -D ")[1]!.replace(/ --clobber$/, "");
  assert.ok(calls.includes(`gh release download v0.3.0 -R githubnext/pdd-kit -p SHA256SUMS -D ${into} --clobber`), calls.join("\n"));
  assert.ok(calls.includes(`gh release download v0.3.0 -R githubnext/pdd-kit -p pdd-kit-0.3.0-linux-x64.tar.gz -D ${into} --clobber`), calls.join("\n"));
  assert.ok(calls.some(call => call.startsWith("gh attestation verify ") && call.endsWith("pdd-kit-0.3.0-linux-x64.tar.gz -R githubnext/pdd-kit --cert-identity https://github.com/githubnext/pdd-kit/.github/workflows/release.yml@refs/tags/v0.3.0")), calls.join("\n"));
  assert.ok(calls.some(call => / ci --omit=dev --ignore-scripts /.test(call)), calls.join("\n"));
  assert.ok(calls.includes("pdd-kit 0.3.0 setup"), calls.join("\n"));
  assert.ok(calls.some(call => call.includes(" ensure --workspace @githubnext/pdd-kit-natives")), calls.join("\n"));
  assert.equal(out, "pdd-kit 0.3.0 setup\nsetup mode: 1\n");
});

test("--verbose shows the install and checks, with PATH advice before setup's final output", { skip }, () => {
  const w = world();
  const { status, out } = w.inOrder(["--verbose", "--agents", "claude"]);
  assert.equal(status, 0, out);
  assert.ok(out.includes(`Installing the pdd-kit command in ${w.command}`), out);
  assert.match(out, /Downloaded release asset/);
  assert.match(out, /Loaded digest/);
  assert.match(out, /added 12 packages/);
  assert.match(out, /PDD Kit's native module loads\./);
  assert.doesNotMatch(out, /fake-token|uninstall/);
  assert.match(out, /Then open a new terminal\.\npdd-kit 0\.3\.0 setup --agents claude\nsetup mode: verbose\n$/);
});

test("records the new copy also when its path goes through a link, as macOS's temporary folder does", { skip }, () => {
  const w = world();
  const linked = `${w.root}-linked`;
  symlinkSync(w.root, linked);
  const { status, out } = w.pipe(["--minimal"], { HOME: join(linked, "home Ñ é") });
  assert.equal(status, 0, out);
  assert.ok(existsSync(join(w.app, ".pdd-kit-installer")), out);
});

test("--version keeps a legacy tag; the next install gets GitHub's latest stable release, even at a lower version", { skip }, () => {
  const w = world({ previous: "v0.1.0-alpha.3", latest: "0.0.1" });
  const legacy = w.pipe(["--version", "v0.1.0-alpha.3"], { LOOKUP_FAILS: "1" });
  assert.equal(legacy.status, 0, legacy.out);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.1.0-alpha.3 --version");
  const stable = w.pipe([], { RELEASE_LIST: releaseList(["v0.1.0-alpha.3", true]) });
  assert.equal(stable.status, 0, stable.out);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.0.1 --version");
  const verified = w.calls().filter(call => call.startsWith("gh attestation verify ") && !call.includes("--help"));
  assert.deepEqual(verified.map(call => call.split(" --cert-identity ")[1]), [
    "https://github.com/githubnext/pdd-kit/.github/workflows/release.yml@refs/tags/v0.1.0-alpha.3",
    "https://github.com/githubnext/pdd-kit/.github/workflows/release.yml@refs/tags/0.0.1",
  ]);
  assert.deepEqual(readdir(dirname(w.app)), ["app"]);
});

test("without a sign-in, the latest stable tag in GitHub's JSON determines the download URL", { skip }, () => {
  const w = world({ latest: "0.0.1" });
  const { status, out } = w.pipe([], { GH_SIGNED_OUT: "1" });
  assert.equal(status, 0, out);
  assert.ok(w.calls().some(call => call.endsWith("https://github.com/githubnext/pdd-kit/releases/download/0.0.1/pdd-kit-0.0.1-linux-x64.tar.gz")), w.calls().join("\n"));
});

test("--version downloads and verifies a bare tag without a sign-in or release lookup", { skip }, () => {
  const w = world({ previous: "0.0.1" });
  const { status, out } = w.pipe(["--version=0.0.1"], { GH_SIGNED_OUT: "1", LOOKUP_FAILS: "1" });
  assert.equal(status, 0, out);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.0.1 --version");
  assert.ok(w.calls().some(call => call.endsWith("https://github.com/githubnext/pdd-kit/releases/download/0.0.1/pdd-kit-0.0.1-provenance.sigstore.json")), w.calls().join("\n"));
  assert.ok(w.calls().some(call => call.includes("--cert-identity https://github.com/githubnext/pdd-kit/.github/workflows/release.yml@refs/tags/0.0.1 --bundle ")), w.calls().join("\n"));
});

test("an update removes only the files the installer put in the copy it replaces, and names the ones it keeps", { skip }, () => {
  const w = world();
  assert.equal(w.pipe(["--version", "v0.2.0"]).status, 0);
  writeFileSync(join(w.app, "notes.md"), "mine\n");
  writeFileSync(join(w.app, "package-lock.json"), "{ \"changed\": true }\n");
  const { status, out } = w.pipe();
  assert.equal(status, 0, out);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.3.0 --version");
  const aside = readdir(dirname(w.app)).filter(name => name !== "app");
  assert.equal(aside.length, 1, aside.join(" "));
  const old = join(dirname(w.app), aside[0]!, "app");
  assert.deepEqual(readdir(old), ["notes.md", "package-lock.json"]);
  assert.equal(readFileSync(join(old, "notes.md"), "utf8"), "mine\n");
  assert.ok(out.includes(`Kept ${old}, with files the installer didn't put there. Remove what you don't need with rm -rf <path>:\n  ${join(old, "notes.md")}\n  ${join(old, "package-lock.json")}\n`), out);
  assert.ok(!existsSync(join(w.app, "notes.md")));
});

test("takes only a release tag from --version and from the release lookup", { skip }, () => {
  const w = world();
  for (const version of ["0.0.0", "v0.0.0", "v0.2", "00.0.1", "vv0.0.1", "0.0.1-rc..1", "0.0.1+build", "0.2.0/../x", "v0.2.0;x", "latest"]) {
    const { status, out } = w.pipe(["--version", version]);
    assert.equal(status, 2, version);
    assert.match(out, /--version takes a release tag, such as 0\.0\.1/);
  }
  assert.equal(w.pipe(["--version="]).status, 2);
  assert.deepEqual(w.calls(), []);
  for (const [lookup, extra] of [
    ["gh", { LATEST: "v0.3.0/../../x" }],
    ["gh, checkout version", { LATEST: "0.0.0" }],
    ["curl, malformed bare tag", { LATEST: "0.0.1-rc..1", GH_SIGNED_OUT: "1" }],
    ["gh, 200 with no tag", { LATEST: "", LATEST_NO_TAG: "1", RELEASE_LIST: releaseList(["v0.4.0", true]) }],
    ["curl, 200 with no tag", { LATEST: "", LATEST_NO_TAG: "1", RELEASE_LIST: releaseList(["v0.4.0", true]), GH_SIGNED_OUT: "1" }],
  ] as [string, Record<string, string>][]) {
    const odd = w.pipe(["--dry-run"], extra);
    assert.equal(odd.status, 1, `${lookup}: ${odd.out}`);
    assert.match(odd.out, /The release of githubnext\/pdd-kit to install has no release tag, such as 0\.0\.1, so nothing was installed\./, lookup);
    assert.ok(!odd.out.includes("../") && !odd.out.includes("prerelease"), `${lookup}: ${odd.out}`);
  }
  const preview = w.pipe(["--version", "0.3.0-rc.1", "--dry-run"]);
  assert.equal(preview.status, 0, preview.out);
  assert.match(preview.out, /from release 0\.3\.0-rc\.1 of githubnext\/pdd-kit/);
});

test("--minimal installs PDD Kit and the command, and sets up no agent", { skip }, () => {
  const w = world();
  const { status, out } = w.inOrder(["--minimal"], { PATH: `${dirname(w.command)}:${w.path}` });
  assert.equal(status, 0, out);
  assert.ok(!w.calls().some(call => call.includes(" setup")), w.calls().join("\n"));
  assert.equal(out, "PDD Kit installed. To set up your coding agents, run: pdd-kit setup\n");
  assert.equal(w.pipe(["--minimal", "--agents", "claude"]).status, 2);
});

test("--agents and --dry-run reach pdd-kit setup", { skip }, () => {
  const w = world();
  assert.equal(w.pipe().status, 0);
  assert.equal(w.pipe(["--agents", "claude,codex", "--dry-run"]).status, 0);
  assert.ok(w.calls().includes("pdd-kit 0.3.0 setup --agents claude,codex --dry-run"), w.calls().join("\n"));
});

test("--dry-run downloads and changes nothing", { skip }, () => {
  const w = world();
  const { status, out } = w.pipe(["--dry-run"]);
  assert.equal(status, 0, out);
  assert.match(out, /would download pdd-kit-0\.3\.0-linux-x64\.tar\.gz and SHA256SUMS from release v0\.3\.0/);
  assert.match(out, /would run: pdd-kit setup --dry-run/);
  assert.match(out, /Dry run: nothing changed/);
  assert.doesNotMatch(out, /PDD Kit installed/);
  assert.ok(!existsSync(w.app) && !existsSync(w.command));
  assert.ok(!w.calls().some(call => call.startsWith("gh release download")));
});

test("refuses a release file whose SHA-256 doesn't match SHA256SUMS, and keeps the installed PDD Kit", { skip }, () => {
  const w = world();
  assert.equal(w.pipe(["--version", "v0.2.0"]).status, 0);
  writeFileSync(join(w.releases, "v0.3.0", "SHA256SUMS"), `${"0".repeat(64)}  pdd-kit-0.3.0-linux-x64.tar.gz\n`);
  const { status, out } = w.pipe();
  assert.equal(status, 1);
  assert.match(out, /does not match its SHA-256/);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.2.0 --version");
  assert.deepEqual(readdir(dirname(w.app)).filter(name => name.startsWith("app.")), []);
});

test("without a gh that can check build provenance, explains how to check it before setup's summary", { skip }, () => {
  const cases: [string, World, Record<string, string>, string][] = [
    ["no gh", world({ gh: false }), {}, "gh, the GitHub CLI, isn't on PATH"],
    ["an old gh", world(), { GH_OLD: "1" }, "this gh can't check it (gh attestation verify --cert-identity needs gh 2.52 or later)"],
    ["a gh before 2.52", world(), { GH_NO_SIGNER: "1" }, "this gh can't check it (gh attestation verify --cert-identity needs gh 2.52 or later)"],
    ["gh not signed in, with a release that has no attestation bundle", world(), { GH_SIGNED_OUT: "1", NO_BUNDLE: "1" }, "gh isn't signed in, and release v0.3.0 has no attestation bundle"],
  ];
  for (const [name, w, extra, why] of cases) {
    if (extra.NO_BUNDLE) {
      // A release from before bundles shipped: neither the bundle nor a SHA256SUMS line for it.
      const tag = join(w.releases, "v0.3.0");
      rmSync(join(tag, "pdd-kit-0.3.0-provenance.sigstore.json"));
      writeFileSync(join(tag, "SHA256SUMS"), readFileSync(join(tag, "SHA256SUMS"), "utf8").replace(/^.*  pdd-kit-0\.3\.0-provenance\.sigstore\.json\n/m, ""));
    }
    const { status, out } = w.inOrder([], extra);
    assert.equal(status, 0, `${name}: ${out}`);
    const warning = `warning: pdd-kit-0.3.0-linux-x64.tar.gz's build provenance wasn't checked, because ${why}; it was checked only against its SHA-256 in release v0.3.0's SHA256SUMS. To check its build provenance with gh 2.52 or later, signed in to github.com, run: GH_HOST=github.com gh release download v0.3.0 -R githubnext/pdd-kit -p pdd-kit-0.3.0-linux-x64.tar.gz && GH_HOST=github.com gh attestation verify pdd-kit-0.3.0-linux-x64.tar.gz -R githubnext/pdd-kit --cert-identity https://github.com/githubnext/pdd-kit/.github/workflows/release.yml@refs/tags/v0.3.0`;
    assert.equal(out.split(warning).length - 1, 1, `${name}: ${out}`);
    assert.ok(out.endsWith("pdd-kit 0.3.0 setup\nsetup mode: 1\n"), `${name}: ${out}`);
    assert.ok(!w.calls().some(call => /^gh attestation verify .*\.tar\.gz /.test(call)), `${name}: ${w.calls().join("\n")}`);
    assert.equal(pddKit(w, "--version"), "pdd-kit 0.3.0 --version");
  }
});

test("a gh that holds a sign-in gh auth status can't confirm still checks build provenance, and refuses a file it can't verify", { skip }, () => {
  const checked = world();
  const ok = checked.inOrder([], { GH_STATUS_FAILS: "1" });
  assert.equal(ok.status, 0, ok.out);
  assert.doesNotMatch(ok.out, /build provenance wasn't checked/);
  assert.ok(checked.calls().some(call => /^gh attestation verify .*\/pdd-kit-0\.3\.0-linux-x64\.tar\.gz -R githubnext\/pdd-kit --cert-identity https:\/\/github\.com\/githubnext\/pdd-kit\/\.github\/workflows\/release\.yml@refs\/tags\/v0\.3\.0$/.test(call)), checked.calls().join("\n"));
  const refused = world();
  const { status, out } = refused.inOrder([], { GH_STATUS_FAILS: "1", ATTESTATION_FAILS: "1" });
  assert.equal(status, 1);
  assert.match(out, /has no build provenance from githubnext\/pdd-kit that gh can verify/);
  assert.ok(!existsSync(refused.app));
});

test("a gh that holds a sign-in gh auth status can't confirm looks up and downloads the release with it", { skip }, () => {
  // Without the sign-in, a private repository's releases answer 404.
  const w = world();
  const { status, out } = w.pipe(["--minimal"], { GH_STATUS_FAILS: "1" });
  assert.equal(status, 0, out);
  assert.ok(w.calls().some(call => call.startsWith("gh api --include repos/githubnext/pdd-kit/releases/latest ")), w.calls().join("\n"));
  assert.ok(w.calls().some(call => call.startsWith("gh release download v0.3.0 -R githubnext/pdd-kit -p pdd-kit-0.3.0-linux-x64.tar.gz ")), w.calls().join("\n"));
  assert.ok(!w.calls().some(call => call.startsWith("curl ")), w.calls().join("\n"));
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.3.0 --version");
});

test("a signed-in gh before 2.17, which has no gh auth token, looks up and downloads the release with its sign-in", { skip }, () => {
  const w = world();
  const { status, out } = w.pipe(["--minimal"], { GH_NO_AUTH_TOKEN: "1", GH_OLD: "1" });
  assert.equal(status, 0, out);
  assert.ok(w.calls().some(call => call.startsWith("gh release download v0.3.0 -R githubnext/pdd-kit -p pdd-kit-0.3.0-linux-x64.tar.gz ")), w.calls().join("\n"));
  assert.ok(!w.calls().some(call => call.startsWith("curl ")), w.calls().join("\n"));
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.3.0 --version");
});

test("a gh that isn't signed in checks build provenance with the release's attestation bundle, and refuses a bundle that doesn't verify or match SHA256SUMS", { skip }, () => {
  const w = world();
  const { status, out } = w.inOrder([], { GH_SIGNED_OUT: "1" });
  assert.equal(status, 0, out);
  assert.doesNotMatch(out, /build provenance wasn't checked/);
  assert.ok(w.calls().some(call => /^curl .*https:\/\/github\.com\/githubnext\/pdd-kit\/releases\/download\/v0\.3\.0\/pdd-kit-0\.3\.0-provenance\.sigstore\.json$/.test(call)), w.calls().join("\n"));
  assert.ok(w.calls().some(call => /^gh attestation verify .*\/pdd-kit-0\.3\.0-linux-x64\.tar\.gz -R githubnext\/pdd-kit --cert-identity https:\/\/github\.com\/githubnext\/pdd-kit\/\.github\/workflows\/release\.yml@refs\/tags\/v0\.3\.0 --bundle .*\/pdd-kit-0\.3\.0-provenance\.sigstore\.json$/.test(call)), w.calls().join("\n"));
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.3.0 --version");

  // A bundle whose signature doesn't verify, though SHA256SUMS lists it, as when both were replaced.
  const forged = world();
  const tag = join(forged.releases, "v0.3.0");
  writeFileSync(join(tag, "pdd-kit-0.3.0-provenance.sigstore.json"), `{"forged": "v0.3.0"}\n`);
  writeFileSync(join(tag, "SHA256SUMS"), readFileSync(join(tag, "SHA256SUMS"), "utf8").replace(/^\S+(  pdd-kit-0\.3\.0-provenance\.sigstore\.json)$/m, `${sha256(join(tag, "pdd-kit-0.3.0-provenance.sigstore.json"))}$1`));
  const refused = forged.inOrder([], { GH_SIGNED_OUT: "1" });
  assert.equal(refused.status, 1, refused.out);
  assert.match(refused.out, /pdd-kit-0\.3\.0-linux-x64\.tar\.gz has no build provenance from githubnext\/pdd-kit that gh can verify with release v0\.3\.0's attestation bundle\. Nothing was installed\./);
  assert.ok(!existsSync(forged.app));

  // Another release's own bundle, listed in this release's SHA256SUMS, as when a release is swapped for an older one:
  // its workflow ran at another tag, so it doesn't verify this release.
  const replayed = world();
  const replayedTag = join(replayed.releases, "v0.3.0");
  writeFileSync(join(replayedTag, "pdd-kit-0.3.0-provenance.sigstore.json"), readFileSync(join(replayed.releases, "v0.2.0", "pdd-kit-0.2.0-provenance.sigstore.json")));
  writeFileSync(join(replayedTag, "SHA256SUMS"), readFileSync(join(replayedTag, "SHA256SUMS"), "utf8").replace(/^\S+(  pdd-kit-0\.3\.0-provenance\.sigstore\.json)$/m, `${sha256(join(replayedTag, "pdd-kit-0.3.0-provenance.sigstore.json"))}$1`));
  const replay = replayed.inOrder([], { GH_SIGNED_OUT: "1" });
  assert.equal(replay.status, 1, replay.out);
  assert.match(replay.out, /pdd-kit-0\.3\.0-linux-x64\.tar\.gz has no build provenance from githubnext\/pdd-kit that gh can verify with release v0\.3\.0's attestation bundle\. Nothing was installed\./);
  assert.ok(!existsSync(replayed.app));

  // A bundle SHA256SUMS lists that can't be downloaded: refused, never taken for a release that ships none.
  const missing = world();
  rmSync(join(missing.releases, "v0.3.0", "pdd-kit-0.3.0-provenance.sigstore.json"));
  const unavailable = missing.inOrder([], { GH_SIGNED_OUT: "1" });
  assert.equal(unavailable.status, 1, unavailable.out);
  assert.match(unavailable.out, /Could not download pdd-kit-0\.3\.0-provenance\.sigstore\.json, the attestation bundle that release v0\.3\.0's SHA256SUMS lists\. Nothing was installed\./);
  assert.ok(!existsSync(missing.app));

  // A bundle that isn't the one SHA256SUMS lists.
  const swapped = world();
  writeFileSync(join(swapped.releases, "v0.3.0", "pdd-kit-0.3.0-provenance.sigstore.json"), `{"attested": "elsewhere"}\n`);
  const mismatched = swapped.inOrder([], { GH_SIGNED_OUT: "1" });
  assert.equal(mismatched.status, 1, mismatched.out);
  assert.match(mismatched.out, /pdd-kit-0\.3\.0-provenance\.sigstore\.json does not match its SHA-256 in release v0\.3\.0's SHA256SUMS\. Nothing was installed\./);
  assert.ok(!existsSync(swapped.app));
});

test("every gh command speaks to github.com, whatever host GH_HOST names", { skip }, () => {
  const w = world();
  const { status, out } = w.inOrder([], { GH_HOST: "elsewhere.example" });
  assert.equal(status, 0, out);
  assert.doesNotMatch(out, /build provenance wasn't checked/);
  assert.ok(!w.calls().some(call => call.startsWith("gh ran for GH_HOST=")), w.calls().join("\n"));
  assert.ok(w.calls().some(call => /^gh attestation verify .*\/pdd-kit-0\.3\.0-linux-x64\.tar\.gz -R githubnext\/pdd-kit --cert-identity https:\/\/github\.com\/githubnext\/pdd-kit\/\.github\/workflows\/release\.yml@refs\/tags\/v0\.3\.0$/.test(call)), w.calls().join("\n"));
});

test("refuses a release file gh can't verify the build provenance of", { skip }, () => {
  const w = world();
  const { status, out } = w.pipe([], { ATTESTATION_FAILS: "1" });
  assert.equal(status, 1);
  assert.match(out, /No matching certificate/);
  assert.match(out, /has no build provenance from githubnext\/pdd-kit that gh can verify/);
  assert.ok(!existsSync(w.app));
});

test("keeps the installed PDD Kit when the new release's native module doesn't load here, and never asks for Rust", { skip }, () => {
  const w = world();
  assert.equal(w.pipe(["--version", "v0.2.0"]).status, 0);
  const { status, out } = w.pipe([], { NATIVE_FAILS: "1" });
  assert.equal(status, 1);
  assert.match(out, /Load errors: ERR_DLOPEN_FAILED/);
  assert.match(out, /PDD Kit v0\.3\.0 wasn't installed: its native module for linux-x64 doesn't load on this machine, as the message above says\. Nothing was replaced\./);
  assert.doesNotMatch(out, /Rust|rustup|C compiler/);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.2.0 --version");
});

test("picks the build by the processor of the node that runs PDD Kit, not by uname, as in a Rosetta terminal with an ARM64 node", { skip }, () => {
  const w = world();
  // uname -m says x86_64, as a terminal that Rosetta runs says on an ARM64 Mac, while node runs on ARM64.
  const { status, out } = w.pipe(["--verbose"], { FAKE_OS: "Darwin", FAKE_ARCH: "x86_64", ...w.nodeArch("arm64") });
  assert.equal(status, 1, out);
  assert.match(out, /Installing PDD Kit v0\.3\.0 \(darwin-arm64\)/);
  assert.match(out, /Release v0\.3\.0 has no build for this machine \(darwin-arm64\)/);
  assert.ok(!w.calls().some(call => call.includes("darwin-x64")), w.calls().join("\n"));
});

test("stops before any release request when node can't say which processor it runs on, even after printing one", { skip }, () => {
  const w = world();
  const { status, out } = w.pipe([], w.nodeArch("fail"));
  assert.equal(status, 1, out);
  assert.match(out, /Could not ask node which processor it runs on \(node -p process\.arch failed\), so nothing was installed\./);
  assert.ok(!w.calls().some(call => call.startsWith("gh api") || call.startsWith("gh release")), w.calls().join("\n"));
  assert.ok(!existsSync(w.app));
});

test("on every macOS and Linux machine a release is built for, asks for the archive the platform rule names, and refuses it before unpacking when its SHA-256 doesn't match SHA256SUMS", { skip }, () => {
  const tar = spawnSync("sh", ["-c", "command -v tar"], { encoding: "utf8" }).stdout.trim();
  for (const [system, arch, musl] of [["Darwin", "x64", false], ["Darwin", "arm64", false], ["Linux", "x64", false], ["Linux", "arm64", false], ["Linux", "x64", true], ["Linux", "arm64", true]] as const) {
    const w = world();
    // A tar that records each call, so an unpack before the check shows.
    fakeCommand(w.bin, "tar", `exec ${tar} "$@"`);
    const file = `pdd-kit-0.3.0-${platformName(system.toLowerCase(), arch, musl)}.tar.gz`;
    writeFileSync(join(w.releases, "v0.3.0", file), "not the release this SHA256SUMS lists");
    writeFileSync(join(w.releases, "v0.3.0", "SHA256SUMS"), `${"0".repeat(64)}  ${file}\n`);
    const { status, out } = w.pipe([], { FAKE_OS: system, ...(musl ? { FAKE_MUSL: "1" } : {}), ...w.nodeArch(arch) });
    assert.equal(status, 1, out);
    assert.ok(out.includes(`error: ${file} does not match its SHA-256 in release v0.3.0's SHA256SUMS. Nothing was installed.`), out);
    const downloads = w.calls().filter(call => call.startsWith("gh release download")).map(call => call.split(" -D ")[0]);
    assert.deepEqual(downloads, ["gh release download v0.3.0 -R githubnext/pdd-kit -p SHA256SUMS", `gh release download v0.3.0 -R githubnext/pdd-kit -p ${file}`]);
    assert.ok(!w.calls().some(call => call.startsWith("tar ") || call.startsWith("npm ")), w.calls().join("\n"));
    assert.ok(!existsSync(w.app));
  }
});

test("installs the musl release on Linux with musl, such as Alpine, for its processor", { skip }, () => {
  for (const [arch, platform] of [["x64", "linux-x64-musl"], ["arm64", "linux-arm64-musl"]] as const) {
    const musl = world();
    const { status, out } = musl.pipe(["--verbose"], { FAKE_MUSL: "1", ...musl.nodeArch(arch) });
    assert.equal(status, 0, out);
    assert.match(out, new RegExp(`Installing PDD Kit v0\\.3\\.0 \\(${platform}\\)`));
    assert.ok(musl.calls().some(call => call.startsWith(`gh release download v0.3.0 -R githubnext/pdd-kit -p pdd-kit-0.3.0-${platform}.tar.gz `)), musl.calls().join("\n"));
    assert.equal(pddKit(musl, "--version"), "pdd-kit 0.3.0 --version");
  }
});

test("installs the newest prerelease while there is no stable release, and says it is one", { skip }, () => {
  const w = world();
  const { status, out } = w.pipe([], { LATEST: "", RELEASE_LIST: releaseList(["v0.3.0", true], ["v0.2.0", true]) });
  assert.equal(status, 0, out);
  assert.match(out, /githubnext\/pdd-kit has no stable release yet, so this installs its newest prerelease, v0\.3\.0\./);
  assert.doesNotMatch(out, /Not Found/);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.3.0 --version");
  assert.ok(!w.calls().some(call => / clone /.test(call)), w.calls().join("\n"));
});

test("installs the latest stable release over newer prereleases, also one too old to be on the first page of the list; --prerelease installs the newest release", { skip }, () => {
  const w = world();
  const list = releaseList(["v0.3.0", true]);
  const stable = w.pipe([], { LATEST: "v0.2.0", RELEASE_LIST: list });
  assert.equal(stable.status, 0, stable.out);
  assert.doesNotMatch(stable.out, /prerelease/);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.2.0 --version");
  const { status, out } = w.pipe(["--prerelease"], { LATEST: "v0.2.0", RELEASE_LIST: list });
  assert.equal(status, 0, out);
  assert.match(out, /v0\.3\.0, the newest release of githubnext\/pdd-kit, is a prerelease\./);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.3.0 --version");
  const both = w.pipe(["--prerelease", "--version", "v0.2.0"]);
  assert.equal(both.status, 2);
  assert.match(both.out, /--version names one release, so it takes no --prerelease/);
});

test("stops when githubnext/pdd-kit has no release at all, and when it can't look the releases up, never taking a failed lookup for no stable release", { skip }, () => {
  const none = world();
  const empty = none.pipe([], { LATEST: "", RELEASE_LIST: "[]" });
  assert.equal(empty.status, 1);
  assert.match(empty.out, /githubnext\/pdd-kit has no release to install yet\./);
  const cases: [World, string[], Record<string, string>][] = [
    [none, [], { LATEST: "", RELEASE_LIST: "<html>" }],
    [none, [], { LATEST: "", RELEASE_LIST: '{"message":"Bad credentials"}' }],
    [none, [], { LOOKUP_FAILS: "1" }],
    [world({ gh: false }), [], { LOOKUP_FAILS: "1" }],
    [none, ["--prerelease"], { LOOKUP_FAILS: "1" }],
  ];
  for (const [w, args, extra] of cases) {
    const failed = w.pipe(args, extra);
    assert.equal(failed.status, 1, failed.out);
    assert.match(failed.out, /Could not look up the releases of githubnext\/pdd-kit\./);
    assert.doesNotMatch(failed.out, /prerelease/);
  }
  assert.ok(!existsSync(none.app));
  assert.ok(!none.calls().some(call => call.startsWith("gh release download")), none.calls().join("\n"));
});

test("refuses a machine no release is built for before it downloads anything, and names the platforms that have one", { skip }, () => {
  for (const [os, arch, machine] of [["Linux", "riscv64", "Linux, with a node for riscv64"], ["FreeBSD", "x64", "FreeBSD, with a node for x64"]] as const) {
    for (const args of [[], ["--version", "v0.3.0"]]) {
      const w = world();
      const { status, out } = w.pipe(args, { FAKE_OS: os, ...w.nodeArch(arch) });
      assert.equal(status, 1, out);
      assert.ok(
        out.includes(`error: No release of PDD Kit is built for this machine (${machine}), so nothing was installed. Releases are built for darwin-x64, darwin-arm64, linux-x64, linux-arm64, linux-x64-musl, linux-arm64-musl, win32-x64 and win32-arm64. To build PDD Kit from source here, see https://github.com/githubnext/pdd-kit/blob/main/CONTRIBUTING.md.`),
        out,
      );
      assert.ok(!w.calls().some(call => call.startsWith("gh release") || call.startsWith("gh api") || / clone /.test(call)), w.calls().join("\n"));
      assert.ok(!existsSync(dirname(w.app)), out);
    }
  }
});

test("says a release that has no build for this machine has none, and installs nothing", { skip }, () => {
  const w = world();
  const { status, out } = w.pipe([], w.nodeArch("arm64"));
  assert.equal(status, 1, out);
  assert.match(out, /Release v0\.3\.0 has no build for this machine \(linux-arm64\), so nothing was installed\./);
  assert.ok(!w.calls().some(call => call.includes("-p pdd-kit-0.3.0-linux-arm64.tar.gz")), w.calls().join("\n"));
  assert.ok(!existsSync(w.app));
});

test("in a checkout whose native module didn't build, says that building it needs Rust and a C compiler, and only then", { skip }, () => {
  const w = world();
  const failed = w.run(["--minimal"], { NATIVE_FAILS: "1" });
  const warning = `warning: ast_grep is unavailable: the native module in ${w.checkout} didn't build. Building it needs Rust and a C compiler; ${join(w.checkout, "CONTRIBUTING.md")} says how to install them. Then run this again.`;
  assert.equal(failed.status, 0, failed.out);
  assert.equal(failed.out.split(warning).length - 1, 1, failed.out);
  const built = w.run(["--minimal"]);
  assert.equal(built.status, 0, built.out);
  assert.doesNotMatch(built.out, /ast_grep is unavailable/);
});

test("quiet installs still show gh, dependency and stale checkout build warnings", { skip }, () => {
  const w = world();
  const release = w.inOrder([], { GH_WARNING: "update gh", NPM_WARNING: "update npm" });
  assert.equal(release.status, 0, release.out);
  assert.match(release.out, /Warning: update gh\nnpm warn update npm\n/);
  const checkout = w.run([], { STALE_BUILD: "1" });
  assert.equal(checkout.status, 0, checkout.out);
  assert.match(checkout.out, /older than its Rust sources\. Rebuild it\./);
  assert.doesNotMatch(checkout.out, /Installing dependencies|Checking the native module|added 12 packages/);
});

test("the install preserves setup's error and exit code and adds no success message", { skip }, () => {
  const w = world();
  const { status, out } = w.inOrder([], { SETUP_FAILS: "1" });
  assert.equal(status, 2, out);
  assert.match(out, /Could not set up Claude Code\.\n$/);
  assert.doesNotMatch(out, /installed|uninstall/);
});

test("refuses a ~/.pdd-kit/app that is a link, and removes nothing through it", { skip }, () => {
  const w = world();
  assert.equal(w.pipe(["--minimal"]).status, 0);
  const moved = join(w.root, "moved-app");
  renameSync(w.app, moved);
  symlinkSync(moved, w.app);
  const { status, out } = w.pipe(["--minimal"]);
  assert.equal(status, 1);
  assert.match(out, /exists and this installer did not create it/);
  assert.ok(existsSync(join(moved, "bin", "pdd-kit.mjs")) && existsSync(join(moved, ".pdd-kit-installer")));
  assert.equal(readlinkSync(w.app), moved);
});

test("refuses a ~/.pdd-kit that is a link, and puts nothing in the folder it points to", { skip }, () => {
  const w = world();
  const elsewhere = join(w.root, "elsewhere");
  mkdirSync(elsewhere);
  symlinkSync(elsewhere, dirname(w.app));
  for (const extra of [{}, { LATEST: "", RELEASE_LIST: releaseList(["v0.3.0", true]) }] as Record<string, string>[]) {
    const { status, out } = w.pipe(["--minimal"], extra);
    assert.equal(status, 1);
    assert.match(out, /\.pdd-kit is a link, or not a folder, so the installer won't put PDD Kit in it/);
  }
  assert.deepEqual(readdir(elsewhere), []);
});

test("checks ~/.pdd-kit again just before it puts the new copy in place", { skip }, () => {
  const w = world();
  assert.equal(w.pipe(["--version", "v0.2.0", "--minimal"]).status, 0);
  const elsewhere = join(w.root, "elsewhere");
  const { status, out } = w.pipe(["--minimal"], { LINK_DATA_TO: elsewhere });
  assert.equal(status, 1);
  assert.match(out, /\.pdd-kit is a link, or not a folder, so the installer won't put PDD Kit in it/);
  assert.match(readFileSync(join(elsewhere, "app", "bin", "pdd-kit.mjs"), "utf8"), /pdd-kit 0\.2\.0/);
});

test("replaces only a copy of PDD Kit it made", { skip }, () => {
  const w = world();
  mkdirSync(w.app, { recursive: true });
  writeFileSync(join(w.app, "notes.txt"), "mine\n");
  const { status, out } = w.pipe();
  assert.equal(status, 1);
  assert.match(out, /exists and this installer did not create it/);
  assert.equal(readFileSync(join(w.app, "notes.txt"), "utf8"), "mine\n");
});

test("run from a checkout, it installs that checkout in place", { skip }, () => {
  const w = world();
  const { status, out } = w.run(["--agents", "claude"]);
  assert.equal(status, 0, out);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.1.0 --version");
  assert.ok(!existsSync(w.app));
  assert.ok(w.calls().includes("pdd-kit 0.1.0 setup --agents claude"), w.calls().join("\n"));
});

test("leaves alone a pdd-kit command it did not write, even a dangling symbolic link", { skip }, () => {
  const w = world();
  mkdirSync(dirname(w.command), { recursive: true });
  symlinkSync(join(w.root, "elsewhere"), w.command);
  const { status, out } = w.pipe();
  assert.equal(status, 1);
  assert.match(out, /this installer did not write it/);
  assert.equal(readlinkSync(w.command), join(w.root, "elsewhere"));
});

test("the command takes node only from an absolute PATH folder, and runs a checkout whose path holds quotes and dollars", { skip }, () => {
  const w = world();
  const odd = join(w.root, `it's "my" $HOME pdd-kit`);
  cpSync(w.checkout, odd, { recursive: true });
  assert.equal(spawnSync("bash", ["--norc", "--noprofile", join(odd, "scripts", "install.sh"), "--minimal"], { env: { HOME: w.home, PATH: `${w.bin}:${dirname(process.execPath)}:/usr/bin:/bin`, CALLS: join(w.root, "calls.log") }, encoding: "utf8" }).status, 0);
  const project = join(w.root, "project");
  mkdirSync(join(project, "tools"), { recursive: true });
  for (const planted of [join(project, "node"), join(project, "tools", "node")]) {
    writeFileSync(planted, "#!/bin/sh\necho planted\n");
    chmodSync(planted, 0o755);
  }
  const run = spawnSync(w.command, ["--version"], { cwd: project, env: { PATH: `tools:.::${dirname(process.execPath)}:/usr/bin:/bin`, CALLS: join(w.root, "calls.log") }, encoding: "utf8" });
  assert.equal(run.stdout.trim(), "pdd-kit 0.1.0 --version", run.stderr);
  const none = spawnSync(w.command, ["--version"], { cwd: project, env: { PATH: "tools:." }, encoding: "utf8" });
  assert.equal(none.status, 1);
  assert.match(none.stderr, /no node in an absolute PATH folder/);
});

test("stops before changing anything on a Node.js older than the one package.json requires", { skip }, () => {
  const w = world();
  fakeCommand(w.bin, "node", "echo 24.19.0");
  const { status, out } = w.pipe();
  assert.equal(status, 1);
  assert.match(out, /needs Node\.js 24\.20\.0 or later, but node on PATH is 24\.19\.0/);
  assert.ok(w.calls().every(call => call.startsWith("node ")));
});

test("requires the Node.js version package.json's engines names", () => {
  const engines = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).engines.node as string;
  const pinned = /^readonly NODE_MIN="([^"]+)"$/m.exec(readFileSync(installer, "utf8"))?.[1];
  assert.equal(`>=${pinned}`, engines);
});

test("tells the person how to put ~/.local/bin on PATH for their shell", { skip }, () => {
  const w = world();
  const { out } = w.pipe(["--minimal"], { SHELL: "/bin/zsh" });
  assert.match(out, /echo 'export PATH="\$HOME\/\.local\/bin:\$PATH"' >> ~\/\.zshrc/);
});

function readdir(folder: string): string[] {
  return existsSync(folder) ? spawnSync("ls", ["-A", folder], { encoding: "utf8" }).stdout.trim().split("\n").filter(Boolean) : [];
}
