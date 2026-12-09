/** The decisions `pdd-kit mcp` makes on plain values, kept apart from its I/O so that they are proved. */

/** The protocol version initialize answers with: `requested` when `versions` holds it, else `versions[0]`, the newest. */
export function negotiateVersion(versions: readonly string[], requested: string): string {
  //@ requires versions.length > 0
  // The version rule returns the client's protocol version when the server speaks it, and the server's newest version otherwise
  //@ ensures exists(i: nat, i < versions.length && versions[i] === requested) ==> \result === requested
  //@ ensures !exists(i: nat, i < versions.length && versions[i] === requested) ==> \result === versions[0]
  //@ ensures exists(i: nat, i < versions.length && versions[i] === \result)
  if (versions.includes(requested)) return requested;
  return versions[0]!;
}

/**
 * Whether a folder counts as a root folder or inside it, read from `relativePath`, what `path.relative(root, folder)`
 * gives, and whether that is absolute. A relative path whose first segment is `..` is outside, with `/` or `\` ending
 * the segment; a folder named `..cache` is a folder like any other.
 */
export function insideFolder(relativePath: string, isAbsolute: boolean): boolean {
  // The roots rule counts a path as inside a root only when its path relative to that root is empty, or is relative and its first segment, up to the first / or \, isn't ..
  //@ ensures \result ==> (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0))
  //@ ensures (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0)) ==> \result
  const start = relativePath.slice(0, 3);
  return relativePath === "" || (!isAbsolute && relativePath !== ".." && start !== "../" && start !== "..\\");
}
