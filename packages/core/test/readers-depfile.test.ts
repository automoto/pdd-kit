import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { test } from "node:test";

import { ruleNames, unescapeName } from "../src/readers/depfile-names.ts";
import { readDepfile } from "../src/readers/depfile.ts";

/** The files a dependency file names, read whole: a line the reader can't read fails the test. */
const openedFiles = (text: string, cwd: string) => {
  const read = readDepfile(text, cwd);
  assert.deepEqual(read.unread, [], text);
  return read.records;
};

// The dependency files gcc and clang write themselves, read back to the files the compiler opened: a name with a space,
// one with a #, one with a $, and a folder with a space on the way, each as make escapes it, and on Windows a drive
// letter and \ between names.
for (const compiler of ["gcc", "clang"]) {
  const found = spawnSync(compiler, ["--version"], { stdio: "ignore" }).status === 0;
  test(`pulse-c: the files ${compiler}'s own -MD dependency file names are the files it opened, a space, # and $ in their names included`, { skip: found ? false : `${compiler} isn't on PATH` }, async t => {
    const dir = temporary("pdd-kit-depfile-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    await mkdir(join(dir, "my dir"));
    await writeFile(join(dir, "my dir", "odd#name.h"), "int odd;\n");
    await writeFile(join(dir, "cost$.h"), "int cost;\n");
    await writeFile(join(dir, "a b.c"), "#include \"my dir/odd#name.h\"\n#include \"cost$.h\"\nint main(void) { return odd + cost; }\n");
    // By absolute path, as the trust account names a file to its build: on Windows, one with \ between names.
    const ran = spawnSync(compiler, ["-MD", "-MF", join(dir, "a.d"), "-c", join(dir, "a b.c"), "-o", join(dir, "a.o")], { cwd: dir, encoding: "utf8" });
    assert.equal(ran.status, 0, ran.stderr);
    // Each name is a file that exists (gcc also names the stdc-predef.h it reads first), among them the three written here.
    const opened = openedFiles(await readFile(join(dir, "a.d"), "utf8"), dir).map(file => realpathSync(file));
    for (const file of ["a b.c", join("my dir", "odd#name.h"), "cost$.h"]) assert.ok(opened.includes(realpathSync(join(dir, file))), `${file} is among ${opened.join(", ")}`);
  });
}

// GCC escapes a tab in a name as it does a space; clang writes the tab as it is, which make, and so the account, reads as
// two names that don't exist, and refuses. A Windows file name can't hold a tab, and macOS's gcc is clang.
const gnu = /Free Software Foundation/.test(spawnSync("gcc", ["--version"], { encoding: "utf8" }).stdout ?? "");
test("pulse-c: the file with a tab in its name that GCC's own -MD dependency file names is the file it opened", { skip: process.platform === "win32" ? "a Windows file name can't hold a tab" : gnu ? false : "GCC isn't on PATH as gcc" }, async t => {
  const dir = temporary("pdd-kit-depfile-");
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, "tab\tname.h"), "int tabbed;\n");
  await writeFile(join(dir, "a.c"), "#include \"tab\tname.h\"\nint main(void) { return tabbed; }\n");
  const ran = spawnSync("gcc", ["-MD", "-MF", join(dir, "a.d"), "-c", join(dir, "a.c"), "-o", join(dir, "a.o")], { cwd: dir, encoding: "utf8" });
  assert.equal(ran.status, 0, ran.stderr);
  const opened = openedFiles(await readFile(join(dir, "a.d"), "utf8"), dir).map(file => realpathSync(file));
  assert.ok(opened.includes(realpathSync(join(dir, "tab\tname.h"))), `tab\\tname.h is among ${opened.join(", ")}`);
});

test("readers: the files a compiler opened are the first rule's prerequisites, not the empty rules -MP adds for each header", () => {
  const repo = resolve("/repo");
  const dependencies = "a.o: a.c pal.h \\\n  inc/b.h\n\npal.h:\n\ninc/b.h:\n";
  assert.deepEqual(openedFiles(dependencies, repo), [join(repo, "a.c"), join(repo, "pal.h"), join(repo, "inc", "b.h")]);
  // Make's escapes come off (a space, a #, a $), and a Windows path keeps its own backslashes.
  assert.deepEqual(openedFiles("a.o: my\\ file.h odd\\#name.h cost$$.h \\\\\\ spaced\\\\x.h\n", repo), [join(repo, "my file.h"), join(repo, "odd#name.h"), join(repo, "cost$.h"), resolve(repo, "\\ spaced\\\\x.h")]);
  assert.deepEqual(openedFiles("a.o: C:\\Users\\RUNNER~1\\AppData\\a.c C:\\Users\\RUNNER~1\\pal.h\r\n", repo), [resolve(repo, "C:\\Users\\RUNNER~1\\AppData\\a.c"), resolve(repo, "C:\\Users\\RUNNER~1\\pal.h")]);
  // GCC escapes a tab in a name as it does a space.
  assert.deepEqual(openedFiles("a.o: tab\\\tname.h next.h\n", repo), [join(repo, "tab\tname.h"), join(repo, "next.h")]);
  // A name that ends in a backslash before the space after it: make writes it doubled, and reads one.
  assert.deepEqual(openedFiles("a.o: odd\\\\ next.h\n", repo), [resolve(repo, "odd\\"), join(repo, "next.h")]);
});

