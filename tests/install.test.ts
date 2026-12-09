import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

// install.sh, in a temporary HOME, against fake releases, a fake gh, npm and git, and a fake PDD Kit whose command
// records how it was called.
const skip = process.platform === "win32" ? "install.sh runs on macOS and Linux" : false;

const repo = fileURLToPath(new URL("..", import.meta.url));
const installer = join(repo, "scripts", "install.sh");
const scratch = mkdtempSync(join(tmpdir(), "pdd-kit-install-"));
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
  *" ci "*) mkdir -p "$prefix/node_modules" && echo '{}' > "$prefix/node_modules/.package-lock.json"
    [ -z "$LINK_DATA_TO" ] || { mv "$HOME/.pdd-kit" "$LINK_DATA_TO" && ln -s "$LINK_DATA_TO" "$HOME/.pdd-kit"; } ;;
  *" ensure "*) [ -z "$NATIVE_FAILS" ] || exit 1 ;;
esac`;

/**
 * gh, signed in unless $GH_SIGNED_OUT: the latest release is $LATEST, release files come from $RELEASES/<tag>, a clone
 * copies $CHECKOUT. With $GH_OLD it has no gh attestation, as a gh before 2.49, and with $GH_NO_SIGNER its gh attestation
 * verify has no --cert-identity, as a gh before 2.52. With $GH_STATUS_FAILS it holds a sign-in that gh auth status can't
 * confirm, as when GitHub can't be reached. It refuses to run for any host but github.com. gh attestation verify with
 * --bundle checks the bundle offline: it passes only for the release's own one, which says "attested".
 */
const fakeGh = `
[ "$GH_HOST" = github.com ] || { echo "gh ran for GH_HOST=$GH_HOST" >> "$CALLS"; exit 3; }
case "$1 $2" in
  "auth status") [ -z "$GH_SIGNED_OUT" ] && [ -z "$GH_STATUS_FAILS" ] || exit 1 ;;
  "auth token") [ -z "$GH_SIGNED_OUT" ] || exit 1; echo fake-token ;;
  "api repos/githubnext/pdd-kit/releases/latest")
    [ -n "$LATEST" ] || { echo '{"message":"Not Found","documentation_url":"https://docs.github.com/rest","status":"404"}'; exit 1; }
    echo "$LATEST" ;;
  "release download")
    tag="$3"; shift 3; into=""; files=""
    while [ $# -gt 0 ]; do case "$1" in -p) files="$files $2"; shift 2 ;; -D) into="$2"; shift 2 ;; *) shift ;; esac; done
    for file in $files; do cp "$RELEASES/$tag/$file" "$into/" || exit 1; done ;;
  "attestation verify")
    if [ "$3" = --help ]; then
      [ -z "$GH_OLD" ] || exit 1
      echo "      --bundle string"; [ -n "$GH_NO_SIGNER" ] || echo "      --cert-identity string"
    else
      bundle=""; identity=""; previous=""
      for arg in "$@"; do [ "$previous" = --bundle ] && bundle="$arg"; [ "$previous" = --cert-identity ] && identity="$arg"; previous="$arg"; done
      # A bundle passes only when its release workflow ran at the tag --cert-identity names.
      if [ -n "$bundle" ]; then grep -q "\\"attested\\": \\"\${identity##*@refs/tags/}\\"" "$bundle" || exit 1; else [ -z "$ATTESTATION_FAILS" ] || exit 1; fi
    fi ;;
  "repo clone") [ -z "$CLONE_FAILS" ] || exit 1; cp -R "$CHECKOUT" "$4" && mkdir -p "$4/.git" && echo "ref: refs/heads/main" > "$4/.git/HEAD" ;;
esac`;

/** curl, as the installer runs it without a signed-in gh: GitHub's API names the latest release, $LATEST, and release files come from $RELEASES/<tag>. */
const fakeCurl = `
out=""; url=""
while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift 2 ;; --retry) shift 2 ;; -*) shift ;; *) url="$1"; shift ;; esac; done
case "$url" in
  https://api.github.com/repos/githubnext/pdd-kit/releases/latest) [ -n "$LATEST" ] || exit 22; printf '  "tag_name": "%s",\\n' "$LATEST" ;;
  https://github.com/githubnext/pdd-kit/releases/download/*) cp "$RELEASES/\${url#https://github.com/githubnext/pdd-kit/releases/download/}" "$out" || exit 22 ;;
  *) exit 22 ;;
