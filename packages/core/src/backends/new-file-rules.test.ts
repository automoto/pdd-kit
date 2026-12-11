import { test } from "node:test";
import assert from "node:assert/strict";
import { linkFailure } from "./new-file-rules.ts";

// pdd_spot: a taken name reads as taken.
//@ ensures \result === "taken"
export function spotTakenName(): string {
  return linkFailure("EEXIST");
}
test("spotTakenName", () => assert.equal(spotTakenName(), "taken"));

// pdd_refute: taken_name_unsupported
//@ skip
//@ ensures \result === "unsupported"
export function refuteTakenName(): string {
  return linkFailure("EEXIST");
}

// pdd_spot: Linux's FAT refuses a hard link with EPERM, a volume without them.
//@ ensures \result === "unsupported"
export function spotLinuxFat(): string {
  return linkFailure("EPERM");
}
test("spotLinuxFat", () => assert.equal(spotLinuxFat(), "unsupported"));

// pdd_refute: linux_fat_rethrown
//@ skip
//@ ensures \result === "other"
export function refuteLinuxFat(): string {
  return linkFailure("EPERM");
}

// pdd_spot: macOS's exFAT refuses one with ENOTSUP, a volume without them.
//@ ensures \result === "unsupported"
export function spotMacExfat(): string {
  return linkFailure("ENOTSUP");
}
test("spotMacExfat", () => assert.equal(spotMacExfat(), "unsupported"));

// pdd_refute: mac_exfat_rethrown
//@ skip
//@ ensures \result === "other"
export function refuteMacExfat(): string {
  return linkFailure("ENOTSUP");
}

// pdd_spot: EOPNOTSUPP is a volume without them too.
//@ ensures \result === "unsupported"
export function spotOperationNotSupported(): string {
  return linkFailure("EOPNOTSUPP");
}
test("spotOperationNotSupported", () => assert.equal(spotOperationNotSupported(), "unsupported"));

// pdd_spot: ENOSYS, no link call at all, is a volume without them.
//@ ensures \result === "unsupported"
export function spotNoLinkCall(): string {
  return linkFailure("ENOSYS");
}
test("spotNoLinkCall", () => assert.equal(spotNoLinkCall(), "unsupported"));

// pdd_spot: EXDEV, the name on another volume, is a volume without them.
//@ ensures \result === "unsupported"
export function spotAnotherVolume(): string {
  return linkFailure("EXDEV");
}
test("spotAnotherVolume", () => assert.equal(spotAnotherVolume(), "unsupported"));

// pdd_spot: Windows' FAT and exFAT refuse one with what Node reports as EISDIR, a volume without them.
//@ ensures \result === "unsupported"
export function spotWindowsFat(): string {
  return linkFailure("EISDIR");
}
test("spotWindowsFat", () => assert.equal(spotWindowsFat(), "unsupported"));

// pdd_refute: windows_fat_rethrown
//@ skip
//@ ensures \result === "other"
export function refuteWindowsFat(): string {
  return linkFailure("EISDIR");
}

// pdd_spot: a permission error is rethrown, never read as a volume without hard links.
//@ ensures \result === "other"
export function spotPermissionRethrown(): string {
  return linkFailure("EACCES");
}
test("spotPermissionRethrown", () => assert.equal(spotPermissionRethrown(), "other"));

// pdd_refute: permission_unsupported
//@ skip
//@ ensures \result === "unsupported"
export function refutePermissionRethrown(): string {
  return linkFailure("EACCES");
}

// pdd_spot: a full volume is rethrown, never read as one without hard links.
//@ ensures \result === "other"
export function spotFullVolumeRethrown(): string {
  return linkFailure("ENOSPC");
}
test("spotFullVolumeRethrown", () => assert.equal(spotFullVolumeRethrown(), "other"));

// pdd_refute: full_volume_unsupported
//@ skip
//@ ensures \result === "unsupported"
export function refuteFullVolumeRethrown(): string {
  return linkFailure("ENOSPC");
}

// pdd_spot: a read-only volume is rethrown too.
//@ ensures \result === "other"
export function spotReadOnlyRethrown(): string {
  return linkFailure("EROFS");
}
test("spotReadOnlyRethrown", () => assert.equal(spotReadOnlyRethrown(), "other"));

// pdd_spot: a code no one knows is rethrown.
//@ ensures \result === "other"
export function spotUnknownRethrown(): string {
  return linkFailure("EWHATEVER");
}
test("spotUnknownRethrown", () => assert.equal(spotUnknownRethrown(), "other"));

// pdd_refute: unknown_unsupported
//@ skip
//@ ensures \result === "unsupported"
export function refuteUnknownRethrown(): string {
  return linkFailure("EWHATEVER");
}

// pdd_spot: an error with no code is rethrown.
//@ ensures \result === "other"
export function spotNoCodeRethrown(): string {
  return linkFailure("");
}
test("spotNoCodeRethrown", () => assert.equal(spotNoCodeRethrown(), "other"));

// pdd_spot: codes are compared exactly: a lowercase eperm is no known code.
//@ ensures \result === "other"
export function spotLowercaseRethrown(): string {
  return linkFailure("eperm");
}
test("spotLowercaseRethrown", () => assert.equal(spotLowercaseRethrown(), "other"));
