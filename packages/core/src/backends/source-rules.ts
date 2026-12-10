/**
 * The rules pdd-kit's checkout of a formal tool's source is judged by, as functions of plain values: which names may be
 * one folder under pdd-kit's tools folder, which HEAD is a detached commit, when a checkout is the pinned one, and which
 * tree entry is a symbolic link. The callers read the files and run git, and pass in the text they found.
 */

/** Whether `c` is one ASCII letter or digit. */
export function isLetterOrDigit(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9"))
  return c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9");
}

/** Whether `c` is one character a folder name under the tools folder may hold: an ASCII letter or digit, `.`, `_`, `+` or `-`. */
export function isFolderChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (isLetterOrDigit(c) || c === "." || c === "_" || c === "+" || c === "-")
  return isLetterOrDigit(c) || c === "." || c === "_" || c === "+" || c === "-";
}

/** Whether every character of `s` is one a folder name under the tools folder may hold. */
export function allFolderChars(s: string): boolean {
  //@ type i nat
  //@ ensures \result <==> forall(k: nat, k < s.length ==> isFolderChar(s.slice(k, k + 1)))
  let all = true;
  let i = 0;
  while (i < s.length) {
    //@ invariant i <= s.length
    //@ invariant all <==> forall(k: nat, k < i ==> isFolderChar(s.slice(k, k + 1)))
    //@ decreases s.length - i
    if (!isFolderChar(s.slice(i, i + 1))) all = false;
    i = i + 1;
  }
  return all;
}

/**
 * Whether `text` can be one folder name under pdd-kit's tools folder: it starts with an ASCII letter or digit, holds only
 * ASCII letters, digits, `.`, `_`, `+` and `-`, and never `..`, so it is never empty, `.`, `..`, a path or a NUL.
 */
export function isFolderName(text: string): boolean {
  // The folder name rule accepts a name exactly when it starts with an ASCII letter or digit, holds only ASCII letters, digits, dots, underscores, pluses and hyphens, and no two dots in a row
  //@ ensures \result <==> (text.length >= 1 && isLetterOrDigit(text.slice(0, 1)) && forall(k: nat, k < text.length ==> isFolderChar(text.slice(k, k + 1))) && text.indexOf("..") < 0)
  if (text.length < 1) return false;
  return isLetterOrDigit(text.slice(0, 1)) && text.indexOf("..") < 0 && allFolderChars(text);
}

/** Whether `c` is one lowercase hexadecimal digit. */
export function isLowerHexDigit(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f"))
  return c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f");
}

/** Whether every character of `s` is a lowercase hexadecimal digit. */
export function allLowerHexDigits(s: string): boolean {
  //@ type i nat
  //@ ensures \result <==> forall(k: nat, k < s.length ==> isLowerHexDigit(s.slice(k, k + 1)))
  let all = true;
  let i = 0;
  while (i < s.length) {
    //@ invariant i <= s.length
    //@ invariant all <==> forall(k: nat, k < i ==> isLowerHexDigit(s.slice(k, k + 1)))
    //@ decreases s.length - i
    if (!isLowerHexDigit(s.slice(i, i + 1))) all = false;
    i = i + 1;
  }
  return all;
}

/** Whether `head`, a checkout's `.git/HEAD` with surrounding whitespace removed, is a detached HEAD: a full commit id. */
export function isFullCommit(head: string): boolean {
  // Note: what git writes in HEAD when it is detached, 40 lowercase hexadecimal digits; a branch's HEAD names a ref instead.
  //@ ensures \result <==> (head.length === 40 && forall(k: nat, k < head.length ==> isLowerHexDigit(head.slice(k, k + 1))))
  if (head.length !== 40) return false;
  return allLowerHexDigits(head);
}

/**
 * Whether a checkout is the pinned source: its HEAD is `head`, with surrounding whitespace removed; `pinned` says whether
 * the source pins a commit, which is then `commit`; and `origin` is the URL its `origin` remote names, "" when none.
 */
export function isPinnedCheckout(head: string, pinned: boolean, commit: string, origin: string, repository: string): boolean {
  // The source rule takes a checkout as a tool's pinned source exactly when its HEAD is detached at a full commit, that commit is the pinned one when one is pinned, and its origin is the pinned repository
  //@ ensures \result <==> (head.length === 40 && forall(k: nat, k < head.length ==> isLowerHexDigit(head.slice(k, k + 1))) && (!pinned || head === commit) && origin !== "" && origin === repository)
  return isFullCommit(head) && (!pinned || head === commit) && origin !== "" && origin === repository;
}

/** Whether `entry`, a line `git ls-tree` prints, is a symbolic link's: its mode is 120000. */
export function isLinkEntry(entry: string): boolean {
  // Note: git lists a tree entry as its mode, a space, its type, its object and its path; a symbolic link's mode is 120000.
  //@ ensures \result <==> entry.slice(0, 7) === "120000 "
  return entry.slice(0, 7) === "120000 ";
}
