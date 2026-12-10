import { test } from "node:test";
import assert from "node:assert/strict";

import { isFolderName, isFullCommit, isLinkEntry, isPinnedCheckout } from "../src/backends/source-rules.ts";

// The source rules are proved on strings of Unicode characters, while JavaScript holds UTF-16 code units. These checks
// read each rule's contract as JavaScript and hold the rule to it on texts where the two readings could part: astral
// characters, lone surrogates, surrogates out of order and combining marks. Every character a contract accepts is ASCII.

const edge = ["\u{1F600}", "\uD83D", "\uDE00", "\uDE00\uD83D", "\u{10FFFF}", "\u00e9", "e\u0301", "\u0000", "\u00a0"];
const chars = (text: string) => Array.from({ length: text.length }, (_, k) => text.slice(k, k + 1));
const letterOrDigit = (c: string) => c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9");
const folderChar = (c: string) => letterOrDigit(c) || c === "." || c === "_" || c === "+" || c === "-";
const lowerHex = (c: string) => c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f");
const commit = "0123456789abcdef0123456789abcdef01234567";

test("the folder name rule keeps its contract on names holding astral characters, lone surrogates and combining marks", () => {
  for (const c of edge) {
    for (const name of [c, `v1${c}`, `${c}v1`, `a${c}b`, `${c}${c}`]) {
      const contract = name.length >= 1 && letterOrDigit(name.slice(0, 1)) && chars(name).every(folderChar) && name.indexOf("..") < 0;
      assert.equal(isFolderName(name), contract, JSON.stringify(name));
      assert.equal(contract, false, JSON.stringify(name));
    }
  }
});

test("the checkout rule keeps its contract on HEADs and origins holding astral characters and lone surrogates", () => {
  const repository = "https://example.org/tool.git";
  for (const c of edge) {
    for (const head of [commit.slice(0, 39) + c, c + commit.slice(1), commit.slice(0, 38) + c]) {
      const full = head.length === 40 && chars(head).every(lowerHex);
      assert.equal(isFullCommit(head), full, JSON.stringify(head));
      assert.equal(isPinnedCheckout(head, false, "", repository, repository), full, JSON.stringify(head));
    }
    for (const origin of [`${repository}${c}`, `${c}${repository}`]) {
      assert.equal(isPinnedCheckout(commit, true, commit, origin, repository), origin === repository, JSON.stringify(origin));
      assert.equal(isPinnedCheckout(commit, true, commit, origin, origin), true, JSON.stringify(origin));
    }
  }
});

test("the link entry rule keeps its contract on entries starting with astral characters or lone surrogates", () => {
  for (const c of edge) {
    for (const entry of [`${c}120000 blob x\ta`, `120000${c}blob x\ta`, `12000${c} blob x\ta`]) {
      assert.equal(isLinkEntry(entry), entry.slice(0, 7) === "120000 ", JSON.stringify(entry));
    }
  }
});
