import { test } from "node:test";
import assert from "node:assert/strict";
import { foldersBetween, isIdChar, isMarkFor, isMarkId, isNameChar, isPlainName, markLine, safeFolder } from "./removal-rules.ts";

// pdd_spot: the home folder itself is never removed.
//@ ensures \result === false
export function spotKeepsHome(): boolean {
  return safeFolder("/home/ann", "/home/ann", "/", "/");
}

// pdd_refute: home_removable
//@ skip
//@ ensures \result === true
export function refuteKeepsHome(): boolean {
  return safeFolder("/home/ann", "/home/ann", "/", "/");
}

// pdd_spot: nor the folder that holds it.
//@ ensures \result === false
export function spotKeepsFolderAboveHome(): boolean {
  return safeFolder("/home", "/home/ann", "/", "/");
}

// pdd_refute: folder_above_home_removable
//@ skip
//@ ensures \result === true
export function refuteKeepsFolderAboveHome(): boolean {
  return safeFolder("/home", "/home/ann", "/", "/");
}

// pdd_spot: nor the root.
//@ ensures \result === false
export function spotKeepsRoot(): boolean {
  return safeFolder("/", "/home/ann", "/", "/");
}

// pdd_refute: root_removable
//@ skip
//@ ensures \result === true
export function refuteKeepsRoot(): boolean {
  return safeFolder("/", "/home/ann", "/", "/");
}

// pdd_spot: on Windows, a drive's root is never removed.
//@ ensures \result === false
export function spotKeepsDriveRoot(): boolean {
  return safeFolder("C:\\", "C:\\Users\\ann", "C:\\", "\\");
}

// pdd_refute: drive_root_removable
//@ skip
//@ ensures \result === true
export function refuteKeepsDriveRoot(): boolean {
  return safeFolder("C:\\", "C:\\Users\\ann", "C:\\", "\\");
}

// pdd_spot: nor the folder that holds the home folder.
//@ ensures \result === false
export function spotKeepsUsers(): boolean {
  return safeFolder("C:\\Users", "C:\\Users\\ann", "C:\\", "\\");
}

// pdd_refute: users_removable
//@ skip
//@ ensures \result === true
export function refuteKeepsUsers(): boolean {
  return safeFolder("C:\\Users", "C:\\Users\\ann", "C:\\", "\\");
}

// pdd_spot: PDD Kit's data folder in the home folder may be removed.
//@ ensures \result === true
export function spotRemovesDataFolder(): boolean {
  return safeFolder("/home/ann/.pdd-kit", "/home/ann", "/", "/");
}

// pdd_refute: data_folder_kept
//@ skip
//@ ensures \result === false
export function refuteRemovesDataFolder(): boolean {
  return safeFolder("/home/ann/.pdd-kit", "/home/ann", "/", "/");
}

// pdd_spot: a folder whose name only starts like the home folder's doesn't hold it.
//@ ensures \result === true
export function spotRemovesPrefixSibling(): boolean {
  return safeFolder("/home/an", "/home/ann", "/", "/");
}

// pdd_refute: prefix_sibling_kept
//@ skip
//@ ensures \result === false
export function refuteRemovesPrefixSibling(): boolean {
  return safeFolder("/home/an", "/home/ann", "/", "/");
}

// pdd_spot: a tab may not stand in a tool's name or version as it is written.
//@ ensures \result === false
export function spotNameCharTab(): boolean {
  return isNameChar("\t");
}

// pdd_refute: tab_a_name_char
//@ skip
//@ ensures \result === true
export function refuteNameCharTab(): boolean {
  return isNameChar("\t");
}

// pdd_spot: a dash may stand in an install's id.
//@ ensures \result === true
export function spotIdCharDash(): boolean {
  return isIdChar("-");
}

// pdd_refute: dash_not_an_id_char
//@ skip
//@ ensures \result === false
export function refuteIdCharDash(): boolean {
  return isIdChar("-");
}

// pdd_spot: the digit 0 may stand in an install's id.
//@ ensures \result === true
export function spotIdCharZero(): boolean {
  return isIdChar("0");
}

// pdd_refute: zero_not_an_id_char
//@ skip
//@ ensures \result === false
export function refuteIdCharZero(): boolean {
  return isIdChar("0");
}

// pdd_spot: so may the digit 9.
//@ ensures \result === true
export function spotIdCharNine(): boolean {
  return isIdChar("9");
}

// pdd_refute: nine_not_an_id_char
//@ skip
//@ ensures \result === false
export function refuteIdCharNine(): boolean {
  return isIdChar("9");
}

// pdd_spot: an uppercase A may not.
//@ ensures \result === false
export function spotIdCharUppercase(): boolean {
  return isIdChar("A");
}

