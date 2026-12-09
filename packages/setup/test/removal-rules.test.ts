import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, posix, win32 } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { foldersBetween, isMarkFor, isPlainName, markLine, safeFolder } from "../src/removal-rules.ts";

/** The folders uninstall checked between `data` and `path` before the rule: each dirname longer than `data`. */
function dirnamesBetween(path: typeof posix, data: string, of: string): string[] {
  const folders: string[] = [];
  for (let folder = path.dirname(of); folder.length > data.length; folder = path.dirname(folder)) folders.push(folder);
  return folders;
}

/** Uninstall's mark check before the rule, on the mark's bytes. */
function regexMark(bytes: Buffer, tool: string, version: string): boolean {
  const id = /^\{"tool":"[^"]*","version":"[^"]*","id":"([0-9a-f-]+)"\}\n$/.exec(bytes.toString("latin1"))?.[1];
  return id !== undefined && bytes.equals(Buffer.from(`${JSON.stringify({ tool, version, id })}\n`));
}

test("finds the same folders between as dirname did, for every path join writes", () => {
  for (const [path, data, names] of [
    [posix, "/home/ann/.pdd-kit", ["tools", "verus", "0.9"]],
    [posix, "/.pdd-kit", ["uv", "0.9.5", "x86_64-unknown-linux-gnu"]],
    [posix, "/home/ann/.pdd-kit", ["setup.json"]],
    [win32, "C:\\Users\\ann\\.pdd-kit", ["tools", "verus", "0.9"]],
    [win32, "C:\\.pdd-kit", ["tools", "lean"]],
    [win32, "\\\\server\\share\\ann\\.pdd-kit", ["tools", "tla", "1.8"]],
  ] as const) {
    for (let depth = 1; depth <= names.length; depth++) {
      const of = path.join(data, ...names.slice(0, depth));
      assert.deepEqual(foldersBetween(data, of, path.sep), dirnamesBetween(path, data, of), of);
    }
  }
});

test("finds every folder between deepest first, and neither the data folder nor the path", () => {
  assert.deepEqual(foldersBetween("/h/.pdd-kit", "/h/.pdd-kit/tools/verus/0.9", "/"), ["/h/.pdd-kit/tools/verus", "/h/.pdd-kit/tools"]);
  assert.deepEqual(foldersBetween("/h/.pdd-kit", "/h/.pdd-kit/tools", "/"), []);
});

test("takes a trailing separator for no folder, as dirname did, and a doubled one for both folders it separates", () => {
  assert.deepEqual(foldersBetween("/some/data", "/some/data/child/", "/"), dirnamesBetween(posix, "/some/data", "/some/data/child/"));
  assert.deepEqual(foldersBetween("/d", "/d/a/b/", "/"), ["/d/a"]);
  assert.deepEqual(foldersBetween("/d", "/d/a//b", "/"), ["/d/a/", "/d/a"]);
  assert.deepEqual(dirnamesBetween(posix, "/d", "/d/a//b"), ["/d/a/"]);
});

test("decides which folders are safe to remove as the comparison before the rule did", () => {
  const before = (target: string, home: string, root: string, separator: string) =>
    target !== root && target !== home && !home.startsWith(`${target}${separator}`);
  for (const [target, home, root, separator] of [
    ["/home/ann", "/home/ann", "/", "/"],
    ["/home", "/home/ann", "/", "/"],
    ["/", "/home/ann", "/", "/"],
    ["/home/an", "/home/ann", "/", "/"],
    ["/home/ann/.pdd-kit", "/home/ann", "/", "/"],
    ["/home/ann/.pdd-kit/tools", "/home/ann", "/", "/"],
    ["/home/😀", "/home/😀/ann", "/", "/"],
    ["/home/😀a", "/home/😀/ann", "/", "/"],
    ["C:\\", "C:\\Users\\ann", "C:\\", "\\"],
    ["C:\\Users", "C:\\Users\\ann", "C:\\", "\\"],
    ["C:\\Users\\ann\\.pdd-kit", "C:\\Users\\ann", "C:\\", "\\"],
    ["D:\\pdd-kit", "C:\\Users\\ann", "D:\\", "\\"],
    ["\\\\server\\share\\", "\\\\server\\share\\ann", "\\\\server\\share\\", "\\"],
    ["\\\\server\\share\\ann", "\\\\server\\share\\ann", "\\\\server\\share\\", "\\"],
  ] as const) {
    assert.equal(safeFolder(target, home, root, separator), before(target, home, root, separator), `${target} under ${home}`);
  }
});

