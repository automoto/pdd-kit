import assert from "node:assert/strict";
import { readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { delimiter, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { astGrepTool, pddKitBinDirectory, pldbServer } from "@githubnext/pdd-kit-core";
import { tool } from "@opencode-ai/plugin";

import { setVariables, temporary } from "../../../packages/core/test/support/hermetic.ts";
import { needsNativeAddon } from "../../../tests/support/native-addon.ts";
import openCode1 from "../index.ts";
import openCode2 from "../server.ts";
import { readSkills, skillsDirectory } from "../shared.ts";

const coreSkills = fileURLToPath(new URL("../../skills/core", import.meta.url));
const coreSkillNames = readdirSync(coreSkills, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(join(coreSkills, entry.name, "SKILL.md")))
  .map(entry => entry.name)
  .sort();

const project = temporary("pdd-kit-opencode-");
writeFileSync(join(project, "lib.ts"), "export function first(a: number): number { return a; }\nexport function second(): void {}\n");

// The session environment reads the person's tools folder and home (a pinned Verus there goes first on PATH), so these
// tests run against an empty scratch home instead of the real one.
const scratchHome = temporary("pdd-kit-opencode-home-");
setVariables({ after }, { HOME: scratchHome, USERPROFILE: scratchHome, PDD_KIT_TOOLS_HOME: join(scratchHome, "tools") });
after(() => {
  rmSync(project, { recursive: true, force: true });
  rmSync(scratchHome, { recursive: true, force: true });
});

test("the plugin offers the core skills from the checkout", () => {
  assert.equal(skillsDirectory(), coreSkills);
  assert.deepEqual(readSkills().map(skill => skill.name), coreSkillNames);
  for (const skill of readSkills()) assert.ok(skill.description.length > 0, `${skill.name} has a description`);
});

test("OpenCode 1: the config hook adds the skills folder and pldb, once, and keeps the person's own pldb", async () => {
  const hooks = await openCode1();
  const config: Record<string, any> = { skills: { paths: ["/elsewhere"] }, mcp: { other: { type: "remote", url: "https://example.com/mcp" } } };
  await hooks.config!(config as never);
  await hooks.config!(config as never);
  assert.deepEqual(config.skills.paths, ["/elsewhere", coreSkills]);
  assert.deepEqual(config.mcp.pldb, { type: "remote", url: pldbServer.url });
  assert.ok(config.mcp.other, "the person's other servers stay");

  const own = { mcp: { pldb: { type: "remote", url: "https://mirror.example.com/mcp" } } };
  await hooks.config!(own as never);
  assert.equal(own.mcp.pldb.url, "https://mirror.example.com/mcp");
});

test("OpenCode 1: ast_grep has the core's description and parameters", async () => {
  const hooks = await openCode1();
  const definition = hooks.tool![astGrepTool.name]!;
  assert.equal(definition.description, astGrepTool.description);
  const { $schema: _, ...parameters } = tool.schema.toJSONSchema(tool.schema.object(definition.args), { io: "input" }) as Record<string, unknown>;
  assert.deepEqual(parameters, JSON.parse(JSON.stringify(astGrepTool.parameters)), "the zod shape describes the same JSON Schema as the core");
});

test("OpenCode 1: ast_grep finds code in the session's folder", { skip: needsNativeAddon }, async () => {
  const hooks = await openCode1();
  const definition = hooks.tool![astGrepTool.name]!;
  const result = await definition.execute({ pat: "export function $NAME($$$): $RET { $$$ }", paths: ["."] }, { directory: project, abort: new AbortController().signal } as never);
  assert.equal(typeof result, "object");
  const { title, output } = result as { title: string; output: string };
  assert.equal(title, "2 matches in 1 files");
  assert.match(output, /first/);
  assert.match(output, /second/);
});

test("OpenCode 1: the shell gets pdd-kit first on PATH, once", async () => {
  const hooks = await openCode1();
  const output = { env: { PATH: ["/usr/bin", pddKitBinDirectory].join(delimiter) } as Record<string, string> };
  await hooks["shell.env"]!({ cwd: project }, output);
  assert.deepEqual(output.env.PATH!.split(delimiter), [pddKitBinDirectory, "/usr/bin"]);
});

test("OpenCode 1: the shell names its session and tool call when OpenCode gives them, for pdd-kit's chat links", async () => {
  const hooks = await openCode1();
  const output = { env: { PATH: "/usr/bin" } as Record<string, string> };
  await hooks["shell.env"]!({ cwd: project, sessionID: "ses_26861a2f2001", callID: "call_ed55eb62d3c0" }, output);
  assert.equal(output.env.PDD_KIT_OPENCODE_SESSION, "ses_26861a2f2001");
  assert.equal(output.env.PDD_KIT_OPENCODE_CALL, "call_ed55eb62d3c0");

  const bare = { env: { PATH: "/usr/bin" } as Record<string, string> };
  await hooks["shell.env"]!({ cwd: project }, bare);
  assert.equal("PDD_KIT_OPENCODE_SESSION" in bare.env, false);
  assert.equal("PDD_KIT_OPENCODE_CALL" in bare.env, false);
});

/** A stand-in for OpenCode 2's plugin context: each domain records what the plugin registers. */
function fakeOpenCode2(existing: { pldb?: unknown; skills?: string[] } = {}) {
  const tools: any[] = [];
  const skills = new Map<string, any>((existing.skills ?? []).map(name => [name, { id: name, name }]));
  const servers = new Map<string, unknown>(existing.pldb ? [["pldb", existing.pldb]] : []);
  const shellHooks: Array<(input: any) => Promise<void> | void> = [];
  const registration = { dispose: async () => {} };
  const context = {
    location: { directory: project },
    tool: { transform: async (callback: (editor: any) => void) => { callback({ add: (info: any) => tools.push(info) }); return registration; } },
    skill: { transform: async (callback: (editor: any) => void) => { callback({ get: (id: string) => skills.get(id), add: (info: any) => skills.set(info.id, info) }); return registration; } },
    mcp: { transform: async (callback: (editor: any) => void) => { callback({ get: (name: string) => servers.get(name), set: (name: string, config: unknown) => servers.set(name, config) }); return registration; } },
    shell: { hook: async (name: string, callback: (input: any) => Promise<void> | void) => { assert.equal(name, "create.before"); shellHooks.push(callback); return registration; } },
  };
  return { context, tools, skills, servers, shellHooks };
}

test("OpenCode 2: setup registers ast_grep with the core's parameters, every core skill, pldb and the PATH hook", async () => {
  const host = fakeOpenCode2();
  await openCode2.setup(host.context as never);
  assert.equal(openCode2.id, "pdd-kit");
  assert.equal(host.tools.length, 1);
  assert.equal(host.tools[0].name, astGrepTool.name);
  assert.deepEqual(host.tools[0].input, astGrepTool.parameters);
  assert.deepEqual([...host.skills.keys()].sort(), coreSkillNames);
  const manual = host.skills.get("pdd-kit-manual");
  assert.equal(manual.path, join(coreSkills, "pdd-kit-manual", "SKILL.md"));
  assert.match(manual.content, /^---\n/);
  assert.deepEqual(host.servers.get("pldb"), { type: "remote", url: pldbServer.url });

  const shell = { cwd: project, env: { PATH: "/usr/bin" } as Record<string, string | undefined> };
  for (const hook of host.shellHooks) await hook(shell);
  assert.deepEqual(shell.env.PATH!.split(delimiter), [pddKitBinDirectory, "/usr/bin"]);
});

test("OpenCode 2: ast_grep finds code in the session's folder", { skip: needsNativeAddon }, async () => {
  const host = fakeOpenCode2();
  await openCode2.setup(host.context as never);
  const result = await host.tools[0].execute({ pat: "export function $NAME($$$): $RET { $$$ }", paths: ["lib.ts"] }, { signal: new AbortController().signal });
  assert.match(result.content, /first/);
  assert.equal(result.metadata.title, "2 matches in 1 files");
});

test("OpenCode 2: setup keeps a skill or pldb server the person already has", async () => {
  const host = fakeOpenCode2({ pldb: { type: "remote", url: "https://mirror.example.com/mcp" }, skills: ["pdd-plan"] });
  await openCode2.setup(host.context as never);
  assert.deepEqual(host.servers.get("pldb"), { type: "remote", url: "https://mirror.example.com/mcp" });
  assert.deepEqual(host.skills.get("pdd-plan"), { id: "pdd-plan", name: "pdd-plan" });
});
