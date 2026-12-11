#!/usr/bin/env node
/**
 * Splits a staged folder into the staged folders of an archive in parts, `<prefix>.part1`, `<prefix>.part2`, …, whose
 * files together are the folder's. Every file but licenses/ and pdd-kit-build.json splits by size: those files of each
 * part total at most `<bytes>`. Part 1 also holds licenses/ and its own manifest outside that budget, so the budget
 * must leave room for them under the size an archive part may reach. The files that split by size are taken in
 * bytewise path order, and a part starts when the next of them would pass the budget; each file is a hard link where
 * the file system allows, a copy elsewhere. No file is in two parts, and no part holds a link, so each part is checked
 * on its own and their union is the folder. Part 1 holds licenses/, every empty folder (git's `refs/heads`, say) and
 * pdd-kit-build.json with `part: 1` and `parts`; part N after it holds pdd-kit-build.part<N>.json, the same with
 * `part: N`. A file that splits by size and is larger than the budget stops the split before any file is placed. Which
 * files ride in part 1, which file is too large, and which part each file goes in are
 * packages/core/src/part-rules.ts's proved rules; the walk, the sort, the sizes and the placing stay here.
 *
 *   node split.mjs <folder> <bytes> <prefix>
 */
import { copyFileSync, linkSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import { firstTooLarge, partsOf, ridesFirst } from "../../../packages/core/src/part-rules.ts";

const [folder, budgetText, prefix] = process.argv.slice(2);
const budget = Number(budgetText);
// At most 2^52 bytes, so the sum of two sizes no larger than the budget is exact, as the rules' proof takes it.
if (!folder || !prefix || !Number.isSafeInteger(budget) || budget <= 0 || budget > 2 ** 52) {
  process.stderr.write("usage: node split.mjs <folder> <bytes> <prefix>\n");
  process.exit(2);
}

const files = [];
const empty = [];
const walk = (dir) => {
  const entries = readdirSync(dir, { withFileTypes: true });
  if (entries.length === 0 && dir !== folder) empty.push(relative(folder, dir));
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.isFile()) files.push(relative(folder, path).split("\\").join("/"));
    else throw new Error(`${path} is neither a file nor a folder: copy links before splitting`);
  }
};
walk(folder);
files.sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));

// Each file's size as the split counts it: a file that rides in part 1, outside the budget, counts none, unread.
const sizes = files.map(file => (ridesFirst(file) ? 0 : statSync(join(folder, file)).size));
const tooLarge = firstTooLarge(files, sizes, budget);
if (tooLarge < files.length) {
  throw new Error(`${files[tooLarge]} is ${sizes[tooLarge]} bytes, more than a part's ${budget}`);
}
// The files that split by size, by the part partsOf gives each; part 1 is there even when none does.
const parts = [[]];
for (const [index, part] of partsOf(files, sizes, budget).entries()) {
  if (ridesFirst(files[index])) continue;
  while (parts.length <= part) parts.push([]);
  parts[part].push(files[index]);
}

const place = (from, to) => {
  mkdirSync(dirname(to), { recursive: true });
  try {
    linkSync(from, to);
  } catch {
    copyFileSync(from, to);
  }
};
const build = JSON.parse(readFileSync(join(folder, "pdd-kit-build.json"), "utf8"));
parts.forEach((names, index) => {
  const part = `${prefix}.part${index + 1}`;
  const licenses = index === 0 ? files.filter(file => file.startsWith("licenses/")) : [];
  for (const name of [...names, ...licenses]) place(join(folder, name), join(part, name));
  if (index === 0) for (const dir of empty) mkdirSync(join(part, dir), { recursive: true });
  const manifest = index === 0 ? "pdd-kit-build.json" : `pdd-kit-build.part${index + 1}.json`;
  writeFileSync(join(part, manifest), `${JSON.stringify({ ...build, part: index + 1, parts: parts.length }, null, 2)}\n`);
  process.stderr.write(`${part}: ${names.length} files\n`);
});
