import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execProgramSync, programAt, resolveProgram, spawnProgramSync } from "../../packages/core/src/program-launch.ts";

const repo = fileURLToPath(new URL("../..", import.meta.url));
const installer = join(repo, "scripts", "install.sh");

/** A command that records how it was called in calls.log, then runs `body`. */
export function fakeCommand(bin: string, name: string, body = "") {
  writeFileSync(join(bin, name), `#!/bin/sh\necho "${name} $*" >> "$CALLS"\n[ -z "$GH_TOKEN$GITHUB_TOKEN" ] || { echo 'unexpected token' >> "$CALLS"; exit 42; }\n${body}\nexit 0\n`);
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
  *" ci "*) [ -z "$NPM_FAILS" ] || exit 1
    echo 'added 12 packages in 1s'
    [ -z "$NPM_WARNING" ] || echo "npm warn $NPM_WARNING" >&2
    mkdir -p "$prefix/node_modules" && echo '{}' > "$prefix/node_modules/.package-lock.json"
    [ -z "$LINK_DATA_TO" ] || { mv "$HOME/.pdd-kit" "$LINK_DATA_TO" && ln -s "$LINK_DATA_TO" "$HOME/.pdd-kit"; } ;;
  *" ensure "*) [ -z "$NATIVE_FAILS" ] || { echo 'Load errors: ERR_DLOPEN_FAILED' >&2; exit 1; }
    if [ -n "$STALE_BUILD" ]; then echo "PDD Kit's native module loads, but it is older than its Rust sources. Rebuild it." >&2
    else echo "PDD Kit's native module loads." >&2; fi ;;
esac`;

const fakeGh = `
[ "$GH_HOST" = github.com ] || { echo "gh ran for GH_HOST=$GH_HOST" >> "$CALLS"; exit 3; }
case "$1 $2" in
  "auth token") [ -z "$GH_SIGNED_OUT" ] || exit 1; echo fake-token ;;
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
      [ -z "$ATTESTATION_FAILS" ] || { echo 'No matching certificate'; exit 1; }
      if [ -n "$bundle" ]; then grep -q "\\"attested\\": \\"\${identity##*@refs/tags/}\\"" "$bundle" || exit 1; fi
    fi ;;
  *) exit 2 ;;
esac`;

const fakeCurl = `
out=""; url=""; said=""; header=""
while [ $# -gt 0 ]; do
  case "$1" in
    -o) out="$2"; shift 2 ;;
    -w) said="$2"; shift 2 ;;
    --header) header="$2"; shift 2 ;;
    --retry|--proto) shift 2 ;;
    -*) shift ;;
    *) url="$1"; shift ;;
  esac
done
if [ -n "$header" ]; then
  [ "$header" = @- ] || exit 2
  case "$url" in https://api.github.com/repos/githubnext/pdd-kit/releases*) ;; *) exit 2 ;; esac
  IFS= read -r auth || exit 2
  case "$auth" in
    "Authorization: Bearer example-primary") echo "auth primary" >> "$CALLS" ;;
    "Authorization: Bearer example-secondary") echo "auth secondary" >> "$CALLS" ;;
    *) exit 2 ;;
  esac
  if [ -n "$AUTH_STATUS" ]; then printf %s "$AUTH_STATUS"; exit 0; fi
fi
case "$url" in
  https://github.com/githubnext/pdd-kit/releases/latest)
    [ "$said" = "%{redirect_url}" ] && [ -z "$LOOKUP_FAILS$NO_REDIRECT" ] || exit 7
    if [ -n "$REDIRECT" ]; then printf '%s' "$REDIRECT"
    elif [ -n "$LATEST" ]; then printf 'https://github.com/githubnext/pdd-kit/releases/tag/%s' "$LATEST"
    else printf 'https://github.com/githubnext/pdd-kit/releases'; fi ;;
  https://api.github.com/repos/githubnext/pdd-kit/releases/latest)
    [ -z "$LOOKUP_FAILS" ] || { printf 000; exit 7; }
    [ -z "$API_STATUS" ] || { printf %s "$API_STATUS"; exit 0; }
    if [ -n "$LATEST_NO_TAG" ]; then echo '{"name": "v0.9.0"}' > "$out"; code=200
    elif [ -n "$LATEST" ]; then printf '{"tag_name":"%s"}\\n' "$LATEST" > "$out"; code=200
    else echo '{"message":"Not Found"}' > "$out"; code=404; fi
    [ "$said" != "%{http_code}" ] || printf %s "$code" ;;
  "https://api.github.com/repos/githubnext/pdd-kit/releases?per_page=100")
    [ -z "$LOOKUP_FAILS" ] || exit 7
    printf '%s\\n' "$RELEASE_LIST" > "$out"
    printf 200 ;;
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
if (process.env.TRACE_CLI) appendFileSync(process.env.CALLS, process.argv[1] + "\\n");
if (process.env.GH_TOKEN || process.env.GITHUB_TOKEN) { appendFileSync(process.env.CALLS, "unexpected token\\n"); process.exit(42); }
if (process.argv[2] === "--version" && process.env.CLI_FAILS) { console.error("incompatible release"); process.exit(1); }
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

