import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { readNulList } from "../src/readers/git-list.ts";
import { temporary } from "./support/hermetic.ts";

test("readers: a -z listing reads as git's entries in order, every character of a path kept", () => {
  assert.deepEqual(readNulList(""), { records: [], unread: [] });
  assert.deepEqual(readNulList("a.c\0dir/b c.c\0new\nline.c\0😀.c\0"), { records: ["a.c", "dir/b c.c", "new\nline.c", "😀.c"], unread: [] });
});

test("readers: a -z listing cut short, or with an empty entry, is unread, never read as a path or as nothing", () => {
  assert.deepEqual(readNulList("a.c\0b.c"), { records: ["a.c"], unread: ['"b.c" ends the listing without a NUL, so it may be cut short'] });
  assert.deepEqual(readNulList("a.c\0\0b.c\0"), { records: ["a.c", "b.c"], unread: ["entry 2 is empty, which git never lists"] });
  assert.deepEqual(readNulList("\0"), { records: [], unread: ["entry 1 is empty, which git never lists"] });
});

test("readers: a -z listing given as git's bytes reads only when it is UTF-8, never with a name changed by decoding", () => {
  const bytes = (...values: number[]) => Uint8Array.from(values);
  assert.deepEqual(readNulList(bytes(0x61, 0x2e, 0x63, 0, 0xc3, 0xa9, 0x2e, 0x63, 0)), { records: ["a.c", "é.c"], unread: [] });
  assert.deepEqual(readNulList(bytes(0xef, 0xbb, 0xbf, 0x61, 0)), { records: ["\ufeffa"], unread: [] }, "a byte order mark is part of the name");
  for (const name of [bytes(0xff, 0x2e, 0x63, 0), bytes(0x61, 0xc3, 0), bytes(0xed, 0xa0, 0x80, 0)]) {
    assert.deepEqual(readNulList(name), { records: [], unread: ["the listing isn't UTF-8, so a name in it can't be read as git wrote it"] });
  }
});

test("readers: what git ls-files -z prints for a repository reads whole, a name with a space, a newline and a non-ASCII character included", async t => {
  const dir = temporary("pdd-kit-git-list-");
  const env = { ...process.env, LC_ALL: "C", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(dir, "no-config") };
  const git = (...args: string[]) => spawnSync("git", args, { cwd: dir, encoding: "utf8", env });
  if (git("init", "-q").status !== 0) return t.skip("git can't make a repository here");
  const names = ["a.c", "b c.c", "é.c", ...(process.platform === "win32" ? [] : ["new\nline.c"])];
  for (const name of names) await writeFile(join(dir, name), "int x;\n");
  assert.equal(git("add", "--", ...names).status, 0);
  const listed = git("ls-files", "-z", "--", "*.c");
  assert.equal(listed.status, 0, listed.stderr);
  assert.deepEqual(readNulList(listed.stdout), { records: [...names].sort(), unread: [] });
  const raw = spawnSync("git", ["ls-files", "-z", "--", "*.c"], { cwd: dir, env });
  assert.deepEqual(readNulList(raw.stdout), { records: [...names].sort(), unread: [] }, "the same listing, read from git's bytes");
});
