import { test } from "node:test";
import assert from "node:assert/strict";

import { chainOf, folderVerdict, isMine } from "./account-folder-rules.ts";

// Modes in decimal: 448 is 0o700, 488 0o750, 493 0o755, 495 0o757, 504 0o770, 1023 0o1777, 1472 0o2700.

// pdd_spot: a link is never on the way to the account's builds, whatever it leads to.
//@ ensures \result === 1
export function spotLinkRefused(): number {
  return folderVerdict(true, true, true, 1000, true, 1000, 448, true);
}
test("spotLinkRefused", () => assert.equal(spotLinkRefused(), 1));

// pdd_refute: link_taken
//@ skip
//@ ensures \result === 0
export function refuteLinkRefused(): number {
  return folderVerdict(true, true, true, 1000, true, 1000, 448, true);
}

// pdd_spot: a folder that isn't there, or a file, is no folder of its own.
//@ ensures \result === 1
export function spotMissingRefused(): number {
  return folderVerdict(false, false, false, 0, true, 1000, 0, false) + folderVerdict(true, false, false, 1000, true, 1000, 448, true) - 1;
}
test("spotMissingRefused", () => assert.equal(spotMissingRefused(), 1));

// pdd_spot: where the system has no owners and modes, a folder of its own passes, whatever its mode.
//@ ensures \result === 0
export function spotNoOwners(): number {
  return folderVerdict(true, false, true, 0, false, 0, 511, true);
}
test("spotNoOwners", () => assert.equal(spotNoOwners(), 0));

// pdd_spot: the account's own folder, this user's with mode 700, passes.
//@ ensures \result === 0
export function spotOwnPrivate(): number {
  return folderVerdict(true, false, true, 1000, true, 1000, 448, true);
}
test("spotOwnPrivate", () => assert.equal(spotOwnPrivate(), 0));

// pdd_spot: the account's own folder of another user is refused for that.
//@ ensures \result === 2
export function spotOwnOtherUser(): number {
  return folderVerdict(true, false, true, 65534, true, 1000, 448, true);
}
test("spotOwnOtherUser", () => assert.equal(spotOwnOtherUser(), 2));

// pdd_refute: own_folder_of_another_user_taken
//@ skip
//@ ensures \result === 0
export function refuteOwnOtherUser(): number {
  return folderVerdict(true, false, true, 65534, true, 1000, 448, true);
}

// pdd_spot: the account's own folder that its group may read is refused for its mode.
//@ ensures \result === 3
export function spotOwnGroupRead(): number {
  return folderVerdict(true, false, true, 1000, true, 1000, 488, true);
}
test("spotOwnGroupRead", () => assert.equal(spotOwnGroupRead(), 3));

// pdd_refute: own_folder_group_may_read_taken
//@ skip
//@ ensures \result === 0
export function refuteOwnGroupRead(): number {
  return folderVerdict(true, false, true, 1000, true, 1000, 488, true);
}

// pdd_spot: only the bits mode & 0o777 count for the account's own folder: 0o2700 passes.
//@ ensures \result === 0
export function spotOwnSetGroupId(): number {
  return folderVerdict(true, false, true, 1000, true, 1000, 1472, true);
}
test("spotOwnSetGroupId", () => assert.equal(spotOwnSetGroupId(), 0));

// pdd_spot: a folder on the way that is root's, with mode 755, passes.
//@ ensures \result === 0
export function spotWayRoot(): number {
  return folderVerdict(true, false, true, 0, true, 1000, 493, false);
}
test("spotWayRoot", () => assert.equal(spotWayRoot(), 0));

// pdd_spot: a folder on the way that is another user's is refused for that.
//@ ensures \result === 4
export function spotWayOtherUser(): number {
  return folderVerdict(true, false, true, 65534, true, 1000, 493, false);
}
test("spotWayOtherUser", () => assert.equal(spotWayOtherUser(), 4));

// pdd_refute: way_of_another_user_taken
//@ skip
//@ ensures \result === 0
export function refuteWayOtherUser(): number {
  return folderVerdict(true, false, true, 65534, true, 1000, 493, false);
}

// pdd_spot: a folder on the way its group may write in is refused for its mode.
//@ ensures \result === 5
export function spotWayGroupWrite(): number {
  return folderVerdict(true, false, true, 1000, true, 1000, 504, false);
}
test("spotWayGroupWrite", () => assert.equal(spotWayGroupWrite(), 5));

// pdd_refute: way_group_may_write_taken
//@ skip
//@ ensures \result === 0
export function refuteWayGroupWrite(): number {
  return folderVerdict(true, false, true, 1000, true, 1000, 504, false);
}

