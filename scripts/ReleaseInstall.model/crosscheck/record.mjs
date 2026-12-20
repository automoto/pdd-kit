import assert from "node:assert/strict";
import { lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { temporary } from "../../../packages/core/test/support/hermetic.ts";
import { dirname, join } from "node:path";
import { fakeCommand, installWorld, pddKit, releaseList, sha256 } from "../../../tests/support/install-world.ts";

const releases = "https://github.com/githubnext/pdd-kit/releases";
const api = "https://api.github.com/repos/githubnext/pdd-kit/releases";
const metadata = new Map([[`${api}/latest`, "latest"], [`${api}?per_page=100`, "list"]]);
const signer = "https://github.com/githubnext/pdd-kit/.github/workflows/release.yml@refs/tags/";
const version = tag => tag.replace(/^v/, "");
const archive = tag => `pdd-kit-${version(tag)}-linux-x64.tar.gz`;
const bundle = tag => `pdd-kit-${version(tag)}-provenance.sigstore.json`;

function configure(w, tag, { path, auth, fault, verifier, mode }) {
  const args = [];
  const env = { TRACE_CLI: "1" };
  if (path === "pin") args.push("--version", tag);
  if (path === "preview") args.push("--prerelease");
  if (mode !== "normal") args.push("--minimal");
  if (mode === "dry") args.push("--dry-run");
  if (path === "api" || path === "outage") env.NO_REDIRECT = "1";
  if (path === "outage") env.API_STATUS = "429";
  if (path === "invalid") env.REDIRECT = `${releases}/tag/0.3.0-rc..1`;
  if (path === "missing" || path === "preview") {
    env.LATEST = path === "missing" ? "" : "0.3.0";
    env.RELEASE_LIST = releaseList(["tools-lean", true], [tag, true]);
  }
  if (auth === "primary" || auth === "secondary") env.GITHUB_TOKEN = "example-secondary";
  if (auth === "primary" || auth === "stale") env.GH_TOKEN = "example-primary";
  if (auth === "stale") env.AUTH_STATUS = "401";
  if (verifier === "old") env.GH_OLD = "1";
  if (fault === "conflict") {
    mkdirSync(dirname(w.command), { recursive: true });
    writeFileSync(w.command, "owned by the user");
  }
  if (fault === "swap") fakeCommand(w.bin, "mv", `
case "$1" in */app.new-*/pdd-kit) exit 1 ;; esac
exec /bin/mv "$@"`);
  if (fault === "runtime") env.NODE_OPTIONS = "--no-experimental-strip-types";
  if (fault === "verify") env.ATTESTATION_FAILS = "1";
  if (fault === "npm") env.NPM_FAILS = "1";
  if (fault === "native") env.NATIVE_FAILS = "1";
  if (fault === "cli") env.CLI_FAILS = "1";
  if (fault === "setup") env.SETUP_FAILS = "1";
  const dir = join(w.releases, tag);
  if (fault === "unpack") {
    const file = join(dir, archive(tag));
    const digest = sha256(file);
    writeFileSync(file, "not an archive");
    const sums = join(dir, "SHA256SUMS");
    writeFileSync(sums, readFileSync(sums, "utf8").replace(digest, sha256(file)));
  }
  if (fault === "download") rmSync(join(dir, archive(tag)));
  if (["unlisted", "digest", "bundle"].includes(fault)) {
    const file = fault === "bundle" ? bundle(tag) : archive(tag);
    const sums = join(dir, "SHA256SUMS");
    const line = `${sha256(join(dir, file))}  ${file}\n`;
    const original = readFileSync(sums, "utf8");
    assert.ok(original.includes(line));
    writeFileSync(sums, original.replace(line, fault === "unlisted" ? "" : `${"0".repeat(64)}  ${file}\n`));
  }
  if (verifier === "online" || verifier === "absent") {
    const sums = join(dir, "SHA256SUMS");
    writeFileSync(sums, readFileSync(sums, "utf8").replace(/^.*provenance.*$/m, ""));
    if (verifier === "absent") env.GH_SIGNED_OUT = "1";
  }
  return { args, env };
}

function observe(calls, app, verifier) {
  const events = [];
  let staging, archiveVersion;
  for (let i = 0; i < calls.length; i++) {
    const call = calls[i];
    if (["uname -s", "ldd --version", "gh attestation verify --help"].includes(call)) continue;
    if (call.startsWith("mv ")) continue;
    if (call === "gh auth token --hostname github.com") {
      assert.ok(["online", "absent"].includes(verifier));
      continue;
    }
    if (call.startsWith("curl ")) {
      const url = call.split(" ").at(-1);
      assert.equal(call.match(/https?:\/\//g)?.length, 1);
      const endpoint = metadata.get(url);
      if (endpoint) {
        let credential = "public";
        if (call.includes(" --header ")) {
          assert.ok(call.includes(" --header @- "));
          assert.doesNotMatch(call, / --location| -[^ ]*L/);
          const auth = calls[++i];
          assert.match(auth, /^auth (primary|secondary)$/);
          credential = auth.slice(5);
        }
        events.push(`${endpoint}:${credential}`);
        continue;
      }
      assert.ok(!call.includes(" --header "));
      if (url === `${releases}/latest`) {
        assert.match(call, / -[a-zA-Z]*I[a-zA-Z]* /);
        events.push("web");
        continue;
      }
      const download = call.match(/ -o (.+) https:\/\/github\.com\/githubnext\/pdd-kit\/releases\/download\/([^/ ]+)\/([^/ ]+)$/);
      assert.ok(download, `Unexpected download: ${call}`);
      const [, destination, tag, file] = download;
      if (file === "SHA256SUMS") {
        staging = dirname(destination);
        assert.ok(staging.startsWith(`${app}.new-`));
        events.push(`sums:${tag}`);
      } else if (file === archive(tag)) {
        archiveVersion = version(tag);
        events.push(`archive:${tag}`);
      } else {
        assert.equal(file, bundle(tag));
        events.push(`bundle:${tag}`);
      }
      assert.equal(destination, join(staging, file));
    } else if (call.startsWith("gh attestation verify ")) {
      const identity = call.match(/ --cert-identity (\S+)/)?.[1];
      assert.ok(identity?.startsWith(signer), `Unexpected identity: ${call}`);
      const tag = identity.slice(signer.length);
      const proof = verifier === "online" ? "" : ` --bundle ${join(staging, bundle(tag))}`;
      assert.equal(call, `gh attestation verify ${join(staging, archive(tag))} -R githubnext/pdd-kit --cert-identity ${identity}${proof}`);
      events.push(`verify:${tag}`);
    } else if (call.startsWith("npm ")) {
      assert.ok(call.startsWith(`npm --prefix ${join(staging, "pdd-kit")} `));
      if (call.includes(" ci --omit=dev --ignore-scripts ")) events.push("npm");
      else {
        assert.ok(call.endsWith(" ensure --workspace @githubnext/pdd-kit-natives"));
        events.push("native");
      }
    } else if (call === `pdd-kit ${archiveVersion} --version`) {
      assert.equal(calls[++i], join(staging, "pdd-kit", "bin", "pdd-kit.mjs"));
      events.push("cli");
    } else if (call === `pdd-kit ${archiveVersion} setup`) {
      assert.equal(calls[++i], join(app, "bin", "pdd-kit.mjs"));
      events.push("setup");
    } else assert.fail(`Unexpected installer call: ${call}`);
  }
  return events;
}

function live(w, tag, conflict = false) {
  if (conflict) assert.equal(readFileSync(w.command, "utf8"), "owned by the user");
  const app = lstatSync(w.app, { throwIfNoEntry: false });
  if (!app) {
    if (!conflict) assert.equal(lstatSync(w.command, { throwIfNoEntry: false }), undefined);
    return "none";
  }
  assert.ok(app.isDirectory());
  const manifest = JSON.parse(readFileSync(join(w.app, "package.json"), "utf8"));
  const { files } = JSON.parse(readFileSync(join(w.app, ".pdd-kit-installer"), "utf8"));
  for (const file of ["package.json", "bin/pdd-kit.mjs", "node_modules/.package-lock.json"]) {
    assert.equal(files[file], `sha256:${sha256(join(w.app, file))}`);
  }
  assert.ok(lstatSync(w.command).isFile());
  if (!conflict) assert.equal(pddKit(w, "--version"), `pdd-kit ${manifest.version} --version`);
  if (manifest.version === "0.2.0") return "old";
  assert.equal(manifest.version, version(tag));
  return "new";
}

export function record(input) {
  assert.equal(input.host, "bash");
  const root = temporary("pdd-kit-release-");
  try {
    const tag = input.path === "pin" ? "v0.3.0" : ["missing", "preview"].includes(input.path) ? "0.3.0-rc.1" : "0.3.0";
    const w = installWorld(root, { latest: tag });
    if (input.old) {
      const seed = w.pipe(["--version", "v0.2.0", "--minimal"]);
      assert.equal(seed.status, 0, seed.out);
      assert.equal(live(w, tag), "old");
      w.clearCalls();
    }
    const { args, env } = configure(w, tag, input);
    const { status, out } = w.pipe(args, env);
    assert.notEqual(status, null);
    const calls = w.calls();
    assert.ok(!/example-(primary|secondary)|fake-token/.test([out, ...calls].join("\n")), "Token exposed in output or arguments");
    const events = observe(calls, w.app, input.verifier);
    const warned = /^warning: .*'s build provenance wasn't checked,/m.test(out);
    return { input, events, result: status === 0 ? "ok" : "error", live: live(w, tag, input.fault === "conflict"), warned };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
