import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { commitPart, linkPinsCommit } from "../src/plans/commit-link-rules.ts";

// The commit link rules as Node runs them, on values the proofs read another way. Node counts a link in UTF-16 code
// units, so an astral character takes two and a lone surrogate is one; whether a link names its commit, and which part
// of its path the commit is, must still be the answers of the regular expressions they replaced, with one change: a
// link that starts with two slashes is no root path, and names no commit.

/** A generator of the same values on every run. */
function generator(seed: number) {
  return (below: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * below);
  };
}

/** Whether a link names its commit, as the regular expressions linkPinsCommit replaced read it. */
function pinsBefore(target: string): boolean {
  if (target.startsWith("#") || (target.startsWith("/") && !target.startsWith("//")) || /^mailto:/i.test(target)) return true;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(target)) return false;
  if (URL.canParse(target)) {
    const parsed = new URL(target);
    const azureDevOps = /(?:^|\.)dev\.azure\.com$/i.test(parsed.hostname) || /\.visualstudio\.com$/i.test(parsed.hostname);
    if (azureDevOps && parsed.pathname.includes("/_git/")) {
      const version = parsed.searchParams.get("version");
      return version !== null && /^GC[0-9a-f]{7,40}$/i.test(version);
    }
  }
  const ref = /^https?:\/\/[^/\s]+\/(?:[^\s]*?\/)?(?:-\/)?(?:blob|src|tree|raw)\/([^/\s]+)\//i.exec(target)?.[1];
  return ref === undefined || /^[0-9a-f]{7,40}$/i.test(ref);
}

/** Whether a link names its commit, the URL standard's parts of it given to the rule, as plan-shape.ts gives them. */
function pins(target: string): boolean {
  const parsed = URL.canParse(target) ? new URL(target) : undefined;
  const version = parsed?.searchParams.get("version") ?? null;
  return linkPinsCommit(target, parsed !== undefined, parsed?.hostname ?? "", parsed?.pathname ?? "", version !== null, version ?? "");
}

/** The part of a link's path that is its commit, as the regular expressions commitPart replaced read it, or -1. */
function partBefore(host: string, parts: string[]): number {
  const gitlab = parts.indexOf("-");
  if (host === "github.com") return /^(?:blob|tree|raw)$/i.test(parts[3] ?? "") && parts.length > 5 ? 4 : -1;
  if (host === "bitbucket.org") return /^src$/i.test(parts[3] ?? "") && parts.length > 5 ? 4 : -1;
  return gitlab > 2 && /^(?:blob|tree|raw)$/i.test(parts[gitlab + 1] ?? "") && parts.length > gitlab + 3 ? gitlab + 2 : -1;
}

test("a link names its commit exactly when the regular expressions said so, astral characters and lone surrogates included", () => {
  const openings = ["https://", "HTTP://", "http://", "https:/", "ftp://", "mailto:", "MailTo:", "#", "/", "//", "./", "", "a+b.c:", "1a:"];
  const hosts = ["github.com", "gitlab.com", "dev.azure.com", "o.visualstudio.com", "x.dev.azure.com", "notdev.azure.com", "h", "", "😀.io"];
  const pieces = ["o/", "r/", "blob/", "tree/", "main/", "6b4e8c6/", "-/", "/", "blob/", "Blob/", "src/", "tree/", "raw/", "-/", "main/", "6b4e8c6/", "0123ABCD/", "abc123/", "a".repeat(41) + "/",
    "a.rs", "_git/", "?version=GC0123abc", "?version=GBmain", "?version=GB0123abc", "?version=gc0123abcd", "#L1", " ", "\u00a0", "\u2028", "😀", "\uD83D", "\uDE00", "é"];
  const next = generator(29);
  let compared = 0;
  for (let round = 0; round < 20000; round++) {
    // Most links open as a code host's file does, so the ref's every place is tried.
    const opening = next(4) ? ["https://", "HTTP://", "http://"][next(3)]! + hosts[next(hosts.length)]! + "/" : openings[next(openings.length)]!;
    const target = opening + Array.from({ length: next(8) }, () => pieces[next(pieces.length)]!).join("");
    assert.equal(pins(target), pinsBefore(target), JSON.stringify(target));
    compared++;
  }
  assert.equal(compared, 20000);
});

test("a link that starts with two slashes names no commit, where the regular expressions took it for a root path", () => {
  assert.equal(pins("//github.com/o/r/blob/main/a.rs"), false);
  assert.equal(pins("//github.com/o/r/blob/6b4e8c6/a.rs"), false);
  assert.equal(pins("/o/r/blob/main/a.rs"), true);
});

test("a link's commit part is the one the regular expressions found, on every host", () => {
  const hosts = ["github.com", "bitbucket.org", "gitlab.com", "example.org"];
  const words = ["", "o", "r", "-", "blob", "BLOB", "Tree", "raw", "src", "SRC", "main", "a.rs", "-x", "😀", "\uD83D"];
  const next = generator(5);
  for (let round = 0; round < 20000; round++) {
    const host = hosts[next(hosts.length)]!;
    const parts = ["", ...Array.from({ length: next(8) }, () => words[next(words.length)]!)];
    assert.equal(commitPart(host, parts), partBefore(host, parts), JSON.stringify({ host, parts }));
  }
});
