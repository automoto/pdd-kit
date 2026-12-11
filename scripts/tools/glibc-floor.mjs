#!/usr/bin/env node
// glibc-floor.mjs <tool folder>: finds every ELF file in the folder, and every Linux .so inside a .jar in it (a JNI
// library a Java tool unpacks when it runs), reads the glibc symbol versions each one needs (GLIBC_x.y in its
// version-needed section, through `readelf -V`), and records the newest per Linux platform, by each ELF's machine (x86-64
// or AArch64; a library for another machine, such as a jar's loongarch64 one, never runs on a platform pdd-kit has), as
// "glibc": { "linux-x64": "x.y", "linux-arm64": "x.y" } in the folder's pdd-kit-build.json: the oldest glibc the tool
// runs on there. A folder with nothing that needs glibc records nothing. Which versions readelf names, which of them is
// the newest, by the order pdd-kit's install compares a machine's glibc against, and which platform a header names are
// decided by packages/core/src/glibc-floor-rules.ts, proved with LemmaScript.
import { spawnSync } from "node:child_process";
import { closeSync, lstatSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { floorIndex, glibcVersions, platformOf } from "../../packages/core/src/glibc-floor-rules.ts";
import { readZipEntry, zipEntries } from "./zip-read.mjs";

const folder = process.argv[2];
const elf = Buffer.from([0x7f, 0x45, 0x4c, 0x46]);
const isElf = path => {
  const fd = openSync(path, "r");
  try {
    const head = Buffer.alloc(4);
    return readSync(fd, head, 0, 4, 0) === 4 && head.equals(elf);
  } finally {
    closeSync(fd);
  }
};
const files = [];
const walk = dir => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const stat = lstatSync(path);
    if (stat.isDirectory()) walk(path);
    else if (stat.isFile() && stat.size > 64 && isElf(path)) files.push(path);
  }
};
walk(folder);
// Linux libraries inside jars, written out to be read.
const scratch = mkdtempSync(join(tmpdir(), "glibc-floor-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));
const walkJars = dir => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const stat = lstatSync(path);
    if (stat.isDirectory()) walkJars(path);
    else if (stat.isFile() && name.endsWith(".jar")) {
      for (const entry of zipEntries(path)) {
        if (!/linux/i.test(entry.name) || !/\.so(\.[0-9]+)*$/.test(entry.name)) continue;
        const bytes = readZipEntry(path, entry);
        if (!bytes.subarray(0, 4).equals(elf)) continue;
        const out = join(scratch, `${files.length}-${entry.name.replaceAll("/", "_")}`);
        writeFileSync(out, bytes);
        files.push(out);
        labels.set(out, `${path.slice(folder.length + 1)}!${entry.name}`);
      }
    }
  }
};
const labels = new Map();
walkJars(folder);
/** The Linux platform an ELF file runs on, from its header's byte order and machine field, or "" for any other machine. */
const platformOfFile = path => {
  const fd = openSync(path, "r");
  try {
    const head = Buffer.alloc(20);
    readSync(fd, head, 0, 20, 0);
    return platformOf(head[5], head[18], head[19]);
  } finally {
    closeSync(fd);
  }
};
// Every glibc version each platform's files need, in the order they are read, and the file that needs each.
const needed = {};
const neededBy = {};
for (const file of files) {
  const platform = platformOfFile(file);
  if (platform === "") continue;
  const run = spawnSync("readelf", ["-V", "-W", file], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(`readelf -V ${file} failed: ${run.stderr}`);
  for (const version of glibcVersions(run.stdout)) {
    (needed[platform] ??= []).push(version);
    (neededBy[platform] ??= []).push(labels.get(file) ?? file.slice(folder.length + 1));
  }
}
// Each platform's floor is the first of its versions that is at least every one of them.
const floors = {};
const from = {};
for (const [platform, versions] of Object.entries(needed)) {
  const best = floorIndex(versions);
  floors[platform] = versions[best];
  from[platform] = neededBy[platform][best];
}
if (Object.keys(floors).length > 0) {
  const buildFile = join(folder, "pdd-kit-build.json");
  const build = JSON.parse(readFileSync(buildFile, "utf8"));
  build.glibc = Object.fromEntries(Object.entries(floors).sort());
  writeFileSync(buildFile, `${JSON.stringify(build, null, 2)}\n`);
  for (const [platform, version] of Object.entries(build.glibc)) process.stdout.write(`${folder}: ${platform} needs glibc ${version} (${from[platform]})\n`);
} else {
  process.stdout.write(`${folder}: no ELF file needs glibc\n`);
}
