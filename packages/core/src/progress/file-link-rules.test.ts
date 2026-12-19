import assert from "node:assert/strict";
import { test } from "node:test";
import { linkKind, readableType } from "./file-link-rules.ts";

// pdd_spot: a Markdown plan opens in the default app.
//@ ensures \result === "file"
export function spotPlanOpens(): string {
  return linkKind("file", true, false, true, true, false, readableType("md"));
}
test("spotPlanOpens", () => assert.equal(spotPlanOpens(), "file"));

// pdd_spot: a script gets no link in the default app, since a click could run it.
//@ ensures \result === ""
export function spotScriptStaysPlain(): string {
  return linkKind("file", true, false, true, true, false, readableType("js"));
}
test("spotScriptStaysPlain", () => assert.equal(spotScriptStaysPlain(), ""));

// pdd_refute: a_script_opens_in_its_default_app
//@ skip
//@ ensures \result === "file"
export function refuteScriptOpens(): string {
  return linkKind("file", true, false, true, true, false, readableType("js"));
}

// pdd_spot: VS Code opens a script in its editor, where a click can't run it.
//@ ensures \result === "vscode"
export function spotScriptInVsCode(): string {
  return linkKind("vscode", true, false, true, true, false, readableType("js"));
}
test("spotScriptInVsCode", () => assert.equal(spotScriptInVsCode(), "vscode"));

// pdd_spot: a folder opens in the default app.
//@ ensures \result === "file"
export function spotFolderOpens(): string {
  return linkKind("file", true, false, true, true, true, readableType(""));
}
test("spotFolderOpens", () => assert.equal(spotFolderOpens(), "file"));

// pdd_spot: VS Code gets no link to a folder.
//@ ensures \result === ""
export function spotNoFolderInVsCode(): string {
  return linkKind("vscode", true, false, true, true, true, readableType(""));
}
test("spotNoFolderInVsCode", () => assert.equal(spotNoFolderInVsCode(), ""));

// pdd_spot: a readable file outside the project gets no link.
//@ ensures \result === ""
export function spotOutsideStaysPlain(): string {
  return linkKind("file", true, false, false, true, false, true);
}
test("spotOutsideStaysPlain", () => assert.equal(spotOutsideStaysPlain(), ""));

// pdd_refute: a_path_outside_the_project_opens
//@ skip
//@ ensures \result === "file"
export function refuteOutsideOpens(): string {
  return linkKind("file", true, false, false, true, false, true);
}

// pdd_spot: a path with a control character gets no VS Code link either.
//@ ensures \result === ""
export function spotControlStaysPlain(): string {
  return linkKind("vscode", true, false, true, false, false, true);
}
test("spotControlStaysPlain", () => assert.equal(spotControlStaysPlain(), ""));

// pdd_spot: over SSH nothing is linked, even in VS Code mode.
//@ ensures \result === ""
export function spotRemoteStaysPlain(): string {
  return linkKind("vscode", true, true, true, true, false, true);
}
test("spotRemoteStaysPlain", () => assert.equal(spotRemoteStaysPlain(), ""));

// pdd_spot: PDD_KIT_FILE_LINKS=off links nothing.
//@ ensures \result === ""
export function spotOffStaysPlain(): string {
  return linkKind("off", true, false, true, true, false, true);
}
test("spotOffStaysPlain", () => assert.equal(spotOffStaysPlain(), ""));

// pdd_spot: with nothing here to open a link, a plan shows as plain text.
//@ ensures \result === ""
export function spotNoOpenerStaysPlain(): string {
  return linkKind("file", false, false, true, true, false, readableType("md"));
}
test("spotNoOpenerStaysPlain", () => assert.equal(spotNoOpenerStaysPlain(), ""));

// pdd_refute: a_plan_links_with_nothing_to_open_it
//@ skip
//@ ensures \result === "file"
export function refuteNoOpenerLinks(): string {
  return linkKind("file", false, false, true, true, false, readableType("md"));
}

// pdd_spot: with nothing here to open a link, VS Code mode shows plain text too.
//@ ensures \result === ""
export function spotNoOpenerInVsCode(): string {
  return linkKind("vscode", false, false, true, true, false, true);
}
test("spotNoOpenerInVsCode", () => assert.equal(spotNoOpenerInVsCode(), ""));
