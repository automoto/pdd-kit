import { stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";

/**
 * A unit's files split by whether the project has them yet. A plan for new code names the files it will create: those
 * are `planned`, outputs no backend can read, so their contents never refuse a unit; a backend judges the `existing`
 * ones. Only a path with nothing at it is planned: one under a file, or one there but unreadable, counts as existing,
 * so the backend that reads it says why. Every backend's `supports()` applies this one rule.
 */
export async function filesOnDisk(files: readonly string[], project: string): Promise<{ existing: string[]; planned: string[] }> {
  const existing: string[] = [];
  const planned: string[] = [];
  for (const file of files) (await isThere(resolve(project, file)) ? existing : planned).push(file);
  return { existing, planned };
}

/**
 * Whether something is at `path`, or `path` lies under a file, where nothing can be created: either way a backend
 * reads it and says why. A stat says so with any error but ENOENT. Windows says ENOENT for a path under a file too,
 * where POSIX says ENOTDIR, so then the nearest existing folder above the path decides: a file there means the path is
 * under it.
 */
async function isThere(path: string): Promise<boolean> {
  const missing = await stat(path).then(() => false, (error: NodeJS.ErrnoException) => error.code === "ENOENT");
  if (!missing) return true;
  for (let at = dirname(path); ; at = dirname(at)) {
    const found = await stat(at).catch(() => undefined);
    if (found !== undefined) return !found.isDirectory();
    if (dirname(at) === at) return false;
  }
}