// pdd_spot: a folder on the way anyone may write in is refused for its mode.
//@ ensures \result === 5
export function spotWayOtherWrite(): number {
  return folderVerdict(true, false, true, 0, true, 1000, 495, false);
}
test("spotWayOtherWrite", () => assert.equal(spotWayOtherWrite(), 5));

// pdd_refute: way_anyone_may_write_taken
//@ skip
//@ ensures \result === 0
export function refuteWayOtherWrite(): number {
  return folderVerdict(true, false, true, 0, true, 1000, 495, false);
}

// pdd_spot: a sticky folder on the way anyone may write in, as /tmp is, passes: no one can move another's folder there.
//@ ensures \result === 0
export function spotWaySticky(): number {
  return folderVerdict(true, false, true, 0, true, 1000, 1023, false);
}
test("spotWaySticky", () => assert.equal(spotWaySticky(), 0));

// pdd_refute: sticky_folder_refused
//@ skip
//@ ensures \result === 5
export function refuteWaySticky(): number {
  return folderVerdict(true, false, true, 0, true, 1000, 1023, false);
}

// pdd_spot: a folder on the way its group may only read passes.
//@ ensures \result === 0
export function spotWayGroupRead(): number {
  return folderVerdict(true, false, true, 1000, true, 1000, 488, false);
}
test("spotWayGroupRead", () => assert.equal(spotWayGroupRead(), 0));

// pdd_spot: every folder on a leaf's path is in the chain, the second leaf's too.
//@ ensures \result === true
export function spotChainHoldsEveryFolder(): boolean {
  return chainOf(["/", "/a", "/", "/b"], [true, false, true, false]).includes("/b");
}
test("spotChainHoldsEveryFolder", () => assert.equal(spotChainHoldsEveryFolder(), true));

// pdd_refute: leaf_left_out
//@ skip
//@ ensures \result === false
export function refuteChainHoldsEveryFolder(): boolean {
  return chainOf(["/", "/a", "/", "/b"], [true, false, true, false]).includes("/b");
}

// pdd_spot: the chain holds no folder off the leaves' paths.
//@ ensures \result === false
export function spotChainNothingElse(): boolean {
  return chainOf(["/", "/a"], [true, false]).includes("/c");
}
test("spotChainNothingElse", () => assert.equal(spotChainNothingElse(), false));

// pdd_refute: folder_off_the_paths_looked_at
//@ skip
//@ ensures \result === true
export function refuteChainNothingElse(): boolean {
  return chainOf(["/", "/a"], [true, false]).includes("/c");
}

// pdd_spot: the chain starts at the root, ahead of the folder below it.
//@ ensures \result === "/"
export function spotChainRootFirst(): string {
  const chain = chainOf(["/", "/a"], [true, false]);
  return chain.length > 0 ? chain[0]! : "";
}
test("spotChainRootFirst", () => assert.equal(spotChainRootFirst(), "/"));

// pdd_refute: folder_before_its_parent
//@ skip
//@ ensures \result === "/a"
export function refuteChainRootFirst(): string {
  const chain = chainOf(["/", "/a"], [true, false]);
  return chain.length > 0 ? chain[0]! : "";
}

// pdd_spot: the account's folder is one of its own.
//@ ensures \result === true
export function spotMineItself(): boolean {
  return isMine("/s/targets/abc", "/s/targets/abc", "/");
}
test("spotMineItself", () => assert.equal(spotMineItself(), true));

// pdd_spot: a folder below the account's folder is one of its own.
//@ ensures \result === true
export function spotMineBelow(): boolean {
  return isMine("/s/targets/abc/debug", "/s/targets/abc", "/");
}
test("spotMineBelow", () => assert.equal(spotMineBelow(), true));

// pdd_spot: a folder beside the account's folder whose name only starts like it isn't one of its own.
//@ ensures \result === false
export function spotMineSibling(): boolean {
  return isMine("/s/targets/abc-plain", "/s/targets/abc", "/");
}
test("spotMineSibling", () => assert.equal(spotMineSibling(), false));

// pdd_refute: sibling_taken_for_own
//@ skip
//@ ensures \result === true
export function refuteMineSibling(): boolean {
  return isMine("/s/targets/abc-plain", "/s/targets/abc", "/");
}

// pdd_spot: the folder above the account's folder isn't one of its own.
//@ ensures \result === false
export function spotMineAbove(): boolean {
  return isMine("/s/targets", "/s/targets/abc", "/");
}
test("spotMineAbove", () => assert.equal(spotMineAbove(), false));

