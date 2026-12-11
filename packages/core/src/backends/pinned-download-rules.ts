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
 *
 * scripts/tools/palcs/fetch.mjs downloads with Node rather than sh: it asks `fetchTakesArguments` whether it takes its
 * arguments and `wrongDigests` which of the download's digests aren't the pinned ones, and removes the download unless
 * none is. The transfer, the hashing and the disk stay its own. These rules compare whole strings and test only single
 * ASCII characters and fixed ASCII text, so they answer alike on Lean's characters and JavaScript's UTF-16, which the
 * committed Node test checks too.
 */

import { isLowerHexDigit, isPinnedSha256 } from "./artifact-rules.ts";

/** Whether a file is the pinned one: its SHA-256 could be read (`read`), and what was read (`found`) is `pinned` exactly. */
export function matchesPin(read: boolean, found: string, pinned: string): boolean {
  // A pinned file counts as installed only when its SHA-256 could be read and equals the pinned one exactly
  //@ ensures \result <==> (read && found === pinned)
  return read && found === pinned;
}

/** Whether `s` is a SHA-512 as a pin gives one, 128 lowercase hex digits: what `/^[0-9a-f]{128}$/` matches. */
export function isPinnedSha512(s: string): boolean {
  //@ type i nat
  // Note: the pin's shape, which the fetch's argument rule reads.
  //@ ensures \result <==> (s.length === 128 && forall(k: nat, k < 128 ==> isLowerHexDigit(s.slice(k, k + 1))))
  if (s.length !== 128) return false;
  let ok = true;
  let i = 0;
  while (ok && i < 128) {
    //@ invariant i <= 128
    //@ invariant ok <==> forall(k: nat, k < i ==> isLowerHexDigit(s.slice(k, k + 1)))
    //@ decreases 128 - i
    if (!isLowerHexDigit(s.slice(i, i + 1))) ok = false;
    i = i + 1;
  }
  return ok;
}

/**
 * Whether palcs's fetch.mjs takes its arguments: the URL to download, the file to write, the pinned SHA-256 and, when
 * `sha512Given`, the pinned SHA-512; each "" when missing.
 */
export function fetchTakesArguments(url: string, out: string, sha256: string, sha512: string, sha512Given: boolean): boolean {
  // A palcs download is fetched only from an https URL into a named file, against a SHA-256 of 64 lowercase hex digits and any SHA-512 given of 128
  //@ ensures \result <==> (url.slice(0, 8) === "https://" && out !== "" && sha256.length === 64 && forall(k: nat, k < 64 ==> isLowerHexDigit(sha256.slice(k, k + 1))) && (!sha512Given || (sha512.length === 128 && forall(k: nat, k < 128 ==> isLowerHexDigit(sha512.slice(k, k + 1))))))
  return url.slice(0, 8) === "https://" && out !== "" && isPinnedSha256(sha256) && (!sha512Given || isPinnedSha512(sha512));
}

/**
 * Which of a download's digests aren't the pinned ones, by name: "sha256" when `found256` isn't `pinned256`, then
 * "sha512" when a SHA-512 is pinned (`sha512Pinned`) and `found512` isn't `pinned512`.
 */
export function wrongDigests(found256: string, pinned256: string, found512: string, pinned512: string, sha512Pinned: boolean): string[] {
  // A palcs download is kept only when its SHA-256, and its SHA-512 when one is pinned, are the pinned ones
  //@ ensures \result.length === 0 <==> (found256 === pinned256 && (!sha512Pinned || found512 === pinned512))
  // Note: each wrong digest is named once, the SHA-256 first.
  //@ ensures \result.length <= 2
  //@ ensures \result.length === 2 <==> (found256 !== pinned256 && sha512Pinned && found512 !== pinned512)
  //@ ensures found256 !== pinned256 ==> \result[0] === "sha256"
  //@ ensures (sha512Pinned && found512 !== pinned512) ==> (0 < \result.length && \result[\result.length - 1] === "sha512")
  const wrong256 = !matchesPin(true, found256, pinned256);
  const wrong512 = sha512Pinned && !matchesPin(true, found512, pinned512);
  if (wrong256 && wrong512) return ["sha256", "sha512"];
  if (wrong256) return ["sha256"];
  if (wrong512) return ["sha512"];
  return [];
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
