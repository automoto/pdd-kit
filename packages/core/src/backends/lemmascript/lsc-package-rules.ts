/**
 * The decisions lsc-package.ts makes when it reads the lemmascript package pdd-kit installed for itself: whether each
 * path stays where it belongs, which lsc command the manifest names, and whether the folder is the pinned package, or
 * the first fact that says it isn't. lsc-package.ts follows the links, reads and parses the manifest, stats the entry,
 * finds ts-morph from it and hashes the lockfile, in that order, each only once the facts before it hold; those stay
 * trusted, and it words each refusal.
 *
 * Value domain: any strings and booleans, and small whole numbers for the kinds lsc-package.ts reads; the rules compare
 * strings whole, or test whether one starts with fixed ASCII text, so Lean's characters and Node's UTF-16 code units
 * give the same answers. test/lsc-package-rules-domain.test.ts holds lscPackage, built on them, to what it decided
 * before, on any text and on folders laid out each way a fact can go wrong.
 */
import { insideFolder } from "../../mcp/protocol-rules.ts";

/**
 * Whether a path is below a folder, read from `rel`, its path relative to the folder (what `path.relative` gives), and
 * whether that is absolute: inside the folder by the folder rule, and never the folder itself.
 */
export function below(rel: string, absolute: boolean): boolean {
  // A path is below its folder exactly when its path relative to the folder isn't empty, is relative, and has no first segment of ..
  //@ ensures \result <==> (rel !== "" && !absolute && rel !== ".." && rel.indexOf("../") !== 0 && rel.indexOf("..\\") !== 0)
  return rel !== "" && insideFolder(rel, absolute);
}

/**
 * How a manifest's `bin` names the lsc command: 1 when `bin` is a string, the command itself; 2 when it is an object
 * whose `lsc` is a string; 0 when it names none. `binKind` is 0 for a string, 1 for an object other than null, 2 for
 * anything else, and `lscIsText` whether `bin.lsc` is a string.
 */
export function lscCommandFrom(binKind: number, lscIsText: boolean): number {
  // The lsc command is the manifest's bin when that is a string, else its lsc when bin is an object and that is a string, and otherwise there is none
  //@ ensures binKind === 0 ==> \result === 1
  //@ ensures binKind === 1 && lscIsText ==> \result === 2
  //@ ensures binKind !== 0 && !(binKind === 1 && lscIsText) ==> \result === 0
  if (binKind === 0) return 1;
  if (binKind === 1 && lscIsText) return 2;
  return 0;
}

/**
 * Why the folder isn't the pinned lemmascript package, by the first fact that fails, in the order lsc-package.ts reads
 * them, or 0 when it is: 1 the folder isn't there, 2 node_modules/lemmascript isn't, 3 it leads outside the folder,
 * 4 its package.json can't be read, 5 it names another package, 6 another version, 7 no lsc command (`command` is
 * lscCommandFrom's answer), 8 the command isn't there, 9 it isn't a file inside the package, 10 ts-morph can't be found
 * from it, 11 ts-morph is outside the folder, 12 the lockfile isn't there, 13 it can't be read (`lock` is 0 read, 1
 * missing, 2 unread), 14 its SHA-256 isn't the pin. A fact past the first that fails is never read, so it decides nothing.
 */
export function lscRefusal(
  homeFound: boolean, packageFound: boolean, packageBelow: boolean, manifestRead: boolean,
  nameIsText: boolean, name: string, versionIsText: boolean, version: string, pinnedVersion: string, command: number,
  entryFound: boolean, entryBelow: boolean, entryFile: boolean, morphFound: boolean, morphBelow: boolean,
  lock: number, lockSha256: string, pinnedLock: string,
): number {
  // The lsc pdd-kit runs is the pinned package only when its manifest names lemmascript at the pin and an lsc command, it, its entry and ts-morph stay in the folder, and its lockfile is the pin
  //@ ensures \result === 0 <==> (homeFound && packageFound && packageBelow && manifestRead && nameIsText && name === "lemmascript" && versionIsText && version === pinnedVersion && command !== 0 && entryFound && entryBelow && entryFile && morphFound && morphBelow && lock === 0 && lockSha256 === pinnedLock)
  // A folder that is there but isn't the pinned package is refused by the first fact that fails, in the order they are read, so no other lsc is ever run in its place
  //@ ensures !homeFound ==> \result === 1
  //@ ensures homeFound && !packageFound ==> \result === 2
  //@ ensures homeFound && packageFound && !packageBelow ==> \result === 3
  //@ ensures homeFound && packageFound && packageBelow && !manifestRead ==> \result === 4
  //@ ensures homeFound && packageFound && packageBelow && manifestRead && !(nameIsText && name === "lemmascript") ==> \result === 5
  //@ ensures homeFound && packageFound && packageBelow && manifestRead && nameIsText && name === "lemmascript" && !(versionIsText && version === pinnedVersion) ==> \result === 6
  //@ ensures homeFound && packageFound && packageBelow && manifestRead && nameIsText && name === "lemmascript" && versionIsText && version === pinnedVersion && command === 0 ==> \result === 7
  //@ ensures homeFound && packageFound && packageBelow && manifestRead && nameIsText && name === "lemmascript" && versionIsText && version === pinnedVersion && command !== 0 && !entryFound ==> \result === 8
  //@ ensures homeFound && packageFound && packageBelow && manifestRead && nameIsText && name === "lemmascript" && versionIsText && version === pinnedVersion && command !== 0 && entryFound && !(entryBelow && entryFile) ==> \result === 9
  //@ ensures homeFound && packageFound && packageBelow && manifestRead && nameIsText && name === "lemmascript" && versionIsText && version === pinnedVersion && command !== 0 && entryFound && entryBelow && entryFile && !morphFound ==> \result === 10
  //@ ensures homeFound && packageFound && packageBelow && manifestRead && nameIsText && name === "lemmascript" && versionIsText && version === pinnedVersion && command !== 0 && entryFound && entryBelow && entryFile && morphFound && !morphBelow ==> \result === 11
  //@ ensures homeFound && packageFound && packageBelow && manifestRead && nameIsText && name === "lemmascript" && versionIsText && version === pinnedVersion && command !== 0 && entryFound && entryBelow && entryFile && morphFound && morphBelow && lock === 1 ==> \result === 12
  //@ ensures homeFound && packageFound && packageBelow && manifestRead && nameIsText && name === "lemmascript" && versionIsText && version === pinnedVersion && command !== 0 && entryFound && entryBelow && entryFile && morphFound && morphBelow && lock !== 0 && lock !== 1 ==> \result === 13
  //@ ensures homeFound && packageFound && packageBelow && manifestRead && nameIsText && name === "lemmascript" && versionIsText && version === pinnedVersion && command !== 0 && entryFound && entryBelow && entryFile && morphFound && morphBelow && lock === 0 && lockSha256 !== pinnedLock ==> \result === 14
  if (!homeFound) return 1;
  if (!packageFound) return 2;
  if (!packageBelow) return 3;
  if (!manifestRead) return 4;
  if (!(nameIsText && name === "lemmascript")) return 5;
  if (!(versionIsText && version === pinnedVersion)) return 6;
  if (command === 0) return 7;
  if (!entryFound) return 8;
  if (!(entryBelow && entryFile)) return 9;
  if (!morphFound) return 10;
  if (!morphBelow) return 11;
  if (lock === 1) return 12;
  if (lock !== 0) return 13;
  if (lockSha256 !== pinnedLock) return 14;
  return 0;
}
