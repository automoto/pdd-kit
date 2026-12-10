import { lstat } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";

import { loadNativeBinding } from "@githubnext/pdd-kit-natives/binding";

import { repositoryTop } from "./contained.ts";

/** Writes for the files pdd-kit makes, edits or removes in one folder the user named, and the lookups that decide them. */
export type ContainedWrites = {
  /** Creates `path` with `text`, with any missing folder on the way, unless something is already there, even a link: false then. */
  writeNew(path: string, text: string): Promise<boolean>;
  /**
   * Edits the regular file `path` through one handle: `edit` gets its text and returns the new text, or undefined to
   * leave it. Returns what `edit` returned. A file that can't be written fails only when the edit changes it, with the
   * system's code (`EACCES`, `EPERM` or `EROFS`) on the error.
   */
  edit(path: string, edit: (text: string) => string | undefined): Promise<string | undefined>;
  /**
   * Replaces `path` with `bytes`, with any missing folder on the way: a reader sees the old file or the new one whole,
   * never part of either. A link, or anything but a regular file, already at `path` is refused. The move takes the name
   * from whatever file holds it then, as a rename does: a file another process puts there after the check is replaced,
   * and a process that can do that could remove the file anyway. On Windows such a replace fails, saying so, with the
   * new file in place.
   */
  replace(path: string, bytes: Buffer): Promise<void>;
  /**
   * The text of the regular file `path`, read through the same handles a write walks, and which file it is (`file`, its
   * device and file number from the handle it was read through), or undefined when it, or a folder on the way, isn't
   * there. A link on the way, or at `path`, is refused.
   */
  read(path: string): Promise<{ text: string; file: string } | undefined>;
  /**
   * What is at `path`, looked up through the same handles a write walks: `missing` when it, or a folder on the way, isn't
   * there. A link on the way, or at `path`, is refused.
   */
  kind(path: string): Promise<"missing" | "file" | "folder" | "other">;
  /**
   * The entries of the folder `path`, below the bound folder, read through the same handles a write walks and sorted by
   * name, each with its kind read without following it: `link` is a link at that name. Undefined when it, or a folder on
   * the way, isn't there or is a file. A link on the way, or at `path`, is refused. A name that isn't valid Unicode, or
   * that the system's one-name rule refuses (on Windows, one ending in a dot or a space), is left out, so every name
   * listed can be removed by that name.
   */
  list(path: string): Promise<{ name: string; kind: "file" | "folder" | "link" | "other" }[] | undefined>;
  /**
   * Removes what is at `path` through the same handles a write walks: a file; a link as itself, never what it leads to;
   * or a folder with everything in it, each link inside removed as itself. False when it, or a folder on the way, isn't
   * there. A link on the way is refused and nothing is removed; nothing falls back to a path.
   */
  remove(path: string): Promise<boolean>;
  /**
   * The bound folder's identity, `device:number`, read from its handle: a path names the bound folder exactly when Node's
   * `stat(path, { bigint: true })` gives the same `dev` and `ino`.
   */
  identity(): string;
  /** Lets the bound folder's handle go; a write or lookup after this fails. */
  close(): void;
};

/** PDD Kit's native module didn't load; the message says how to get it. */
export class NativeModuleMissing extends Error {}

/**
 * `folder`, or when it doesn't exist yet, the nearest folder above it that does. Only a missing folder moves the search
 * up: any other error, such as one that can't be read, is thrown as it is.
 */
async function nearestExisting(folder: string): Promise<string> {
  for (let at = folder; ; at = dirname(at)) {
    try {
      await lstat(at);
      return at;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT" || dirname(at) === at) throw error;
    }
  }
}

/**
 * The writes for files in the folder the user named, `start`, which go through PDD Kit's native module. The folder the
 * walks start from is the repository's top, bound as found and never a folder above it. With no repository, it is
 * `start`'s parent, or the nearest folder above it that exists when that parent isn't made yet. That folder is bound by
 * a handle here, once, following the person's own link to it, if any. Every write then reaches its file from that
 * handle, one name at a time through directory handles, making a missing folder there and never going through a
 * symbolic link. A repository's committed files are untrusted, so neither a link it commits nor a folder another
 * process swaps for a link, before or while pdd-kit writes, can redirect a write. Rejects with {@link
 * NativeModuleMissing}, before anything is written, when the native module doesn't load.
 */
export async function containedWrites(start: string): Promise<ContainedWrites> {
  return await bound(async () => await repositoryTop(start) ?? await nearestExisting(dirname(resolve(start))));
}

/**
 * The same handles for the files below `folder`, a folder the caller names as its own, such as a project's root: bound
 * at its repository's top, or with no repository at `folder` itself, following the person's own link to it, if any,
 * this once. Rejects with {@link NativeModuleMissing} when the native module doesn't load.
 */
export async function containedFolder(folder: string): Promise<ContainedWrites> {
  return await bound(async () => await repositoryTop(folder) ?? resolve(folder));
}

/** The handles below the folder `top` gives, bound once. */
async function bound(top: () => Promise<string>): Promise<ContainedWrites> {
  let native: Awaited<ReturnType<typeof loadNativeBinding>>;
  try {
    native = await loadNativeBinding();
  } catch (error) {
    throw new NativeModuleMissing((error as Error).message);
  }
  const from = await top();
  const folder = native.containedOpen(from);
  const parts = (path: string) => relative(from, resolve(path)).split(sep).filter(Boolean);
  return {
    writeNew: async (path, text) => native.containedWriteNew(folder, parts(path), text),
    edit: async (path, edit) => {
      const done = native.containedEdit(folder, parts(path), text => edit(text) ?? null);
      if (done.refused) throw Object.assign(new Error(done.refused.message), { code: done.refused.code });
      return done.text ?? undefined;
    },
    replace: async (path, bytes) => native.containedReplace(folder, parts(path), bytes),
    read: async path => native.containedRead(folder, parts(path)) ?? undefined,
    kind: async path => native.containedKind(folder, parts(path)) as "missing" | "file" | "folder" | "other",
    list: async path => native.containedList(folder, parts(path))?.map(({ name, kind }) => ({ name, kind: kind as "file" | "folder" | "link" | "other" })) ?? undefined,
    remove: async path => native.containedRemove(folder, parts(path)),
    identity: () => native.containedIdentity(folder),
    close: () => native.containedClose(folder),
  };
}
