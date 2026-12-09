import { constants, existsSync, realpathSync } from "node:fs";
import { lstat, mkdir, open, type FileHandle } from "node:fs/promises";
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
async function repositoryTop(path: string): Promise<string | undefined> {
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
 * is read or written through one.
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

/**
 * `handle`, opened at `path`, once `path` names that same regular file through no symbolic link from the repository's
 * top (or from `start`) down; otherwise it closes the handle and throws. The check comes after the open, and the caller
 * then reads and writes only through the handle, so a link already in place when it checks, at the file or at a folder
 * above it, can't redirect a write. It can't pin those folders: Node has no openat, so the walk and the file's identity
 * are read through the folders as they are at each moment, and another process that swaps a folder of the crate for a
 * link and back at the right moments while pdd-kit runs isn't caught. Creating the file, and the folders above it, also
 * happens before the check, so a refused file may be left empty where such a link pointed.
 */
async function containedHandle(start: string, path: string, handle: FileHandle): Promise<FileHandle> {
  const opened = await handle.stat({ bigint: true });
  const linked = await linkOnTheWay(start, path);
  const named = await lstat(path, { bigint: true }).catch(() => undefined);
  if (opened.isFile() && linked === undefined && named?.isFile() === true && named.dev === opened.dev && named.ino === opened.ino) return handle;
  await handle.close();
  throw new Error(`${path} ${linked === undefined ? "changed while pdd-kit opened it" : `is reached through the symbolic link ${linked.link}`}, so nothing was written to it.`);
}

/**
 * Creates `path`, which pdd-kit writes for the folder the user named, `start`, with `text`, unless something is already
 * there, even a link: false then. It writes only through the new file's handle, once that file is known to be inside.
 */
export async function writeNewContained(start: string, path: string, text: string): Promise<boolean> {
  await mkdir(dirname(path), { recursive: true });
  let created: FileHandle;
  try {
    created = await open(path, "wx");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw error;
  }
  const handle = await containedHandle(start, path, created);
  try {
    await handle.writeFile(text);
  } finally {
    await handle.close();
  }
  return true;
}

/** Opens `path` to edit it, or only to read it when it can't be written, with `refused` saying why, so a file that needs no change still reads. */
async function openToEdit(path: string): Promise<{ handle: FileHandle; refused?: Error }> {
  const noFollow = constants.O_NOFOLLOW ?? 0;
  try {
    return { handle: await open(path, constants.O_RDWR | noFollow) };
  } catch (error) {
    if (!["EACCES", "EPERM", "EROFS"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
    return { handle: await open(path, constants.O_RDONLY | noFollow), refused: error as Error };
  }
}

/** Writes all of `bytes` from the file's start, however many writes that takes. */
async function writeAll(handle: FileHandle, bytes: Buffer): Promise<void> {
  for (let offset = 0; offset < bytes.length;) {
    const { bytesWritten } = await handle.write(bytes, offset, bytes.length - offset, offset);
    offset += bytesWritten;
  }
}

/**
 * Edits the regular file `path`, inside the folder the user named, `start`, through one handle: `edit` gets its text and
 * returns the new text, or undefined to leave it. Returns what `edit` returned. A file that can't be written fails only
 * when the edit changes it.
 */
export async function editContained(start: string, path: string, edit: (text: string) => string | undefined): Promise<string | undefined> {
  const opened = await openToEdit(path);
  const handle = await containedHandle(start, path, opened.handle);
  try {
    const text = await handle.readFile("utf8");
    const changed = edit(text);
    if (changed !== undefined && changed !== text) {
      if (opened.refused !== undefined) throw opened.refused;
      await handle.truncate(0);
      await writeAll(handle, Buffer.from(changed, "utf8"));
    }
    return changed;
  } finally {
    await handle.close();
  }
}
