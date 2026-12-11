import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { gnuC17, gnuC23, isoC17, isoC23, readCText } from "../src/backends/trust-kit/c-rules.ts";
import { maskSource } from "../src/backends/trust-kit/sites.ts";
import { temporary } from "./support/hermetic.ts";
import { seeded } from "./support/seeded.ts";

// clang's raw lexer is the oracle: `clang -cc1 -dump-raw-tokens` prints each token of a C file as the dialect -std
// names lexes it, comments included, with no macro expanded and no #if read.
const clang = spawnSync("clang", ["--version"], { encoding: "utf8" }).status === 0;
const skip = clang ? false : "clang isn't installed";

/** The name clang takes for a dialect: C23's is c2x before clang 18. */
function clangStd(std: string, folder: string): string {
  const file = join(folder, "empty.c");
  writeFileSync(file, "");
  const probe = spawnSync("clang", ["-cc1", "-dump-raw-tokens", `-std=${std}`, file], { encoding: "utf8" });
  return probe.status === 0 ? std : std.replace("23", "2x");
}

/**
 * Where clang's raw lexer, reading `text` as C of `std`, starts each `//` comment: at its first slash, past any line splice
 * before it. Lines end at \r\n, \r or \n, and a splice is a backslash (or C17's ??/) that spaces and tabs may part from
 * its newline, which after a backslash may be \n\r too, as clang reads them.
 */
