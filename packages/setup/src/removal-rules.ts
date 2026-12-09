/**
 * The rules `pdd-kit uninstall` decides by, as functions of the names alone: which folder it may remove, which tool folder
 * --purge takes for PDD Kit's own install by its mark, and which folders lie between the data folder and a path in it.
 * The caller reads the file system and passes in what it found.
 *
 * The mark functions are the same text as packages/core/src/backends/tool-mark.ts, which installs check with: a tool and
 * version are written as they are, so the rule covers names of printable ASCII without `"` or `\`, for which the line is
 * the JSON that `JSON.stringify` writes. A tool folder of any other name is never PDD Kit's: its installs refuse such a
 * tool, so none has a mark, and the rule accepts none.
 */

/** Whether the one character `c` may appear in a tool's name or version as it is written: printable ASCII, not `"` or `\`. */
export function isNameChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c >= " " && c <= "~" && c !== "\"" && c !== "\\")
  return c >= " " && c <= "~" && c !== "\"" && c !== "\\";
}

/** Whether `c` is one character an install id may hold: a digit, `a` to `f`, or `-`. */
export function isIdChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f" || c === "-"))
  return c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f" || c === "-");
}

/** Whether every character of `s` may appear in a tool's name or version as it is written. */
export function isPlainName(s: string): boolean {
  //@ type i nat
  //@ ensures \result <==> forall(k: nat, k < s.length ==> isNameChar(s.slice(k, k + 1)))
  let plain = true;
  let i = 0;
  while (i < s.length) {
    //@ invariant i <= s.length
    //@ invariant plain <==> forall(k: nat, k < i ==> isNameChar(s.slice(k, k + 1)))
    //@ decreases s.length - i
    if (!isNameChar(s.slice(i, i + 1))) plain = false;
    i = i + 1;
  }
  return plain;
}

/** Whether `id` is an install id: one or more of lowercase hex digits and dashes. */
export function isMarkId(id: string): boolean {
  //@ type i nat
  //@ ensures \result <==> (id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))))
  let valid = id.length > 0;
  let i = 0;
  while (i < id.length) {
    //@ invariant i <= id.length
    //@ invariant valid <==> (id.length > 0 && forall(k: nat, k < i ==> isIdChar(id.slice(k, k + 1))))
    //@ decreases id.length - i
    if (!isIdChar(id.slice(i, i + 1))) valid = false;
    i = i + 1;
  }
  return valid;
}

/** The mark an install of `tool` at `version` writes under the install id `id`: one line, its keys in this order, and a newline. */
export function markLine(tool: string, version: string, id: string): string {
  // Note: the line itself, so a proof that imports this file can read what an install writes.
  //@ ensures \result === "{\"tool\":\"" + tool + "\",\"version\":\"" + version + "\",\"id\":\"" + id + "\"}\n"
  return "{\"tool\":\"" + tool + "\",\"version\":\"" + version + "\",\"id\":\"" + id + "\"}\n";
}

/**
 * Whether `text` is the mark an install of `tool` at `version` writes, under some install id. Only that makes a folder
 * PDD Kit's: never the same record laid out otherwise, with more in it, or inside other text.
 */
export function isMarkFor(text: string, tool: string, version: string): boolean {
  // The purge mark rule accepts a tool folder's mark only when it is exactly the one line an install of that tool and version writes
  //@ ensures \result <==> (forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1))) && forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1))) && exists(id: string, id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))) && text === markLine(tool, version, id)))
  if (!isPlainName(tool)) return false;
  if (!isPlainName(version)) return false;
  const head = "{\"tool\":\"" + tool + "\",\"version\":\"" + version + "\",\"id\":\"";
  if (text.length < head.length + 3) return false;
  if (text.slice(0, head.length) !== head) return false;
  if (text.slice(text.length - 3, text.length) !== "\"}\n") return false;
  return isMarkId(text.slice(head.length, text.length - 3));
}

/**
 * Whether uninstall may remove the folder `target` on a machine whose home folder is `home`: `target` is not `root`, the
 * root of its own path, nor the home folder, nor a folder above it. Both are named as the file system names them, as a
 * real path is, so neither ends in a separator unless it is a root.
 */
export function safeFolder(target: string, home: string, root: string, separator: string): boolean {
  // The folder rule never allows removing a filesystem root, the home folder, or a folder that holds the home folder
  //@ ensures \result <==> (target !== root && target !== home && !exists(rest: string, home === target + separator + rest))
  const above = target + separator;
  return target !== root && target !== home && home.slice(0, above.length) !== above;
}

/**
 * The folders between the data folder `data` and `path` in it, deepest first, `data` and `path` left out: each prefix of
 * `path` that ends just before one of its separators and is longer than `data` and its separator. The caller passes a
 * path as `join` writes it, so with no empty folder names in it; a trailing separator names no folder.
 */
export function foldersBetween(data: string, path: string, separator: string): string[] {
  //@ type end nat
  //@ requires separator.length === 1
  //@ requires exists(rest: string, path === data + separator + rest)
  //@ requires path.length >= 1
  // The folders between the data folder and a path are each of the path's ancestors strictly inside the data folder
  //@ ensures forall(folder: string, folder in \result <==> (exists(rest: string, rest.length > 0 && path === folder + separator + rest) && exists(inner: string, inner.length > 0 && folder === data + separator + inner)))
  let folders: string[] = [];
  let end = path.length - 1;
  while (end > data.length + 2) {
    //@ invariant end + 1 <= path.length
    //@ invariant forall(k: nat, k < folders.length ==> (exists(rest: string, rest.length > 0 && path === folders[k] + separator + rest) && exists(inner: string, inner.length > 0 && folders[k] === data + separator + inner)))
    //@ invariant forall(e: nat, end <= e && e + 1 < path.length && data.length + 1 < e && path.slice(e, e + 1) === separator ==> exists(j: nat, j < folders.length && folders[j] === path.slice(0, e)))
    //@ decreases end
    end = end - 1;
    if (path.slice(end, end + 1) === separator) folders = [...folders, path.slice(0, end)];
  }
  return folders;
}
