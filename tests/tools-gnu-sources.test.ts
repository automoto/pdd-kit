import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { palLlvmDarwinX64 } from "../packages/core/src/backends/pulse-c/pal.ts";
import { fstarDarwinLibraries } from "../packages/core/src/backends/pulse-c/toolchain.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";

// GNU's own server sometimes doesn't answer a runner (macOS on Intel timed out connecting to ftp.gnu.org:443), so the
// tool set's builds fetch GMP's and libiconv's sources from it, or else from one mirror of it, the file checked against
// the same pinned SHA-256 either way.
const repo = fileURLToPath(new URL("..", import.meta.url));
const skip = process.platform === "win32" ? "the builds' fetches run in bash, as the macOS and Linux runners run them" : false;

const gmp = fstarDarwinLibraries.find(library => library.name === "gmp")!;
const libiconv = palLlvmDarwinX64.sources.find(source => source.file === "libiconv-1.18.tar.gz")!;

test("GMP's and libiconv's sources name GNU's server and one mirror of it, at the same path, both under the one pinned SHA-256", () => {
  for (const { url, mirror, sha256 } of [gmp, libiconv]) {
    const path = /^https:\/\/ftp\.gnu\.org\/(?:pub\/)?gnu\/(.+)$/.exec(url)?.[1];
    assert.ok(path, `${url} is on GNU's server`);
    assert.equal(mirror, `https://mirrors.kernel.org/gnu/${path}`);
    assert.match(sha256, /^[0-9a-f]{64}$/);
  }
  // What the builds read: F*'s GMP sources and libraries, and PAL's sources, each with its mirror beside it.
  const assigned = (printed: string, name: string) => new RegExp(`^${name}='([^']*)'$`, "m").exec(printed)?.[1];
  const fstar = (row: string) => execFileSync(process.execPath, [join(repo, "scripts/tools/fstar/pins.mjs"), row, "darwin-x64"], { encoding: "utf8" });
  assert.equal(assigned(fstar("sources"), "sources"), `gmp-6.3.0.tar.xz ${gmp.url} ${gmp.sha256} ${gmp.mirror}`);
  assert.equal(assigned(fstar("release"), "library_mirrors"), `gmp ${gmp.mirror}`);
  const pal = execFileSync(process.execPath, [join(repo, "scripts/tools/pal/pins.mjs"), repo], { encoding: "utf8" });
  assert.ok(assigned(pal, "PAL_SOURCES")?.split("\n").includes(`libiconv-1.18.tar.gz ${libiconv.url} ${libiconv.sha256} ${libiconv.mirror}`), assigned(pal, "PAL_SOURCES"));
});

/** A folder with a curl that can't reach GNU's server and serves `body` from any other URL, as the build calls curl. */
function offlineGnu(body: string): string {
  const dir = temporary("pdd-kit-gnu-mirror-");
  mkdirSync(join(dir, "bin"));
  writeFileSync(join(dir, "body"), body);
  writeFileSync(join(dir, "bin", "curl"), `#!/usr/bin/env bash
out=""; url=""
while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift 2 ;; -*) shift ;; *) url="$1"; shift ;; esac; done
printf '%s\\n' "$url" >>"${dir}/asked"
case "$url" in https://ftp.gnu.org/*) echo "curl: (28) Failed to connect to ftp.gnu.org port 443 after 75002 ms" >&2; exit 28 ;; esac
cp "${dir}/body" "$out"
`);
  chmodSync(join(dir, "bin", "curl"), 0o755);
  return dir;
}

const bash = (script: string, dir: string, env: Record<string, string> = {}) =>
  spawnSync("bash", ["--norc", "--noprofile", "-euo", "pipefail", "-c", script], { encoding: "utf8", env: { ...process.env, ...env, PATH: `${join(dir, "bin")}:${process.env.PATH}` } });