// pdd_refute: uppercase_an_id_char
//@ skip
//@ ensures \result === true
export function refuteIdCharUppercase(): boolean {
  return isIdChar("A");
}

// pdd_spot: 4e5f-6a is an install's id.
//@ ensures \result === true
export function spotMarkIdHexAndDashes(): boolean {
  return isMarkId("4e5f-6a");
}

// pdd_refute: hex_and_dashes_not_an_id
//@ skip
//@ ensures \result === false
export function refuteMarkIdHexAndDashes(): boolean {
  return isMarkId("4e5f-6a");
}

// pdd_spot: a space may stand in a tool's name or version.
//@ ensures \result === true
export function spotNameCharSpace(): boolean {
  return isNameChar(" ");
}

// pdd_refute: space_not_a_name_char
//@ skip
//@ ensures \result === false
export function refuteNameCharSpace(): boolean {
  return isNameChar(" ");
}

// pdd_spot: so may a tilde, the last printable ASCII character.
//@ ensures \result === true
export function spotNameCharTilde(): boolean {
  return isNameChar("~");
}

// pdd_refute: tilde_not_a_name_char
//@ skip
//@ ensures \result === false
export function refuteNameCharTilde(): boolean {
  return isNameChar("~");
}

// pdd_spot: verus is a plain name.
//@ ensures \result === true
export function spotPlainName(): boolean {
  return isPlainName("verus");
}

// pdd_refute: verus_not_plain
//@ skip
//@ ensures \result === false
export function refutePlainName(): boolean {
  return isPlainName("verus");
}

// pdd_spot: a name that starts with a quote is not, whatever follows it.
//@ ensures \result === false
export function spotPlainNameQuoteFirst(): boolean {
  return isPlainName("\"verus");
}

// pdd_refute: quote_first_plain
//@ skip
//@ ensures \result === true
export function refutePlainNameQuoteFirst(): boolean {
  return isPlainName("\"verus");
}

// pdd_spot: an empty id is no install's id.
//@ ensures \result === false
export function spotMarkIdEmpty(): boolean {
  return isMarkId("");
}

// pdd_refute: empty_id_an_id
//@ skip
//@ ensures \result === true
export function refuteMarkIdEmpty(): boolean {
  return isMarkId("");
}

// pdd_spot: a one-character id is.
//@ ensures \result === true
export function spotMarkIdOneChar(): boolean {
  return isMarkId("a");
}

// pdd_refute: one_char_id_not_an_id
//@ skip
//@ ensures \result === false
export function refuteMarkIdOneChar(): boolean {
  return isMarkId("a");
}

// pdd_spot: the line an install of verus 0.9 writes under id 4e5f.
//@ ensures \result === "{\"tool\":\"verus\",\"version\":\"0.9\",\"id\":\"4e5f\"}\n"
export function spotMarkLine(): string {
  return markLine("verus", "0.9", "4e5f");
}

// pdd_refute: mark_line_without_newline
//@ skip
//@ ensures \result === "{\"tool\":\"verus\",\"version\":\"0.9\",\"id\":\"4e5f\"}"
export function refuteMarkLine(): string {
  return markLine("verus", "0.9", "4e5f");
}

// pdd_spot: --purge takes the line an install of verus 0.9 wrote as verus 0.9's mark.
//@ ensures \result === true
export function spotPurgeAcceptsInstalledMark(): boolean {
  return isMarkFor("{\"tool\":\"verus\",\"version\":\"0.9\",\"id\":\"4e5f-6a\"}\n", "verus", "0.9");
}

// pdd_refute: installed_mark_rejected
//@ skip
//@ ensures \result === false
export function refutePurgeAcceptsInstalledMark(): boolean {
  return isMarkFor("{\"tool\":\"verus\",\"version\":\"0.9\",\"id\":\"4e5f-6a\"}\n", "verus", "0.9");
}

// pdd_spot: verus 0.9's mark in the folder of verus 1.0 doesn't make it PDD Kit's.
//@ ensures \result === false
export function spotPurgeRejectsOtherVersion(): boolean {
  return isMarkFor("{\"tool\":\"verus\",\"version\":\"0.9\",\"id\":\"4e5f\"}\n", "verus", "1.0");
}

// pdd_refute: other_version_mark_accepted
//@ skip
//@ ensures \result === true
export function refutePurgeRejectsOtherVersion(): boolean {
  return isMarkFor("{\"tool\":\"verus\",\"version\":\"0.9\",\"id\":\"4e5f\"}\n", "verus", "1.0");
}

