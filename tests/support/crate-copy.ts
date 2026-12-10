import { cp, readFile, readdir, realpath, rm } from "node:fs/promises";
import { basename, join, relative } from "node:path";
import { temporary } from "../../packages/core/test/support/hermetic.ts";

/** Whether a path is a Cargo `target` folder, which a test neither copies nor compares. */
const buildOutput = (path: string) => basename(path) === "target";

/** Every symbolic link under `dir`, by its path relative to `root`. */
async function links(root: string, dir = root): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) found.push(relative(root, path));
    else if (entry.isDirectory()) found.push(...await links(root, path));
  }
  return found;
}

/**
 * A copy of the crates in `source` for a test to write into and run Cargo in, removed by the cleanup it hands to
 * `onEnd` (a test passes `t.after`). The caller's folder is never written, so a test that fails halfway leaves it as it
 * was. Cargo's `target` folders stay behind. A copied symbolic link would still lead a write back out of the copy, so a
 * copy that holds one is refused before anything is written to it.
 */
export async function ownCopy(source: string, name: string, onEnd: (cleanup: () => Promise<void>) => void): Promise<string> {
  const dir = temporary(`pdd-kit-${name}-`);
  onEnd(() => rm(dir, { recursive: true, force: true }));
  await cp(await realpath(source), dir, { recursive: true, filter: path => !buildOutput(path) });
  const found = await links(dir);
  if (found.length > 0) throw new Error(`${source} holds symbolic links, which a test would write through: ${found.join(", ")}. Replace them with the files they point to.`);
  return dir;
}

/** Every file under `dir` but Cargo's build output, by its path relative to `dir`, with its contents. */
export async function snapshot(dir: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    const name = relative(dir, path);
    if (name.split(/[\\/]/).some(buildOutput)) continue;
    files[name] = await readFile(path, "utf8");
  }
  return files;
}
