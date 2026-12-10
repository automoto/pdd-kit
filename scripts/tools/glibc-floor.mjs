#!/usr/bin/env node
// glibc-floor.mjs <tool folder>: finds every ELF file in the folder, and every Linux .so inside a .jar in it (a JNI
// library a Java tool unpacks when it runs), reads the glibc symbol versions each one needs (GLIBC_x.y in its
// version-needed section, through `readelf -V`), and records the newest per Linux platform, by each ELF's machine (x86-64
// or AArch64; a library for another machine, such as a jar's loongarch64 one, never runs on a platform pdd-kit has), as
// "glibc": { "linux-x64": "x.y", "linux-arm64": "x.y" } in the folder's pdd-kit-build.json: the oldest glibc the tool
// runs on there. A folder with nothing that needs glibc records nothing.
import { spawnSync } from "node:child_process";
import { closeSync, lstatSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
const newer = (a, b) => {
  const [x, y] = [a, b].map(v => v.split(".").map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};
/** The Linux platform an ELF file runs on, from its machine field, or undefined for any other machine. */
const platformOf = path => {
  const fd = openSync(path, "r");
  try {
    const head = Buffer.alloc(20);
    readSync(fd, head, 0, 20, 0);
    const machine = head[5] === 2 ? head.readUInt16BE(18) : head.readUInt16LE(18);
    return { 62: "linux-x64", 183: "linux-arm64" }[machine];
  } finally {
    closeSync(fd);
  }
};
const floors = {};
const from = {};
for (const file of files) {
  const platform = platformOf(file);
  if (platform === undefined) continue;
  const run = spawnSync("readelf", ["-V", "-W", file], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(`readelf -V ${file} failed: ${run.stderr}`);
  for (const [, version] of run.stdout.matchAll(/Name: GLIBC_([0-9]+(?:\.[0-9]+)+)\b/g)) {
    if (floors[platform] === undefined || newer(version, floors[platform])) {
      floors[platform] = version;
      from[platform] = labels.get(file) ?? file.slice(folder.length + 1);
    }
  }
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