// pdd_spot: the same record with a space in it is no mark.
//@ ensures \result === false
export function spotPurgeRejectsOtherLayout(): boolean {
  return isMarkFor("{\"tool\":\"verus\", \"version\":\"0.9\",\"id\":\"4e5f\"}\n", "verus", "0.9");
}

// pdd_refute: other_layout_mark_accepted
//@ skip
//@ ensures \result === true
export function refutePurgeRejectsOtherLayout(): boolean {
  return isMarkFor("{\"tool\":\"verus\", \"version\":\"0.9\",\"id\":\"4e5f\"}\n", "verus", "0.9");
}

// pdd_spot: isMarkFor accepts no mark for a tool folder named with a tab, even its own line.
//@ ensures \result === false
export function spotPurgeRejectsTabName(): boolean {
  return isMarkFor("{\"tool\":\"ve\trus\",\"version\":\"0.9\",\"id\":\"4e5f\"}\n", "ve\trus", "0.9");
}

// pdd_refute: tab_name_mark_accepted
//@ skip
//@ ensures \result === true
export function refutePurgeRejectsTabName(): boolean {
  return isMarkFor("{\"tool\":\"ve\trus\",\"version\":\"0.9\",\"id\":\"4e5f\"}\n", "ve\trus", "0.9");
}

// pdd_spot: isMarkFor accepts no mark for a version that starts with a quote, even its own line.
//@ ensures \result === false
export function spotPurgeRejectsQuotedVersion(): boolean {
  return isMarkFor("{\"tool\":\"verus\",\"version\":\"\"1\",\"id\":\"4e5f\"}\n", "verus", "\"1");
}

// pdd_refute: quoted_version_mark_accepted
//@ skip
//@ ensures \result === true
export function refutePurgeRejectsQuotedVersion(): boolean {
  return isMarkFor("{\"tool\":\"verus\",\"version\":\"\"1\",\"id\":\"4e5f\"}\n", "verus", "\"1");
}

// pdd_spot: isMarkFor accepts no mark for a tool name that starts with a quote, even its own line.
//@ ensures \result === false
export function spotPurgeRejectsQuotedTool(): boolean {
  return isMarkFor("{\"tool\":\"\"v\",\"version\":\"0.9\",\"id\":\"4e5f\"}\n", "\"v", "0.9");
}

// pdd_refute: quoted_tool_mark_accepted
//@ skip
//@ ensures \result === true
export function refutePurgeRejectsQuotedTool(): boolean {
  return isMarkFor("{\"tool\":\"\"v\",\"version\":\"0.9\",\"id\":\"4e5f\"}\n", "\"v", "0.9");
}

// pdd_spot: a one-letter folder with a one-letter folder in it is between.
//@ ensures "/h/.pdd-kit/t" in \result
export function spotFoldersOfShortNames(): string[] {
  return foldersBetween("/h/.pdd-kit", "/h/.pdd-kit/t/a", "/");
}

// pdd_refute: short_folder_not_between
//@ skip
//@ ensures !("/h/.pdd-kit/t" in \result)
export function refuteFoldersOfShortNames(): string[] {
  return foldersBetween("/h/.pdd-kit", "/h/.pdd-kit/t/a", "/");
}

// pdd_spot: the folders between ~/.pdd-kit and a toolchain's folder are tools and tools/verus.
//@ ensures "/h/.pdd-kit/tools" in \result && "/h/.pdd-kit/tools/verus" in \result
export function spotFoldersOfToolchain(): string[] {
  return foldersBetween("/h/.pdd-kit", "/h/.pdd-kit/tools/verus/0.9", "/");
}

// pdd_refute: data_folder_between
//@ skip
//@ ensures "/h/.pdd-kit" in \result
export function refuteDataFolderBetween(): string[] {
  return foldersBetween("/h/.pdd-kit", "/h/.pdd-kit/tools/verus/0.9", "/");
}

// pdd_refute: toolchain_folder_between
//@ skip
//@ ensures "/h/.pdd-kit/tools/verus/0.9" in \result
export function refuteToolchainFolderBetween(): string[] {
  return foldersBetween("/h/.pdd-kit", "/h/.pdd-kit/tools/verus/0.9", "/");
}

// pdd_spot: none lie between ~/.pdd-kit and setup's record in it.
//@ ensures \result.length === 0
export function spotNoFoldersOfRecord(): string[] {
  return foldersBetween("/h/.pdd-kit", "/h/.pdd-kit/setup.json", "/");
}

// pdd_refute: folder_between_data_and_record
//@ skip
//@ ensures \result.length === 1
export function refuteNoFoldersOfRecord(): string[] {
  return foldersBetween("/h/.pdd-kit", "/h/.pdd-kit/setup.json", "/");
}

