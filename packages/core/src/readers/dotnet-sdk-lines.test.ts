import assert from "node:assert/strict";
import { test } from "node:test";

import { spotBlankLines, spotEmptyFolder, spotNotAnSdk, spotOneSdk, spotSpacedFolder, spotTabBeforeFolder, spotWindowsLines } from "./dotnet-sdk-lines.ts";

// The spot functions sit in dotnet-sdk-lines.ts, beside the readers their contracts name. Each refuted spot below claims
// a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: tab_before_folder_read
//@ skip
//@ ensures \result === "8.0.100"
export function refuteTabBeforeFolderRead(): string {
  return spotTabBeforeFolder();
}

// pdd_refute: empty_folder_read
//@ skip
//@ ensures \result === "8.0.100"
export function refuteEmptyFolderRead(): string {
  return spotEmptyFolder();
}

// pdd_refute: spaced_folder_unread
//@ skip
//@ ensures \result === ""
export function refuteSpacedFolderUnread(): string {
  return spotSpacedFolder();
}

// pdd_refute: banner_read_as_sdk
//@ skip
//@ ensures \result === 1
export function refuteBannerReadAsSdk(): number {
  const read = spotNotAnSdk();
  return read.records.length;
}

// pdd_refute: blank_line_unread
//@ skip
//@ ensures \result === 1
export function refuteBlankLineUnread(): number {
  const read = spotBlankLines();
  return read.unread.length;
}

// pdd_refute: windows_line_end_kept
//@ skip
//@ ensures \result === 1
export function refuteWindowsLineEndKept(): number {
  const read = spotWindowsLines();
  return read.records.length;
}

test("spotOneSdk", () => assert.deepEqual(spotOneSdk(), { records: ["8.0.100"], unread: [] }));
test("spotWindowsLines", () => assert.deepEqual(spotWindowsLines(), { records: ["8.0.100", "10.0.100"], unread: [] }));
test("spotNotAnSdk", () => assert.deepEqual(spotNotAnSdk(), { records: [], unread: ["Welcome to .NET!"] }));
test("spotBlankLines", () => assert.deepEqual(spotBlankLines(), { records: [], unread: [] }));
test("spotTabBeforeFolder", () => assert.equal(spotTabBeforeFolder(), ""));
test("spotEmptyFolder", () => assert.equal(spotEmptyFolder(), ""));
test("spotSpacedFolder", () => assert.equal(spotSpacedFolder(), "8.0.100"));
