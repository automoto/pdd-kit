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
 * gives, and whether that is absolute. A relative path that starts with `..` is refused, `..cache` too, which is
 * stricter than it needs to be.
 */
export function insideFolder(relativePath: string, isAbsolute: boolean): boolean {
  // The roots rule counts a path as inside a root only when its path relative to that root is empty, or is relative and doesn't start with ..
  //@ ensures \result ==> (relativePath === "" || (!isAbsolute && relativePath.indexOf("..") !== 0))
  //@ ensures (relativePath === "" || (!isAbsolute && relativePath.indexOf("..") !== 0)) ==> \result
  return relativePath === "" || (relativePath.slice(0, 2) !== ".." && !isAbsolute);
}
