import assert from "node:assert/strict";
import { existsSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { astGrepTool } from "@githubnext/pdd-kit-core";

import { temporary } from "../../../packages/core/test/support/hermetic.ts";
import { needsNativeAddon } from "../../../tests/support/native-addon.ts";
import pddKit, { bundledSkills, description } from "../.plugin-root/index.ts";

const pluginFolder = fileURLToPath(new URL("../.plugin-root", import.meta.url));
const coreSkills = fileURLToPath(new URL("../../skills/core", import.meta.url));
const coreSkillNames = readdirSync(coreSkills, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(join(coreSkills, entry.name, "SKILL.md")))
  .map(entry => entry.name)
  .sort();

const workspace = temporary("pdd-kit-amp-");
after(() => rmSync(workspace, { recursive: true, force: true }));

/** A stand-in for Amp's plugin API: it records what the plugin registers. */
function fakeAmp(workspaceRoot: string | null) {
  const tools: any[] = [];
  const skills: string[] = [];
  const subscription = { unsubscribe() {} };
  const amp = {
    system: { workspaceRoot: workspaceRoot === null ? null : { fsPath: workspaceRoot }, cacheDirectory: join(workspace, "never-written") },
    helpers: { filePathFromURI: (uri: { fsPath: string }) => uri.fsPath },
    logger: { log() {} },
    registerTool: (definition: any) => { tools.push(definition); return subscription; },
    registerSkill: async ({ path }: { path: string }) => { skills.push(path); return subscription; },
  };
  return { amp, tools, skills };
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
