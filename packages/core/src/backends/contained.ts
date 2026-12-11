import { lstat, stat } from "node:fs/promises";
import type { BigIntStats } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import { printedPath } from "../workflows/lib/printed-path.ts";

/**
 * The repository `path` is in, found from the path as written, never through a link the repository commits. Going up,
 * the first folder with a .git is the top: one that isn't a symbolic link, or, when none is below it, the user's own
 * link to their checkout. A symbolic link crossed above the top that a further folder with a .git holds (by its real
 * path or through the user's own link) makes that folder the top instead, since the inner checkout is reached through
 * the outer repository's link, which the walk down then refuses. With none, there is no top.
 */
export async function repositoryTop(path: string): Promise<string | undefined> {
  return (await repositoryTopFound(path))?.path;
}

/** A folder as found, and which folder it was then: its device and file number, `device:number`, following a link at it. */
export type FoundFolder = { path: string; identity: string };

/** The identity of the folder at `path` as found now, following a link at it, as binding it does. */
export async function identityOf(path: string): Promise<string> {
  const found = await stat(path, { bigint: true });
  return `${found.dev}:${found.ino}`;
}

/**
 * The identity of `path` as `found`, its `lstat`, saw it: its own, or for a link, which binding follows, where the link
 * leads now. Undefined for a link that leads nowhere.
 */
export async function observedIdentity(path: string, found: BigIntStats): Promise<string | undefined> {
  if (!found.isSymbolicLink()) return `${found.dev}:${found.ino}`;
  // Only a link that leads nowhere is no folder; a link that can't be followed for another reason, such as a folder it
  // may not read, stops the caller.
  return await identityOf(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
}

/**
 * {@link repositoryTop}, with which folder each candidate was when the walk took it, read at that moment: binding the top
 * later can then check that it binds that folder and not one put at its path since. A candidate is read again after its
 * .git is checked, and must be the same folder: one swapped while the walk looked is refused, never taken as the top.
 */
export async function repositoryTopFound(path: string): Promise<FoundFolder | undefined> {
  let top: FoundFolder | undefined;
  let linked: FoundFolder | undefined;
  let linkAbove = false;
  for (let at = resolve(path); ; at = dirname(at)) {
    const found = await lstat(at, { bigint: true }).catch(() => undefined);
    const link = found?.isSymbolicLink() === true;
    const identity = found === undefined ? undefined : await observedIdentity(at, found);
    if (identity !== undefined && await stat(join(at, ".git")).then(() => true, () => false)) {
      const again = await lstat(at, { bigint: true }).then(seen => observedIdentity(at, seen), () => undefined);
      if (again !== identity) throw new Error(`${printedPath(at)} changed while its repository was found, so nothing was read or written below it.`);
      if (top === undefined && !link) top = { path: at, identity };
      else if (top !== undefined && linkAbove) {
        top = { path: at, identity };
        linkAbove = false;
      } else if (top === undefined) linked = { path: at, identity };
    }
    // A link strictly above the top: the top's own link, the user's way into their checkout, isn't one.
    if (link && top !== undefined && top.path !== at) linkAbove = true;
    if (dirname(at) === at) return top ?? linked;
  }
}

/**
 * The first symbolic link on the way to `path`, which pdd-kit writes for a folder the user named, `start`: from the
 * repository's top down, or with no repository from `start` itself down, every folder and `path` itself. A repository's
 * committed files are untrusted, and a link it commits can point anywhere, so nothing pdd-kit writes into a repository
 * is read or written through one. It reads the folders as they are when it runs; pdd-kit's own writes go through
 * directory handles instead (contained-writes.ts), which a later swap of a folder for a link can't redirect.
 */
export async function linkOnTheWay(start: string, path: string): Promise<{ link: string; folder: boolean } | undefined> {
  const from = await repositoryTop(start) ?? dirname(resolve(start));
  const parts = relative(from, resolve(path)).split(sep).filter(Boolean);
  let at = from;
  for (const [index, part] of parts.entries()) {
    at = join(at, part);
    const found = await lstat(at).catch(() => undefined);
    if (found === undefined) return undefined;
    if (found.isSymbolicLink()) return { link: at, folder: index < parts.length - 1 };
  }
  return undefined;
}
