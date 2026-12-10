import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotDistinctFirstPlace,
  spotDistinctKeepsOrder,
  spotDistinctNone,
  spotDistinctSharedOnce,
  spotFirstSetFallback,
  spotFirstSetFirstWins,
  spotFirstSetNoVariables,
  spotFirstSetSkipsEmpty,
} from "./agent-variable-rules.ts";

// The spot functions sit in agent-variable-rules.ts, beside firstPlaces, which distinctNames' contract names. Each
// refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: list_order_reversed
//@ skip
//@ ensures \result === "COPILOT_SESSION_CWD,CLAUDE_PROJECT_DIR"
export function refuteDistinctKeepsOrder(): string {
  return spotDistinctKeepsOrder();
}

// pdd_refute: shared_variable_listed_twice
//@ skip
//@ ensures \result === "CLAUDE_ENV_FILE,CLAUDE_ENV_FILE"
export function refuteDistinctSharedOnce(): string {
  return spotDistinctSharedOnce();
}

// pdd_refute: repeated_name_moves_to_its_last_place
//@ skip
//@ ensures \result === "B,A,C"
export function refuteDistinctFirstPlace(): string {
  return spotDistinctFirstPlace();
}

// pdd_refute: empty_variable_taken
//@ skip
//@ ensures \result === ""
export function refuteFirstSetSkipsEmpty(): string {
  return spotFirstSetSkipsEmpty();
}

// pdd_refute: last_set_variable_wins
//@ skip
//@ ensures \result === "/b"
export function refuteFirstSetFirstWins(): string {
  return spotFirstSetFirstWins();
}

// pdd_refute: empty_variable_instead_of_fallback
//@ skip
//@ ensures \result === ""
export function refuteFirstSetFallback(): string {
  return spotFirstSetFallback();
}

test("spotDistinctKeepsOrder", () => assert.equal(spotDistinctKeepsOrder(), "CLAUDE_PROJECT_DIR,COPILOT_SESSION_CWD"));
test("spotDistinctSharedOnce", () => assert.equal(spotDistinctSharedOnce(), "CLAUDE_ENV_FILE"));
test("spotDistinctFirstPlace", () => assert.equal(spotDistinctFirstPlace(), "A,B,C"));
test("spotDistinctNone", () => assert.equal(spotDistinctNone(), 0));
test("spotFirstSetSkipsEmpty", () => assert.equal(spotFirstSetSkipsEmpty(), "/work/project"));
test("spotFirstSetFirstWins", () => assert.equal(spotFirstSetFirstWins(), "/a"));
test("spotFirstSetFallback", () => assert.equal(spotFirstSetFallback(), "/elsewhere"));
test("spotFirstSetNoVariables", () => assert.equal(spotFirstSetNoVariables(), "/elsewhere"));
