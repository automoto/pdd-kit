import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { registerHooks } from "node:module";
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
  const commands: { id: string; options: Record<string, unknown>; handler(ctx: unknown): Promise<void> }[] = [];
  const skills: string[] = [];
  const notices: string[] = [];
  const handlers = new Map<string, () => void>();
  const disposers: (() => void)[] = [];
  const subscription = { unsubscribe() {} };
  const amp = {
    system: { workspaceRoot: workspaceRoot === null ? null : { fsPath: workspaceRoot }, cacheDirectory: join(workspace, "never-written") },
    helpers: { filePathFromURI: (uri: { fsPath: string }) => uri.fsPath },
    logger: { log() {} },
    registerTool: (definition: any) => { tools.push(definition); return subscription; },
    registerCommand: (id: string, options: Record<string, unknown>, handler: (ctx: unknown) => Promise<void>) => { commands.push({ id, options, handler }); return subscription; },
    registerSkill: async ({ path }: { path: string }) => { skills.push(path); return subscription; },
    ui: { notify: async (message: string) => { notices.push(message); } },
    on: (event: string, handler: () => void) => {
      assert.ok(!handlers.has(event), `duplicate handler for ${event}`);
      handlers.set(event, handler);
      return subscription;
    },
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
  return { amp, tools, commands, skills, notices, events: () => [...handlers.keys()], fire: (event: string) => handlers.get(event)!(), dispose: () => { for (const callback of disposers) callback(); } };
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

test("one session.start handler refreshes progress and shows the update notice", async t => {
  // A checkout has version 0.0.0, so supply a notice as a release would.
  const core = `export * from ${JSON.stringify(import.meta.resolve("@githubnext/pdd-kit-core"))}; export const updateNotice = () => "Update available";`;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@githubnext/pdd-kit-core") return { url: `data:text/javascript,${encodeURIComponent(core)}`, shortCircuit: true };
      return next(specifier, context);
    },
  });
  t.after(() => hooks.deregister());
  const { default: plugin } = await import(new URL("../.plugin-root/index.ts?release", import.meta.url).href);
  const now = Date.parse("2026-12-11T10:00:04.999Z");
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now });
  const items: { text?: string; removed: boolean }[] = [];
  const host = fakeAmp(projectAt("progress-session", "ship.done").folder, items);
  t.after(host.dispose);
  await plugin(host.amp);
  assert.equal(items[0]!.removed, false);
  t.mock.timers.setTime(now + 1); // The item is due to disappear, but its timer hasn't fired.
  host.fire("session.start");
  assert.deepEqual(host.notices, ["Update available"]);
  await eventually(() => items[0]!.removed, { signal: t.signal });
});

test("Amp releases the completed item while idle and creates a fresh item for the next run", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-12-11T10:00:04.999Z") });
  const project = projectAt("progress-finished", "ship.done");
  const items: { text?: string; removed: boolean }[] = [];
  const host = fakeAmp(project.folder, items);
  t.after(host.dispose);
  await pddKit(host.amp as never);
  assert.match(items[0]!.text!, /100% · Done/);
  t.mock.timers.tick(1);
  await eventually(() => items[0]!.removed, { signal: t.signal });
  project.record("plan.spec");
  host.fire("tool.result");
  await eventually(() => items[1]?.text, { signal: t.signal });
  assert.match(items[1]!.text!, /19% · Writing and checking/);
  assert.equal(items[1]!.removed, false);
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

test("an Amp without the experimental status items still loads the plugin and listens only for a session start, for the update notice", async () => {
  const host = fakeAmp(projectAt("progress-no-api", "plan.spec").folder);
  await pddKit(host.amp as never);
  assert.equal(host.tools.length, 1);
  assert.deepEqual(host.events(), ["session.start"]);
});

/** Runs the palette's pdd-status command as Amp would, and returns each dialog it showed. */
async function runStatusCommand(folder: string): Promise<Record<string, unknown>[]> {
  const host = fakeAmp(folder);
  await pddKit(host.amp as never);
  const command = host.commands.find(entry => entry.id === "pdd-status")!;
  const dialogs: Record<string, unknown>[] = [];
  await command.handler({ ui: { confirm: async (options: Record<string, unknown>) => { dialogs.push(options); return true; } } });
  host.dispose();
  return dialogs;
}

test("the command palette's PDD Kit: pdd-status shows the project's checklist, aligned in a code block, in a dialog", async () => {
  const host = fakeAmp(workspace);
  await pddKit(host.amp as never);
  assert.deepEqual(host.commands.map(command => [command.id, command.options.category, command.options.title]), [["pdd-status", "PDD Kit", "pdd-status"]]);
  assert.deepEqual(await runStatusCommand(projectAt("status", "plan.spec").folder), [{
    title: "PDD Kit",
    message: [
      "```text",
      "refunds · 19% done",
      "Now:  Writing and checking the contracts",
      "Next: Reviewers check them",
      "",
      "● Plan                                       1 of 5 done",
      "  ✓ What it should do, and how to check it   done",
      "  ● Contracts written and checked            now",
      "  ○ Reviewers agree with the contracts       to do",
      "  ○ Plan written for you to read             to do",
      "  ○ You approve the plan                     to do",
      "○ Prove                                      0 of 2 done",
      "  ○ Code and its proof                       to do",
      "  ○ Proof passes security testing            to do",
      "○ Ship                                       0 of 1 done",
      "  ○ Build and CI check the proof             to do",
      "",
      "Recorded by pdd-kit on this machine. CI's trust gate decides what's proven.",
      "```",
    ].join("\n"),
    confirmButtonText: "Close",
  }]);
});

test("pdd-status in a project with no progress record says so in one plain line", async () => {
  assert.deepEqual(await runStatusCommand(projectAt("status-none").folder), [{ title: "PDD Kit", message: "No verification in progress in this project.", confirmButtonText: "Close" }]);
});

test("a blocked run's note with a backtick run cannot end the code block early", async () => {
  const project = projectAt("status-backticks");
  writeFileSync(join(project.folder, ".pdd-kit", "state", "progress.json"), JSON.stringify({
    version: 1, setup: [], active: { kind: "plan", slug: "refunds" },
    plans: [{ slug: "refunds", step: "blocked", note: "run ```make``` first", tries: { review: 0, attack: 0 }, backends: [], history: [{ step: "plan.spec", at: "2026-12-11T10:00:00.000Z" }] }],
  }));
  const [dialog] = await runStatusCommand(project.folder);
  const message = String(dialog!.message);
  assert.match(message, /^````text\nrefunds · 81% done\nNow:  Blocked: run ```make``` first\n/);
  assert.match(message, /\n````$/);
});