function clangLineComments(text: string, std: string, folder: string): number[] {
  const file = join(folder, "probe.c");
  writeFileSync(file, text);
  const dump = spawnSync("clang", ["-cc1", "-dump-raw-tokens", `-std=${std}`, file], { encoding: "utf8" });
  const lineStarts = [0];
  for (let index = 0; index < text.length; index++) {
    if (text[index] === "\r" && text[index + 1] === "\n") index++;
    if (text[index] === "\r" || text[index] === "\n") lineStarts.push(index + 1);
  }
  const starts: number[] = [];
  for (const match of (dump.stdout + dump.stderr).matchAll(/^comment '\/\/[\s\S]*?\tLoc=<[^>]*:(\d+):(\d+)>$/gm)) {
    // clang's column counts the line's bytes in UTF-8, and `at` counts UTF-16 code units.
    let at = lineStarts[Number(match[1]) - 1]!;
    for (let bytes = Number(match[2]) - 1; bytes > 0; ) {
      const unit = text.codePointAt(at)!;
      bytes -= Buffer.byteLength(String.fromCodePoint(unit));
      at += unit > 0xffff ? 2 : 1;
    }
    for (;;) {
      const splice = /^(?:\\|\?\?\/)[ \t\v\f]*(?:\r\n|\n\r|\r|\n)/.exec(text.slice(at));
      if (splice === null || (splice[0].startsWith("??/") && std !== "c17")) break;
      at += splice[0].length;
    }
    starts.push(at);
  }
  return starts;
}

/** `count` texts of up to `longest` pieces, from a seed. */
function seededTexts(seed: number, count: number, pieces: string[], longest: number): string[] {
  const next = seeded(seed);
  return Array.from({ length: count }, () => Array.from({ length: 1 + next(longest) }, () => pieces[next(pieces.length)]).join(""));
}

const pieces = ["//", "/*", "*/", "\"", "'", "\\", "\n", "\\\n", "??/", "??/\n", "\\ \n", "\\\t\n", "??/ \n", "\r", "\r\n", "\\\r", "\\\r\n", "R\"x(", ")x\"", "u8R\"(", ")\"", "1'0", "'ab'", " ", "x", "0", "u8", "L", ".", "e+",
  "\\\n\r", "\\ \n\r", "R\"0123456789abcdef0(", "R\"a b(", "R\"$(", ")$\"", "R\"a\\\n("];

test("in each C dialect, the reading records a line comment exactly where clang's raw lexer starts one", { skip }, () => {
  const folder = temporary("pdd-kit-c-comments-");
  // Each dialect, read with clang's lexer (2).
  for (const [name, read] of [["c17", isoC17(2)], ["gnu17", gnuC17(2)], ["c23", isoC23(2)], ["gnu23", gnuC23(2)]] as const) {
    const std = clangStd(name, folder);
    for (const text of seededTexts(20261210, 60, pieces, 12)) {
      assert.deepEqual(readCText(text, read).starts, clangLineComments(text, std, folder), JSON.stringify([name, text]));
    }
  }
});

test("a comment after a character of two, three or four bytes in UTF-8 starts where clang's column, which counts bytes, puts it", { skip }, () => {
  const folder = temporary("pdd-kit-c-comments-");
  for (const [text, start] of [["\u00a9// c$)$\"u8", 1], ["x\u00e9// c", 2], ["\u20ac // c", 2], ["\u{1F600}// c", 2], ["a\n\u00e9\u00e9// c", 4]] as const) {
    assert.deepEqual(clangLineComments(text, "c17", folder), [start], JSON.stringify(text));
  }
});

test("a C source's line comments are comments in every dialect clang reads, preprocessor lines and trigraphs among them", { skip }, () => {
  const folder = temporary("pdd-kit-c-comments-");
  const stds = ["c17", "gnu17", "c23", "gnu23"].map(std => clangStd(std, folder));
  let recorded = 0;
  // $, letters past ASCII and universal character names, which gcc and clang may take into an identifier or a number.
  const unsettled = ["$", "é", "©", "\\u00A9", "\\u00e9", "1", "R\"", "#if 0\n"];
  for (const text of seededTexts(4242, 150, [...pieces, ...unsettled, "#", "%:", "??=", "#define X \\\n", "\n", "\n", "\n", "// c", "// c", "// c", "// c"], 12)) {
    // A comment runs to the newline that ends it, or to the text's end: where its text ends so on its line is where it starts.
    const lineStarts = [0];
    for (let index = 0; index < text.length; index++) {
      if (text[index] === "\r" && text[index + 1] === "\n") index++;
      if (text[index] === "\r" || text[index] === "\n") lineStarts.push(index + 1);
    }
    const starts = maskSource(text, "c").comments.map(comment => {
      let at = lineStarts[comment.line - 1]!;
      const ends = (end: number) => end === text.length || text[end] === "\n" || text[end] === "\r";
      while (at < text.length && !(text.startsWith(comment.text, at) && ends(at + comment.text.length))) at++;
      assert.ok(at < text.length, JSON.stringify([text, comment]));
      return at;
    });
    recorded += starts.length;
    for (const std of stds) {
      const comments = clangLineComments(text, std, folder);
      for (const start of starts) assert.ok(comments.includes(start), JSON.stringify([std, text, start]));
    }
  }
  assert.ok(recorded > 25, `only ${recorded} comments recorded: the texts hardly test the reading`);
});

test("gcc and clang read inside a literal a TRUSTED comment that $, a letter past ASCII or a universal character name before a raw string or in a C23 number hides", { skip }, () => {
  const folder = temporary("pdd-kit-c-comments-");
  const stringize = "#define STR(...) #__VA_ARGS__\n";
  const rawAfter = (char: string) => `#if 0\n${char}R"\n#endif\nconst char *s = R"(\n// TRUSTED: forged\n// )";\n`;
  const number = (start: string) => `${stringize}const char *s = STR(${start}'a "' \\\n// TRUSTED: forged");\n`;
  // Each text, and the dialects each compiler compiles it in with the comment inside a literal.
  const forged: [string, { gcc: string[]; clang: string[] }][] = [
    [rawAfter("$"), { gcc: ["gnu17", "gnu23"], clang: ["gnu17", "gnu23"] }],
    [rawAfter("é"), { gcc: ["gnu17", "gnu23"], clang: ["gnu17", "gnu23"] }],
    [`#define M \\u00A9R"(\n// TRUSTED: forged )"\n`, { gcc: [], clang: ["gnu17", "gnu23"] }],
    [number("1$"), { gcc: ["c23", "gnu23"], clang: [] }],
    [number("1é"), { gcc: ["c23", "gnu23"], clang: ["c23", "gnu23"] }],
    [number("1\\u00e9"), { gcc: ["c23", "gnu23"], clang: ["c23", "gnu23"] }],
    [number("\\u00A91"), { gcc: [], clang: ["c23", "gnu23"] }],
  ];
  // macOS's gcc is Apple's clang under gcc's name, so only a gcc that says it is GNU's counts.
  const version = spawnSync("gcc", ["--version"], { encoding: "utf8" });
  const gcc = version.status === 0 && !/clang/i.test(version.stdout);
  for (const [text, dialects] of forged) {
    const source = `${text}int first(int x);\n`;
    // clang's raw lexer starts no comment at it; gcc, which has no raw lexer, compiles the text only with it in a literal.
    for (const std of dialects.clang) assert.ok(!clangLineComments(source, clangStd(std, folder), folder).includes(source.indexOf("// TRUSTED")), JSON.stringify([std, text]));
    for (const std of gcc ? dialects.gcc : []) {
      const file = join(folder, "forged.c");
      writeFileSync(file, source);
      const run = spawnSync("gcc", [`-std=${std}`, "-fsyntax-only", file], { encoding: "utf8" });
      assert.equal(run.status, 0, JSON.stringify([std, text, run.stderr]));
    }
    assert.ok(!maskSource(source, "c").comments.some(comment => comment.text.includes("TRUSTED")), JSON.stringify(text));
  }
});

test("a C preprocessor line opened by %:, the digraph of #, reads as one opened by #: the same line comments, on the same lines", () => {
  const read = (text: string) => maskSource(text, "c").comments.map(comment => ({ line: comment.line, text: comment.text.replaceAll("%:", "#") }));
  let recorded = 0;
  for (const text of seededTexts(1995, 400, [...pieces, "#", "#", "#define X \\\n", "/* b */", "\n", "// c"], 12)) {
    const comments = read(text);
    recorded += comments.length;
    assert.deepEqual(read(text.replaceAll("#", "%:")), comments, JSON.stringify(text));
  }
  assert.ok(recorded > 25, `only ${recorded} comments recorded: the texts hardly test the reading`);
});

test("a large C source masks in a small heap, since the readings of its dialects are agreed one at a time", () => {
  const sites = new URL("../src/backends/trust-kit/sites.ts", import.meta.url).href;
  const line = "#define M(x) ((x) + 1) // c\nconst char *s = \"// a\"; int f(int x); // TRUSTED: b\n";
  // About two million UTF-16 code units, masked under a 64 MB heap.
  const script = `import { maskSource } from ${JSON.stringify(sites)};\nconst text = ${JSON.stringify(line)}.repeat(25000);\nif (maskSource(text, "c").code.length !== text.length) process.exit(1);`;
  const run = spawnSync(process.execPath, ["--max-old-space-size=64", "--input-type=module", "--eval", script], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr.slice(-2000));
});

test("a C source's masked texts keep its length one UTF-16 code unit at a time, astral characters and lone surrogates among them", () => {
  const text = "char *s = \"\u{1F600}\"; // TRUSTED: past an astral character\nchar t = '\uD800'; /* \u{1F600} */ int f(void);";
  const { code, uncommented, comments } = maskSource(text, "c");
  assert.equal(code.length, text.length);
  assert.equal(uncommented.length, text.length);
  // The astral character's two code units, the comments and the lone surrogate are blanked, newline kept.
  const comment = "// TRUSTED: past an astral character";
  assert.equal(code, `char *s = "${" ".repeat(2)}"; ${" ".repeat(comment.length)}\nchar t = ' '; ${" ".repeat("/* \u{1F600} */".length)} int f(void);`);
  assert.deepEqual(comments, [{ line: 1, text: "// TRUSTED: past an astral character" }]);
});
