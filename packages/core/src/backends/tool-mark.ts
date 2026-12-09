/**
 * The mark a finished install of a backend's tool leaves in the folder it made, `.pdd-kit-tool.json`, and the check
 * that reads one: the one line `{"tool":…,"version":…,"id":…}` and a newline, whose id tells this install's folder
 * apart from one a later install makes in its place. A tool and version are written as they are, so the check accepts a
 * mark only for names of printable ASCII without `"` or `\`: for those, the line is the JSON that `JSON.stringify`
 * writes. Every tool PDD Kit installs has such a name: an install refuses a tool of any other name before it writes
 * anything, so no folder of such a name is PDD Kit's.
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
  // The mark check accepts a mark only when it is exactly the one line an install of that tool and version writes, with an id of lowercase hex and dashes
  //@ ensures \result <==> (forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1))) && forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1))) && exists(id: string, id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))) && text === markLine(tool, version, id)))
  if (!isPlainName(tool)) return false;
  if (!isPlainName(version)) return false;
  const head = "{\"tool\":\"" + tool + "\",\"version\":\"" + version + "\",\"id\":\"";
  if (text.length < head.length + 3) return false;
  if (text.slice(0, head.length) !== head) return false;
  if (text.slice(text.length - 3, text.length) !== "\"}\n") return false;
  return isMarkId(text.slice(head.length, text.length - 3));
}
