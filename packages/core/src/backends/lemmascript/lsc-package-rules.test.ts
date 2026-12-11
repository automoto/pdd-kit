import { test } from "node:test";
import assert from "node:assert/strict";

import { below, lscCommandFrom, lscRefusal } from "./lsc-package-rules.ts";

const pin = "0.6.19";
const lock = "433bb60d0d3aa58e1fef08fc820f450a535f4c3d518973a58a7165668aaa4ce1";

// pdd_spot: the package's folder, node_modules/lemmascript, is below the install folder.
//@ ensures \result === true
export function spotBelowPackage(): boolean {
  return below("node_modules/lemmascript", false);
}
test("spotBelowPackage", () => assert.equal(spotBelowPackage(), true));

// pdd_spot: the folder itself isn't below itself.
//@ ensures \result === false
export function spotBelowItself(): boolean {
  return below("", false);
}
test("spotBelowItself", () => assert.equal(spotBelowItself(), false));

// pdd_refute: folder_below_itself
//@ skip
//@ ensures \result === true
export function refuteBelowItself(): boolean {
  return below("", false);
}

// pdd_spot: a path up and out of the folder, with either separator, isn't below it.
//@ ensures \result === false
export function spotBelowUpAndOut(): boolean {
  return below("../ts-morph/index.js", false) || below("..\\ts-morph\\index.js", false) || below("..", false);
}
test("spotBelowUpAndOut", () => assert.equal(spotBelowUpAndOut(), false));

// pdd_refute: up_and_out_below
//@ skip
//@ ensures \result === true
export function refuteBelowUpAndOut(): boolean {
  return below("../ts-morph/index.js", false);
}

// pdd_spot: a path on another drive, absolute, isn't below the folder.
//@ ensures \result === false
export function spotBelowOtherDrive(): boolean {
  return below("D:\\tools\\lsc.js", true);
}
test("spotBelowOtherDrive", () => assert.equal(spotBelowOtherDrive(), false));

// pdd_spot: a folder whose name only starts with two dots is below the folder.
//@ ensures \result === true
export function spotBelowDotsName(): boolean {
  return below("..cache/lsc.js", false);
}
test("spotBelowDotsName", () => assert.equal(spotBelowDotsName(), true));

// pdd_spot: a manifest whose bin is a string names lsc by it.
//@ ensures \result === 1
export function spotCommandString(): number {
  return lscCommandFrom(0, false);
}
test("spotCommandString", () => assert.equal(spotCommandString(), 1));

// pdd_spot: a manifest whose bin is an object names lsc by its lsc.
//@ ensures \result === 2
export function spotCommandObject(): number {
  return lscCommandFrom(1, true);
}
test("spotCommandObject", () => assert.equal(spotCommandObject(), 2));

// pdd_spot: an object bin without a string lsc, and a bin of any other kind, name no lsc command.
//@ ensures \result === 0
export function spotCommandNone(): number {
  return lscCommandFrom(1, false) + lscCommandFrom(2, true);
}
test("spotCommandNone", () => assert.equal(spotCommandNone(), 0));

// pdd_refute: object_without_lsc_named
//@ skip
//@ ensures \result === 2
export function refuteCommandNone(): number {
  return lscCommandFrom(1, false);
}

// pdd_spot: the pinned package, each part in place and its lockfile the pin, is taken.
//@ ensures \result === 0
export function spotRefusalNone(): number {
  return lscRefusal(true, true, true, true, true, "lemmascript", true, pin, pin, 2, true, true, true, true, true, 0, lock, lock);
}
test("spotRefusalNone", () => assert.equal(spotRefusalNone(), 0));

// pdd_spot: another version is refused, never passed over for it.
//@ ensures \result === 6
export function spotRefusalVersion(): number {
  return lscRefusal(true, true, true, true, true, "lemmascript", true, "0.6.5", pin, 2, true, true, true, true, true, 0, lock, lock);
}
test("spotRefusalVersion", () => assert.equal(spotRefusalVersion(), 6));

// pdd_refute: other_version_taken
//@ skip
//@ ensures \result === 0
export function refuteRefusalVersion(): number {
  return lscRefusal(true, true, true, true, true, "lemmascript", true, "0.6.5", pin, 2, true, true, true, true, true, 0, lock, lock);
}

// pdd_spot: a package of another name is refused.
//@ ensures \result === 5
export function spotRefusalName(): number {
  return lscRefusal(true, true, true, true, true, "lemmascript-fork", true, pin, pin, 2, true, true, true, true, true, 0, lock, lock);
}
test("spotRefusalName", () => assert.equal(spotRefusalName(), 5));

// pdd_refute: other_name_taken
//@ skip
//@ ensures \result === 0
export function refuteRefusalName(): number {
  return lscRefusal(true, true, true, true, true, "lemmascript-fork", true, pin, pin, 2, true, true, true, true, true, 0, lock, lock);
}

// pdd_spot: a package linked in from outside the folder is refused.
//@ ensures \result === 3
export function spotRefusalPackageOutside(): number {
  return lscRefusal(true, true, false, true, true, "lemmascript", true, pin, pin, 2, true, true, true, true, true, 0, lock, lock);
}
test("spotRefusalPackageOutside", () => assert.equal(spotRefusalPackageOutside(), 3));

// pdd_spot: an lsc command that leads outside the package is refused.
//@ ensures \result === 9
export function spotRefusalEntryOutside(): number {
  return lscRefusal(true, true, true, true, true, "lemmascript", true, pin, pin, 2, true, false, true, true, true, 0, lock, lock);
}
test("spotRefusalEntryOutside", () => assert.equal(spotRefusalEntryOutside(), 9));

// pdd_refute: entry_outside_taken
//@ skip
//@ ensures \result === 0
export function refuteRefusalEntryOutside(): number {
  return lscRefusal(true, true, true, true, true, "lemmascript", true, pin, pin, 2, true, false, true, true, true, 0, lock, lock);
}

// pdd_spot: a ts-morph found outside the folder is refused.
//@ ensures \result === 11
export function spotRefusalMorphOutside(): number {
  return lscRefusal(true, true, true, true, true, "lemmascript", true, pin, pin, 2, true, true, true, true, false, 0, lock, lock);
}
test("spotRefusalMorphOutside", () => assert.equal(spotRefusalMorphOutside(), 11));

// pdd_refute: morph_outside_taken
//@ skip
//@ ensures \result === 0
export function refuteRefusalMorphOutside(): number {
  return lscRefusal(true, true, true, true, true, "lemmascript", true, pin, pin, 2, true, true, true, true, false, 0, lock, lock);
}

// pdd_spot: a lockfile with another SHA-256 is refused.
//@ ensures \result === 14
export function spotRefusalLock(): number {
  return lscRefusal(true, true, true, true, true, "lemmascript", true, pin, pin, 2, true, true, true, true, true, 0, "00", lock);
}
test("spotRefusalLock", () => assert.equal(spotRefusalLock(), 14));

// pdd_spot: a missing folder is the reason, ahead of every other fact that fails.
//@ ensures \result === 1
export function spotRefusalFolderFirst(): number {
  return lscRefusal(false, false, false, false, false, "", false, "", pin, 0, false, false, false, false, false, 1, "", lock);
}
test("spotRefusalFolderFirst", () => assert.equal(spotRefusalFolderFirst(), 1));

// pdd_refute: later_fact_named_first
//@ skip
//@ ensures \result === 2
export function refuteRefusalFolderFirst(): number {
  return lscRefusal(false, false, false, false, false, "", false, "", pin, 0, false, false, false, false, false, 1, "", lock);
}
