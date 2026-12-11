import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

import { maskText } from "../src/backends/trust-kit/trust-mask-rules.ts";
import { maskSource, readSourceText, type Language, type LineComment } from "../src/backends/trust-kit/sites.ts";

// The masking as sites.ts wrote it before its rules had a core of their own, with regular expressions for character
// literals and white space. The core's masking must read every source the same. sites.ts reads a C source otherwise,
// as every C dialect does (c-comments.ts, tested against clang in packages/core/test/trust-c-comments.test.ts), so C is compared
// through the core's own reading.
/** Where a quoted literal that opens at `at` (on `quote`) ends, past its closing quote, a backslash escaping the next character. */
function earlierQuotedEnd(text: string, at: number, quote: string): number {
  let end = at + 1;
  while (end < text.length && text[end] !== quote && !(quote !== "`" && text[end] === "\n")) end += text[end] === "\\" ? 2 : 1;
  return Math.min(end + 1, text.length);
}

/** A C or C# character literal: one character or escape sequence between quotes. */
const charLiteral = /^'(?:\\(?:x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4}|[0-7]{1,3}|[^\n])|[^\\'\n])'/;

/** `text` with comments and literal contents blanked to spaces (newlines kept), the same with only the comments blanked, and its line comments. */
function earlierMaskSource(text: string, language: Language): { code: string; uncommented: string; comments: LineComment[] } {
  const out = text.split("");
  const plain = text.split("");
  const comments: LineComment[] = [];
  const blank = (from: number, to: number, comment = false) => {
    for (let index = from; index < to; index++) {
      if (out[index] !== "\n") out[index] = " ";
      if (comment && plain[index] !== "\n") plain[index] = " ";
    }
  };
  let line = 1;
  const count = (from: number, to: number) => {
    for (let index = from; index < to; index++) if (text[index] === "\n") line++;
  };
  let at = 0;
  let lineStart = true;
  while (at < text.length) {
    const char = text[at]!;
    const next = text[at + 1];
    if (char === "\n") {
      line++;
      at++;
      lineStart = true;
      continue;
    }
    if (lineStart && /[ \t]/.test(char)) { at++; continue; }
    const startOfLine = lineStart;
    lineStart = false;
    let end: number;
    if (char === "/" && next === "/") {
      end = text.indexOf("\n", at);
      if (end < 0) end = text.length;
      comments.push({ line, text: text.slice(at, end) });
      blank(at, end, true);
    } else if (char === "/" && next === "*") {
      const close = text.indexOf("*/", at + 2);
      end = close < 0 ? text.length : close + 2;
      blank(at, end, true);
    } else if (language !== "typescript" && startOfLine && char === "#") {
      // A preprocessor line, with its backslash continuations: none of it is code the gates read.
      end = at;
      while (end < text.length && !(text[end] === "\n" && text[end - 1] !== "\\" && !(text[end - 1] === "\r" && text[end - 2] === "\\"))) end++;
      blank(at, end);
    } else if (language === "csharp" && text.startsWith("\"\"\"", at)) {
      let quotes = 0;
      while (text[at + quotes] === "\"") quotes++;
      const close = text.indexOf("\"".repeat(quotes), at + quotes);
      end = close < 0 ? text.length : close + quotes;
      blank(at + 1, end - 1);
    } else if (language === "csharp" && (char === "@" || char === "$") && /^[@$]{1,2}"/.test(text.slice(at, at + 3)) && text.slice(at, at + 3).includes("@")) {
      const open = text.indexOf("\"", at);
      end = open + 1;
      while (end < text.length && !(text[end] === "\"" && text[end + 1] !== "\"")) end += text[end] === "\"" ? 2 : 1;
      end = Math.min(end + 1, text.length);
      blank(open + 1, end - 1);
    } else if (char === "\"" || (language === "typescript" && (char === "'" || char === "`"))) {
      end = earlierQuotedEnd(text, at, char);
      blank(at + 1, end - 1);
    } else if (char === "'" && charLiteral.test(text.slice(at, at + 16))) {
      // In C and C#, a quote opens a literal only when one closes it a character or an escape later: in the Pulse text
      // of an annotation, `x'` and `'a` are names.
      end = at + charLiteral.exec(text.slice(at, at + 16))![0].length;
      blank(at + 1, end - 1);
    } else {
      at++;
      continue;
    }
    count(at, end);
    if (text[end - 1] === "\n") lineStart = true;
    at = end;
  }
  return { code: out.join(""), uncommented: plain.join(""), comments };
}

