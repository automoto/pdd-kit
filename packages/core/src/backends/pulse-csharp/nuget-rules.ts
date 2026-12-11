/**
 * The rule the palcs build follows for the NuGet packages `dotnet restore` left in its packages folder:
 * scripts/tools/palcs/nuget.mjs copies their licenses into the release and names them as its inputs only when every
 * package restored is one `palcsPackages` pins, with its `.nupkg` there and holding the pinned SHA-256, and has a
 * license, and every pinned package was restored. Otherwise it copies nothing. The script reads the folder, hashes each
 * `.nupkg`, finds each license and does the copies; this rule decides whether it may.
 *
 * A package is named by its key, `<id>/<version>` as the folder names it. Keys and SHA-256s are compared as whole
 * texts, which Lean's characters and JavaScript's UTF-16 units compare alike.
 */
import { matchesPin } from "../pinned-download-rules.ts";

/** Whether `keys` holds `key`. */
export function hasKey(keys: string[], key: string): boolean {
  //@ type i nat
  //@ ensures \result <==> exists(k: nat, k < keys.length && keys[k] === key)
  let found = false;
  let i = 0;
  while (i < keys.length) {
    //@ invariant i <= keys.length
    //@ invariant found <==> exists(k: nat, k < i && keys[k] === key)
    //@ decreases keys.length - i
    if (keys[i] === key) found = true;
    i = i + 1;
  }
  return found;
}

/**
 * Whether one restored package may be copied: it has a license (`licensed`), its `.nupkg` could be hashed (`read`), and
 * a pin names its key with the SHA-256 found, as matchesPin compares them. `pinKeys[k]` and `pinShas[k]` are one pin.
 */
export function packageAccepted(pinKeys: string[], pinShas: string[], key: string, read: boolean, found: string, licensed: boolean): boolean {
  //@ type i nat
  //@ requires pinShas.length === pinKeys.length
  //@ ensures \result <==> (licensed && read && exists(k: nat, k < pinKeys.length && pinKeys[k] === key && pinShas[k] === found))
  let pinned = false;
  let i = 0;
  while (i < pinKeys.length) {
    //@ invariant i <= pinKeys.length
    //@ invariant pinned <==> (read && exists(k: nat, k < i && pinKeys[k] === key && pinShas[k] === found))
    //@ decreases pinKeys.length - i
    if (pinKeys[i] === key && matchesPin(read, found, pinShas[i]!)) pinned = true;
    i = i + 1;
  }
  return licensed && pinned;
}

/**
 * Whether the palcs build may copy the licenses of the packages restored, `restoredKeys`, and name them as its inputs.
 * `read[j]`, `found[j]` and `licensed[j]` are what the script found for `restoredKeys[j]`: whether its `.nupkg` could be
 * hashed, its SHA-256, and whether it has a license. `pinKeys[k]` and `pinShas[k]` are one pin of `palcsPackages`.
 */
export function copyAllowed(pinKeys: string[], pinShas: string[], restoredKeys: string[], read: boolean[], found: string[], licensed: boolean[]): boolean {
  //@ type j nat
  //@ type k nat
  //@ requires pinShas.length === pinKeys.length
  //@ requires read.length === restoredKeys.length && found.length === restoredKeys.length && licensed.length === restoredKeys.length
  // Every NuGet package the palcs build copies is one palcsPackages pins, its .nupkg holding the pinned SHA-256, and has a license; any other package refuses the whole copy
  //@ ensures \result ==> forall(m: nat, m < restoredKeys.length ==> (licensed[m] && read[m] && exists(p: nat, p < pinKeys.length && pinKeys[p] === restoredKeys[m] && pinShas[p] === found[m])))
  // The palcs build copies its NuGet packages only when every package palcsPackages pins was restored
  //@ ensures \result ==> forall(p: nat, p < pinKeys.length ==> exists(m: nat, m < restoredKeys.length && restoredKeys[m] === pinKeys[p]))
  // Note: and it copies them whenever both hold, so a pinned, matching, licensed restore is never refused.
  //@ ensures (forall(m: nat, m < restoredKeys.length ==> (licensed[m] && read[m] && exists(p: nat, p < pinKeys.length && pinKeys[p] === restoredKeys[m] && pinShas[p] === found[m]))) && forall(p: nat, p < pinKeys.length ==> exists(m: nat, m < restoredKeys.length && restoredKeys[m] === pinKeys[p]))) ==> \result
  let ok = true;
  let j = 0;
  while (j < restoredKeys.length) {
    //@ invariant j <= restoredKeys.length
    //@ invariant ok <==> forall(m: nat, m < j ==> (licensed[m] && read[m] && exists(p: nat, p < pinKeys.length && pinKeys[p] === restoredKeys[m] && pinShas[p] === found[m])))
    //@ decreases restoredKeys.length - j
    if (!packageAccepted(pinKeys, pinShas, restoredKeys[j]!, read[j]!, found[j]!, licensed[j]!)) ok = false;
    j = j + 1;
  }
  let k = 0;
  while (k < pinKeys.length) {
    //@ invariant k <= pinKeys.length
    //@ invariant ok <==> (forall(m: nat, m < restoredKeys.length ==> (licensed[m] && read[m] && exists(p: nat, p < pinKeys.length && pinKeys[p] === restoredKeys[m] && pinShas[p] === found[m]))) && forall(p: nat, p < k ==> exists(m: nat, m < restoredKeys.length && restoredKeys[m] === pinKeys[p])))
    //@ decreases pinKeys.length - k
    if (!hasKey(restoredKeys, pinKeys[k]!)) ok = false;
    k = k + 1;
  }
  return ok;
}
