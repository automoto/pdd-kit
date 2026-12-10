import assert from "node:assert/strict";
import { describe, test } from "node:test";

import "./support/setup.ts";
import * as leanPins from "../src/backends/lean-kit/pins.ts";
import * as pulseCToolchain from "../src/backends/pulse-c/toolchain.ts";
import * as pulseCsharpSetup from "../src/backends/pulse-csharp/setup.ts";
import * as verusRelease from "../src/backends/verus/release.ts";

/**
 * The four pin tables this test reads, each module's exports as data, and the one command builder it runs: F*'s install,
 * which downloads the archives the table pins. Every other function is left alone.
 */
const tables: Record<string, Record<string, unknown>> = {
  "verus/release.ts": verusRelease,
  "lean-kit/pins.ts": leanPins,
  "pulse-c/toolchain.ts": pulseCToolchain,
  "pulse-csharp/setup.ts": pulseCsharpSetup,
  "pulse-c/toolchain.ts commands": { fstarInstallCommand: pulseCToolchain.fstarInstallCommand() },
};

/** The hosts pdd-kit downloads pinned tools from. A new host is a change to what pdd-kit trusts, made here on purpose. */
const allowedHosts = new Set([
  "github.com",
  "raw.githubusercontent.com",
  "static.rust-lang.org",
  "ftp.gnu.org",
  "builds.dotnet.microsoft.com",
  "opam.ocaml.org",
  "dot.net",
]);

/** Git sources a commit kept elsewhere in the tables selects: Verus is checked out at verusRelease.commit. */
const pinnedByCommit = new Map<string, string>([[verusRelease.verusSource, verusRelease.verusRelease.commit]]);

/**
 * The sources a tool's exact version selects what is taken from, each with how; only these count as pinned by a
 * version. Like the unpinned list, it only shrinks: an entry no tool's source names fails the test.
 */
const versionSources = new Map<string, string>([
  ["https://opam.ocaml.org", "opam's package repository: OCaml by its exact version, from the opam-repository commit palcsFStarBuild pins"],
  ["https://builds.dotnet.microsoft.com/dotnet/release-metadata/10.0/releases.json", ".NET's release index: the SDK and runtime by exact version, their archives by SHA-256"],
  ["https://github.com/ocaml/opam/releases/tag/2.3.0", "opam's release page for its exact version, whose binaries opamPin pins by SHA-256; never downloaded itself"],
]);

/**
 * URLs no pin covers yet, each with why. The list only shrinks: a URL that is pinned now, or gone, fails the test until
 * its entry is deleted, and a new unpinned URL fails it until it is pinned.
 */
const unpinned = new Map<string, string>([
  ["https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3_solver-5.3.0.0-py3-none-manylinux_2_27_x86_64.whl", "pal-csharp's Z3 5.3.0 for linux-x64 has no SHA-256 yet"],
  ["https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3-5.3.0-arm64-glibc-2.38.zip", "pal-csharp's Z3 5.3.0 for linux-arm64 has no SHA-256 yet"],
  ["https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3-5.3.0-x64-osx-13.3.zip", "pal-csharp's Z3 5.3.0 for darwin-x64 has no SHA-256 yet"],
  ["https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3-5.3.0-arm64-osx-13.3.zip", "pal-csharp's Z3 5.3.0 for darwin-arm64 has no SHA-256 yet"],
  ["https://dot.net/v1/dotnet-install.sh", "the .NET install script runs as fetched, with no SHA-256 checked"],
]);

const commit = /^[0-9a-f]{40}$/;
const sha256 = /^[0-9a-f]{64}$/;
const sha512 = /^[0-9a-f]{128}$/;
/**
 * A tool's version, as the tables write it: a full commit, or an exact version (digits and dots, with an optional `-`
 * pre-release and `+` build part) and, after `, `, only a description. `1.2.3 - 2.0.0`, `^1.2.0` and `1.x` aren't.
 */
