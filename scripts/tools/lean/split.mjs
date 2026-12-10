#!/usr/bin/env node
/**
 * Splits a staged folder into the staged folders of an archive in parts, `<prefix>.part1`, `<prefix>.part2`, …, whose
 * files together are the folder's, each part's files at most `<bytes>` in all, so no part's archive reaches that size
 * even stored. Files are taken in bytewise path order, and a part starts when the next file would pass the budget;
 * each is a hard link where the file system allows, a copy elsewhere. No file is in two parts, and no part holds a
 * link, so each part is checked on its own and their union is the folder. Part 1 holds licenses/, every empty folder
 * (git's `refs/heads`, say) and pdd-kit-build.json with `part: 1` and `parts`; part N after it holds
 * pdd-kit-build.part<N>.json, the same with `part: N`. A file larger than the budget stops the split.
 *
 *   node split.mjs <folder> <bytes> <prefix>
 */
import { copyFileSync, linkSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const [folder, budgetText, prefix] = process.argv.slice(2);
const budget = Number(budgetText);
if (!folder || !prefix || !Number.isSafeInteger(budget) || budget <= 0) {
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

const first = (file) => file === "pdd-kit-build.json" || file.startsWith("licenses/");
const parts = [[]];
let used = 0;
for (const file of files.filter(file => !first(file))) {
  const size = statSync(join(folder, file)).size;
  if (size > budget) throw new Error(`${file} is ${size} bytes, more than a part's ${budget}`);
  if (used + size > budget && parts.at(-1).length > 0) {
    parts.push([]);
    used = 0;
  }
  parts.at(-1).push(file);
  used += size;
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
