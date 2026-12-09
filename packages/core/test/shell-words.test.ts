import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

import {
  powershellPathLine,
  powershellPathPrefix,
  powershellQuote,
  readPowershellExpression,
  readShWord,
  shPathLine,
  shPathPrefix,
  shQuote,
} from "../src/shell-words.ts";

/** The quoting `pdd-kit tool env` used before the proved functions, as the reference they must equal. */
const previousShQuote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;
const previousPowershellQuote = (text: string) => `'${text.replace(/['\u2018\u2019\u201A\u201B]/g, quote => quote + quote)}'`;
const previousShPathLine = (folders: string[]) => `export PATH=${folders.map(previousShQuote).join(":")}:"$PATH"`;
const previousPowershellPathLine = (folders: string[]) =>
  `$env:PATH = ${[...folders.map(previousPowershellQuote), "$env:PATH"].join(" + [IO.Path]::PathSeparator + ")}`;

/**
 * Text pieces a path or value can hold that the quoting treats specially or that JavaScript and the proofs' Lean count
 * differently: quotes of each kind, a backslash, `$`, a newline, an astral character (two UTF-16 units in JavaScript,
 * one character in Lean), lone surrogates, a combining mark and an empty string.
 */
const pieces = ["", "a", "'", "\\", ":", "\"", "$", "$PATH", " ", "\n", "\t", "~", "*", "`", "!", "#", "\u2018", "\u2019", "\u201A", "\u201B", "\u{1F600}", "\uD83D", "\uDE00", "e\u0301", "+", "[IO.Path]::PathSeparator", "$env:PATH"];

/** Every text of up to `n` pieces, in a fixed order, sampled every `step` to keep the run short. */
function texts(n: number, step: number): string[] {
  const all: string[] = [""];
  let layer = [""];
  for (let length = 1; length <= n; length++) {
    layer = layer.flatMap(prefix => pieces.map(piece => prefix + piece));
    all.push(...layer);
  }
  return all.filter((_, index) => index % step === 0);
}

/** The characters the PowerShell quoting doubles, ' among them, the sh quote; each is one UTF-16 unit. */
const quotes = ["'", "\u2018", "\u2019", "\u201A", "\u201B"];

/**
 * The named edge cases where JavaScript's UTF-16 strings and the proofs' Unicode characters part: an astral character
 * on each side of every quote, a lone high or low surrogate on each side of every quote, surrogates reversed or alone at
 * either end, a combining mark before a quote, and the empty text.
 */
const edgeTexts = [
  "",
  ...quotes.flatMap(quote => [`${quote}\u{1F600}`, `\u{1F600}${quote}`, `\uD83D${quote}`, `${quote}\uDE00`, `\uDE00${quote}\uD83D`]),
  "\uD83D", "\uDE00", "\uDE00\uD83D", "a\uD83D", "\uDE00a", "\u{1F600}\u{1F600}", "e\u0301'", "\u{10FFFF}'", "'\u{10000}",
];

const corpus = [...edgeTexts, ...texts(3, 7)];

test("the proved quoting writes exactly what the previous quoting wrote, astral characters and lone surrogates included", () => {
  for (const text of corpus) {
    assert.equal(shQuote(text), previousShQuote(text), JSON.stringify(text));
    assert.equal(powershellQuote(text), previousPowershellQuote(text), JSON.stringify(text));
  }
  for (let index = 0; index + 2 < corpus.length; index += 3) {
    const folders = [corpus[index]!, corpus[index + 1]!, corpus[index + 2]!];
    assert.equal(shPathLine(folders), previousShPathLine(folders), JSON.stringify(folders));
    assert.equal(powershellPathLine(folders), previousPowershellPathLine(folders), JSON.stringify(folders));
    assert.equal(shPathLine([folders[0]!]), previousShPathLine([folders[0]!]));
  }
});

test("the readers read each quoted text back in JavaScript too, where an astral character is two UTF-16 units", () => {
  for (const text of corpus) {
    assert.deepEqual(readShWord(shQuote(text), "/old"), { ok: true, text }, JSON.stringify(text));
    assert.deepEqual(readPowershellExpression(powershellQuote(text), ";", "/old"), { ok: true, text }, JSON.stringify(text));
  }
});

test("the PATH-prefix helpers read a folder past the end as an empty one, as the proofs' Lean does, and don't throw", () => {
  assert.equal(shPathPrefix(["a", "b"], 3), "export PATH='a':'b':''");
  assert.equal(powershellPathPrefix(["a", "b"], 3), "$env:PATH = 'a' + [IO.Path]::PathSeparator + 'b' + [IO.Path]::PathSeparator + '' + [IO.Path]::PathSeparator + ");
});

