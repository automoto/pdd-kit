import { stat } from "node:fs/promises";
import { resolve } from "node:path";

/**
 * A unit's files split by whether the project has them yet. A plan for new code names the files it will create: those
 * are `planned`, outputs no backend can read, so their contents never refuse a unit; a backend judges the `existing`
 * ones. Only a path with nothing at it is planned: one under a file, or one there but unreadable, counts as existing,
 * so the backend that reads it says why. Every backend's `supports()` applies this one rule.
 */
export async function filesOnDisk(files: readonly string[], project: string): Promise<{ existing: string[]; planned: string[] }> {
  const existing: string[] = [];
  const planned: string[] = [];
  for (const file of files) {
    const there = await stat(resolve(project, file)).then(() => true, (error: NodeJS.ErrnoException) => error.code !== "ENOENT");
    (there ? existing : planned).push(file);
  }
  return { existing, planned };
}
