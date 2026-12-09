import { createHash, randomUUID } from "node:crypto";
import { lstatSync, readdirSync, readFileSync, readlinkSync, rmdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

// The installers run this file with node, so it imports nothing but Node.js.

const recordName = ".pdd-kit-installer";

/**
 * The record of what PDD Kit's installer put in its copy of PDD Kit, kept in the copy. It maps each file's path to its
 * SHA-256, and each link's path to its target, under an id of its own, so two installs of the same files differ.
 */
export const recordFile = (copy: string): string => join(copy, recordName);

/** Whether `path` is a folder itself, not a link to one (or a junction, on Windows). */
const realFolder = (path: string) => lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === true;

const sha256 = (file: string) => `sha256:${createHash("sha256").update(readFileSync(file)).digest("hex")}`;

/**
 * Every file and link in `copy` but the record, by its path in the copy with / between folders, with what it holds: a
 * link's target, and a regular file's SHA-256 when `recorded` is undefined or lists the file with one. Any other file,
 * such as a pipe, is never read: it is "file" or "other", which no record holds. A .git folder is one entry, "git",
 * which no record holds either: its stashes and commits are someone's work, and the installers record a copy only
 * after removing the .git of the clone it came from.
 */
function contents(copy: string, recorded?: Map<string, string>): Map<string, string> {
  const found = new Map<string, string>();
  const visit = (folder: string) => {
    // Each entry's type comes from lstat: Windows' directory listing calls an npm junction a folder, and the walk must
    // never go through one.
    for (const entry of readdirSync(folder)) {
      const path = join(folder, entry);
      const name = relative(copy, path).split(sep).join("/");
      if (name === recordName) continue;
      const stat = lstatSync(path);
      if (stat.isSymbolicLink()) found.set(name, `link:${readlinkSync(path)}`);
      else if (stat.isDirectory()) name === ".git" ? found.set(name, "git") : visit(path);
      else if (stat.isFile() && (recorded === undefined || recorded.get(name)?.startsWith("sha256:"))) found.set(name, sha256(path));
      else found.set(name, stat.isFile() ? "file" : "other");
    }
  };
  visit(copy);
  return found;
}

/** Records everything in `copy`, a folder the installer has just filled, as what the installer put there. */
export function recordCopy(copy: string): void {
  const files = [...contents(copy)].filter(([, holds]) => holds !== "other" && holds !== "git");
  writeFileSync(recordFile(copy), `${JSON.stringify({ id: randomUUID(), files: Object.fromEntries(files) })}\n`);
}

function readRecord(copy: string): Map<string, string> | undefined {
  try {
    if (!lstatSync(recordFile(copy)).isFile()) return undefined;
    const { files } = JSON.parse(readFileSync(recordFile(copy), "utf8")) as { files?: Record<string, string> };
    return files && typeof files === "object" ? new Map(Object.entries(files)) : undefined;
  } catch {
    return undefined;
  }
}

/** The bytes `path` takes: a file's or a link's own size, or everything in a folder. */
export function sizeOf(path: string): number {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (stat === undefined) return 0;
  if (!stat.isDirectory()) return stat.size;
  return readdirSync(path).reduce((total, name) => total + sizeOf(join(path, name)), 0);
}

/**
 * What removing the installer's copy at `copy` would do: remove each file the record lists that still holds what the
 * installer put there, and keep everything else, named by its path in the copy. Undefined when `copy` is a link, or
 * holds no record.
 */
export function copyPlan(copy: string): { remove: string[]; keep: string[]; bytes: number } | undefined {
  if (!realFolder(copy)) return undefined;
  const recorded = readRecord(copy);
  if (recorded === undefined) return undefined;
  const remove: string[] = [];
  const keep: string[] = [];
  for (const [name, holds] of contents(copy, recorded)) (recorded.get(name) === holds ? remove : keep).push(name);
  return { remove, keep, bytes: remove.reduce((total, name) => total + sizeOf(join(copy, name)), 0) };
}

/** Removes every folder in `folder`, and `folder` itself, that holds nothing once the folders in it are gone. */
function removeEmptyFolders(folder: string): void {
  // Checked again here, just before anything goes: the copy may have been replaced by a link since it was planned.
  if (!realFolder(folder)) return;
  for (const entry of readdirSync(folder)) if (realFolder(join(folder, entry))) removeEmptyFolders(join(folder, entry));
  if (readdirSync(folder).length === 0) rmdirSync(folder);
}

/** What `path` holds now, read the way `contents` reads it, for a file the record says holds `recorded`. */
function holdsNow(path: string, recorded: string): string | undefined {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (stat?.isSymbolicLink()) return `link:${readlinkSync(path)}`;
  return stat?.isFile() && recorded.startsWith("sha256:") ? sha256(path) : undefined;
}

/**
 * Removes what `copyPlan` says, then the record and every folder left empty, and says what it kept. Each file is read
 * again just before it goes, and each folder on its way checked to be a folder, not a link: a file that changed, or
 * one behind a link, stays. It removes nothing from a copy that is a link or holds no record, and the copy stays when it
 * still holds anything.
 */
export function removeCopy(copy: string): { kept: string[]; recorded: boolean } {
  const plan = copyPlan(copy);
  const recorded = readRecord(copy);
  if (plan === undefined || recorded === undefined) return { kept: [], recorded: false };
  const kept = [...plan.keep];
  for (const name of plan.remove) {
    const parts = name.split("/");
    const path = join(copy, ...parts);
    const folders = parts.slice(0, -1).map((_, at) => join(copy, ...parts.slice(0, at + 1)));
    if (!realFolder(copy) || !folders.every(realFolder) || holdsNow(path, recorded.get(name)!) !== recorded.get(name)) {
      kept.push(name);
      continue;
    }
    try {
      unlinkSync(path);
    } catch {
      // A junction on Windows is removed as a folder.
      rmdirSync(path);
    }
  }
  rmSync(recordFile(copy), { force: true });
  removeEmptyFolders(copy);
  return { kept, recorded: true };
}

/** The paths `kept` lists, one to a line: the first ten, then how many more. A .git says why it stays. */
export function keptLines(copy: string, kept: readonly string[]): string {
  const note = (name: string) => (name === ".git" ? ": a git repository that no longer matches the installed files; keep any commit or stash you need first" : "");
  const shown = kept.slice(0, 10).map(name => `  ${join(copy, ...name.split("/"))}${note(name)}\n`);
  return `${shown.join("")}${kept.length > 10 ? `  and ${kept.length - 10} more\n` : ""}`;
}

// The installers run `node installed-copy.ts record <copy>` once a new copy is ready, and `node installed-copy.ts remove
// <copy>` on the copy it replaced.
if (import.meta.main) {
  const [action, copy] = process.argv.slice(2);
  if (action === "record" && copy) {
    recordCopy(copy);
  } else if (action === "remove" && copy) {
    const { kept, recorded } = removeCopy(copy);
    const remove = process.platform === "win32" ? "Remove-Item -Recurse -Force <path>" : "rm -rf <path>";
    if (!recorded) console.log(`Kept ${copy}: it is a link, or the installer that made it kept no record of the files it put there. Once you've kept what you need from it, remove it with ${remove}.`);
    else if (kept.length) {
      console.log(`Kept ${copy}, with files the installer didn't put there. Remove what you don't need with ${remove}:\n${keptLines(copy, kept).trimEnd()}`);
    }
  } else {
    console.error("Usage: node installed-copy.ts record|remove <copy>");
    process.exitCode = 2;
  }
}
