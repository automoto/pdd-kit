import { test } from "node:test";
import assert from "node:assert/strict";
import { keptPlugins, listsOurPlugin } from "../src/marketplace-rules.ts";

// The proved rules see only which entries of OpenCode's plugin list are this PDD Kit's. These check, in Node, that the way
// setup reads the list into those flags and writes the kept positions back gives what the list itself would: whatever
// else the list holds, since a person's settings can hold any JSON value there.
const entry = "file:///home/ann/.pdd-kit/app/apps/opencode-plugin";
const others: unknown[] = ["other-plugin", "", entry.toUpperCase(), `${entry}/`, "😀", "\uD800", 0, -0, Number.NaN, 2 ** 53 + 1, null, true, false, {}, [], { entry }, [entry]];

function lists(length: number, pool: unknown[]): unknown[][] {
  if (length === 0) return [[]];
  const shorter = lists(length - 1, pool);
  return shorter.flatMap(list => pool.map(value => [...list, value]));
}

const pool = [entry, others[0], others[2], others[6], others[8], others[10], others[13], others[16]];
const cases = [0, 1, 2, 3].flatMap(length => lists(length, pool)).concat(others.map(other => [other, entry, other]));

test("setup finds this PDD Kit's OpenCode entry exactly where the list holds it", () => {
  for (const plugins of cases) assert.equal(listsOurPlugin(plugins.map(plugin => plugin === entry)), plugins.includes(entry), JSON.stringify(plugins));
});

test("removing this PDD Kit's OpenCode entry leaves every other value in the list, in order", () => {
  for (const plugins of cases) {
    const kept = keptPlugins(plugins.map(plugin => plugin === entry)).map(at => plugins[at]);
    assert.deepEqual(kept, plugins.filter(plugin => plugin !== entry), JSON.stringify(plugins));
  }
});

test("adding this PDD Kit's OpenCode entry to a list that already holds it adds nothing", () => {
  for (const plugins of cases) {
    const once = listsOurPlugin(plugins.map(plugin => plugin === entry)) ? plugins : [...plugins, entry];
    assert.equal(listsOurPlugin(once.map(plugin => plugin === entry)), true);
    assert.equal(once.filter(plugin => plugin === entry).length, Math.max(1, plugins.filter(plugin => plugin === entry).length));
  }
});
