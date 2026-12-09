import assert from "node:assert/strict";
import { test } from "node:test";

import { limitLine, maxSkip, nextPageSkip, validSkip } from "../src/tools/ast-grep-paging.ts";

test("the exported maximum is the largest skip the rule takes", () => {
  assert.equal(validSkip(maxSkip), true);
  assert.equal(validSkip(maxSkip + 1), false);
});

test("JavaScript numbers the proof treats as integers agree with it", () => {
  assert.equal(validSkip(4294967295.5), false, "a fraction above the maximum is above it");
  assert.equal(validSkip(-0.5), false);
  assert.equal(validSkip(0.5), true);
  assert.equal(validSkip(-0), true);
  assert.equal(validSkip(Number.NaN), false);
  assert.equal(validSkip(Number.POSITIVE_INFINITY), false);
  assert.equal(nextPageSkip(-0, 50, 55), 50);
  assert.equal(nextPageSkip(4294967195, 50, 4294967295), 4294967245);
  assert.equal(limitLine(-0, 50, 55), "Result limit reached: matches 1-50 of 55 shown. Page with skip: 50, or narrow paths.");
  assert.equal(limitLine(4294967195, 50, 4294967295), "Result limit reached: matches 4294967196-4294967245 of 4294967295 shown. Page with skip: 4294967245, or narrow paths.");
});