/** The 1-based lines of C# `code` on which every character of code belongs to an attribute list, `[...]` opening a line. */
function earlierAttributeOnlyLines(code: string): Set<number> {
  const inside = new Uint8Array(code.length);
  let index = 0;
  while (index < code.length) {
    const lineStart = index;
    while (index < code.length && (code[index] === " " || code[index] === "\t")) index++;
    if (code[index] === "[") {
      let depth = 0;
      let end = index;
      for (; end < code.length; end++) {
        if (code[end] === "[") depth++;
        else if (code[end] === "]" && --depth === 0) break;
      }
      inside.fill(1, index, end + 1);
      // Further lists on the same line, `[A] [B]`, are attributes too.
      index = end + 1;
      while (index < code.length && code[index] !== "\n") {
        if (code[index] === "[") {
          let nested = 0;
          let close = index;
          for (; close < code.length; close++) {
            if (code[close] === "[") nested++;
            else if (code[close] === "]" && --nested === 0) break;
          }
          inside.fill(1, index, close + 1);
          index = close + 1;
        } else if (/\s/.test(code[index]!)) index++;
        else break;
      }
    }
    const newline = code.indexOf("\n", index);
    index = newline < 0 ? code.length : newline + 1;
    if (index <= lineStart) index = lineStart + 1;
  }
  const only = new Set<number>();
  let line = 1;
  let sawCode = false;
  let allInside = true;
  for (let at = 0; at <= code.length; at++) {
    if (at === code.length || code[at] === "\n") {
      if (sawCode && allInside) only.add(line);
      line++;
      sawCode = false;
      allInside = true;
    } else if (!/\s/.test(code[at]!)) {
      sawCode = true;
      if (!inside[at]) allInside = false;
    }
  }
  return only;
}


const languages: Language[] = ["typescript", "c", "csharp"];

/** What the core's masking gives `text` in `language`, as maskSource gives it. */
function coreMask(text: string, language: Language): { code: string; uncommented: string; comments: LineComment[] } {
  const masked = maskText(text, language !== "typescript", language === "csharp");
  return { code: masked.code, uncommented: masked.uncommented, comments: masked.starts.map((start, index) => ({ line: masked.lines[index]!, text: text.slice(start, masked.ends[index]) })) };
}

/** Seeded texts built from the pieces the masking looks for, lone surrogates and astral characters among them. */
function seededTexts(seed: number, count: number, pieces: string[], longest: number): string[] {
  let state = seed;
  const next = (n: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor(state / 65536) % n;
  };
  return Array.from({ length: count }, () => Array.from({ length: next(longest) }, () => pieces[next(pieces.length)]).join(""));
}

