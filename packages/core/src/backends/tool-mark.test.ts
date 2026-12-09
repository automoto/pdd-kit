import { test } from "node:test";
import assert from "node:assert/strict";
import { isIdChar, isMarkFor, isMarkId, isNameChar, isPlainName, markLine } from "./tool-mark.ts";

// pdd_spot: a tilde may stand in a tool's name or version.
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

// pdd_spot: a double quote may not, since the line writes names as they are.
//@ ensures \result === false
export function spotNameCharQuote(): boolean {
  return isNameChar("\"");
}

// pdd_refute: quote_a_name_char
//@ skip
//@ ensures \result === true
export function refuteNameCharQuote(): boolean {
  return isNameChar("\"");
}

// pdd_spot: a dash is an install id's character.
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

// pdd_spot: an uppercase A is not.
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

// pdd_spot: 0 is an install id's character.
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

// pdd_spot: 9 is one too.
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

// pdd_spot: the line an install of tla 1.8 writes under id 4e5f.
//@ ensures \result === "{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4e5f\"}\n"
export function spotMarkLine(): string {
  return markLine("tla", "1.8", "4e5f");
}

// pdd_refute: mark_line_without_newline
//@ skip
//@ ensures \result === "{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4e5f\"}"
export function refuteMarkLine(): string {
  return markLine("tla", "1.8", "4e5f");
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

// pdd_spot: a name that starts with a double quote is not.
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

// pdd_spot: an empty id is no install id.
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

// pdd_spot: one lowercase hex digit is an install id.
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

// pdd_spot: lowercase hex and dashes make an install id.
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

//@ requires forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1)))
//@ requires forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1)))
//@ requires id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1)))
// The mark an install writes passes the mark check for the same tool and version
//@ ensures \result === true
export function writtenMarkPasses(tool: string, version: string, id: string): boolean {
  return isMarkFor(markLine(tool, version, id), tool, version);
}

// pdd_spot: the line an install of tla 1.8 writes under id 4e5f-6a is tla 1.8's mark.
//@ ensures \result === true
export function spotAcceptsInstalledLine(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4e5f-6a\"}\n", "tla", "1.8");
}

// pdd_refute: installed_line_rejected
//@ skip
//@ ensures \result === false
export function refuteAcceptsInstalledLine(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4e5f-6a\"}\n", "tla", "1.8");
}

// pdd_spot: an id of dashes alone is lowercase hex and dashes, so the line is a mark.
//@ ensures \result === true
export function spotAcceptsDashId(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"-\"}\n", "tla", "1.8");
}

// pdd_refute: dash_id_rejected
//@ skip
//@ ensures \result === false
export function refuteAcceptsDashId(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"-\"}\n", "tla", "1.8");
}

// pdd_spot: an empty id is no install id, so the line is no mark.
//@ ensures \result === false
export function spotRejectsEmptyId(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"\"}\n", "tla", "1.8");
}

// pdd_refute: empty_id_accepted
//@ skip
//@ ensures \result === true
export function refuteRejectsEmptyId(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"\"}\n", "tla", "1.8");
}

// pdd_spot: uppercase hex is no install id, so the line is no mark.
//@ ensures \result === false
export function spotRejectsUppercaseId(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4E5F\"}\n", "tla", "1.8");
}

// pdd_refute: uppercase_id_accepted
//@ skip
//@ ensures \result === true
export function refuteRejectsUppercaseId(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4E5F\"}\n", "tla", "1.8");
}

// pdd_spot: the same record laid out with a space is no mark.
//@ ensures \result === false
export function spotRejectsOtherLayout(): boolean {
  return isMarkFor("{\"tool\":\"tla\", \"version\":\"1.8\",\"id\":\"4e5f\"}\n", "tla", "1.8");
}

// pdd_refute: other_layout_accepted
//@ skip
//@ ensures \result === true
export function refuteRejectsOtherLayout(): boolean {
  return isMarkFor("{\"tool\":\"tla\", \"version\":\"1.8\",\"id\":\"4e5f\"}\n", "tla", "1.8");
}