test("reads a mark as uninstall did before the rule, for every name the rule covers", () => {
  const names: Array<[string, string]> = [["verus", "0.2026.11.29.f823b28"], ["tla", "1.8"], ["lean", "4.34.0"], ["a b~", "x-1"]];
  const texts = (tool: string, version: string) => [
    `{"tool":"${tool}","version":"${version}","id":"4e5f-6a"}\n`,
    `{"tool":"${tool}","version":"${version}","id":"0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d"}\n`,
    `{"tool":"${tool}","version":"${version}","id":"-"}\n`,
    `{"tool":"${tool}","version":"${version}","id":""}\n`,
    `{"tool":"${tool}","version":"${version}","id":"4E5F"}\n`,
    `{"tool":"${tool}", "version":"${version}","id":"4e5f"}\n`,
    `{"tool":"${tool}","version":"${version}","id":"4e5f"}`,
    `{"tool":"${tool}","version":"${version}","id":"4e5f"}\n\n`,
    `{"tool":"${tool}","version":"${version}","id":"4e5f","more":1}\n`,
    `{"version":"${version}","tool":"${tool}","id":"4e5f"}\n`,
    `{"tool":"${tool}","version":"other","id":"4e5f"}\n`,
    `x{"tool":"${tool}","version":"${version}","id":"4e5f"}\n`,
  ];
  for (const [tool, version] of names) {
    assert.ok(isPlainName(tool) && isPlainName(version));
    for (const text of texts(tool, version)) {
      const bytes = Buffer.from(text);
      assert.equal(isMarkFor(bytes.toString("latin1"), tool, version), regexMark(bytes, tool, version), JSON.stringify(text));
    }
  }
});

test("covers names whose line is the JSON an install writes, and takes no mark for any other name, not even JSON's line", () => {
  for (const name of ["verus", "0.9", " ~!#$%&'()*+,-./:;<=>?@[]^_`{|}"]) {
    assert.ok(isPlainName(name), name);
    assert.equal(markLine(name, name, "4e5f"), `${JSON.stringify({ tool: name, version: name, id: "4e5f" })}\n`);
  }
  for (const name of ["a\"b", "a\\b", "ve\trus", "vérus", "😀", "\u007f", "\ud800"]) {
    assert.ok(!isPlainName(name), JSON.stringify(name));
    const line = Buffer.from(`${JSON.stringify({ tool: name, version: "0.9", id: "4e5f" })}\n`);
    assert.equal(isMarkFor(line.toString("latin1"), name, "0.9"), false, JSON.stringify(name));
  }
});

test("decodes each byte as latin1 to the one character of the same code", () => {
  for (let byte = 0; byte < 256; byte++) {
    const text = Buffer.from([byte]).toString("latin1");
    assert.equal(text.length, 1);
    assert.equal(text.charCodeAt(0), byte);
  }
});

const core = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "core", "src", "backends", "tool-mark.ts");

test("holds the mark functions core's installs check with, the same text but for the promise above isMarkFor", () => {
  const functions = (file: string) => {
    const text = readFileSync(file, "utf8");
    const start = text.indexOf("/** Whether the one character");
    const end = text.indexOf("\n}\n", text.indexOf("export function isMarkFor")) + 3;
    return text.slice(start, end).split("\n").filter(line => !/^ {2}\/\/ The .* only when it is exactly the one line/.test(line)).join("\n");
  };
  assert.equal(functions(join(dirname(fileURLToPath(import.meta.url)), "..", "src", "removal-rules.ts")), functions(core));
});