// pdd_spot: the shortest path the rule takes, the separator under an empty data folder, has none between.
//@ ensures \result.length === 0
export function spotNoFoldersOfSeparator(): string[] {
  return foldersBetween("", "/", "/");
}

// pdd_refute: folder_between_empty_data_and_separator
//@ skip
//@ ensures \result.length === 1
export function refuteNoFoldersOfSeparator(): string[] {
  return foldersBetween("", "/", "/");
}

// pdd_spot: on Windows, the folders between are found by its separator.
//@ ensures "C:\\Users\\ann\\.pdd-kit\\tools" in \result
export function spotFoldersOnWindows(): string[] {
  return foldersBetween("C:\\Users\\ann\\.pdd-kit", "C:\\Users\\ann\\.pdd-kit\\tools\\verus\\0.9", "\\");
}

// pdd_refute: windows_data_folder_between
//@ skip
//@ ensures "C:\\Users\\ann\\.pdd-kit" in \result
export function refuteFoldersOnWindows(): string[] {
  return foldersBetween("C:\\Users\\ann\\.pdd-kit", "C:\\Users\\ann\\.pdd-kit\\tools\\verus\\0.9", "\\");
}

test("spotKeepsHome", () => assert.equal(spotKeepsHome(), false));
test("spotKeepsFolderAboveHome", () => assert.equal(spotKeepsFolderAboveHome(), false));
test("spotKeepsRoot", () => assert.equal(spotKeepsRoot(), false));
test("spotKeepsDriveRoot", () => assert.equal(spotKeepsDriveRoot(), false));
test("spotKeepsUsers", () => assert.equal(spotKeepsUsers(), false));
test("spotRemovesDataFolder", () => assert.equal(spotRemovesDataFolder(), true));
test("spotRemovesPrefixSibling", () => assert.equal(spotRemovesPrefixSibling(), true));
test("spotNameCharTab", () => assert.equal(spotNameCharTab(), false));
test("spotIdCharDash", () => assert.equal(spotIdCharDash(), true));
test("spotIdCharZero", () => assert.equal(spotIdCharZero(), true));
test("spotIdCharNine", () => assert.equal(spotIdCharNine(), true));
test("spotIdCharUppercase", () => assert.equal(spotIdCharUppercase(), false));
test("spotMarkIdHexAndDashes", () => assert.equal(spotMarkIdHexAndDashes(), true));
test("spotNameCharSpace", () => assert.equal(spotNameCharSpace(), true));
test("spotNameCharTilde", () => assert.equal(spotNameCharTilde(), true));
test("spotPlainName", () => assert.equal(spotPlainName(), true));
test("spotPlainNameQuoteFirst", () => assert.equal(spotPlainNameQuoteFirst(), false));
test("spotMarkIdEmpty", () => assert.equal(spotMarkIdEmpty(), false));
test("spotMarkIdOneChar", () => assert.equal(spotMarkIdOneChar(), true));
test("spotMarkLine", () => assert.equal(spotMarkLine(), "{\"tool\":\"verus\",\"version\":\"0.9\",\"id\":\"4e5f\"}\n"));
test("spotPurgeAcceptsInstalledMark", () => assert.equal(spotPurgeAcceptsInstalledMark(), true));
test("spotPurgeRejectsOtherVersion", () => assert.equal(spotPurgeRejectsOtherVersion(), false));
test("spotPurgeRejectsOtherLayout", () => assert.equal(spotPurgeRejectsOtherLayout(), false));
test("spotPurgeRejectsTabName", () => assert.equal(spotPurgeRejectsTabName(), false));
test("spotPurgeRejectsQuotedVersion", () => assert.equal(spotPurgeRejectsQuotedVersion(), false));
test("spotPurgeRejectsQuotedTool", () => assert.equal(spotPurgeRejectsQuotedTool(), false));
test("spotFoldersOfShortNames", () => assert.deepEqual(spotFoldersOfShortNames(), ["/h/.pdd-kit/t"]));
test("spotFoldersOfToolchain", () => assert.deepEqual(spotFoldersOfToolchain(), ["/h/.pdd-kit/tools/verus", "/h/.pdd-kit/tools"]));
test("spotNoFoldersOfRecord", () => assert.deepEqual(spotNoFoldersOfRecord(), []));
test("spotNoFoldersOfSeparator", () => assert.deepEqual(spotNoFoldersOfSeparator(), []));
test("spotFoldersOnWindows", () => assert.deepEqual(spotFoldersOnWindows(), ["C:\\Users\\ann\\.pdd-kit\\tools\\verus", "C:\\Users\\ann\\.pdd-kit\\tools"]));
