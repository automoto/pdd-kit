import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { astGrepTool } from "@githubnext/pdd-kit-core";

import { temporary } from "../../../packages/core/test/support/hermetic.ts";
import { eventually } from "../../../packages/core/test/support/eventually.ts";
import { needsNativeAddon } from "../../../tests/support/native-addon.ts";
import pddKit, { bundledSkills, description } from "../.plugin-root/index.ts";

const pluginFolder = fileURLToPath(new URL("../.plugin-root", import.meta.url));
const coreSkills = fileURLToPath(new URL("../../skills/core", import.meta.url));
const coreSkillNames = readdirSync(coreSkills, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(join(coreSkills, entry.name, "SKILL.md")))
  .map(entry => entry.name)
  .sort();

const workspace = temporary("pdd-kit-amp-");
after(() => rm(workspace, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

/** A stand-in for Amp's plugin API: it records what the plugin registers, and keeps its status items when `statusItems` is given. */
function fakeAmp(workspaceRoot: string | null, statusItems?: { text?: string; removed: boolean }[]) {
  const tools: any[] = [];
  const skills: string[] = [];
  const handlers = new Map<string, () => void>();
  const disposers: (() => void)[] = [];
  const subscription = { unsubscribe() {} };
  const amp = {
    system: { workspaceRoot: workspaceRoot === null ? null : { fsPath: workspaceRoot }, cacheDirectory: join(workspace, "never-written") },
    helpers: { filePathFromURI: (uri: { fsPath: string }) => uri.fsPath },
    logger: { log() {} },
    registerTool: (definition: any) => { tools.push(definition); return subscription; },
    registerSkill: async ({ path }: { path: string }) => { skills.push(path); return subscription; },
    on: (event: string, handler: () => void) => { handlers.set(event, handler); return subscription; },
    onDispose: (callback: () => void) => { disposers.push(callback); return subscription; },
    ...statusItems === undefined ? {} : {
      experimental: {
        createStatusItem: () => {
          const item: { text?: string; removed: boolean } = { removed: false };
          statusItems.push(item);
          return { update: ({ text }: { text: string }) => { item.text = text; }, unsubscribe: () => { item.removed = true; } };
        },
      },
    },
  };
  return { amp, tools, skills, events: () => [...handlers.keys()], fire: (event: string) => handlers.get(event)!(), dispose: () => { for (const callback of disposers) callback(); } };
}

/** A project folder with a progress record of one plan at `step`. */
function projectAt(name: string, step?: string): { folder: string; record(step: string): void } {
  const folder = join(workspace, name);
  mkdirSync(join(folder, ".pdd-kit", "state"), { recursive: true });
  const record = (at: string) => writeFileSync(join(folder, ".pdd-kit", "state", "progress.json"), JSON.stringify({
    version: 1, setup: [], active: { kind: "plan", slug: "refunds" },
    plans: [{ slug: "refunds", step: at, tries: { review: 0, attack: 0 }, backends: [], history: [{ step: at, at: "2026-12-11T10:00:00.000Z" }] }],
  }));
  if (step !== undefined) record(step);
  return { folder, record };
}

test("the description is a static string Amp can show: at most 300 characters", () => {
  assert.ok(description.length <= 300);
});

test("the plugin registers ast_grep with the core's text and parameters", async () => {
  const host = fakeAmp(workspace);
  await pddKit(host.amp as never);
  assert.equal(host.tools.length, 1);
  const [definition] = host.tools;
  assert.equal(definition.name, astGrepTool.name);
  assert.equal(definition.description, astGrepTool.description);
  assert.deepEqual(definition.inputSchema, astGrepTool.parameters);
});

test("every core skill is registered from the plugin's own skills folder, and nothing is written at load", async () => {
  const host = fakeAmp(workspace);
  await pddKit(host.amp as never);
  assert.deepEqual(bundledSkills(), coreSkillNames);
  assert.deepEqual(host.skills, coreSkillNames.map(name => `skills/${name}`));
  for (const path of host.skills) assert.ok(existsSync(join(pluginFolder, path, "SKILL.md")), `${path} is inside the plugin folder`);
  assert.ok(!existsSync(join(workspace, "never-written")), "the plugin leaves Amp's cache folder alone");
});

test("ast_grep searches the workspace Amp has open", { skip: needsNativeAddon }, async () => {
  writeFileSync(join(workspace, "lib.ts"), "export function first(a: number): number { return a; }\n");
  const host = fakeAmp(workspace);
  await pddKit(host.amp as never);
  const text = await host.tools[0].execute({ pat: "export function $NAME($$$): $RET { $$$ }", paths: ["lib.ts"] }, { signal: new AbortController().signal });
  assert.match(text, /first/);
});

test("the status line shows the project's verification progress, follows its record after a tool runs, and goes at unload", async t => {
  const project = projectAt("progress", "plan.spec");
  const items: { text?: string; removed: boolean }[] = [];
  const host = fakeAmp(project.folder, items);
  await pddKit(host.amp as never);
  assert.deepEqual(items, [{ text: "⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Writing and checking the contracts · Next: reviewers check them", removed: false }]);
  project.record("plan.check");
  host.fire("tool.result");
  await eventually(() => items[0]!.text?.includes("Checking the contracts"), { signal: t.signal });
  assert.equal(items[0]!.text, "⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Checking the contracts · Next: reviewers check them");
  host.dispose();
  assert.equal(items.length, 1);
  assert.equal(items[0]!.removed, true, "unloading the plugin removes its status item");
});

test("a project with no progress record shows no status item until a record appears", async t => {
  const project = projectAt("progress-later");
  const items: { text?: string; removed: boolean }[] = [];
  const host = fakeAmp(project.folder, items);
  t.after(host.dispose);
  await pddKit(host.amp as never);
  host.fire("session.start");
  host.fire("agent.end");
  assert.equal(items.length, 0);
  project.record("plan.spec");
  await eventually(() => items[0]?.text, { signal: t.signal });
  assert.equal(items[0]!.text, "⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Writing and checking the contracts · Next: reviewers check them", "the record's watch draws it with no event from Amp");
});

test("an Amp without the experimental status items still loads the plugin and listens for nothing", async () => {
  const host = fakeAmp(projectAt("progress-no-api", "plan.spec").folder);
  await pddKit(host.amp as never);
  assert.equal(host.tools.length, 1);
  assert.deepEqual(host.events(), []);
});