export const sha256 = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

/**
 * A temporary HOME, a checkout, two releases for linux-x64, linux-x64-musl and linux-arm64-musl, and the
 * fakes on a PATH with no real agent. With `gh: false` no gh is on the PATH at all: the system's folders are links to
 * each of their programs but gh.
 */
export function installWorld(root: string, { gh = true, latest = "v0.3.0", previous = "v0.2.0" } = {}) {
  // A home whose path has a space and letters outside ASCII.
  const home = join(root, "home Ñ é");
  const bin = join(root, "fakebin");
  const checkout = join(root, "pdd-kit");
  const releases = join(root, "releases");
  for (const folder of [home, bin, releases]) mkdirSync(folder, { recursive: true });
  fakePddKit(checkout, "0.1.0");
  let system = "/usr/bin:/bin";
  const tar = resolveProgram("tar", { PATH: system })!;
  for (const name of [previous, latest]) {
    const version = name.replace(/^v/, "");
    const unpacked = join(root, `unpacked-${version}`, "pdd-kit");
    fakePddKit(unpacked, version);
    const tag = join(releases, name);
    mkdirSync(tag);
    const files = ["linux-x64", "linux-x64-musl", "linux-arm64-musl"].map(platform => `pdd-kit-${version}-${platform}.tar.gz`);
    for (const file of files) execProgramSync(tar, ["-czf", join(tag, file), "-C", dirname(unpacked), "pdd-kit"], { env: { HOME: home, PATH: system } });
    // The release's attestation bundle, which the fake gh attestation verify --bundle accepts.
    files.push(`pdd-kit-${version}-provenance.sigstore.json`);
    writeFileSync(join(tag, files.at(-1)!), `{"attested": "${name}"}\n`);
    writeFileSync(join(tag, "SHA256SUMS"), files.map(file => `${sha256(join(tag, file))}  ${file}\n`).join(""));
  }
  fakeCommand(bin, "npm", fakeNpm);
  if (gh) fakeCommand(bin, "gh", fakeGh);
  fakeCommand(bin, "curl", fakeCurl);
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
    TMPDIR: root,
    PDD_KIT_TOOLS_HOME: join(home, ".pdd-kit", "tools"),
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
  const bash = resolveProgram("bash", { PATH: system })!;
  const result = (spawned: ReturnType<typeof spawnProgramSync>) => ({ status: spawned.status, out: `${spawned.stdout}${spawned.stderr}` });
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
    clearCalls: () => unlinkSync(calls),
    /** install.sh piped to bash, as the one-line install runs it. */
    pipe: (args: string[] = [], extra: Record<string, string> = {}, cwd = root) =>
      result(spawnProgramSync(bash, ["--norc", "--noprofile", "-s", "--", ...args], { cwd, env: env(extra), input: readFileSync(installer, "utf8"), encoding: "utf8" })),
    /** install.sh piped to bash, its output and errors in one stream, in the order a person sees them. */
    inOrder: (args: string[] = [], extra: Record<string, string> = {}) =>
      result(spawnProgramSync(bash, ["--norc", "--noprofile", "-c", 'exec 2>&1; exec bash --norc --noprofile -s -- "$@"', "bash", ...args], { cwd: root, env: env(extra), input: readFileSync(installer, "utf8"), encoding: "utf8" })),
    /** The environment that makes every node the installer starts say it runs on processor `arch`. */
    nodeArch: (arch: string) => ({ FAKE_NODE_ARCH: arch }),
    /** install.sh run from the checkout. */
    run: (args: string[] = [], extra: Record<string, string> = {}) =>
      result(spawnProgramSync(bash, ["--norc", "--noprofile", join(checkout, "scripts", "install.sh"), ...args], { env: env(extra), encoding: "utf8" })),
  };
}

/** The releases API's list of releases, newest first: each tag, and whether it is a prerelease. */
export function releaseList(...releases: [string, boolean][]) {
  return JSON.stringify(releases.map(([tag, prerelease]) => ({ tag_name: tag, draft: false, prerelease })));
}

export function pddKit(w: ReturnType<typeof installWorld>, ...args: string[]) {
  const env = { HOME: w.home, PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, CALLS: join(w.root, "calls.log") };
  return execProgramSync(programAt(w.command), args, { env, encoding: "utf8" }).trim();
}