test("F*'s fetch takes a source from the mirror when GNU's server doesn't answer, checks the pinned SHA-256 and records GNU's URL, and stops with no mirror", { skip }, () => {
  const body = "gmp 6.3.0, as the mirror serves it\n";
  const sha256 = createHash("sha256").update(body).digest("hex");
  const dir = offlineGnu(body);
  const lib = join(repo, "scripts/tools/fstar/lib.sh");
  const fetch = (mirror: string) => bash(`here="$HERE"; PLATFORM=linux-x64; work="$WORK"; row=sources; . "$LIB"; fetch "gmp 6.3.0 source" "$URL" "$SHA" "$WORK/gmp.tar.xz" ${mirror ? '"$MIRROR"' : ""}`, dir,
    { HERE: join(repo, "scripts/tools/fstar"), WORK: dir, LIB: lib, URL: gmp.url, SHA: sha256, MIRROR: gmp.mirror });
  const fetched = fetch(gmp.mirror);
  assert.equal(fetched.status, 0, fetched.stderr);
  assert.equal(readFileSync(join(dir, "gmp.tar.xz"), "utf8"), body);
  assert.deepEqual(readFileSync(join(dir, "asked"), "utf8").trim().split("\n"), [gmp.url, gmp.mirror], "GNU's server first, then its mirror");
  assert.equal(readFileSync(join(dir, "inputs-sources.txt"), "utf8"), `gmp 6.3.0 source|${gmp.url}|sha256|${sha256}\n`, "the input is the pinned source, by its URL");
  // A file the mirror serves with another SHA-256 is refused.
  const wrong = offlineGnu("not gmp\n");
  const refused = bash(`here="$HERE"; PLATFORM=linux-x64; work="$WORK"; row=sources; . "$LIB"; fetch "gmp 6.3.0 source" "$URL" "$SHA" "$WORK/gmp.tar.xz" "$MIRROR"`, wrong,
    { HERE: join(repo, "scripts/tools/fstar"), WORK: wrong, LIB: lib, URL: gmp.url, SHA: sha256, MIRROR: gmp.mirror });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /isn't the pinned build/);
  // With no mirror, GNU's server not answering stops the fetch.
  const lone = offlineGnu(body);
  const stopped = bash(`here="$HERE"; PLATFORM=linux-x64; work="$WORK"; row=sources; . "$LIB"; fetch "gmp 6.3.0 source" "$URL" "$SHA" "$WORK/gmp.tar.xz"`, lone,
    { HERE: join(repo, "scripts/tools/fstar"), WORK: lone, LIB: lib, URL: gmp.url, SHA: sha256 });
  assert.notEqual(stopped.status, 0);
  assert.deepEqual(readFileSync(join(lone, "asked"), "utf8").trim().split("\n"), [gmp.url]);
});

test("PAL's source fetch takes libiconv's source from the mirror when GNU's server doesn't answer, with the pinned SHA-256", { skip }, () => {
  const body = "libiconv 1.18, as the mirror serves it\n";
  const sha256 = createHash("sha256").update(body).digest("hex");
  const dir = offlineGnu(body);
  const build = readFileSync(join(repo, "scripts/tools/pal/build.sh"), "utf8");
  const fetchPinned = /\nfetch_pinned\(\) \{[^\n]*\n(?:  [^\n]*\n)*\}\n/.exec(build)?.[0];
  assert.ok(fetchPinned, "build.sh defines fetch_pinned");
  const fetched = bash(`fail() { echo "$*" >&2; exit 1; }\n${fetchPinned}\nfetch_pinned "$OUT" "$URL" "$SHA" "$MIRROR"`, dir, { OUT: join(dir, "libiconv-1.18.tar.gz"), URL: libiconv.url, SHA: sha256, MIRROR: libiconv.mirror });
  assert.equal(fetched.status, 0, fetched.stderr);
  assert.equal(readFileSync(join(dir, "libiconv-1.18.tar.gz"), "utf8"), body);
  assert.deepEqual(readFileSync(join(dir, "asked"), "utf8").trim().split("\n"), [libiconv.url, libiconv.mirror]);
  const wrong = offlineGnu("not libiconv\n");
  const refused = bash(`fail() { echo "$*" >&2; exit 1; }\n${fetchPinned}\nfetch_pinned "$OUT" "$URL" "$SHA" "$MIRROR"`, wrong, { OUT: join(wrong, "libiconv-1.18.tar.gz"), URL: libiconv.url, SHA: sha256, MIRROR: libiconv.mirror });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /not the pinned/);
});