test("readers: a dependency file is read whole: a line that isn't a rule, a rule with no target, a first rule that names nothing, a second rule with prerequisites, a backslash that escapes nothing, a bare $ and no rule at all are unread", () => {
  const repo = resolve("/repo");
  const unread = (text: string) => readDepfile(text, repo).unread;
  assert.deepEqual(unread(""), ["it holds no rule"]);
  assert.deepEqual(unread("\n\n"), ["it holds no rule"]);
  assert.match(unread("a.o: a.c\nnot a rule\n").join("\n"), /"not a rule" isn't a rule/);
  assert.match(unread("a.o: a.c\nb.o: b.c\n").join("\n"), /a second rule names "b\.c"/);
  assert.match(unread("a.o: a.c $(HOME)/b.h\n").join("\n"), /holds a \$ that isn't Make's \$\$ escape/);
  // GCC and clang name the file they compiled first, and escape every backslash they don't leave a path's own.
  assert.deepEqual(unread(": a.c\n"), ['": a.c" names no target']);
  assert.deepEqual(unread("a.o: a.c\n: b.h\n"), ['": b.h" names no target', 'a second rule names "b.h"']);
  assert.deepEqual(unread("a.o:\n"), ["its first rule names no prerequisite"]);
  assert.deepEqual(unread("a.o:\npal.h:\n"), ["its first rule names no prerequisite"]);
  assert.deepEqual(unread("a.o: a.c \\"), ["its first rule holds \"\\\", a backslash that escapes nothing"]);
  assert.deepEqual(readDepfile("a.o: a.c b\\", repo).records, [join(repo, "a.c"), join(repo, "b")]);
  assert.equal(readDepfile("a.o: a.c b\\", repo).unread.length, 1);
  // What a rule names is still read beside what can't be: the caller refuses on the unread line, never on a guess.
  assert.deepEqual(readDepfile("a.o: a.c\njunk\n", repo).records, [join(repo, "a.c")]);
});

/** A seeded generator of 32-bit numbers, read from its high bits, so each run draws the same texts. */
function seeded(seed: number): (below: number) => number {
  let state = seed >>> 0;
  return below => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * below);
  };
}

/** How the regular expressions the rule grammar replaced split a rule into names, and undid each name's escapes. */
function regexRule(rule: string): { names: string[]; dangling: boolean; unescaped: string[] } {
  const word = /(?:\\.|[^\s\\])+/g;
  const names = rule.match(word) ?? [];
  const unescaped = names.map(name => name.replace(/\$\$/g, "$").replace(/(\\+)([ \t#])/g, (_, slashes: string, char: string) => "\\".repeat(slashes.length >> 1) + char)
    .replace(/\\+$/, slashes => "\\".repeat(slashes.length >> 1)));
  return { names, dangling: rule.replace(word, "").trim() !== "", unescaped };
}

test("readers: a rule's names split and unescape as the regular expressions they replaced read them, astral characters and lone surrogates included", () => {
  // Blanks are the space and the tab, as Make's: the regular expressions also split at every other blank, and a
  // backslash before a line break escaped nothing, where Make's escape takes any character after it.
  const pieces = [" ", "\t", "\\", "\\", "#", "$", "a", "b", ":", "/", "C:", "😀", "\ud800", "\udc00", "é"];
  const draw = seeded(0x6466);
  for (let n = 0; n < 5_000; n++) {
    const rule = Array.from({ length: draw(16) }, () => pieces[draw(pieces.length)]!).join("");
    const read = ruleNames(rule);
    const expected = regexRule(rule);
    assert.deepEqual({ names: read.names, dangling: read.dangling }, { names: expected.names, dangling: expected.dangling }, JSON.stringify(rule));
    assert.deepEqual(read.names.map(unescapeName), expected.unescaped, JSON.stringify(rule));
  }
  // Where they differ on purpose: a no-break space is part of a name, as Make reads it.
  assert.deepEqual(ruleNames("a\u00a0b.h c.h").names, ["a\u00a0b.h", "c.h"]);
  assert.deepEqual(regexRule("a\u00a0b.h c.h").names, ["a", "b.h", "c.h"]);
});
