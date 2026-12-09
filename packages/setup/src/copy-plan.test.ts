import assert from "node:assert/strict";
import { test } from "node:test";
import { type Entry, planRemoval, type RemovalPlan, recordEntries, removable } from "./copy-plan.ts";

// pdd_spot: the record lists a read file with its SHA-256 and a link with its target, and nothing else.
//@ ensures exists(k: nat, k < \result.length && \result[k].name === "a.txt" && \result[k].holds === "sha256:d1")
//@ ensures exists(k: nat, k < \result.length && \result[k].name === "l" && \result[k].holds === "link:a.txt")
//@ ensures forall(k: nat, k < \result.length ==> \result[k].name === "a.txt" || \result[k].name === "l")
export function spotRecord(): Entry[] {
  return recordEntries([
    { name: "a.txt", kind: "file", digestOrTarget: "d1" },
    { name: "l", kind: "link", digestOrTarget: "a.txt" },
    { name: ".git", kind: "git", digestOrTarget: "" },
    { name: "p", kind: "other", digestOrTarget: "" },
    { name: "u", kind: "unread", digestOrTarget: "" },
  ]);
}
test("spotRecord", () =>
  assert.deepEqual(spotRecord(), [
    { name: "a.txt", holds: "sha256:d1" },
    { name: "l", holds: "link:a.txt" },
  ]));

// pdd_refute: record_lists_git
//@ skip
//@ ensures exists(k: nat, k < \result.length && \result[k].name === ".git")
export function refuteRecordGit(): Entry[] {
  return recordEntries([
    { name: "a.txt", kind: "file", digestOrTarget: "d1" },
    { name: ".git", kind: "git", digestOrTarget: "" },
  ]);
}

// pdd_refute: record_lists_link_as_file
//@ skip
//@ ensures exists(k: nat, k < \result.length && \result[k].name === "l" && \result[k].holds === "sha256:a.txt")
export function refuteRecordLinkAsFile(): Entry[] {
  return recordEntries([{ name: "l", kind: "link", digestOrTarget: "a.txt" }]);
}

// pdd_spot: a removal takes the unchanged file and link the record lists, and keeps a changed file, an unrecorded file,
// and the .git folder, a pipe and an unread file even when a hand-edited record lists them.
//@ ensures ("a.txt" in \result.remove) && ("l" in \result.remove)
//@ ensures ("b" in \result.keep) && ("c" in \result.keep) && (".git" in \result.keep) && ("p" in \result.keep) && ("u" in \result.keep)
//@ ensures !("b" in \result.remove) && !("c" in \result.remove) && !(".git" in \result.remove) && !("p" in \result.remove) && !("u" in \result.remove)
//@ ensures forall(k: nat, k < \result.remove.length ==> \result.remove[k] === "a.txt" || \result.remove[k] === "l")
//@ ensures forall(k: nat, k < \result.keep.length ==> \result.keep[k] === "b" || \result.keep[k] === "c" || \result.keep[k] === ".git" || \result.keep[k] === "p" || \result.keep[k] === "u")
export function spotPlan(): RemovalPlan {
  const recorded = new Map<string, string>();
  recorded.set("a.txt", "sha256:d1");
  recorded.set("l", "link:a.txt");
  recorded.set("b", "sha256:old");
  recorded.set(".git", "git");
  recorded.set("p", "other");
  recorded.set("u", "file");
  return planRemoval(recorded, [
    { name: "a.txt", kind: "file", digestOrTarget: "d1" },
    { name: "l", kind: "link", digestOrTarget: "a.txt" },
    { name: "b", kind: "file", digestOrTarget: "new" },
    { name: "c", kind: "file", digestOrTarget: "d3" },
    { name: ".git", kind: "git", digestOrTarget: "" },
    { name: "p", kind: "other", digestOrTarget: "" },
    { name: "u", kind: "unread", digestOrTarget: "" },
  ]);
}
test("spotPlan", () => assert.deepEqual(spotPlan(), { remove: ["a.txt", "l"], keep: ["b", "c", ".git", "p", "u"] }));

// pdd_spot: the rule takes a file or a link only when the record lists it with its own SHA-256 or target, in its own form.
//@ ensures \result.length === 8 && \result[0] === true && \result[1] === false && \result[2] === true && \result[3] === false
//@ ensures \result[4] === false && \result[5] === false && \result[6] === false && \result[7] === false
export function spotRemovable(): boolean[] {
  const recorded = new Map<string, string>();
  recorded.set("f", "sha256:d");
  recorded.set("l", "link:t");
  recorded.set("lf", "sha256:t");
  recorded.set("fl", "link:d");
  recorded.set(".git", "git");
  return [
    removable(recorded, { name: "f", kind: "file", digestOrTarget: "d" }),
    removable(recorded, { name: "f", kind: "file", digestOrTarget: "x" }),
    removable(recorded, { name: "l", kind: "link", digestOrTarget: "t" }),
    removable(recorded, { name: "l", kind: "link", digestOrTarget: "u" }),
    removable(recorded, { name: "n", kind: "file", digestOrTarget: "d" }),
    removable(recorded, { name: "lf", kind: "link", digestOrTarget: "t" }),
    removable(recorded, { name: "fl", kind: "file", digestOrTarget: "d" }),
    removable(recorded, { name: ".git", kind: "git", digestOrTarget: "" }),
  ];
}
test("spotRemovable", () => assert.deepEqual(spotRemovable(), [true, false, true, false, false, false, false, false]));

// pdd_refute: rule_takes_a_changed_file
//@ skip
//@ ensures \result === true
export function refuteRemovableChangedFile(): boolean {
  const recorded = new Map<string, string>();
  recorded.set("f", "sha256:d");
  return removable(recorded, { name: "f", kind: "file", digestOrTarget: "x" });
}

// pdd_refute: plan_removes_changed_file
//@ skip
//@ ensures "b" in \result.remove
export function refutePlanChangedFile(): RemovalPlan {
  const recorded = new Map<string, string>();
  recorded.set("b", "sha256:old");
  return planRemoval(recorded, [{ name: "b", kind: "file", digestOrTarget: "new" }]);
}

// pdd_refute: plan_removes_git_a_record_names
//@ skip
//@ ensures ".git" in \result.remove
export function refutePlanGit(): RemovalPlan {
  const recorded = new Map<string, string>();
  recorded.set(".git", "git");
  return planRemoval(recorded, [{ name: ".git", kind: "git", digestOrTarget: "" }]);
}
