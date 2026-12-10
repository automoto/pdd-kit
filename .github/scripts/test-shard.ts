import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { testCommand } from "./test-plan.ts";

/** One runner's part of a list: the items at positions `shard - 1`, `shard - 1 + total`, and so on. */
export function part<T>(items: readonly T[], shard: number, total: number): T[] {
  return items.filter((_, index) => index % total === shard - 1);
}

const escapes: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", "0": "\0" };

/** A string literal's text with its escapes decoded, or undefined for an escape this doesn't decode. */
function decoded(raw: string): string | undefined {
  let text = "";
  for (let index = 0; index < raw.length; index++) {
    const character = raw[index]!;
    if (character !== "\\") {
      text += character;
      continue;
    }
    const escaped = raw[++index];
    if (escaped === undefined) return undefined;
    const hex = escaped === "u" ? /^[0-9a-fA-F]{4}/.exec(raw.slice(index + 1)) : escaped === "x" ? /^[0-9a-fA-F]{2}/.exec(raw.slice(index + 1)) : null;
    if (hex) {
      text += String.fromCharCode(Number.parseInt(hex[0], 16));
      index += hex[0].length;
    } else if (escaped === "u" || escaped === "x" || /[1-9]/.test(escaped)) {
      return undefined;
    } else {
      text += escapes[escaped] ?? escaped;
    }
  }
  return text;
}

/** The names of a test file's top-level tests and suites, when each is written as a string literal that isn't empty. */
export function topLevelNames(text: string): string[] {
  const names: string[] = [];
  for (const match of text.matchAll(/^(?:test|it|describe|suite)(?:\.(?:skip|todo|only))?\(\s*(["'])((?:\\.|(?!\1)[^\\\n])*)\1/gm)) {
    const name = decoded(match[2]!);
    if (name) names.push(name);
  }
  return names;
}

function alternatives(names: readonly string[]): string {
  return names.map(name => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
}

/** A name pattern that matches exactly the names given. */
function exactly(names: readonly string[]): string {
  return `^(?:${alternatives(names)})$`;
}

/**
 * A name pattern that matches every name but the ones given. Node also matches a pattern against the root test, named
 * <root>, and against the root's name joined with its ancestors', which is empty. The pattern matches neither, or every
 * test would match through the root.
 */
function allBut(names: readonly string[]): string {
  return `^(?!(?:${alternatives(names)})$)(?!<root>$)(?!$)`;
}

/**
 * The node --test runs that make up one runner's part of some files' top-level tests, one run for each file, so that a
 * name given to a runner picks tests from its own file only. Each of a file's top-level test names read from string
 * literals goes to one runner, which runs the file's tests of that name. The last runner runs the file's other top-level
 * tests, whatever their names, such as one named by a template. A test runs with every test in it, so a subtest runs
 * where its top-level test does, whatever its own name. The last runner can run a test in a suite given to another
 * runner again, since Node matches each test in a suite by its own name.
 */
export function byName(files: ReadonlyMap<string, readonly string[]>, shard: number, total: number): string[][] {
  const items = [...files].flatMap(([file, names]) => [...new Set(names)].map(name => ({ file, name })));
  const given = (file: string, runner: number) => part(items, runner, total).filter(item => item.file === file).map(item => item.name);
  return [...files].flatMap(([file, names]) => {
    if (shard < total) {
      const mine = given(file, shard);
      return mine.length === 0 ? [] : [[`--test-name-pattern=${exactly(mine)}`, file]];
    }
    const last = given(file, total);
    const others = [...new Set(names)].filter(name => !last.includes(name));
    return [[...(others.length === 0 ? [] : [`--test-name-pattern=${allBut(others)}`]), file]];
  });
}

function main(argv: readonly string[]): number {
  const [mode, spec, ...files] = argv;
  const [shard, total] = (spec ?? "").split("/").map(Number);
  if (!shard || !total || shard > total || (mode !== "--by-file" && mode !== "--by-name")) {
    console.error("usage: test-shard.ts --by-file SHARD/TOTAL [FILE…] | --by-name SHARD/TOTAL FILE…; --by-file reads a JSON list from TESTS when no file is named, and leaves out the files TESTED_ELSEWHERE names");
    return 2;
  }
  const listed = files.length > 0 ? files : (JSON.parse(process.env.TESTS ?? "[]") as string[]);
  // Files another job runs on this runner's system, named in TESTED_ELSEWHERE and split by spaces, run on no runner here.
  const elsewhere = new Set((process.env.TESTED_ELSEWHERE ?? "").split(" ").filter(file => file !== ""));
  const runs = mode === "--by-file"
    ? [part(listed.filter(file => !elsewhere.has(file)), shard, total)].filter(run => run.length > 0)
    : byName(new Map(listed.map(file => [file, topLevelNames(readFileSync(file, "utf8"))])), shard, total);
  if (runs.length === 0) {
    console.log(`Runner ${shard} of ${total} has no tests in its part.`);
    return 0;
  }
  const { flags } = testCommand(readFileSync("package.json", "utf8"));
  let status = 0;
  for (const args of runs) {
    const run = spawnSync(process.execPath, [...flags, ...args], { stdio: "inherit" });
    if (status === 0) status = run.status ?? 1;
  }
  return status;
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
