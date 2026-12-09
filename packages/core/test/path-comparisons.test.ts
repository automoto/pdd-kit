import "./support/setup.ts";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../src/", import.meta.url));

/** A path git reports: the top level, git directory or common directory `git rev-parse` gave (`GitDirectories`). */
const fromGit = /\.(?:top|gitDirectory|commonDirectory)\b(?!\s*\()/;
/** A path as the file system names it, through every link on the way: from `realpath`, or a helper of pdd-kit's that calls it. */
const physical = /^(?:await\s+)?(?:(?:realpath|real|physical)\s*\(|real[A-Z]\w*$)/;

/** Where the operand that ends before `end` (going back) or starts at `from` (going on) stops: at depth 0, at a mark no operand holds. */
function operand(line: string, at: number, step: 1 | -1): string {
  let depth = 0;
  let index = at;
  for (; index >= 0 && index < line.length; index += step) {
    const char = line[index]!;
    if (char === (step === 1 ? "(" : ")") || char === (step === 1 ? "[" : "]")) depth++;
    else if (char === (step === 1 ? ")" : "(") || char === (step === 1 ? "]" : "[")) {
      if (depth === 0) break;
      depth--;
    } else if (depth === 0 && ",;?:&|{}=!<>".includes(char)) break;
  }
  const text = step === 1 ? line.slice(at, index) : line.slice(index + 1, at + 1);
  return text.trim().replace(/^(?:return|const|let|await\s+return)\s+/, "");
}

/** The two operands of each `===` and `!==` of a line. */
function comparisons(line: string): Array<[string, string]> {
  return [...line.matchAll(/[!=]==/g)].map(match => [operand(line, match.index - 1, -1), operand(line, match.index + 3, 1)]);
}

async function sources(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  return entries.filter(entry => entry.isFile() && entry.name.endsWith(".ts")).map(entry => join(entry.parentPath, entry.name));
}

// A checkout reached through a link: git named the clone's top level by the folder's own path, and pdd-kit compared it,
// as a string, with the linked path it was given.
test("pdd-kit compares a path git reports only with another git reports, or with both as the file system names them", async () => {
  const offending: string[] = [];
  for (const file of await sources(source)) {
    const lines = (await readFile(file, "utf8")).split("\n");
    lines.forEach((line, index) => {
      if (/^\s*(?:\/\/|\*|\/\*)/.test(line)) return;
      for (const [left, right] of comparisons(line)) {
        const git = [left, right].filter(side => fromGit.test(side)).length;
        if (git === 0 || git === 2) continue;
        if (physical.test(left) && physical.test(right)) continue;
        offending.push(`${relative(source, file)}:${index + 1}: ${left} vs ${right}`);
      }
    });
  }
  assert.deepEqual(offending, [], "a path git reports is compared with another as a string; compare both as realpath names them, or with another path git reports (a sandbox's /work may be a link)");
});

test("the path-comparison check finds a git top level compared with a configured path, and passes both through realpath or both from git", () => {
  const flagged = (line: string) => comparisons(line).some(([left, right]) => {
    const git = [left, right].filter(side => fromGit.test(side)).length;
    return git === 1 && !(physical.test(left) && physical.test(right));
  });
  assert.equal(flagged("  if (named.resolve(directories.top) !== place.worktree) return undefined;"), true);
  assert.equal(flagged("  return found.top === paths.worktree;"), true);
  assert.equal(flagged("  if (!top || !head || await real(top) !== await real(root)) {"), false);
  assert.equal(flagged("  if (!found || found.commonDirectory !== sourceDirectories.commonDirectory) {"), false);
  assert.equal(flagged("  if (!directories || directories.gitDirectory === directories.commonDirectory) return undefined;"), false);
  assert.equal(flagged("  if (realTop !== realPlace) return undefined;"), false);
});