test("each source masks as it did before the masking had a core of its own: code, uncommented text and line comments, in TypeScript, C and C#", () => {
  const pieces = ["/", "*", "\n", "\r", "\\", "\"", "'", "`", "#", "@", "$", " ", "\t", "x", "u", "0", "7", "a", "F", "//", "/*", "*/",
    "\"\"\"", "@\"", "$@\"", "@$\"", "'\\x41'", "'\\u0041'", "'\\0'", "'\\n'", "'a'", "#define X \\\n  1", "\uD800", "\uDC00", "\u{1F600}", "TRUSTED:"];
  const texts = [
    ...seededTexts(12345, 3000, pieces, 30),
    "// TRUSTED: a\nint f(int x);\n/* TRUSTED: b */\nconst char *s = \"// TRUSTED: c\";",
    "#define A(x) \\\n  ((x) + 1) // TRUSTED: d\nchar q = '\\'';\nchar r = 'x';",
    "var s = @\"a \"\" // b\";\nvar t = \"\"\"\n// c\n\"\"\";\nvar u = $@\"{x}\";",
    "const a = `x\n// y`; // TRUSTED: z\nconst b = 'it\\'s';",
  ];
  for (const text of texts) {
    for (const language of languages) {
      const read = language === "c" ? coreMask(text, language) : maskSource(text, language);
      assert.deepEqual(read, earlierMaskSource(text, language), JSON.stringify([text, language]));
    }
  }
});

test("each C# source reads the same attribute-only lines as before the masking had a core of its own", () => {
  const pieces = ["[", "]", "\n", " ", "\t", "x", "\u00a0", "\r", "[A]", "[B(\"  \")]", "    [", "]\n", "public void F() { }", "// c", "\uD800", "\u{1F600}", "\u2028"];
  for (const text of seededTexts(777, 3000, pieces, 25)) {
    // C# ends a line at U+0085, U+2028 and U+2029 too, which sites.ts makes line feeds before it masks.
    const { code } = earlierMaskSource(text.replace(/\r\n?|[\u0085\u2028\u2029]/g, "\n"), "csharp");
    assert.deepEqual(readSourceText("/r/A.cs", text, "csharp").attributeOnly, earlierAttributeOnlyLines(code), JSON.stringify(text));
  }
});

// Each runs in a child Node under a heap the masking it replaced fits in, and the per-character strings and arrays the
// proved masking first built do not: one array element a character needed 96 MB for two million C# code units.
test("a large C# or TypeScript source masks and finds its attribute lines in a bounded heap", () => {
  const sites = new URL("../src/backends/trust-kit/sites.ts", import.meta.url).href;
  const rules = new URL("../src/backends/trust-kit/trust-mask-rules.ts", import.meta.url).href;
  const masked = `import { readSourceText } from ${JSON.stringify(sites)};\nconst text = "[Attr] // c\\nint x = 1;\\n".repeat(130000);\nif (readSourceText("/r/a.cs", text, "csharp").attributeOnly.size !== 130000) process.exit(1);`;
  const run = spawnSync(process.execPath, ["--max-old-space-size=96", "--input-type=module", "--eval", masked], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr.slice(-2000));
  for (const [language, line] of [["csharp", "int F(int x) { /* c */ return x; } // TRUSTED: y\nvar s = @\"a // b\";\n"], ["typescript", "function f(x) { /* c */ return x; } // TRUSTED: y\nconst s = \"a // b\";\n"]]) {
    // About two million code units, one TRUSTED comment to each pair of lines; the slashes in the string are no comment.
    const long = `import { readSourceText } from ${JSON.stringify(sites)};\nconst line = ${JSON.stringify(line)};\nconst n = Math.ceil(2000000 / line.length);\nif (readSourceText("/r/a", line.repeat(n), ${JSON.stringify(language)}).comments.length !== n) process.exit(1);`;
    const read = spawnSync(process.execPath, ["--max-old-space-size=32", "--input-type=module", "--eval", long], { encoding: "utf8" });
    assert.equal(read.status, 0, `${language}: ${read.stderr.slice(-2000)}`);
  }
  const lines = `import { attributeLineFlags } from ${JSON.stringify(rules)};\nconst code = "[Attr]\\nint x = 1;\\n".repeat(1000000);\nif (attributeLineFlags(code).length !== 2000001) process.exit(1);`;
  const scan = spawnSync(process.execPath, ["--max-old-space-size=64", "--input-type=module", "--eval", lines], { encoding: "utf8" });
  assert.equal(scan.status, 0, scan.stderr.slice(-2000));
});
