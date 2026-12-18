import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { skillsRoot } from "./support/skills.ts";

const read = (file: string) => readFileSync(join(skillsRoot, "core", file), "utf8");

test("the plan overview puts linked contracts in both formal views, not implementation or proof bodies", () => {
  const overview = read("create-plan-artifact/references/sections.md").split("\n## Summary")[0]!.replace(/\s+/g, " ");
  assert.match(overview, /entrypoint's [^.]*fold[^.]*full signature and whole contract/i);
  assert.match(overview, /repeat [^.]*invariant[^.]*own [^.]*comment/i);
  assert.match(overview, /implementation and proof bodies[^.]*out of the plan/i);
});

test("the jobs overview shows the alternatives, but the quota diagram and scenario show only the 429 refusal", () => {
  const writing = read("create-plan-artifact/references/writing.md");
  const [overview, quota] = writing.split(/<summary>[^<]*429[^<]*<\/summary>/);
  assert.ok(overview && quota, "a separate fold for the quota refusal");
  const routes = /```mermaid([^`]*POST \/jobs[^`]*)```/.exec(overview)?.[1];
  for (const status of [401, 429, 202, 500]) assert.ok(routes?.includes(String(status)), `overview: ${status}`);
  const diagram = /```mermaid([^`]*)```/.exec(quota)?.[1];
  const scenario = /```gherkin([^`]*)```/.exec(quota)?.[1];
  for (const example of [diagram, scenario]) {
    assert.ok(example, "the quota fold needs both a diagram and a scenario");
    assert.match(example, /signed[ -]in[^\n]*5 jobs queued/i);
    assert.match(example, /POST \/jobs/);
    assert.match(example, /\b429\b/);
    assert.doesNotMatch(example, /\b(?:202|401|500)\b/);
  }
});

test("a command can tell the reader what to run or document a check and its result", () => {
  const voice = read("pdd-voice/SKILL.md").split("## Words from inside the tools")[1]!.split("## By surface")[0]!;
  assert.doesNotMatch(voice, /command only to tell/i);
  assert.match(voice, /instruction[^.]*run `[^`]+`/i);
  assert.match(voice, /evidence[^.]*`[^`]+` exited \d+/i);
});

test("documenting approved contracts preserves the source and keeps permission to prove separate from intent", () => {
  const artifact = read("create-plan-artifact/SKILL.md").replace(/\s+/g, " ");
  assert.match(artifact, /approved contracts[^.]*plan or research[^.]*without changing [^.]*source/i);
  assert.match(artifact, /approved contracts[^.]*instead of asking[^.]*confirm/i);
  assert.match(artifact, /neither [^.]*unanswered question nor [^.]*intent authorizes proof/i);
  const sections = read("create-plan-artifact/references/sections.md").replace(/\s+/g, " ");
  assert.match(sections, /explicitly [^.]*proof under [^.]*assumption[^.]*separately/i);
});
