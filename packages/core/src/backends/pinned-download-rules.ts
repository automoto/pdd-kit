/**
 * The rule pdd-kit's pinned downloads follow: the sh lines that download a file, keep it only when its SHA-256 is the
 * pinned one, and only then unpack it, and the check that an installed file is the pinned one. tla/pins.ts installs
 * the TLA+ tools jar and Apalache with them, and checks the installed jar with `matchesPin`.
 *
 * Each word the lines name is a shell word the caller has already quoted, such as `'a b.jar'`: the lines hold each as
 * it is spelled and quote nothing themselves. The SHA-256 is a pinned constant, 64 lowercase hex digits, which the shell
 * reads as one word as it is. Hashing the file, the transfer and the unpacking are the shell's, curl's and tar's doing,
 * which the TLA+ backend's tests run. The lines only join the caller's words with fixed ASCII text, so Lean's characters
 * and JavaScript's UTF-16 give the same text; the committed Node test checks the caller's words on astral characters
 * and lone surrogates.
 */

/** Whether a file is the pinned one: its SHA-256 could be read (`read`), and what was read (`found`) is `pinned` exactly. */
export function matchesPin(read: boolean, found: string, pinned: string): boolean {
  // A pinned file counts as installed only when its SHA-256 could be read and equals the pinned one exactly
  //@ ensures \result <==> (read && found === pinned)
  return read && found === pinned;
}

/**
 * The sh lines that download `url` to `part` and move it to `file` only when its SHA-256 is `sha256`: otherwise they
 * say so on standard error, remove `part` and exit 1. `part`, `file` and `url` are shell words the caller has quoted,
 * and `part` names a file beside `file` that nothing else writes.
 */
//@ pure
export function verifiedDownloadLines(part: string, file: string, url: string, sha256: string): string[] {
  // A pinned download goes to a file of its own and becomes the destination only by its last line, after one that exits 1 unless its SHA-256 is the pinned one
  //@ ensures \result.length === 4
  //@ ensures \result[0] === "curl -sSfL --retry 3 -o " + part + " " + url
  //@ ensures \result[1] === "sum=$( (sha256sum " + part + " 2>/dev/null || shasum -a 256 " + part + ") | cut -d' ' -f1)"
  //@ ensures \result[2] === "if [ \"$sum\" != " + sha256 + " ]; then echo " + file + "\" from \"" + url + "\" has sha256 $sum, not the pinned " + sha256 + "\" >&2; rm -f " + part + "; exit 1; fi"
  //@ ensures \result[3] === "mv " + part + " " + file
  return [
    "curl -sSfL --retry 3 -o " + part + " " + url,
    "sum=$( (sha256sum " + part + " 2>/dev/null || shasum -a 256 " + part + ") | cut -d' ' -f1)",
    "if [ \"$sum\" != " + sha256 + " ]; then echo " + file + "\" from \"" + url + "\" has sha256 $sum, not the pinned " + sha256 + "\" >&2; rm -f " + part + "; exit 1; fi",
    "mv " + part + " " + file,
  ];
}

/**
 * A pinned install's sh lines: `set -eu`, then the verified download, then `after`, such as the lines that unpack it. The
 * shell stops at the first line that fails, so `after` runs only once the download's SHA-256 is the pinned one.
 */
export function pinnedInstallLines(part: string, file: string, url: string, sha256: string, after: string[]): string[] {
  //@ type k nat
  // A tool download that pdd-kit pins by SHA-256 is unpacked or kept only after its SHA-256 matches the pin
  //@ ensures \result.length === 5 + after.length
  //@ ensures \result[0] === "set -eu"
  //@ ensures forall(k: nat, k < 4 && k < verifiedDownloadLines(part, file, url, sha256).length ==> \result[k + 1] === verifiedDownloadLines(part, file, url, sha256)[k])
  //@ ensures forall(k: nat, k < after.length ==> \result[k + 5] === after[k])
  return ["set -eu"].concat(verifiedDownloadLines(part, file, url, sha256)).concat(after);
}
