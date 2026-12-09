import { existsSync, realpathSync } from "node:fs";
import { lstat } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";

/**
 * Where `path` really is, named as its file system names it: every link followed, and each name as its folder holds it.
 * On a file system that compares names without case (macOS's APFS as it comes, Windows) or that knows Windows' 8.3
 * short names, every spelling of one file gives the same path, which a comparison for trust or containment needs:
 * Node's realpathSync keeps the spelling it was given. Where the system's own lookup fails, Node's is used, and a path
 * neither resolves throws, as realpathSync does.
 */
export function realPathAsStored(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    return realpathSync(path);
  }
}

/**
 * The repository `path` is in, found from the path as written, never through a link the repository commits. Going up,
 * the first folder with a .git is the top: one that isn't a symbolic link, or, when none is below it, the user's own
 * link to their checkout. A symbolic link crossed above the top that a further folder with a .git holds (by its real
 * path or through the user's own link) makes that folder the top instead, since the inner checkout is reached through
 * the outer repository's link, which the walk down then refuses. With none, there is no top.
 */
export async function repositoryTop(path: string): Promise<string | undefined> {
  let top: string | undefined;
  let linked: string | undefined;
  let linkAbove = false;
  for (let at = resolve(path); ; at = dirname(at)) {
    const found = await lstat(at).catch(() => undefined);
    const link = found?.isSymbolicLink() === true;
    if (found !== undefined && existsSync(join(at, ".git"))) {
      if (top === undefined && !link) top = at;
      else if (top !== undefined && linkAbove) {
        top = at;
        linkAbove = false;
      } else if (top === undefined) linked = at;
    }
    // A link strictly above the top: the top's own link, the user's way into their checkout, isn't one.
    if (link && top !== undefined && top !== at) linkAbove = true;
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
