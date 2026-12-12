import assert from "node:assert/strict";
import { test } from "node:test";

import { lineEnd } from "../src/backends/trust-kit/comment-rules.ts";
import { seeded } from "./support/seeded.ts";

// trust-kit/comment-rules.ts says where each line of the committed trust gate's opening comment ends, where
// trust-kit/file.ts's commentLines split the text into words and filled each line in turn. This test holds the lines
// file.ts writes from it to that code, kept whole below, on every code unit in each place one character decides, and
// on texts from a fixed seed: long words, code spans with spaces in them, unclosed spans and runs of spaces.

/** commentLines before comment-rules.ts. */
function oldLines(text: string): string[] {
  const words: string[] = [];
  for (const word of text.split(" ")) {
    if (words.length && (words.at(-1)!.split("`").length % 2 === 0)) words[words.length - 1] += ` ${word}`;
    else words.push(word);
  }
  const lines: string[] = [];
  let line = "//";
  for (const word of words) {
    if (line.length + 1 + word.length > 120 && line !== "//") {
      lines.push(line);
      line = "//";
    }
    line += ` ${word}`;
  }
  return [...lines, line];
}

/** commentLines now, on lineEnd. */
function newLines(text: string): string[] {
  const lines: string[] = [];
  for (let start = 0; start <= text.length; ) {
    if (!Number.isSafeInteger(start)) throw new Error(`a comment line would start at ${start}, not a whole number`);
    const end = lineEnd(text, start);
    lines.push(`// ${text.slice(start, end)}`);
    start = end + 1;
  }
  return lines;
}

/** The promises, read off the lines: each starts "// ", is at most 120 characters unless it is one word, splits no span, and they read back as the text. */
function holdsPromises(text: string, lines: string[]): void {
  let ticks = 0;
  for (const [k, line] of lines.entries()) {
    assert.ok(line.startsWith("// "), JSON.stringify(line));
    let breakable = false;
    for (let at = 3; at < line.length; at++) {
      if (line[at] === " " && ticks % 2 === 0) breakable = true;
      if (line[at] === "`") ticks++;
    }
    assert.ok(line.length <= 120 || !breakable, JSON.stringify(line));
    if (k < lines.length - 1) assert.equal(ticks % 2, 0, `a code span is split after ${JSON.stringify(line)}`);
  }
  assert.equal(lines.map(line => line.slice(3)).join(" "), text);
}

test("the lines are the ones commentLines wrote before, with every code unit in each place one character decides", () => {
  const x = (n: number) => "x".repeat(n);
  for (let unit = 0; unit < 0x10000; unit++) {
    const c = String.fromCharCode(unit);
    for (const text of [`${x(116)}${c} y`, `${x(115)} ${c} y`, `${x(110)} \`a${c}b\` c`, `${c}${x(117)} y`, `a${c}b`, `${x(60)} ${c} ${x(60)}`]) {
      assert.deepEqual(newLines(text), oldLines(text), JSON.stringify(text));
    }
  }
});

test("the lines are the ones commentLines wrote before, and keep its promises, on texts from a fixed seed", () => {
  const draw = seeded(108);
  const pieces = ["a", "word", "`code`", "`a b`", "`", "``", " ", "  ", "x".repeat(40), "y".repeat(117), "z".repeat(130), "`pdd-kit tool <backend> trust`", "é", "😀", "\ud800", "(", ";"];
  let broken = 0;
  for (let k = 0; k < 100_000; k++) {
    const text = Array.from({ length: draw(30) }, () => pieces[draw(pieces.length)]!).join(draw(4) === 0 ? "" : " ");
    const lines = newLines(text);
    assert.deepEqual(lines, oldLines(text), JSON.stringify(text));
    holdsPromises(text, lines);
    if (lines.length > 1) broken++;
  }
  assert.ok(broken > 10_000, `only ${broken} texts took more than one line`);
});
