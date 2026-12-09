/**
 * Paths as a repository names them, for comparing and showing them alike on every system: the real path of a file,
 * and its path from the repository's real top with `/` between names. The trust accounts and the spec-quality gate
 * read paths through these, so a link, a name in another case, or a Windows 8.3 short name is one file to them. It
 * imports only Node's own modules, since the committed trust gate carries it.
 */
import { realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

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
 * `path` as the repository at `root` names it: from the repository's real top to `path`'s real path, each name as its
 * folder holds it, with `/` between names on every system. Undefined when either real path can't be read or `path`
 * is outside. Every spelling of one file (through a link, in another case on a case-blind file system, or by its
 * Windows 8.3 short name) gives one repository path, so a trust account compares and shows them alike.
 */
export function repositoryPath(root: string, path: string): string | undefined {
  let from: string;
  try {
    from = relative(realPathAsStored(root), realPathAsStored(path));
  } catch {
    return undefined;
  }
  if (from === "") return ".";
  if (isAbsolute(from) || from.split(sep)[0] === "..") return undefined;
  return from.split(sep).join("/");
}

/**
 * `path` from `root` as written, no link followed, with `/` between names on every system; the path as given when it is
 * outside `root`. A tool that must not act through a link (mutate writes only to a file reached through none) names
 * files by this, never by their real path, which would name the link's target instead.
 */
export function pathFrom(root: string, path: string): string {
  const from = relative(resolve(root), resolve(path));
  return from === "" ? "." : isAbsolute(from) || from.split(sep)[0] === ".." ? path : from.split(sep).join("/");
}

/**
 * How a trust account names `path` in what it prints: its repository path; else, for a path that isn't there to
 * resolve, its path from `root` as written.
 */
export const shownPath = (root: string, path: string) => repositoryPath(root, path) ?? pathFrom(root, path);
