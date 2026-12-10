import { test } from "node:test";
import assert from "node:assert/strict";
import { type AddStep, addStep, type Holder, keptPlugins, listsOurPlugin, namedHolder, type RemoveStep, removeStep } from "./marketplace-rules.ts";

// pdd_spot: a marketplace pdd-kit from this PDD Kit's folder is this PDD Kit's.
//@ ensures \result === "ours"
export function spotHolderOurs(): Holder {
  return namedHolder(true, true, true);
}

// pdd_refute: own_marketplace_counted_as_another_source
//@ skip
//@ ensures \result === "other"
export function refuteHolderOurs(): Holder {
  return namedHolder(true, true, true);
}

// pdd_spot: one from another folder is another source's.
//@ ensures \result === "other"
export function spotHolderOther(): Holder {
  return namedHolder(true, true, false);
}

// pdd_refute: other_source_counted_as_own
//@ skip
//@ ensures \result === "ours"
export function refuteHolderOther(): Holder {
  return namedHolder(true, true, false);
}

// pdd_spot: a list that doesn't name pdd-kit holds none.
//@ ensures \result === "none"
export function spotHolderNone(): Holder {
  return namedHolder(true, false, false);
}

// pdd_refute: missing_marketplace_counted_as_own
//@ skip
//@ ensures \result === "ours"
export function refuteHolderNone(): Holder {
  return namedHolder(true, false, false);
}

// pdd_spot: a list that can't be read tells nothing, even when the caller passes the other two as true.
//@ ensures \result === "unknown"
export function spotHolderUnread(): Holder {
  return namedHolder(false, true, true);
}

// pdd_refute: unread_list_counted_as_own
//@ skip
//@ ensures \result === "ours"
export function refuteHolderUnread(): Holder {
  return namedHolder(false, true, true);
}

// pdd_spot: setup adds the marketplace when the agent's list holds none.
//@ ensures \result === "add"
export function spotAddWhenNone(): AddStep {
  return addStep(namedHolder(true, false, false));
}

// pdd_refute: none_not_added
//@ skip
//@ ensures \result === "use"
export function refuteAddWhenNone(): AddStep {
  return addStep(namedHolder(true, false, false));
}

// pdd_spot: adding again, once the list names this PDD Kit's, reuses it instead of adding a second.
//@ ensures \result === "use"
export function spotAddAgainUses(): AddStep {
  return addStep(namedHolder(true, true, true));
}

// pdd_refute: own_marketplace_added_again
//@ skip
//@ ensures \result === "add"
export function refuteAddAgainUses(): AddStep {
  return addStep(namedHolder(true, true, true));
}

// pdd_spot: one from another folder is never taken over.
//@ ensures \result === "refuse-other"
export function spotAddRefusesOther(): AddStep {
  return addStep(namedHolder(true, true, false));
}

// pdd_refute: other_source_taken_over
//@ skip
//@ ensures \result === "add"
export function refuteAddRefusesOther(): AddStep {
  return addStep(namedHolder(true, true, false));
}

// pdd_spot: a list that can't be read stops the add.
//@ ensures \result === "refuse-unread"
export function spotAddRefusesUnread(): AddStep {
  return addStep(namedHolder(false, false, false));
}

// pdd_refute: unread_list_added_over
//@ skip
//@ ensures \result === "add"
export function refuteAddRefusesUnread(): AddStep {
  return addStep(namedHolder(false, false, false));
}

// pdd_spot: uninstall removes the one from this PDD Kit's folder.
//@ ensures \result === "remove"
export function spotRemoveOurs(): RemoveStep {
  return removeStep(namedHolder(true, true, true));
}

// pdd_refute: own_marketplace_kept
//@ skip
//@ ensures \result === "keep"
export function refuteRemoveOurs(): RemoveStep {
  return removeStep(namedHolder(true, true, true));
}

// pdd_spot: and keeps one from another folder.
//@ ensures \result === "keep"
export function spotRemoveKeepsOther(): RemoveStep {
  return removeStep(namedHolder(true, true, false));
}

// pdd_refute: other_source_removed
//@ skip
//@ ensures \result === "remove"
export function refuteRemoveKeepsOther(): RemoveStep {
  return removeStep(namedHolder(true, true, false));
}

// pdd_spot: with none listed, it has nothing to remove.
//@ ensures \result === "nothing"
export function spotRemoveNone(): RemoveStep {
  return removeStep(namedHolder(true, false, false));
}

// pdd_refute: missing_marketplace_removed
//@ skip
//@ ensures \result === "remove"
export function refuteRemoveNone(): RemoveStep {
  return removeStep(namedHolder(true, false, false));
}