esac`;

/** A PDD Kit whose command records its version and arguments. */
function fakePddKit(dir: string, version: string) {
  mkdirSync(join(dir, "bin"), { recursive: true });
  mkdirSync(join(dir, "packages", "natives"), { recursive: true });
  mkdirSync(join(dir, "scripts"), { recursive: true });
  writeFileSync(join(dir, "package.json"), `{\n  "name": "@githubnext/pdd-kit",\n  "version": "${version}"\n}\n`);
  writeFileSync(join(dir, "package-lock.json"), "{}\n");
  writeFileSync(join(dir, "packages", "natives", "package.json"), "{}\n");
  writeFileSync(
    join(dir, "bin", "pdd-kit.mjs"),
    `import { appendFileSync } from "node:fs";\nappendFileSync(process.env.CALLS, ["pdd-kit ${version}", ...process.argv.slice(2)].join(" ") + "\\n");\nconsole.log("pdd-kit ${version}", ...process.argv.slice(2));\n`,
  );
  cpSync(installer, join(dir, "scripts", "install.sh"));
  for (const file of ["installed-copy.ts", "copy-plan.ts"]) cpSync(join(repo, "packages", "setup", "src", file), join(dir, "packages", "setup", "src", file));
}

const sha256 = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

let worlds = 0;
/**
 * A temporary HOME, a checkout, releases v0.2.0 and v0.3.0 for linux-x64, linux-x64-musl and linux-arm64-musl, and the
 * fakes on a PATH with no real agent. With `gh: false` no gh is on the PATH at all: the system's folders are links to
 * each of their programs but gh.
 */
function world({ gh = true } = {}) {
  const root = join(scratch, `world-${worlds++}`);
  // A home whose path has a space and letters outside ASCII.
  const home = join(root, "home Ñ é");
  const bin = join(root, "fakebin");
  const checkout = join(root, "pdd-kit");
  const releases = join(root, "releases");
  for (const folder of [home, bin, releases]) mkdirSync(folder, { recursive: true });
  fakePddKit(checkout, "0.1.0");
  for (const version of ["0.2.0", "0.3.0"]) {
    const unpacked = join(root, `unpacked-${version}`, "pdd-kit");
    fakePddKit(unpacked, version);
    const tag = join(releases, `v${version}`);
    mkdirSync(tag);
    const files = ["linux-x64", "linux-x64-musl", "linux-arm64-musl"].map(platform => `pdd-kit-${version}-${platform}.tar.gz`);
    for (const file of files) spawnSync("tar", ["-czf", join(tag, file), "-C", dirname(unpacked), "pdd-kit"]);
    // The release's attestation bundle, which the fake gh attestation verify --bundle accepts.
    files.push(`pdd-kit-${version}-provenance.sigstore.json`);
    writeFileSync(join(tag, files.at(-1)!), `{"attested": "v${version}"}\n`);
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
  // musl's ldd prints its version on stderr and exits 1, as Alpine's does.
  fakeCommand(bin, "ldd", `[ -z "$FAKE_MUSL" ] && echo "ldd (GNU libc) 2.39" || { echo "musl libc (x86_64)" >&2; exit 1; }`);
  const calls = join(root, "calls.log");
  const env = (extra: Record<string, string> = {}) => ({
    HOME: home,
    PATH: `${bin}:${dirname(process.execPath)}:${system}`,
    CALLS: calls,
    RELEASES: releases,
    CHECKOUT: checkout,
    LATEST: "v0.3.0",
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
    calls: () => (existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n") : []),
    /** install.sh piped to bash, as the one-line install runs it. */
    pipe: (args: string[] = [], extra: Record<string, string> = {}, cwd = root) =>
      result(spawnSync("bash", ["--norc", "--noprofile", "-s", "--", ...args], { cwd, env: env(extra), input: readFileSync(installer, "utf8"), encoding: "utf8" })),
    /** install.sh piped to bash, its output and errors in one stream, in the order a person sees them. */
    inOrder: (args: string[] = [], extra: Record<string, string> = {}) =>
      result(spawnSync("bash", ["--norc", "--noprofile", "-c", 'exec 2>&1; exec bash --norc --noprofile -s -- "$@"', "bash", ...args], { cwd: root, env: env(extra), input: readFileSync(installer, "utf8"), encoding: "utf8" })),
    /** install.sh run from the checkout. */
    run: (args: string[] = [], extra: Record<string, string> = {}) =>
      result(spawnSync("bash", ["--norc", "--noprofile", join(checkout, "scripts", "install.sh"), ...args], { env: env(extra), encoding: "utf8" })),
  };
}

type World = ReturnType<typeof world>;

function pddKit(w: World, ...args: string[]) {
  return spawnSync(w.command, args, { env: { PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, CALLS: join(w.root, "calls.log") }, encoding: "utf8" }).stdout.trim();
}

test("installs the latest release for this machine, puts the command in ~/.local/bin, and runs pdd-kit setup", { skip }, () => {
  const w = world();
  const { status, out } = w.pipe();
  assert.equal(status, 0, out);
  const record = JSON.parse(readFileSync(join(w.app, ".pdd-kit-installer"), "utf8")) as { files: Record<string, string> };
  assert.equal(record.files["bin/pdd-kit.mjs"], `sha256:${sha256(join(w.app, "bin", "pdd-kit.mjs"))}`);
  assert.equal(record.files["node_modules/.package-lock.json"], `sha256:${sha256(join(w.app, "node_modules", ".package-lock.json"))}`);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.3.0 --version");
  const calls = w.calls();
  assert.ok(calls.includes("gh release download v0.3.0 -R githubnext/pdd-kit -p pdd-kit-0.3.0-linux-x64.tar.gz -p SHA256SUMS -D " + calls.find(call => call.startsWith("gh release download"))!.split(" -D ")[1]), calls.join("\n"));
  assert.ok(calls.some(call => call.startsWith("gh attestation verify ") && call.endsWith("pdd-kit-0.3.0-linux-x64.tar.gz -R githubnext/pdd-kit --cert-identity https://github.com/githubnext/pdd-kit/.github/workflows/release.yml@refs/tags/v0.3.0")), calls.join("\n"));
  assert.ok(calls.some(call => / ci --omit=dev --ignore-scripts /.test(call)), calls.join("\n"));
  assert.ok(calls.includes("pdd-kit 0.3.0 setup"), calls.join("\n"));
  assert.match(out, /To remove PDD Kit, run: pdd-kit uninstall/);
});

test("records the new copy also when its path goes through a link, as macOS's temporary folder does", { skip }, () => {
  const w = world();
  const linked = `${w.root}-linked`;
  symlinkSync(w.root, linked);
  const { status, out } = w.pipe(["--minimal"], { HOME: join(linked, "home Ñ é") });
  assert.equal(status, 0, out);
  assert.ok(existsSync(join(w.app, ".pdd-kit-installer")), out);
});

test("--version installs that release, and a later run without it updates to the latest", { skip }, () => {
  const w = world();
  assert.equal(w.pipe(["--version", "0.2.0"]).status, 0);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.2.0 --version");
  assert.equal(w.pipe().status, 0);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.3.0 --version");
  assert.deepEqual(readdir(dirname(w.app)), ["app"]);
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
  for (const version of ["v0.2", "0.2.0/../x", "v0.2.0;x", "latest"]) {
    const { status, out } = w.pipe(["--version", version]);
    assert.equal(status, 2, version);
    assert.match(out, /--version takes a release tag, such as v0\.2\.0/);
  }
  const odd = w.pipe(["--dry-run"], { LATEST: "v0.3.0/../../x" });
  assert.equal(odd.status, 0, odd.out);
  assert.match(odd.out, /has no stable release to install; installing from its source\. To install a prerelease instead, run this again with --version TAG\./);
  assert.equal(w.pipe(["--version", "v0.3.0-rc.1", "--dry-run"]).status, 0);
});

test("--minimal installs PDD Kit and the command, and sets up no agent", { skip }, () => {
  const w = world();
  const { status, out } = w.pipe(["--minimal"]);
  assert.equal(status, 0, out);
  assert.ok(!w.calls().some(call => call.includes(" setup")), w.calls().join("\n"));
  assert.match(out, /To set up your coding agents, run: pdd-kit setup/);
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
  assert.match(out, /Dry run: nothing changed/);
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

test("without a gh that can check build provenance it installs the release, and says at once and again last that the provenance wasn't checked, and how to check it", { skip }, () => {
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
    assert.equal(out.split(warning).length - 1, 2, `${name}: the warning is said twice:\n${out}`);
    assert.ok(out.trimEnd().endsWith(warning), `${name}: the warning is said last:\n${out}`);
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
  assert.match(out, /has no build provenance from githubnext\/pdd-kit that gh can verify/);
  assert.ok(!existsSync(w.app));
});

test("keeps the installed PDD Kit when the new release's native module doesn't load here", { skip }, () => {
  const w = world();
  assert.equal(w.pipe(["--version", "v0.2.0"]).status, 0);
  const { status, out } = w.pipe([], { NATIVE_FAILS: "1" });
  assert.equal(status, 1);
  assert.match(out, /doesn't load on this machine/);
  assert.equal(pddKit(w, "--version"), "pdd-kit 0.2.0 --version");
});

test("installs the musl release on Linux with musl, such as Alpine, for its processor", { skip }, () => {
  for (const [arch, platform] of [["x86_64", "linux-x64-musl"], ["aarch64", "linux-arm64-musl"]] as const) {
    const musl = world();
    const { status, out } = musl.pipe([], { FAKE_MUSL: "1", FAKE_ARCH: arch });
    assert.equal(status, 0, out);
    assert.match(out, new RegExp(`Installing PDD Kit v0\\.3\\.0 \\(${platform}\\)`));
    assert.ok(musl.calls().some(call => call.startsWith(`gh release download v0.3.0 -R githubnext/pdd-kit -p pdd-kit-0.3.0-${platform}.tar.gz -p SHA256SUMS `)), musl.calls().join("\n"));
    assert.equal(pddKit(musl, "--version"), "pdd-kit 0.3.0 --version");
  }
});

test("installs from source when no release is built for this machine, or none exists yet", { skip }, () => {
  const riscv = world();
  const { status, out } = riscv.pipe([], { FAKE_ARCH: "riscv64" });
  assert.equal(status, 0, out);
  assert.match(out, /No release of githubnext\/pdd-kit is built for this machine/);
  assert.ok(riscv.calls().some(call => call.startsWith(`gh repo clone githubnext/pdd-kit ${riscv.app}`)), riscv.calls().join("\n"));
  assert.equal(pddKit(riscv, "--version"), "pdd-kit 0.1.0 --version");

  const none = world();
  const first = none.pipe([], { LATEST: "" });
  assert.equal(first.status, 0, first.out);
  assert.match(first.out, /has no stable release to install; installing from its source\. To install a prerelease instead, run this again with --version TAG\./);
  assert.doesNotMatch(first.out, /Not Found/);

  const pinned = world();
  const refused = pinned.pipe(["--version", "v0.3.0"], { FAKE_OS: "FreeBSD" });
  assert.equal(refused.status, 1);
  assert.match(refused.out, /Release v0\.3\.0 has no build for this machine/);
});

test("says last, too, when ast_grep's native module didn't build in a source install, and only then", { skip }, () => {
  const warning = "warning: ast_grep is unavailable until PDD Kit's native module builds. It needs Rust (https://rustup.rs) and a C compiler; install them, then run this again.";
  const failed = world().inOrder(["--minimal"], { LATEST: "", NATIVE_FAILS: "1" });
  assert.equal(failed.status, 0, failed.out);
  assert.equal(failed.out.split(warning).length, 3, failed.out);
  assert.ok(failed.out.trimEnd().endsWith(warning), failed.out);
  const built = world().inOrder(["--minimal"], { LATEST: "" });
  assert.equal(built.status, 0, built.out);
  assert.doesNotMatch(built.out, /ast_grep is unavailable/);
});

test("updates a source install with a fresh clone of githubnext/pdd-kit's main, made by a gh from an absolute PATH folder", { skip }, () => {
  const w = world();
  assert.equal(w.pipe([], { LATEST: "" }).status, 0);
  assert.ok(existsSync(join(w.app, ".pdd-kit-installer")) && !existsSync(join(w.app, ".git")));
  writeFileSync(join(w.app, "notes.md"), "mine\n");
  const here = join(w.root, "here");
  mkdirSync(join(here, "tools"), { recursive: true });
  writeFileSync(join(here, "tools", "gh"), `#!/bin/sh\necho "planted gh $*" >> "${join(w.root, "calls.log")}"\n`);
  chmodSync(join(here, "tools", "gh"), 0o755);
  const again = w.pipe([], { LATEST: "", PATH: `tools:${w.bin}:${dirname(process.execPath)}:/usr/bin:/bin` }, here);
  assert.equal(again.status, 0, again.out);
  const clones = w.calls().filter(call => call.startsWith("gh repo clone "));
  assert.equal(clones.length, 2, w.calls().join("\n"));
  assert.ok(clones.every(call => new RegExp(`^gh repo clone githubnext/pdd-kit ${w.app}\\.new-\\w{6}/pdd-kit -- --quiet --branch main$`).test(call)), clones.join("\n"));
  assert.ok(!w.calls().some(call => call.startsWith("planted")));
  const aside = readdir(dirname(w.app)).filter(name => name !== "app");
  assert.deepEqual(readdir(join(dirname(w.app), aside[0]!, "app")), ["notes.md"]);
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
  for (const extra of [{}, { LATEST: "" }] as Record<string, string>[]) {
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

test("a source install that fails removes only the folder it made for the clone", { skip }, () => {
  const w = world();
  const theirs = join(dirname(w.app), "app.new-12345");
  mkdirSync(theirs, { recursive: true });
  writeFileSync(join(theirs, "notes.md"), "mine\n");
  const { status } = w.pipe(["--minimal"], { LATEST: "", CLONE_FAILS: "1" });
  assert.equal(status, 1);
  assert.equal(readFileSync(join(theirs, "notes.md"), "utf8"), "mine\n");
  assert.deepEqual(readdir(dirname(w.app)), ["app.new-12345"]);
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
