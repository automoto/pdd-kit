import assert from "node:assert/strict";
import { existsSync, realpathSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, delimiter, join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { pldbServer } from "@githubnext/pdd-kit-core";

import { temporary } from "../../../packages/core/test/support/hermetic.ts";
import { needsNativeAddon } from "../../../tests/support/native-addon.ts";
import pddKit, { pddKitSkillPaths } from "../index.ts";

type Handler = (event: unknown, ctx: unknown) => unknown;

function loadExtension() {
  const tools = new Map<string, any>();
  const handlers = new Map<string, Handler[]>();
  pddKit({
    registerTool: (tool: any) => tools.set(tool.name, tool),
    on: (event: string, handler: Handler) => handlers.set(event, [...(handlers.get(event) ?? []), handler]),
  } as any);
  const fire = async (event: string, ctx: unknown) => {
    for (const handler of handlers.get(event) ?? []) await handler({ type: event }, ctx);
  };
  return { tools, handlers, fire };
}

const coreSkills = fileURLToPath(new URL("../../skills/core", import.meta.url));
// The real path, as the extension reports one: on macOS the temporary folder is behind a link, and on Windows it can be
// a short 8.3 name.
const scratch = realpathSync.native(temporary("pdd-kit-atomic-"));
after(() => rm(scratch, { recursive: true, force: true }));

/** Runs `body` with HOME, USERPROFILE and PDD_KIT_TOOLS_HOME in the scratch folder and PATH set to `path`, then restores them. */
async function inScratchHome(path: string[], body: () => Promise<void>): Promise<void> {
  const saved = { PATH: process.env.PATH, HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE, PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME };
  try {
    process.env.HOME = process.env.USERPROFILE = join(scratch, "session-home");
    process.env.PDD_KIT_TOOLS_HOME = join(scratch, "session-tools");
    process.env.PATH = path.join(delimiter);
    await body();
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

describe("PDD Kit for Atomic", () => {
  test("ast_grep finds a function by its shape in the session's project", { skip: needsNativeAddon }, async () => {
    const project = join(scratch, "project");
    await mkdir(join(project, "src"), { recursive: true });
    await writeFile(join(project, "src", "lib.rs"), "fn insert(capacity: usize) -> bool { capacity > 0 }\nfn clear() {}\n");
    const tool = loadExtension().tools.get("ast_grep");

    const result = await tool.execute("call-1", { pat: "fn $NAME($$$) -> bool { $$$ }", paths: ["src"] }, undefined, undefined, { cwd: project });

    assert.match(result.content[0].text, /NAME=insert/);
    assert.doesNotMatch(result.content[0].text, /NAME=clear/);
    assert.equal(result.details.matchCount, 1);
  });

  test("a session's shell finds the pdd-kit command after session start", async () => {
    await inScratchHome(["/usr/bin"], async () => {
      await loadExtension().fire("session_start", { cwd: scratch });
      const command = process.platform === "win32" ? "pdd-kit.cmd" : "pdd-kit";
      const entries = process.env.PATH!.split(delimiter);
      const found = entries.find(entry => existsSync(join(entry, command)));
      assert.ok(found, `no folder on PATH holds ${command}: ${process.env.PATH}`);
      assert.ok(entries.indexOf(found) < entries.indexOf("/usr/bin"), "the pdd-kit folder comes after the shell's own PATH");
    });
  });

  test("the package offers the research-paper server the core names", async () => {
    const manifest = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
    assert.deepEqual(manifest.atomic.mcpServers[pldbServer.name], { url: pldbServer.url, description: pldbServer.description });
  });

  test("offers every PDD Kit skill, except one already installed for all agents", async () => {
    const all = (await readdir(coreSkills, { withFileTypes: true })).filter(entry => entry.isDirectory() && existsSync(join(coreSkills, entry.name, "SKILL.md")));
    assert.ok(all.some(entry => entry.name === "pdd-plan"));
    const home = join(scratch, "home");
    await mkdir(join(home, ".agents", "skills", "pdd-plan"), { recursive: true });
    await writeFile(join(home, ".agents", "skills", "pdd-plan", "SKILL.md"), "---\nname: pdd-plan\ndescription: installed copy\n---\n");

    const offered = pddKitSkillPaths(home).map(path => basename(path));

    assert.ok(!offered.includes("pdd-plan"));
    assert.deepEqual(offered.sort(), all.map(entry => entry.name).filter(name => name !== "pdd-plan").sort());
  });
});
