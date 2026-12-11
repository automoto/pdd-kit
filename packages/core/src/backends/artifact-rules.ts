/**
 * The decisions pdd-kit's installer of a tool's archive (scripts/artifact-install.mjs) makes, kept apart from the
 * download, the hashing and the disk so that they are proved: which arguments it takes, whether an archive is unpacked,
 * where a folder on the way stops it, and what moving the unpacked archive into place does with what is there already.
 * JavaScript counts a text in UTF-16 code units and the proof counts it in code points; each function tests only single
 * ASCII characters and fixed ASCII text, so it answers the same either way, which the committed Node test checks on
 * astral characters and lone surrogates.
 */

/** Whether `c` is one lowercase hex digit: what `[0-9a-f]` matches. */
export function isLowerHexDigit(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && ((c >= "0" && c <= "9") || (c >= "a" && c <= "f")))
  return c.length === 1 && ((c >= "0" && c <= "9") || (c >= "a" && c <= "f"));
}

/** Whether `s` is a SHA-256 as pdd-kit pins one, 64 lowercase hex digits: what `/^[0-9a-f]{64}$/` matches. */
export function isPinnedSha256(s: string): boolean {
  //@ type i nat
  // Note: the pin's shape, which the argument rule and the unpack rule both read.
  //@ ensures \result <==> (s.length === 64 && forall(k: nat, k < 64 ==> isLowerHexDigit(s.slice(k, k + 1))))
  if (s.length !== 64) return false;
  let ok = true;
  let i = 0;
  while (ok && i < 64) {
    //@ invariant i <= 64
    //@ invariant ok <==> forall(k: nat, k < i ==> isLowerHexDigit(s.slice(k, k + 1)))
    //@ decreases 64 - i
    if (!isLowerHexDigit(s.slice(i, i + 1))) ok = false;
    i = i + 1;
  }
  return ok;
}

/** Whether `url` is one the installer downloads: it starts `https://` or `file://`, what `/^(?:https|file):\/\//` matches. */
export function isArchiveUrl(url: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given URL.
  //@ ensures \result <==> (url.slice(0, 8) === "https://" || url.slice(0, 7) === "file://")
  return url.slice(0, 8) === "https://" || url.slice(0, 7) === "file://";
}

/** Whether `c` is one ASCII letter: what `[A-Za-z]` matches. */
export function isAsciiLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z")))
  return c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z"));
}

/**
 * Whether the character at `k` of `path` breaks the rule for a folder inside another: a backslash; a slash that starts
 * or ends `path`, or that another slash follows, each of which makes an empty part; or the first of two dots that are a
 * whole part.
 */
export function breaksAt(path: string, k: number): boolean {
  //@ requires k >= 0
  // Note: the rule itself, so a proof that imports this file can apply it at a given place.
  //@ ensures \result <==> (path.slice(k, k + 1) === "\\" || (path.slice(k, k + 1) === "/" && (k === 0 || k + 1 === path.length || path.slice(k + 1, k + 2) === "/")) || (path.slice(k, k + 2) === ".." && (k === 0 || path.slice(k - 1, k) === "/") && (k + 2 === path.length || path.slice(k + 2, k + 3) === "/")))
  if (path.slice(k, k + 1) === "\\") return true;
  if (path.slice(k, k + 1) === "/" && (k === 0 || k + 1 === path.length || path.slice(k + 1, k + 2) === "/")) return true;
  return path.slice(k, k + 2) === ".." && (k === 0 || path.slice(k - 1, k) === "/") && (k + 2 === path.length || path.slice(k + 2, k + 3) === "/");
}

/**
 * Whether `into` names a folder inside the one an archive is unpacked in: not empty, with no drive such as `C:` first,
 * and no character that breaks the rule. It is what `!/^[\\/]|^[A-Za-z]:|\\/.test(into)` and every part of
 * `into.split("/")` being neither empty nor `..` accept together.
 */