const posix = process.platform === "win32" ? "the sh lines run in a POSIX shell" : false;
/** The POSIX shells here, each with the arguments that keep its startup files out. */
const shells = [["/bin/sh"], ["/usr/bin/dash"], ["/bin/bash", "--norc", "--noprofile"], ["/bin/zsh", "-f"]]
  .filter(([program]) => spawnSync(program!, ["-c", "exit 0"]).status === 0);

/** What `shell` prints for `script`, with PATH set to `path`. */
function run(shell: string[], script: string, path = "/usr/bin:/bin"): string {
  const result = spawnSync(shell[0]!, [...shell.slice(1), "-c", script], { env: { PATH: path }, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

/** The texts a real shell can hold: no lone surrogate, which UTF-8 can't carry, and no NUL, which no path or value holds. */
const shellTexts = corpus.filter(text => !/[\uD800-\uDFFF]/u.test(text));

test("each POSIX shell reads every quoted value back as exactly that text", { skip: posix }, () => {
  assert.ok(shells.length > 0);
  const script = shellTexts.map(text => `export X=${shQuote(text)}\nprintf '%s\\000' "$X"`).join("\n");
  for (const shell of shells) assert.deepEqual(run(shell, script).split("\0").slice(0, -1), shellTexts, shell[0]);
});

test("each POSIX shell reads the PATH line as the folders first, in order, then the PATH it had", { skip: posix }, () => {
  const cases: string[][] = [];
  for (let index = 0; index + 1 < shellTexts.length; index += 5) cases.push([shellTexts[index]!, shellTexts[index + 1]!]);
  const script = cases.map(folders => `(\n${shPathLine(folders)}\nprintf '%s\\000' "$PATH"\n)`).join("\n");
  const expected = cases.map(folders => `${folders.join(":")}:/old:/x`);
  for (const shell of shells) assert.deepEqual(run(shell, script, "/old:/x").split("\0").slice(0, -1), expected, shell[0]);
});

test("on each word the test builds that the sh reader reads, each POSIX shell reads the same text", { skip: posix }, () => {
  const tokens = ["'a'", "''", "\\'", "\\\\", "\\a", ":", "\"$PATH\"", "'b c'", "'\u{1F600}'", "\\\u{1F600}", "'\\'", "'$x'", "'\n'", " ", "$x", "\"y\"", "~"];
  let read = 0;
  for (const shell of shells) {
    for (let a = 0; a < tokens.length; a++) {
      for (let b = 0; b < tokens.length; b++) {
        const word = tokens[a]! + tokens[b]! + tokens[(a * 7 + b) % tokens.length]!;
        const reading = readShWord(word, "/old");
        if (!reading.ok) continue;
        read++;
        assert.equal(run(shell, `X=${word}\nprintf '%s' "$X"`, "/old"), reading.text, `${shell[0]} ${JSON.stringify(word)}`);
      }
    }
  }
  assert.ok(read > 0);
});

/** Whether PowerShell (`pwsh`) runs here, as it does on GitHub's Linux, macOS and Windows runners. */
const pwsh = spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-Command", "exit 0"]).status === 0 ? false : "PowerShell (pwsh) isn't on PATH";

/** What PowerShell prints for `script`. */
function runPowershell(script: string): string {
  const result = spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-Command", `$ErrorActionPreference = 'Stop'\n${script}`], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test("PowerShell reads every quoted value back as exactly that text, and its PATH line as the folders first", { skip: pwsh }, () => {
  const values = shellTexts.slice(0, 160);
  const script = values.map(text => `[Console]::Out.Write(${powershellQuote(text)} + [char]0)`).join("\n");
  assert.deepEqual(runPowershell(script).split("\0").slice(0, -1), values);
  const folders = ["C:/O\u2019Neil", "D:/a 'b'"];
  const line = runPowershell(`$env:PATH = 'old'\n${powershellPathLine(folders)}\n[Console]::Out.Write($env:PATH)`);
  const separator = process.platform === "win32" ? ";" : ":";
  assert.equal(line, `${folders.join(separator)}${separator}old`);
});

test("on each expression the test builds, PowerShell evaluates it to the same text the PowerShell reader reads", { skip: pwsh }, () => {
  const terms = ["'a'", "''''", "'\u2019\u2019'", "'\u2018\u2018x'", "'\u2019''\u2019'", "[IO.Path]::PathSeparator", "$env:PATH", "'x y'", "'\u201A\u201A\u201B\u201B'"];
  const expressions = terms.flatMap(a => terms.map(b => `${a} + ${b}`)).concat(terms);
  const separator = process.platform === "win32" ? ";" : ":";
  const readings = expressions.map(expression => readPowershellExpression(expression, separator, "OLD"));
  for (const [index, reading] of readings.entries()) assert.ok(reading.ok, expressions[index]);
  const script = `$env:PATH = 'OLD'\n${expressions.map(expression => `[Console]::Out.Write((${expression}) + [char]0)`).join("\n")}`;
  assert.deepEqual(runPowershell(script).split("\0").slice(0, -1), readings.map(reading => reading.text));
});
