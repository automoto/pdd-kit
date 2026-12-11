/**
 * The one walk pdd-kit makes below a folder that a tool writes by path itself, before its own use there by path. It
 * imports only Node's own modules and printed-path.ts, since the committed trust gates carry it.
 */
import { lstatSync, type Stats } from "node:fs";
import { dirname, resolve } from "node:path";

import { printedPath } from "../workflows/lib/printed-path.ts";

/**
 * The first symbolic link below `from` on the way to `path`, which is inside it, `path` included, or nothing: each part
 * is read with `lstat`, synchronously, so a handler of the process's exit can ask too. It is a check before a use by
 * path, for a folder a tool writes by path itself (Cargo's target, git's own folder, a TMPDIR), where folder handles
 * would contain pdd-kit's writes and none of the tool's; changing the folder between the check and the use needs the
 * right to write in it, which the person's own folder only they have.
 */
export function linkBelow(from: string, path: string): string | undefined {
  // Each folder from `from` down to `path`, found by walking up from `path`: no part of the path is cut out by hand.
  const chain: string[] = [];
  for (let at = resolve(path); at !== resolve(from); at = dirname(at)) {
    if (dirname(at) === at) {
      throw new Error(`${printedPath(path)} isn't below ${printedPath(from)}, so no link on the way to it could be ruled out.`);
    }
    chain.unshift(at);
  }
  for (const at of chain) {
    let found: Stats;
    try {
      found = lstatSync(at);
    } catch (error) {
      // Only a part that isn't there ends the walk: nothing below it is there either. Any other failure, such as a
      // folder that can't be read, rules nothing out, and stops the caller.
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
    if (found.isSymbolicLink()) return at;
  }
  return undefined;
}
