/**
 * Opening a file of the project's without following a link, where the native module's folder handle isn't at hand.
 */
import { constants, type BigIntStats } from "node:fs";
import { lstat, open, readlink, type FileHandle } from "node:fs/promises";
import { dirname } from "node:path";

import { printedPath } from "../workflows/lib/printed-path.ts";

/** What is at a path below the project's root, looked at without following a link. */
export type Opened =
  | { kind: "missing" | "folder" | "other" }
  | { kind: "link"; target: string }
  | { kind: "file"; handle: FileHandle; found: BigIntStats };

const gone = (error: unknown) => ["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "");

/**
 * What is at `path`, below the project's root `root`, opened first and then looked at, never through a link: a link on
 * the way below `root` throws (one above it, as macOS's /var, is the person's own); the open follows no link at
 * `path` where the system can refuse one, and a link there is named by its target's text; the file opened must be the
 * one `path` holds, looked at without following a link (Windows has no refusing open), by device and number. A
 * regular file comes back open, for the caller to read and close. Any error but a missing path throws.
 */
export async function openBelow(root: string, path: string): Promise<Opened> {
  for (let folder = dirname(path); folder.length > root.length; folder = dirname(folder)) {
    const found = await lstat(folder).catch((error: unknown) => {
      if (gone(error)) return undefined;
      throw error;
    });
    if (found?.isSymbolicLink()) throw new Error(`${printedPath(path)} is reached through the link ${printedPath(folder)}, so it isn't read`);
  }
  let handle: FileHandle;
  try {
    handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (gone(error)) return { kind: "missing" };
    if (code === "EISDIR") return { kind: "folder" };
    if (code === "ELOOP" || code === "EMLINK") return { kind: "link", target: await readlink(path) };
    throw error;
  }
  try {
    const found = await handle.stat({ bigint: true });
    const named = await lstat(path, { bigint: true });
    if (named.isSymbolicLink()) {
      await handle.close();
      return { kind: "link", target: await readlink(path) };
    }
    if (found.dev !== named.dev || found.ino !== named.ino) throw new Error(`${printedPath(path)} changed while it was opened`);
    if (!found.isFile()) {
      await handle.close();
      return { kind: found.isDirectory() ? "folder" : "other" };
    }
    return { kind: "file", handle, found };
  } catch (error) {
    await handle.close().catch(() => undefined);
    throw error;
  }
}
