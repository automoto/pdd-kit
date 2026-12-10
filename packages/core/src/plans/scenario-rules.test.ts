import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotEmptyLine,
  spotFeatureColon,
  spotKeywordBounds,
  spotKeywordLines,
  spotLineBreakInTitle,
  spotLinkTargetEdges,
  spotLinkTargets,
  spotOutline,
  spotScenarioTags,
  spotSecondFeature,
  spotStepDropsTags,
  spotTagLine,
  spotTestNames,
  type GherkinScenarios,
} from "./scenario-rules.ts";

// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: step_keeps_tags
//@ skip
//@ ensures \result.own[0].length === 1
export function refuteStepKeepsTags(): GherkinScenarios {
  return spotStepDropsTags();
}

// pdd_refute: tag_keeps_at
//@ skip
//@ ensures \result[1] === "@@b"
export function refuteTagKeepsAt(): string[] {
  return spotTagLine();
}

// pdd_refute: target_through_hash
//@ skip
//@ ensures \result[0] === "x.ts#L1"
export function refuteTargetThroughHash(): string[] {
  return spotLinkTargets();
}

test("spotScenarioTags", () => assert.deepEqual(spotScenarioTags(), { titles: ["keeps", "two"], tags: [["f", "a", "test"], ["f", "b"]], own: [["a", "test"], ["b"]] }));
test("spotStepDropsTags", () => assert.deepEqual(spotStepDropsTags(), { titles: ["s"], tags: [["f"]], own: [[]] }));
test("spotKeywordLines", () => assert.deepEqual(spotKeywordLines().titles, ["", "o", "t", "e"]));
test("spotLineBreakInTitle", () => assert.deepEqual(spotLineBreakInTitle(), { titles: [], tags: [], own: [] }));
test("spotOutline", () => assert.deepEqual(spotOutline().titles, ["o", "t"]));
test("spotTagLine", () => assert.deepEqual(spotTagLine(), ["x", "@b", "", "c"]));
test("spotTestNames", () => assert.deepEqual(spotTestNames(), ["spot_x", "other"]));
test("spotLinkTargets", () => assert.deepEqual(spotLinkTargets(), ["x.ts", "y"]));
test("spotLinkTargetEdges", () => assert.deepEqual(spotLinkTargetEdges(), ["x](y", "x", "z.ts"]));
test("spotSecondFeature", () => assert.deepEqual(spotSecondFeature(), { titles: ["s"], tags: [["a"]], own: [["a"]] }));
test("spotFeatureColon", () => assert.deepEqual(spotFeatureColon(), { titles: ["s"], tags: [["a", "c"]], own: [["c"]] }));
test("spotEmptyLine", () => assert.equal(spotEmptyLine(), "other"));
test("spotKeywordBounds", () => assert.equal(spotKeywordBounds(), "other"));
