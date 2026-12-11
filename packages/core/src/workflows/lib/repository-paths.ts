/**
 * Paths as a repository names them, for comparing and showing them alike on every system: the real path of a file,
 * and its path from the repository's real top with `/` between names. The trust accounts and the spec-quality gate
 * read paths through these, so a link, a name in another case, or a Windows 8.3 short name is one file to them. It
 * imports only Node's own modules, the pure path rules and printed-path.ts, since the committed trust gate carries it.
 */
import { realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

import { fromRelative } from "../../path-rules.ts";
import { printedPath } from "./printed-path.ts";

/**
 * A file's real path as its file system stores it, from realPathAsStored: one spelling per file, so two of them are
 * equal exactly when they name one file.
 */
export type RealPath = string & { readonly pathIdentity: "real" };

/**
 * A file's path from a repository's real top to its real path, with `/` between names, from repositoryPath: one spelling
 * per file in the repository, the one pdd-kit shows and keys records by.
 */
export type RepoPath = string & { readonly pathIdentity: "repository" };

/**
 * A path from a folder as written, no link followed, from pathFrom. Only a tool that must not act through a link names
 * files this way; it never compares files, since one file can have many of these.
 */
export type LexicalPath = string & { readonly pathIdentity: "lexical" };

/**
 * Where `path` really is, named as its file system names it: every link followed, and each name as its folder holds it.
 * On a file system that compares names without case (macOS's APFS as it comes, Windows) or that knows Windows' 8.3
 * short names, every spelling of one file gives the same path, which a comparison for trust or containment needs:
 * Node's realpathSync keeps the spelling it was given. Where the system's own lookup fails, Node's is used, and a path
 * neither resolves throws, as realpathSync does. With `systemOnly`, only the system's own lookup is asked, and its error
 * is thrown: for a link whose end must be where the file system says it is, never where Node's reading of its parts,
 * which can settle a `..` before the folder before it is known, would put it.
 */
export function realPathAsStored(path: string, systemOnly = false): RealPath {
  try {
    return realpathSync.native(path) as RealPath;
  } catch (error) {
    if (systemOnly) throw error;
    return realpathSync(path) as RealPath;
  }
}

/**
 * `path` as the repository at `root` names it: from the repository's real top to `path`'s real path, each name as its
 * folder holds it, with `/` between names on every system. Undefined when either real path can't be read or `path`
 * is outside: the path between them is absolute, or its first name, up to the system's separator, is `..`. On POSIX a
 * backslash is part of a name, so a file named `..\a.c` keeps its repository path. Every spelling of one file (through
 * a link, in another case on a case-blind file system, or by its Windows 8.3 short name) gives one repository path, so
 * a trust account compares and shows them alike.
 */
export function repositoryPath(root: string, path: string): RepoPath | undefined {
  let from: string;
  try {
    from = relative(realPathAsStored(root), realPathAsStored(path));
  } catch {
    return undefined;
  }
  return fromRelative(from, isAbsolute(from), sep) as RepoPath | undefined;
}

/**
 * `path` from `root` as written, no link followed, with `/` between names on every system; the path as given when it is
 * outside `root`, as repositoryPath counts it. A tool that must not act through a link (mutate writes only to a file
 * reached through none) names files by this, never by their real path, which would name the link's target instead.
 */
export function pathFrom(root: string, path: string): LexicalPath {
  const from = relative(resolve(root), resolve(path));
  return (fromRelative(from, isAbsolute(from), sep) ?? path) as LexicalPath;
}

/**
 * How a trust account names `path` in what it prints: its repository path; else, for a path that isn't there to
 * resolve, its path from `root` as written. Either is printed as printedPath gives it.
 */
export const shownPath = (root: string, path: string): string => printedPath(repositoryPath(root, path) ?? pathFrom(root, path));
