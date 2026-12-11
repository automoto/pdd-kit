import { test } from "node:test";
import assert from "node:assert/strict";

import { isArchiveUrl, isInsidePath, isPinnedSha256, takesArguments } from "../src/backends/artifact-rules.ts";

// What the archive installer took before its rules were proved: the regular expressions and the split they restate.
const insideByExpression = (path: string) => !/^[\\/]|^[A-Za-z]:|\\/.test(path) && path.split("/").every(part => part !== "" && part !== "..");
const pinByExpression = (sha256: string) => /^[0-9a-f]{64}$/.test(sha256);
const urlByExpression = (url: string) => /^(?:https|file):\/\//.test(url);

// Pieces that put each rule's every branch next to the characters on which UTF-16 and code points part: an astral
// character, each half of one alone, and a pair out of order.
const pieces = ["/", "\\", ".", "..", "...", "opt", "..cache", "a", "C", "z", "@", "[", "`", "{", ":", "C:", "0", "9", "f", "g", "F", "https://", "file://", "http://", "HTTPS://", " ", "\n", "\u{1F600}", "\uD800", "\uDC00", "\uDC00\uD800"];
const hex = "0123456789abcdef";

test("the archive installer's argument rules read every text as the regular expressions they replace did, astral characters and lone surrogates included", () => {
  let seed = 11;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
  const texts = ["", ".", "..", "./", "/", "\\", "C:", "c:x", "1:x", "opt/.", "./opt", "opt/../x", "..cache/x", "x/..y", "a\\b", "\u{1F600}/a", "a/\uD800"];
  for (let i = 0; i < 4000; i++) {
    let text = "";
    for (let j = next() % 7; j > 0; j--) text += pieces[next() % pieces.length];
    texts.push(text);
  }
  for (const text of texts) {
    assert.equal(isInsidePath(text), insideByExpression(text), JSON.stringify(text));
    assert.equal(isArchiveUrl(text), urlByExpression(text), JSON.stringify(text));
    assert.equal(isPinnedSha256(text), pinByExpression(text), JSON.stringify(text));
  }
  // Pins: 64 hex digits, then one character changed, dropped or added, some of them astral or half of one.
  for (let i = 0; i < 4000; i++) {
    let pin = "";
    for (let j = 0; j < 64; j++) pin += hex[next() % 16];
    const at = next() % 64;
    const odd = pieces[next() % pieces.length]!;
    for (const text of [pin, pin.slice(0, at) + odd + pin.slice(at + 1), pin.slice(0, at) + pin.slice(at + 1), pin.slice(0, at) + odd + pin.slice(at)]) {
      assert.equal(isPinnedSha256(text), pinByExpression(text), JSON.stringify(text));
      const url = urlByExpression(odd + "x") ? odd + "x" : "https://x";
      assert.equal(takesArguments(url, text, "opt", "."), urlByExpression(url) && pinByExpression(text), JSON.stringify(text));
    }
  }
});

test("the folder rule reads a path a million characters long in a loop, to its end and to its first refused part", () => {
  const long = "opt/".repeat(250_000) + "x";
  assert.equal(isInsidePath(long), true);
  assert.equal(isInsidePath(".." + long), insideByExpression(".." + long));
  assert.equal(isInsidePath(long + "/.."), false);
});
