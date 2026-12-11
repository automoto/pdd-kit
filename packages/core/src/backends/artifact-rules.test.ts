import { test } from "node:test";
import assert from "node:assert/strict";

import { breaksAt, isArchiveUrl, isAsciiLetter, isInsidePath, isLowerHexDigit, isPinnedSha256, moveStep, takesArguments, unpacks, wayStep } from "./artifact-rules.ts";

// pdd_spot: f is a lowercase hex digit.
//@ ensures \result === true
export function spotHexDigit(): boolean {
  return isLowerHexDigit("f");
}
test("spotHexDigit", () => assert.equal(spotHexDigit(), true));

// pdd_spot: F, in capitals, is not.
//@ ensures \result === false
export function spotCapitalNotHexDigit(): boolean {
  return isLowerHexDigit("F");
}
test("spotCapitalNotHexDigit", () => assert.equal(spotCapitalNotHexDigit(), false));

// pdd_spot: 64 lowercase hex digits are a pin.
//@ ensures \result === true
export function spotPinShape(): boolean {
  return isPinnedSha256("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
}
test("spotPinShape", () => assert.equal(spotPinShape(), true));

// pdd_spot: a pin with a capital hex digit is not one.
//@ ensures \result === false
export function spotPinCapital(): boolean {
  return isPinnedSha256("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdeF");
}
test("spotPinCapital", () => assert.equal(spotPinCapital(), false));

// pdd_spot: 63 hex digits are not a pin.
//@ ensures \result === false
export function spotPinShort(): boolean {
  return isPinnedSha256("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcde");
}
test("spotPinShort", () => assert.equal(spotPinShort(), false));

// pdd_spot: 65 hex digits are not a pin.
//@ ensures \result === false
export function spotPinLong(): boolean {
  return isPinnedSha256("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0");
}
test("spotPinLong", () => assert.equal(spotPinLong(), false));

// pdd_refute: capital_pin
//@ skip
//@ ensures \result === true
export function refuteCapitalPin(): boolean {
  return isPinnedSha256("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdeF");
}

// pdd_spot: an https URL is downloaded.
//@ ensures \result === true
export function spotHttpsUrl(): boolean {
  return isArchiveUrl("https://example.org/tool.zip");
}
test("spotHttpsUrl", () => assert.equal(spotHttpsUrl(), true));

// pdd_spot: a file URL is downloaded.
//@ ensures \result === true
export function spotFileUrl(): boolean {
  return isArchiveUrl("file:///tmp/tool.zip");
}
test("spotFileUrl", () => assert.equal(spotFileUrl(), true));

// pdd_spot: a plain http URL is not.
//@ ensures \result === false
export function spotHttpUrl(): boolean {
  return isArchiveUrl("http://example.org/tool.zip");
}
test("spotHttpUrl", () => assert.equal(spotHttpUrl(), false));

// pdd_spot: the scheme is read as written, so HTTPS in capitals is not https.
//@ ensures \result === false
export function spotCapitalScheme(): boolean {
  return isArchiveUrl("HTTPS://example.org/tool.zip");
}
test("spotCapitalScheme", () => assert.equal(spotCapitalScheme(), false));

// pdd_refute: http_url_downloaded
//@ skip
//@ ensures \result === true
export function refuteHttpUrlDownloaded(): boolean {
  return isArchiveUrl("http://example.org/tool.zip");
}

// pdd_spot: C is a letter, so C: names a drive.
//@ ensures \result === true
export function spotDriveLetter(): boolean {
  return isAsciiLetter("C");
}
test("spotDriveLetter", () => assert.equal(spotDriveLetter(), true));

// pdd_spot: c in lower case is a letter too.
//@ ensures \result === true
export function spotLowerDriveLetter(): boolean {
  return isAsciiLetter("c");
}
test("spotLowerDriveLetter", () => assert.equal(spotLowerDriveLetter(), true));

// pdd_spot: a digit is not a letter, so 1: names no drive.
//@ ensures \result === false
export function spotDigitNotLetter(): boolean {
  return isAsciiLetter("1");
}
test("spotDigitNotLetter", () => assert.equal(spotDigitNotLetter(), false));

// pdd_spot: the two dots of a last .. part break the rule.
//@ ensures \result === true
export function spotDotDotBreaks(): boolean {
  return breaksAt("opt/..", 4);
}
test("spotDotDotBreaks", () => assert.equal(spotDotDotBreaks(), true));

// pdd_spot: a slash that ends the path breaks the rule.
//@ ensures \result === true
export function spotTrailingSlashBreaks(): boolean {
  return breaksAt("opt/", 3);
}
test("spotTrailingSlashBreaks", () => assert.equal(spotTrailingSlashBreaks(), true));

// pdd_spot: the two dots that start ..cache don't.
//@ ensures \result === false
export function spotDotDotNameKept(): boolean {
  return breaksAt("..cache", 0);
}
test("spotDotDotNameKept", () => assert.equal(spotDotDotNameKept(), false));

// pdd_spot: a folder two deep is inside.
//@ ensures \result === true
export function spotInsideTwoDeep(): boolean {
  return isInsidePath("opt/deeper");
}
test("spotInsideTwoDeep", () => assert.equal(spotInsideTwoDeep(), true));

// pdd_spot: the folder itself, a dot, is inside.
//@ ensures \result === true
export function spotInsideDot(): boolean {
  return isInsidePath(".");
}
test("spotInsideDot", () => assert.equal(spotInsideDot(), true));

// pdd_spot: a name that starts with two dots, such as ..cache, is inside.
//@ ensures \result === true
export function spotInsideDotDotName(): boolean {
  return isInsidePath("..cache");
}
test("spotInsideDotDotName", () => assert.equal(spotInsideDotDotName(), true));

// pdd_spot: a path that starts with .. leaves the folder.
//@ ensures \result === false
export function spotParentFirst(): boolean {
  return isInsidePath("../opt");
}
test("spotParentFirst", () => assert.equal(spotParentFirst(), false));

// pdd_spot: a .. part further on leaves it too.
//@ ensures \result === false
export function spotParentLater(): boolean {
  return isInsidePath("opt/..");
}
test("spotParentLater", () => assert.equal(spotParentLater(), false));

// pdd_spot: a .. part in the middle leaves it too.
//@ ensures \result === false
export function spotParentMiddle(): boolean {
  return isInsidePath("a/../b");
}
test("spotParentMiddle", () => assert.equal(spotParentMiddle(), false));

// pdd_spot: a path from the root is not inside.
//@ ensures \result === false
export function spotRooted(): boolean {
  return isInsidePath("/opt");
}
test("spotRooted", () => assert.equal(spotRooted(), false));

// pdd_spot: a path with a drive is not inside.
//@ ensures \result === false
export function spotDrive(): boolean {
  return isInsidePath("C:opt");
}
test("spotDrive", () => assert.equal(spotDrive(), false));

// pdd_spot: a drive in lower case is not inside either.
//@ ensures \result === false
export function spotLowerDrive(): boolean {
  return isInsidePath("c:opt");
}
test("spotLowerDrive", () => assert.equal(spotLowerDrive(), false));

// pdd_spot: a backslash, which Windows reads as a separator, is not taken.
//@ ensures \result === false
export function spotBackslash(): boolean {
  return isInsidePath("opt\\deeper");
}
test("spotBackslash", () => assert.equal(spotBackslash(), false));

// pdd_spot: an empty part between two slashes is not taken.
//@ ensures \result === false
export function spotEmptyPart(): boolean {
  return isInsidePath("opt//deeper");
}
test("spotEmptyPart", () => assert.equal(spotEmptyPart(), false));

// pdd_spot: a slash at the end, an empty last part, is not taken.
//@ ensures \result === false
export function spotTrailingSlash(): boolean {
  return isInsidePath("opt/");
}
test("spotTrailingSlash", () => assert.equal(spotTrailingSlash(), false));

// pdd_spot: an empty path is not taken.
//@ ensures \result === false
export function spotEmptyPath(): boolean {
  return isInsidePath("");
}
test("spotEmptyPath", () => assert.equal(spotEmptyPath(), false));

// pdd_refute: parent_inside
//@ skip
//@ ensures \result === true
export function refuteParentInside(): boolean {
  return isInsidePath("opt/..");
}

// pdd_spot: the arguments pdd-kit's own install passes are taken.
//@ ensures \result === true
export function spotArgumentsTaken(): boolean {
  return takesArguments("https://example.org/tool.zip", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", ".verus", ".");
}
test("spotArgumentsTaken", () => assert.equal(spotArgumentsTaken(), true));

// pdd_spot: with no folder, nothing is taken.
//@ ensures \result === false
export function spotNoFolder(): boolean {
  return takesArguments("https://example.org/tool.zip", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", ".verus", "");
}
test("spotNoFolder", () => assert.equal(spotNoFolder(), false));

// pdd_spot: a plain http URL is not taken, even with every other argument right.
//@ ensures \result === false
export function spotHttpArgument(): boolean {
  return takesArguments("http://example.org/tool.zip", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", ".verus", ".");
}
test("spotHttpArgument", () => assert.equal(spotHttpArgument(), false));

// pdd_spot: a pin in capitals is not taken, even with every other argument right.
//@ ensures \result === false
export function spotCapitalPinArgument(): boolean {
  return takesArguments("https://example.org/tool.zip", "0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF", ".verus", ".");
}
test("spotCapitalPinArgument", () => assert.equal(spotCapitalPinArgument(), false));

// pdd_refute: parent_argument_taken
//@ skip
//@ ensures \result === true
export function refuteParentArgumentTaken(): boolean {
  return takesArguments("https://example.org/tool.zip", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "../tool", ".");
}

// pdd_spot: an archive whose SHA-256 is the pin is unpacked.
//@ ensures \result === true
export function spotPinnedUnpacked(): boolean {
  return unpacks("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
}
test("spotPinnedUnpacked", () => assert.equal(spotPinnedUnpacked(), true));

// pdd_spot: an archive with another SHA-256 is not.
//@ ensures \result === false
export function spotOtherNotUnpacked(): boolean {
  return unpacks("ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
}
test("spotOtherNotUnpacked", () => assert.equal(spotOtherNotUnpacked(), false));

// pdd_spot: an empty SHA-256 never matches an empty pin.
//@ ensures \result === false
export function spotEmptyPinNotUnpacked(): boolean {
  return unpacks("", "");
}
test("spotEmptyPinNotUnpacked", () => assert.equal(spotEmptyPinNotUnpacked(), false));

// pdd_spot: a SHA-256 equal to a pin in capitals is not unpacked, since that pin is no SHA-256 pdd-kit pins.
//@ ensures \result === false
export function spotCapitalPinNotUnpacked(): boolean {
  return unpacks("0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF", "0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF");
}
test("spotCapitalPinNotUnpacked", () => assert.equal(spotCapitalPinNotUnpacked(), false));

// pdd_refute: other_unpacked
//@ skip
//@ ensures \result === true
export function refuteOtherUnpacked(): boolean {
  return unpacks("ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
}

// pdd_refute: empty_pin_unpacked
//@ skip
//@ ensures \result === true
export function refuteEmptyPinUnpacked(): boolean {
  return unpacks("", "");
}

// pdd_spot: a link on the way stops it, even where missing folders are made.
//@ ensures \result === "a link"
export function spotLinkStops(): string {
  return wayStep(true, true, false, true);
}
test("spotLinkStops", () => assert.equal(spotLinkStops(), "a link"));

// pdd_spot: a file on the way stops it.
//@ ensures \result === "not a folder"
export function spotFileStops(): string {
  return wayStep(true, false, false, false);
}
test("spotFileStops", () => assert.equal(spotFileStops(), "not a folder"));

// pdd_spot: a missing folder is made where missing folders are made.
//@ ensures \result === "make"
export function spotMissingMade(): string {
  return wayStep(false, false, false, true);
}
test("spotMissingMade", () => assert.equal(spotMissingMade(), "make"));

// pdd_spot: a missing folder is passed over where they aren't.
//@ ensures \result === ""
export function spotMissingPassed(): string {
  return wayStep(false, false, false, false);
}
test("spotMissingPassed", () => assert.equal(spotMissingPassed(), ""));

// pdd_spot: a folder on the way is gone through.
//@ ensures \result === ""
export function spotFolderPassed(): string {
  return wayStep(true, false, true, true);
}
test("spotFolderPassed", () => assert.equal(spotFolderPassed(), ""));

// pdd_refute: link_passed
//@ skip
//@ ensures \result === ""
export function refuteLinkPassed(): string {
  return wayStep(true, true, false, true);
}

// pdd_spot: an entry moves to a name nothing holds.
//@ ensures \result === "move"
export function spotMoveToFree(): string {
  return moveStep(false, false, true);
}
test("spotMoveToFree", () => assert.equal(spotMoveToFree(), "move"));

// pdd_spot: a folder merges into a folder of its name.
//@ ensures \result === "merge"
export function spotMergeFolders(): string {
  return moveStep(true, true, true);
}
test("spotMergeFolders", () => assert.equal(spotMergeFolders(), "merge"));

// pdd_spot: a file where the archive has a folder clashes.
//@ ensures \result === "clash"
export function spotFileThereClashes(): string {
  return moveStep(true, false, true);
}
test("spotFileThereClashes", () => assert.equal(spotFileThereClashes(), "clash"));

// pdd_spot: a file of the archive's where a folder is clashes.
//@ ensures \result === "clash"
export function spotFileOverFolderClashes(): string {
  return moveStep(true, true, false);
}
test("spotFileOverFolderClashes", () => assert.equal(spotFileOverFolderClashes(), "clash"));

// pdd_refute: file_merged_into_folder
//@ skip
//@ ensures \result === "merge"
export function refuteFileMergedIntoFolder(): string {
  return moveStep(true, true, false);
}

// pdd_refute: file_there_overwritten
//@ skip
//@ ensures \result === "move"
export function refuteFileThereOverwritten(): string {
  return moveStep(true, false, false);
}
