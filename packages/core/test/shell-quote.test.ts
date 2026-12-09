import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

import { shQuote } from "../src/shell-words.ts";
import { shellQuote } from "../src/workflows/lib/processes.ts";

/** How shellQuote wrote a word before it called the proved quoter, as the reference it must still equal. */
const previousShellQuote = (word: string) => /^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replace(/'/g, `'\\''`)}'`;

const pieces = ["", "a", "Z", "0", "_", "@", "%", "+", "=", ":", ",", ".", "/", "-", "'", "\\", "\"", "$", " ", "\n", "\t", "~", "*", "?", "[", "`", "!", "#", "&", ";", "|", "<", "(", "\u00e9", "\u0130", "\u0131", "\u{1F600}"];

/** Every word of up to three pieces, sampled every `step`, so plain words and words that need quotes both appear. */
function words(step: number): string[] {
  const all: string[] = [];
  let layer = [""];
  for (let length = 1; length <= 3; length++) {
    layer = layer.flatMap(prefix => pieces.map(piece => prefix + piece));
    all.push(...layer);
  }
  return [...new Set(all)].filter((_, index) => index % step === 0);
}

const corpus = words(5);

test("shellQuote writes every word exactly as it did before, and a word that needs quotes exactly as the proved shQuote writes it", () => {
  let quoted = 0;
  for (const word of corpus) {
    assert.equal(shellQuote(word), previousShellQuote(word), JSON.stringify(word));
    if (shellQuote(word) !== word) {
      quoted++;
      assert.equal(shellQuote(word), shQuote(word), JSON.stringify(word));
    }
  }
  assert.ok(quoted > 0 && quoted < corpus.length, "the corpus holds plain words and words that need quotes");
});

const posix = process.platform === "win32" ? "the words are read by a POSIX shell" : false;
const shells = [["/bin/sh"], ["/usr/bin/dash"], ["/bin/bash", "--norc", "--noprofile"], ["/bin/bash", "--norc", "--noprofile", "--posix"]]
  .filter(([program]) => spawnSync(program!, ["-c", "exit 0"]).status === 0);

test("each POSIX shell reads every word shellQuote writes, as an argument, back as exactly that word", { skip: posix }, () => {
  assert.ok(shells.length > 0);
  const values = corpus.filter(word => word !== "");
  const script = values.map(word => `printf '%s\\000' ${shellQuote(word)}`).join("\n");
  for (const shell of shells) {
    // The script goes on stdin: as one -c argument it would pass the system's limit on an argument's length.
    const result = spawnSync(shell[0]!, [...shell.slice(1), "-s"], { input: script, env: { PATH: "/usr/bin:/bin", LC_ALL: "C" }, encoding: "utf8" });
    assert.equal(result.status, 0, `${shell[0]}: ${result.error ?? result.stderr}`);
    assert.deepEqual(result.stdout.split("\0").slice(0, -1), values, shell[0]!);
  }
});
