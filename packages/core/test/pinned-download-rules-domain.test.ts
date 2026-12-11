import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";

import { fetchTakesArguments, isPinnedSha512, matchesPin, pinnedInstallLines, verifiedDownloadLines, wrongDigests } from "../src/backends/pinned-download-rules.ts";
import { apalachePin, tlaToolsPin, verifiedDownload } from "../src/backends/tla/pins.ts";
import { shellQuote } from "../src/shell-lines.ts";
import { temporary } from "./support/hermetic.ts";

// The pinned download rules' proof reads a string as Lean's, a list of Unicode characters, which holds every
// well-formed string, astral characters included, and no lone surrogate. JavaScript's + joins UTF-16 code units, which
// agrees with Lean's ++ on every well-formed string. These check the contracts in Node on strings the proof can't hold:
// lone and reversed surrogates, as well as astral characters, quotes, `$`, newlines and the empty word.
const words = ["", "a.jar", "'a b'", "\"$x\"", "$(x)", "\n", "😀", "\uD83D", "\uDE00", "\uDE00\uD83D", "e\u0301", "x".repeat(4096)];

const scratch: string[] = [];
after(() => {
  for (const folder of scratch) rmSync(folder, { recursive: true, force: true });
});

test("the pinned download rules keep their contracts in Node on edge words, lone surrogates included", () => {
  for (const part of words) {
    for (const url of words) {
      const file = `${part}!`;
      const lines = verifiedDownloadLines(part, file, url, "00");
      assert.deepEqual(lines, [
        "curl -sSfL --retry 3 -o " + part + " " + url,
        "sum=$( (sha256sum " + part + " 2>/dev/null || shasum -a 256 " + part + ") | cut -d' ' -f1)",
        "if [ \"$sum\" != 00 ]; then echo " + file + "\" from \"" + url + "\" has sha256 $sum, not the pinned 00\" >&2; rm -f " + part + "; exit 1; fi",
        "mv " + part + " " + file,
      ], JSON.stringify([part, url]));
      const install = pinnedInstallLines(part, file, url, "00", [url, part]);
      assert.deepEqual(install, ["set -eu", ...lines, url, part], JSON.stringify([part, url]));
    }
  }
  for (const found of words) for (const pinned of words) {
    assert.equal(matchesPin(true, found, pinned), found === pinned);
    assert.equal(matchesPin(false, found, pinned), false);
  }
});

test("the fetch's rules keep their contracts in Node on edge words, lone surrogates included", () => {
  const sha256 = "0".repeat(64);
  const sha512 = "0".repeat(128);
  for (const word of words) {
    // A URL starts with https:// as eight UTF-16 units exactly when it does as eight characters.
    assert.equal(fetchTakesArguments(`https://${word}`, "out", sha256, "", false), true, JSON.stringify(word));
    assert.equal(fetchTakesArguments(`${word}https://`, "out", sha256, "", false), word === "", JSON.stringify(word));
    assert.equal(fetchTakesArguments("https://", word, sha256, "", false), word !== "", JSON.stringify(word));
    // No edge word is one hex digit, so one in a digest's last place, whatever its length in UTF-16, breaks the digest.
    assert.equal(fetchTakesArguments("https://", "out", sha256.slice(1) + word, "", false), false, JSON.stringify(word));
    assert.equal(fetchTakesArguments("https://", "out", sha256, sha512.slice(1) + word, true), false, JSON.stringify(word));
    assert.equal(isPinnedSha512(sha512.slice(1) + word), false, JSON.stringify(word));
  }
  for (const found of words) for (const pinned of words) {
    const wrong = found === pinned ? [] : ["sha256", "sha512"];
    assert.deepEqual(wrongDigests(found, pinned, found, pinned, true), wrong, JSON.stringify([found, pinned]));
    assert.deepEqual(wrongDigests(found, pinned, found, pinned, false), wrong.slice(0, 1), JSON.stringify([found, pinned]));
  }
});

/** The download lines tla/pins.ts wrote before the rule moved, kept to compare the rule's lines with them. */
const before = (file: string, url: string, sha256: string) => [
  `curl -sSfL --retry 3 -o ${shellQuote(`${file}.part`)} ${shellQuote(url)}`,
  `sum=$( (sha256sum ${shellQuote(`${file}.part`)} 2>/dev/null || shasum -a 256 ${shellQuote(`${file}.part`)}) | cut -d' ' -f1)`,
  `if [ "$sum" != ${sha256} ]; then echo "${file} from ${url} has sha256 $sum, not the pinned ${sha256}" >&2; rm -f ${shellQuote(`${file}.part`)}; exit 1; fi`,
  `mv ${shellQuote(`${file}.part`)} ${shellQuote(file)}`,
];

/** What `line`, the check of a download whose SHA-256 is `1234`, prints and exits with, run in a folder of its own. */
function checkRun(line: string, part: string): { status: number | null; stderr: string; removed: boolean } {
  const folder = temporary("pdd-kit-pinned-download-");
  scratch.push(folder);
  writeFileSync(join(folder, part), "not the pinned file");
  const run = spawnSync("sh", ["-c", `sum=1234\n${line}`], { cwd: folder, encoding: "utf8" });
  return { status: run.status, stderr: run.stderr, removed: !existsSync(join(folder, part)) };
}

test("the TLA+ tools jar's and Apalache's downloads are what tla/pins.ts ran before the rule: the same lines, and a check that prints the same message", { skip: process.platform === "win32" ? "the download lines are POSIX shell" : false }, () => {
  for (const [file, pin] of [["tla2tools.jar", tlaToolsPin], ["apalache.tgz", apalachePin]] as const) {
    const now = verifiedDownload(file, pin.url, pin.sha256);
    const then = before(file, pin.url, pin.sha256);
    assert.deepEqual([now[0], now[1], now[3]], [then[0], then[1], then[3]], file);
    assert.deepEqual(checkRun(now[2]!, `${file}.part`), checkRun(then[2]!, `${file}.part`), file);
    assert.deepEqual(checkRun(now[2]!, `${file}.part`), { status: 1, stderr: `${file} from ${pin.url} has sha256 1234, not the pinned ${pin.sha256}\n`, removed: true }, file);
  }
});

test("a download whose SHA-256 isn't the pin says so with its name and address as they are, removes it and exits 1, and runs nothing they hold", { skip: process.platform === "win32" ? "the download lines are POSIX shell" : false }, () => {
  const file = "$(touch ran) a.jar";
  const url = "file:///x/`touch ran`/$HOME";
  const folder = temporary("pdd-kit-pinned-download-");
  scratch.push(folder);
  writeFileSync(join(folder, `${file}.part`), "not the pinned file");
  const run = spawnSync("sh", ["-c", `sum=1234\n${verifiedDownload(file, url, "0".repeat(64))[2]}`], { cwd: folder, encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.equal(run.stderr, `${file} from ${url} has sha256 1234, not the pinned ${"0".repeat(64)}\n`);
  assert.equal(existsSync(join(folder, `${file}.part`)), false, "the download is removed");
  assert.equal(existsSync(join(folder, "ran")), false, "nothing the name or the address holds runs");
});
