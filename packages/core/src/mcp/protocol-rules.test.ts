import { test } from "node:test";
import assert from "node:assert/strict";

import { insideFolder, negotiateVersion } from "./protocol-rules.ts";

// pdd_spot: a client asking for a version the server speaks gets that version.
//@ ensures \result === "2025-06-18"
export function spotSpokenVersion(): string {
  return negotiateVersion(["2025-11-25", "2025-06-18", "2024-11-05"], "2025-06-18");
}
test("spotSpokenVersion", () => assert.equal(spotSpokenVersion(), "2025-06-18"));

// pdd_spot: a client asking for a version the server doesn't speak gets the newest.
//@ ensures \result === "2025-11-25"
export function spotUnknownVersion(): string {
  return negotiateVersion(["2025-11-25", "2025-06-18", "2024-11-05"], "1999-01-01");
}
test("spotUnknownVersion", () => assert.equal(spotUnknownVersion(), "2025-11-25"));

// pdd_spot: a server that speaks one version answers with it when the client asks for another.
//@ ensures \result === "2025-11-25"
export function spotSingleVersion(): string {
  return negotiateVersion(["2025-11-25"], "2024-11-05");
}
test("spotSingleVersion", () => assert.equal(spotSingleVersion(), "2025-11-25"));

// pdd_refute: unknown_version_echoed
//@ skip
//@ ensures \result === "1999-01-01"
export function refuteUnknownVersionEchoed(): string {
  return negotiateVersion(["2025-11-25", "2025-06-18", "2024-11-05"], "1999-01-01");
}

// pdd_refute: spoken_version_replaced_by_newest
//@ skip
//@ ensures \result === "2025-11-25"
export function refuteSpokenVersionReplaced(): string {
  return negotiateVersion(["2025-11-25", "2025-06-18", "2024-11-05"], "2025-06-18");
}

// pdd_spot: the root folder itself, whose relative path is empty, counts as inside.
//@ ensures \result === true
export function spotRootItself(): boolean {
  return insideFolder("", false);
}
test("spotRootItself", () => assert.equal(spotRootItself(), true));

// pdd_spot: a file below the root counts as inside.
//@ ensures \result === true
export function spotBelowRoot(): boolean {
  return insideFolder("src/cache.rs", false);
}
test("spotBelowRoot", () => assert.equal(spotBelowRoot(), true));

// pdd_spot: a folder whose name starts with one dot counts as inside.
//@ ensures \result === true
export function spotDotFolder(): boolean {
  return insideFolder(".github/workflows", false);
}
test("spotDotFolder", () => assert.equal(spotDotFolder(), true));

// pdd_spot: a sibling of the root counts as outside.
//@ ensures \result === false
export function spotSibling(): boolean {
  return insideFolder("../other/src", false);
}
test("spotSibling", () => assert.equal(spotSibling(), false));

// pdd_spot: the root's parent counts as outside.
//@ ensures \result === false
export function spotParent(): boolean {
  return insideFolder("..", false);
}
test("spotParent", () => assert.equal(spotParent(), false));

// pdd_spot: a folder named ..cache inside the root counts as inside: its first segment is ..cache, not ..
//@ ensures \result === true
export function spotDotDotName(): boolean {
  return insideFolder("..cache", false);
}
test("spotDotDotName", () => assert.equal(spotDotDotName(), true));

// pdd_spot: a file in a folder named ..cache inside the root counts as inside.
//@ ensures \result === true
export function spotDotDotNameChild(): boolean {
  return insideFolder("..cache/x", false);
}
test("spotDotDotNameChild", () => assert.equal(spotDotDotNameChild(), true));

// pdd_spot: the same file, as path.win32.relative writes it, counts as inside.
//@ ensures \result === true
export function spotDotDotNameWindowsChild(): boolean {
  return insideFolder("..cache\\x", false);
}
test("spotDotDotNameWindowsChild", () => assert.equal(spotDotDotNameWindowsChild(), true));

// pdd_spot: a file in the root's parent counts as outside.
//@ ensures \result === false
export function spotParentChild(): boolean {
  return insideFolder("../x", false);
}
test("spotParentChild", () => assert.equal(spotParentChild(), false));

// pdd_spot: the same file, as path.win32.relative writes it, counts as outside.
//@ ensures \result === false
export function spotParentWindowsChild(): boolean {
  return insideFolder("..\\x", false);
}
test("spotParentWindowsChild", () => assert.equal(spotParentWindowsChild(), false));

// pdd_spot: a folder on another Windows drive, whose relative path is absolute, counts as outside.
//@ ensures \result === false
export function spotOtherDrive(): boolean {
  return insideFolder("D:\\work\\src", true);
}
test("spotOtherDrive", () => assert.equal(spotOtherDrive(), false));

// pdd_refute: sibling_inside
//@ skip
//@ ensures \result === true
export function refuteSiblingInside(): boolean {
  return insideFolder("../other/src", false);
}

// pdd_refute: other_drive_inside
//@ skip
//@ ensures \result === true
export function refuteOtherDriveInside(): boolean {
  return insideFolder("D:\\work\\src", true);
}

// pdd_refute: root_itself_outside
//@ skip
//@ ensures \result === false
export function refuteRootItselfOutside(): boolean {
  return insideFolder("", false);
}

// pdd_refute: dotdot_name_outside
//@ skip
//@ ensures \result === false
export function refuteDotDotNameOutside(): boolean {
  return insideFolder("..cache", false);
}

// pdd_refute: dotdot_name_child_outside
//@ skip
//@ ensures \result === false
export function refuteDotDotNameChildOutside(): boolean {
  return insideFolder("..cache/x", false);
}

// pdd_refute: parent_inside
//@ skip
//@ ensures \result === true
export function refuteParentInside(): boolean {
  return insideFolder("..", false);
}

// pdd_refute: parent_child_inside
//@ skip
//@ ensures \result === true
export function refuteParentChildInside(): boolean {
  return insideFolder("../x", false);
}

// pdd_refute: parent_windows_child_inside
//@ skip
//@ ensures \result === true
export function refuteParentWindowsChildInside(): boolean {
  return insideFolder("..\\x", false);
}