const toolVersion = (version: unknown) => typeof version === "string" && (commit.test(version) || /^v?\d+(\.\d+)+(-[0-9A-Za-z.]+)?(\+[0-9A-Za-z.]+)?(, .*)?$/s.test(version));
/** The URLs in `text`: a shell pattern a command matches a URL against, such as `https://github.com/Z3Prover/*`, is none. */
const urlsIn = (text: string) => (text.match(/https?:\/\/[^\s"'`)(${}|]+/g) ?? []).map(url => url.replace(/[;,.]+$/, "")).filter(url => !url.includes("*"));
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
/** A git repository, which a commit selects a checkout of: a `.git` URL, or a GitHub repository's own page. */
const gitRepository = (url: string) => url.endsWith(".git") || /^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(url);
/**
 * Whether the object `parent` pins the URL it holds at `key`: by the digest of that very file (its `sha256` beside a
 * `url`, or its own entry in `checksums`); by the commit that selects a git repository's checkout (beside it, or as the
 * version of the tool it is the source of); or, for a tool's source `resolvers` names, by the tool's exact version.
 */
function pinnedBy(parent: Record<string, unknown>, key: string, url: string, resolvers: ReadonlyMap<string, string>): boolean {
  if (key === "url" && typeof parent.sha256 === "string" && sha256.test(parent.sha256)) return true;
  if (isRecord(parent.checksums) && typeof parent.checksums[key] === "string" && sha256.test(parent.checksums[key])) return true;
  const source = typeof parent.tool === "string" && key === "source";
  if (gitRepository(url) && ((typeof parent.commit === "string" && commit.test(parent.commit)) || (source && typeof parent.version === "string" && commit.test(parent.version)))) return true;
  return source && resolvers.has(url) && toolVersion(parent.version);
}

interface Found { where: string; url: string }

/**
 * What is wrong with `tables`, one line each: a commit, SHA-256 or SHA-512 field of the wrong form; a tool's version
 * that is neither a full commit nor exact; a URL that isn't https from an allowed host, or that no pin covers and no
 * entry of `exceptions` names; and an entry of `exceptions` no unpinned URL needs. A URL in a command, or anywhere
 * else, is covered when the tables pin the same URL (pinnedBy), or `byCommit` names it with its commit; this says the
 * tables cover it, not that the command checks the pin.
 */
function problems(tables: Record<string, Record<string, unknown>>, exceptions: ReadonlyMap<string, string>, byCommit: ReadonlyMap<string, string>, resolvers: ReadonlyMap<string, string>): string[] {
  const found: string[] = [];
  const pinned = new Set<string>();
  const resolved = new Set<string>();
  const urls: Found[] = [];
  const walk = (value: unknown, where: string, key: string, parent: Record<string, unknown> | undefined, digest: "sha256" | "sha512" | undefined) => {
    if (typeof value === "string") {
      if (digest === "sha256" && !sha256.test(value)) found.push(`${where} is no SHA-256: ${value}`);
      if (digest === "sha512" && !sha512.test(value)) found.push(`${where} is no SHA-512: ${value}`);
      if (/^(commit|head|merged)$/.test(key) && !commit.test(value)) found.push(`${where} is no full commit: ${value}`);
      for (const url of urlsIn(value)) {
        urls.push({ where, url });
        if (parent !== undefined && pinnedBy(parent, key, url, resolvers)) pinned.add(url);
        if (parent !== undefined && typeof parent.tool === "string" && key === "source" && resolvers.has(url)) resolved.add(url);
      }
      return;
    }
    if (Array.isArray(value)) value.forEach((item, index) => walk(item, `${where}[${index}]`, key, parent, digest));
    else if (isRecord(value)) {
      if (typeof value.tool === "string" && !toolVersion(value.version)) found.push(`${where}.version is neither a full commit nor an exact version: ${String(value.version)}`);
      for (const [name, field] of Object.entries(value)) {
        walk(field, `${where}.${name}`, name, value, /sha512/i.test(name) ? "sha512" : /sha256|checksums/i.test(name) ? "sha256" : digest);
      }
    }
  };
  for (const [file, exports] of Object.entries(tables)) for (const [name, value] of Object.entries(exports)) walk(value, `${file} ${name}`, name, undefined, undefined);
  for (const [url, pin] of byCommit) {
    if (!commit.test(pin)) found.push(`${url} is pinned by ${pin}, which is no full commit`);
    pinned.add(url);
  }
  const needed = new Set<string>();
  for (const { where, url } of urls) {
    const parsed = URL.parse(url);
    if (parsed?.protocol !== "https:") found.push(`${where} names ${url}, which isn't https`);
    else if (!allowedHosts.has(parsed.hostname)) found.push(`${where} names ${url}, whose host ${parsed.hostname} isn't one pdd-kit downloads pins from`);
    if (pinned.has(url)) continue;
    if (exceptions.has(url)) needed.add(url);
    else found.push(`${where} names ${url}, which no SHA-256 or commit pins`);
  }
  for (const [url, why] of exceptions) if (!needed.has(url)) found.push(`the unpinned list names ${url} (${why}), which is pinned now or gone: delete its entry`);
  for (const [url, why] of resolvers) if (!resolved.has(url)) found.push(`the version sources name ${url} (${why}), which no tool's source is: delete its entry`);
  return found;
}

describe("verus/release.ts, lean-kit/pins.ts, pulse-c/toolchain.ts and pulse-csharp/setup.ts", () => {
  test("pin every URL they name by a digest, a commit that selects it, or a tool's exact version, but the listed unpinned URLs", () => {
    assert.deepEqual(problems(tables, unpinned, pinnedByCommit, versionSources), []);
  });

  test("a check of them refuses bad digests and commits, version ranges, http, an unknown host, and URLs nothing pins", () => {
    const zeros = "0".repeat(64);
    const bad = {
      "bad.ts": {
        archive: { url: "https://github.com/a/b/releases/download/v1/b.tar.gz", sha256: "0".repeat(63) },
        range: { tool: "b", version: "1.2.3 - 2.0.0", source: "https://opam.ocaml.org" },
        caret: { tool: "b", version: "^1.2.0", source: "https://opam.ocaml.org" },
        source: { url: "https://github.com/a/b.git", commit: "0123456" },
        plain: { url: "http://github.com/a/b/c.zip", sha256: zeros },
        elsewhere: { url: "https://example.org/c.zip", sha256: zeros },
        empty: { archive: "https://github.com/a/b/releases/download/v1/empty.zip", checksums: {} },
        inside: { archive: "https://github.com/a/b/releases/download/v1/inside.zip", checksums: { "fstar.exe": zeros } },
        tagged: "https://github.com/a/b/releases/download/0123456789abcdef0123456789abcdef01234567/tagged.zip",
        versioned: { tool: "b", version: "1.2.3", source: "https://github.com/a/b/releases/download/v1.2.3/b.zip" },
        page: { commit: "0123456789abcdef0123456789abcdef01234567", source: "https://github.com/a/b/releases/tag/v1" },
        query: { tool: "b", version: "1.2.3", source: "https://ftp.gnu.org/gnu/example/archive.tar.gz?download=1" },
        checkout: { tool: "b", version: "1.2.3", source: "https://github.com/a/b.git" },
        resolved: { tool: "b", version: "1.2.3", source: "https://opam.ocaml.org" },
      },
    };
    assert.deepEqual(problems(bad, new Map(), new Map(), new Map([["https://opam.ocaml.org", "a registry"], ["https://example.org/index.json", "an index"]])), [
      `bad.ts archive.sha256 is no SHA-256: ${"0".repeat(63)}`,
      "bad.ts range.version is neither a full commit nor an exact version: 1.2.3 - 2.0.0",
      "bad.ts caret.version is neither a full commit nor an exact version: ^1.2.0",
      "bad.ts source.commit is no full commit: 0123456",
      "bad.ts archive.url names https://github.com/a/b/releases/download/v1/b.tar.gz, which no SHA-256 or commit pins",
      "bad.ts source.url names https://github.com/a/b.git, which no SHA-256 or commit pins",
      "bad.ts plain.url names http://github.com/a/b/c.zip, which isn't https",
      "bad.ts elsewhere.url names https://example.org/c.zip, whose host example.org isn't one pdd-kit downloads pins from",
      "bad.ts empty.archive names https://github.com/a/b/releases/download/v1/empty.zip, which no SHA-256 or commit pins",
      "bad.ts inside.archive names https://github.com/a/b/releases/download/v1/inside.zip, which no SHA-256 or commit pins",
      "bad.ts tagged names https://github.com/a/b/releases/download/0123456789abcdef0123456789abcdef01234567/tagged.zip, which no SHA-256 or commit pins",
      "bad.ts versioned.source names https://github.com/a/b/releases/download/v1.2.3/b.zip, which no SHA-256 or commit pins",
      "bad.ts page.source names https://github.com/a/b/releases/tag/v1, which no SHA-256 or commit pins",
      "bad.ts query.source names https://ftp.gnu.org/gnu/example/archive.tar.gz?download=1, which no SHA-256 or commit pins",
      "bad.ts checkout.source names https://github.com/a/b.git, which no SHA-256 or commit pins",
      "the version sources name https://example.org/index.json (an index), which no tool's source is: delete its entry",
    ]);
  });

  test("a check of them lets a listed URL stand only while it is unpinned, and covers a command's URL only when the tables pin the same URL", () => {
    const pinnedUrl = "https://github.com/a/b/releases/download/v1/b.tar.gz";
    const table = {
      "t.ts": {
        archive: { archive: pinnedUrl, checksums: { archive: "0".repeat(64), "b.exe": "1".repeat(64) } },
        install: { argv: ["sh", "-c", `case "$1" in (https://github.com/a/*|https://dot.net/*) ;; esac; curl -fsSL ${pinnedUrl} -o b.tar.gz; curl -fsSL https://dot.net/v1/x.sh | sh`] },
      },
    };
    assert.deepEqual(problems(table, new Map([["https://dot.net/v1/x.sh", "a script run as fetched"]]), new Map(), new Map()), []);
    assert.deepEqual(problems(table, new Map([["https://dot.net/v1/x.sh", "a script run as fetched"], [pinnedUrl, "once unpinned"]]), new Map(), new Map()), [
      `the unpinned list names ${pinnedUrl} (once unpinned), which is pinned now or gone: delete its entry`,
    ]);
  });
});