// pdd_spot: a list that can't be read stops the removal.
//@ ensures \result === "refuse-unread"
export function spotRemoveRefusesUnread(): RemoveStep {
  return removeStep(namedHolder(false, false, false));
}

// pdd_refute: unread_list_removed
//@ skip
//@ ensures \result === "remove"
export function refuteRemoveRefusesUnread(): RemoveStep {
  return removeStep(namedHolder(false, false, false));
}

// pdd_spot: a list whose second entry is this PDD Kit's holds it, so a second setup adds nothing.
//@ ensures \result === true
export function spotListsOurPlugin(): boolean {
  return listsOurPlugin([false, true]);
}

// pdd_refute: own_plugin_added_twice
//@ skip
//@ ensures \result === false
export function refuteListsOurPlugin(): boolean {
  return listsOurPlugin([false, true]);
}

// pdd_spot: an empty list holds none, so setup adds the entry.
//@ ensures \result === false
export function spotEmptyListHoldsNone(): boolean {
  return listsOurPlugin([]);
}

// pdd_refute: empty_list_holds_plugin
//@ skip
//@ ensures \result === true
export function refuteEmptyListHoldsNone(): boolean {
  return listsOurPlugin([]);
}

// pdd_spot: removing this PDD Kit's entry from the middle keeps the first and the last, in order.
//@ ensures \result.length === 2 && \result[0] === 0 && \result[1] === 2
export function spotKeepsOthersInOrder(): number[] {
  return keptPlugins([false, true, false]);
}

// pdd_refute: own_plugin_kept
//@ skip
//@ ensures \result.length === 3
export function refuteKeepsOthersInOrder(): number[] {
  return keptPlugins([false, true, false]);
}

// pdd_refute: other_plugins_reordered
//@ skip
//@ ensures \result.length === 2 && \result[0] === 2 && \result[1] === 0
export function refuteKeepsOthersReordered(): number[] {
  return keptPlugins([false, true, false]);
}

// pdd_spot: a list with only this PDD Kit's entry keeps nothing.
//@ ensures \result.length === 0
export function spotKeepsNothingOfOurs(): number[] {
  return keptPlugins([true]);
}

// pdd_refute: lone_own_plugin_kept
//@ skip
//@ ensures \result.length === 1
export function refuteKeepsNothingOfOurs(): number[] {
  return keptPlugins([true]);
}

// pdd_spot: a list without this PDD Kit's entry keeps every entry.
//@ ensures \result.length === 2 && \result[0] === 0 && \result[1] === 1
export function spotKeepsEveryOther(): number[] {
  return keptPlugins([false, false]);
}

// pdd_refute: other_plugin_dropped
//@ skip
//@ ensures \result.length === 1
export function refuteKeepsEveryOther(): number[] {
  return keptPlugins([false, false]);
}

test("spotHolderOurs", () => assert.equal(spotHolderOurs(), "ours"));
test("spotHolderOther", () => assert.equal(spotHolderOther(), "other"));
test("spotHolderNone", () => assert.equal(spotHolderNone(), "none"));
test("spotHolderUnread", () => assert.equal(spotHolderUnread(), "unknown"));
test("spotAddWhenNone", () => assert.equal(spotAddWhenNone(), "add"));
test("spotAddAgainUses", () => assert.equal(spotAddAgainUses(), "use"));
test("spotAddRefusesOther", () => assert.equal(spotAddRefusesOther(), "refuse-other"));
test("spotAddRefusesUnread", () => assert.equal(spotAddRefusesUnread(), "refuse-unread"));
test("spotRemoveOurs", () => assert.equal(spotRemoveOurs(), "remove"));
test("spotRemoveKeepsOther", () => assert.equal(spotRemoveKeepsOther(), "keep"));
test("spotRemoveNone", () => assert.equal(spotRemoveNone(), "nothing"));
test("spotRemoveRefusesUnread", () => assert.equal(spotRemoveRefusesUnread(), "refuse-unread"));
test("spotListsOurPlugin", () => assert.equal(spotListsOurPlugin(), true));
test("spotEmptyListHoldsNone", () => assert.equal(spotEmptyListHoldsNone(), false));
test("spotKeepsOthersInOrder", () => assert.deepEqual(spotKeepsOthersInOrder(), [0, 2]));
test("spotKeepsNothingOfOurs", () => assert.deepEqual(spotKeepsNothingOfOurs(), []));
test("spotKeepsEveryOther", () => assert.deepEqual(spotKeepsEveryOther(), [0, 1]));
