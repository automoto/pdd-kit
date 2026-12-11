import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { load } from "js-yaml";

type Workflow = { on: Record<string, unknown>; concurrency: { group: string; "cancel-in-progress": string } };
type Context = { event_name: string; ref: string; run_id: string };

/**
 * The value of a concurrency group written as `prefix-${{ cond && value || … || value }}`, each cond
 * `github.event_name == '…'` and each value `github.ref`, `github.run_id` or a quoted word, for `github`.
 */
function group(text: string, github: Context): string {
  const match = /^([\w-]+)\$\{\{ (.+) \}\}$/.exec(text);
  assert.ok(match, `the group ${text} isn't prefix-\${{ … }}`);
  const value = (term: string) => {
    if (term === "github.ref") return github.ref;
    if (term === "github.run_id") return github.run_id;
    const literal = /^'([\w-]+)'$/.exec(term);
    assert.ok(literal, `the group's value ${term} isn't github.ref, github.run_id or a quoted word`);
    return literal[1]!;
  };
  for (const alternative of match[2]!.split(" || ")) {
    const [first, second] = alternative.split(" && ");
    if (second === undefined) return match[1] + value(first!);
    const condition = /^github\.event_name == '(\w+)'$/.exec(first!);
    assert.ok(condition, `the group's condition ${first} isn't github.event_name == '…'`);
    if (github.event_name === condition[1]) return match[1] + value(second);
  }
  throw new Error(`the group ${text} has no value for ${github.event_name}`);
}

for (const file of ["test.yml", "codeql.yml"]) {
  test(`${file}: main's pushes share one group, which keeps only the newest waiting run; a pull request cancels its own older run; the nightly run, a run by hand and a merge group always finish`, () => {
    const workflow = load(readFileSync(join(import.meta.dirname, "..", ".github", "workflows", file), "utf8")) as Workflow;
    const { group: text, "cancel-in-progress": cancel } = workflow.concurrency;
    const run = (event_name: string, run_id: string, ref = "refs/heads/main") => group(text, { event_name, ref, run_id });
    assert.equal(run("push", "1"), run("push", "2"), "every push to main shares one group");
    assert.equal(cancel, "${{ github.event_name == 'pull_request' }}", "only a pull request cancels a run that already started");
    assert.equal(run("pull_request", "1", "refs/pull/7/merge"), run("pull_request", "2", "refs/pull/7/merge"), "a pull request's runs share one group");
    assert.notEqual(run("pull_request", "1", "refs/pull/7/merge"), run("pull_request", "1", "refs/pull/8/merge"));
    assert.notEqual(run("pull_request", "1", "refs/heads/main"), run("push", "1"), "a pull request never joins main's group");
    for (const event of ["schedule", "workflow_dispatch", "merge_group"]) {
      assert.notEqual(run(event, "1"), run(event, "2"), `each ${event} run has a group of its own`);
      assert.notEqual(run(event, "1"), run("push", "1"), `a ${event} run never joins main's pushes`);
    }
    assert.deepEqual((workflow.on.push as { branches?: string[] } | null)?.branches, ["main"], "the push group is main's alone");
  });
}