export function isInsidePath(into: string): boolean {
  //@ type i nat
  // Note: the rule itself, so a proof that imports this file can apply it to a given path.
  //@ ensures \result <==> (into.length > 0 && !(isAsciiLetter(into.slice(0, 1)) && into.slice(1, 2) === ":") && forall(k: nat, k < into.length ==> !breaksAt(into, k)))
  if (into.length === 0) return false;
  if (isAsciiLetter(into.slice(0, 1)) && into.slice(1, 2) === ":") return false;
  let ok = true;
  let i = 0;
  while (ok && i < into.length) {
    //@ invariant i <= into.length
    //@ invariant ok <==> forall(k: nat, k < i ==> !breaksAt(into, k))
    //@ decreases into.length - i
    if (breaksAt(into, i)) ok = false;
    i = i + 1;
  }
  return ok;
}

/**
 * Whether the installer takes its arguments: the URL of the archive, its pinned SHA-256, the folder inside `folder` it
 * is unpacked into, and `folder`, each "" when missing.
 */
export function takesArguments(url: string, sha256: string, into: string, folder: string): boolean {
  // The archive installer takes only an https or file URL, a SHA-256 of 64 lowercase hex digits, a folder, and a path inside it with no drive, backslash, empty part or .. part
  //@ ensures \result <==> (isArchiveUrl(url) && sha256.length === 64 && forall(k: nat, k < 64 ==> isLowerHexDigit(sha256.slice(k, k + 1))) && into.length > 0 && !(isAsciiLetter(into.slice(0, 1)) && into.slice(1, 2) === ":") && forall(k: nat, k < into.length ==> !breaksAt(into, k)) && folder !== "")
  return isArchiveUrl(url) && isPinnedSha256(sha256) && isInsidePath(into) && folder !== "";
}

/** Whether an archive whose SHA-256 is `found` is unpacked, when pdd-kit pins `pinned`. */
export function unpacks(found: string, pinned: string): boolean {
  // A tool archive that pdd-kit pins by SHA-256 is unpacked only after its SHA-256 matches the pin, and never through a link
  //@ ensures \result <==> (pinned.length === 64 && forall(k: nat, k < 64 ==> isLowerHexDigit(pinned.slice(k, k + 1))) && found === pinned)
  return isPinnedSha256(pinned) && found === pinned;
}

/**
 * What the installer does at a folder on the way to where it unpacks, from what `lstat` found there: "a link" or
 * "not a folder" to stop, naming what is there; "make" to make the missing folder, when `make` is set; and "" to go on.
 */
export function wayStep(found: boolean, isLink: boolean, isFolder: boolean, make: boolean): string {
  // A tool archive that pdd-kit pins by SHA-256 is unpacked only after its SHA-256 matches the pin, and never through a link
  //@ ensures \result === "a link" <==> (found && isLink)
  // Note: anything else there that isn't a folder stops it too, and is named so.
  //@ ensures \result === "not a folder" <==> (found && !isLink && !isFolder)
  // Note: a missing folder is made only when the caller makes them, and the way goes on only past a folder or a missing one.
  //@ ensures \result === "make" <==> (!found && make)
  //@ ensures \result === "" <==> ((found && !isLink && isFolder) || (!found && !make))
  if (found && isLink) return "a link";
  if (found && !isFolder) return "not a folder";
  if (!found && make) return "make";
  return "";
}

/**
 * What moving an unpacked archive into place does with one of its entries, from what is at that name in the folder it
 * moves to: "move" when nothing is; "merge", which moves what the entry's folder holds into the folder there, when both
 * are folders; and "clash", which stops the install, when anything else is there.
 */
export function moveStep(thereFound: boolean, thereIsFolder: boolean, fromIsFolder: boolean): string {
  // Moving an unpacked archive into place moves an entry only to a name nothing holds, merges a folder only into a folder, and stops at anything else there
  //@ ensures \result === "move" <==> !thereFound
  //@ ensures \result === "merge" <==> (thereFound && thereIsFolder && fromIsFolder)
  //@ ensures \result === "clash" <==> (thereFound && !(thereIsFolder && fromIsFolder))
  if (!thereFound) return "move";
  if (thereIsFolder && fromIsFolder) return "merge";
  return "clash";
}