// pdd_spot: the line without its newline is no mark.
//@ ensures \result === false
export function spotRejectsMissingNewline(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4e5f\"}", "tla", "1.8");
}

// pdd_refute: missing_newline_accepted
//@ skip
//@ ensures \result === true
export function refuteRejectsMissingNewline(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4e5f\"}", "tla", "1.8");
}

// pdd_spot: the line with a second newline is no mark.
//@ ensures \result === false
export function spotRejectsSecondNewline(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4e5f\"}\n\n", "tla", "1.8");
}

// pdd_refute: second_newline_accepted
//@ skip
//@ ensures \result === true
export function refuteRejectsSecondNewline(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4e5f\"}\n\n", "tla", "1.8");
}

// pdd_spot: tla 1.8's mark is not tla 1.9's.
//@ ensures \result === false
export function spotRejectsOtherVersion(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4e5f\"}\n", "tla", "1.9");
}

// pdd_refute: other_version_accepted
//@ skip
//@ ensures \result === true
export function refuteRejectsOtherVersion(): boolean {
  return isMarkFor("{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4e5f\"}\n", "tla", "1.9");
}

// pdd_spot: a tool named with a backslash has no mark the check accepts, even its own line.
//@ ensures \result === false
export function spotRejectsBackslashName(): boolean {
  return isMarkFor("{\"tool\":\"a\\b\",\"version\":\"1.8\",\"id\":\"4e5f\"}\n", "a\\b", "1.8");
}

// pdd_refute: backslash_name_accepted
//@ skip
//@ ensures \result === true
export function refuteRejectsBackslashName(): boolean {
  return isMarkFor("{\"tool\":\"a\\b\",\"version\":\"1.8\",\"id\":\"4e5f\"}\n", "a\\b", "1.8");
}

test("spotNameCharTilde", () => assert.equal(spotNameCharTilde(), true));
test("spotNameCharQuote", () => assert.equal(spotNameCharQuote(), false));
test("spotIdCharDash", () => assert.equal(spotIdCharDash(), true));
test("spotIdCharUppercase", () => assert.equal(spotIdCharUppercase(), false));
test("spotMarkLine", () => assert.equal(spotMarkLine(), "{\"tool\":\"tla\",\"version\":\"1.8\",\"id\":\"4e5f\"}\n"));
test("spotNameCharSpace", () => assert.equal(spotNameCharSpace(), true));
test("spotIdCharZero", () => assert.equal(spotIdCharZero(), true));
test("spotIdCharNine", () => assert.equal(spotIdCharNine(), true));
test("spotPlainName", () => assert.equal(spotPlainName(), true));
test("spotPlainNameQuoteFirst", () => assert.equal(spotPlainNameQuoteFirst(), false));
test("spotMarkIdEmpty", () => assert.equal(spotMarkIdEmpty(), false));
test("spotMarkIdOneChar", () => assert.equal(spotMarkIdOneChar(), true));
test("spotMarkIdHexAndDashes", () => assert.equal(spotMarkIdHexAndDashes(), true));
test("writtenMarkPasses", () => assert.equal(writtenMarkPasses("verus", "0.2026.11.29.f823b28", "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d"), true));
test("spotAcceptsInstalledLine", () => assert.equal(spotAcceptsInstalledLine(), true));
test("spotAcceptsDashId", () => assert.equal(spotAcceptsDashId(), true));
test("spotRejectsEmptyId", () => assert.equal(spotRejectsEmptyId(), false));
test("spotRejectsUppercaseId", () => assert.equal(spotRejectsUppercaseId(), false));
test("spotRejectsOtherLayout", () => assert.equal(spotRejectsOtherLayout(), false));
test("spotRejectsMissingNewline", () => assert.equal(spotRejectsMissingNewline(), false));
test("spotRejectsSecondNewline", () => assert.equal(spotRejectsSecondNewline(), false));
test("spotRejectsOtherVersion", () => assert.equal(spotRejectsOtherVersion(), false));
test("spotRejectsBackslashName", () => assert.equal(spotRejectsBackslashName(), false));
