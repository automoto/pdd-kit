import assert from "node:assert/strict";
import { existsSync, realpathSync } from "node:fs";
import { chmod, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, delimiter, join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { pldbServer } from "@githubnext/pdd-kit-core";

import { eventually } from "../../../packages/core/test/support/eventually.ts";
import { setVariables, temporary, withVariables } from "../../../packages/core/test/support/hermetic.ts";
import { needsNativeAddon } from "../../../tests/support/native-addon.ts";
import pddKit, { pddKitSkillPaths } from "../index.ts";

type Handler = (event: unknown, ctx: unknown) => unknown;

function loadExtension() {
  const tools = new Map<string, any>();
  const handlers = new Map<string, Handler[]>();
  const commands = new Map<string, any>();
  pddKit({
    registerCommand: (name: string, command: any) => commands.set(name, command),
    registerTool: (tool: any) => tools.set(tool.name, tool),
    on: (event: string, handler: Handler) => handlers.set(event, [...(handlers.get(event) ?? []), handler]),
  } as any);
  const fire = async (event: string, ctx: unknown) => {
    for (const handler of handlers.get(event) ?? []) await handler({ type: event }, ctx);
  };
  return { tools, handlers, commands, fire };
}

const coreSkills = fileURLToPath(new URL("../../skills/core", import.meta.url));
// The real path, as the extension reports one: on macOS the temporary folder is behind a link, and on Windows it can be
// a short 8.3 name.
const scratch = realpathSync.native(temporary("pdd-kit-atomic-"));
after(() => rm(scratch, { recursive: true, force: true }));

/** Runs `body` with HOME, USERPROFILE and PDD_KIT_TOOLS_HOME in the scratch folder and PATH set to `path`, then restores them. */
async function inScratchHome(path: string[], body: () => Promise<void>): Promise<void> {
  const home = join(scratch, "session-home");
  await withVariables({ HOME: home, USERPROFILE: home, PDD_KIT_TOOLS_HOME: join(scratch, "session-tools"), PATH: path.join(delimiter) }, body);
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

  test("a session with no terminal UI, as in print mode, draws no progress", async () => {
    const project = join(scratch, "progress-project-print");
    await mkdir(join(project, ".pdd-kit", "state"), { recursive: true });
    await writeFile(join(project, ".pdd-kit", "state", "progress.json"), JSON.stringify({ version: 1, setup: [], plans: [{ slug: "refunds", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history: [{ step: "plan.spec", at: "2026-12-11T10:00:00.000Z" }] }] }));
    const drawn: string[] = [];
    const ui = { setStatus: (key: string) => drawn.push(key), setWidget: (key: string) => drawn.push(key) };
    const extension = loadExtension();
    await inScratchHome(["/usr/bin"], async () => {
      await extension.fire("session_start", { cwd: project, hasUI: false, ui });
    });
    await extension.fire("tool_execution_end", {});
    assert.deepEqual(drawn, []);
  });

  test("the footer clears only PDD Kit's item after completion, follows new work after a rename and clears at shutdown", async t => {
    const project = join(scratch, "progress-project");
    await mkdir(join(project, ".pdd-kit", "state"), { recursive: true });
    const record = (step: string) => JSON.stringify({ version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step, tries: { review: 0, attack: 0 }, backends: [], history: [{ step, at: "2026-12-11T10:00:00.000Z" }] }] });
    await writeFile(join(project, ".pdd-kit", "state", "progress.json"), record("plan.spec"));
    const status = new Map<string, string | undefined>();
    const widgets: string[] = [];
    const ui = { setStatus: (key: string, text: string | undefined) => status.set(key, text), setWidget: (key: string) => widgets.push(key) };
    const extension = loadExtension();
    await inScratchHome(["/usr/bin"], async () => {
      await extension.fire("session_start", { cwd: project, hasUI: true, ui });
    });
    assert.equal(status.get("pdd-kit"), "⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Writing and checking the contracts · Next: reviewers check them");
    assert.deepEqual(widgets, [], "nothing takes rows above the prompt");
    t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-12-11T10:00:04.999Z") });
    await writeFile(join(project, ".pdd-kit", "state", "progress.json"), record("ship.done"));
    await extension.fire("tool_execution_end", {});
    assert.match(status.get("pdd-kit")!, /100% · Done/);
    t.mock.timers.tick(1);
    await eventually(() => status.get("pdd-kit") === undefined, { signal: t.signal });
    assert.deepEqual([...status.keys()], ["pdd-kit"]);
    const renamed = join(scratch, "renamed-project");
    await rename(project, renamed);
    await writeFile(join(renamed, ".pdd-kit", "state", "progress.json"), record("plan.check"));
    await extension.fire("tool_execution_end", { cwd: renamed });
    assert.equal(status.get("pdd-kit"), "⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Checking the contracts · Next: reviewers check them");
    await extension.fire("session_shutdown", {});
    assert.equal(status.get("pdd-kit"), undefined);
  });

  test("a blocked run's note reaches the footer with its control characters and line breaks written as \\u{…}, never as they are", async () => {
    const project = join(scratch, "progress-project-note");
    await mkdir(join(project, ".pdd-kit", "state"), { recursive: true });
    const note = "the spec \u001b[2Jneeds\na decision";
    await writeFile(join(project, ".pdd-kit", "state", "progress.json"), JSON.stringify({ version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "blocked", note, tries: { review: 0, attack: 1 }, backends: [], history: [{ step: "blocked", at: "2026-12-11T10:00:00.000Z", note }] }] }));
    const status = new Map<string, string | undefined>();
    const ui = { setStatus: (key: string, text: string | undefined) => status.set(key, text), setWidget: () => {} };
    const extension = loadExtension();
    await inScratchHome(["/usr/bin"], async () => {
      await extension.fire("session_start", { cwd: project, hasUI: true, ui });
    });
    assert.equal(status.get("pdd-kit"), "⊢ PDD refunds ▓▓▓▓▓▓▓▓▓▓░░ ✗ 81% · Blocked: the spec \\u{1b}[2Jneeds\\u{a}a decision");
    await extension.fire("session_shutdown", {});
  });

  test("/pdd-status opens the checklist over the chat in the theme's colours, each status also named in words, and Esc closes it", async t => {
    setVariables(t, { TERM: "xterm-256color", LC_ALL: "C.UTF-8" });
    const project = join(scratch, "progress-project-panel");
    await mkdir(join(project, ".pdd-kit", "state"), { recursive: true });
    await writeFile(join(project, ".pdd-kit", "state", "progress.json"), JSON.stringify({ version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history: [{ step: "plan.spec", at: "2026-12-11T10:00:00.000Z" }] }] }));
    let rendered: () => void = () => {};
    const ready = new Promise<void>(done => void (rendered = done));
    let options: any;
    let panel: any;
    let result: Promise<unknown> | undefined;
    const ui = {
      custom: (factory: any, given: any) => {
        options = given;
        result = new Promise(done => {
          panel = factory({ requestRender: () => rendered() }, { fg: (color: string, text: string) => `<${color}>${text}</${color}>`, bold: (text: string) => `<b>${text}</b>` }, {}, done);
        });
        return result;
      },
    };
    const opened = loadExtension().commands.get("pdd-status").handler("", { cwd: project, hasUI: true, ui });
    await ready;
    assert.equal(options.overlay, true);
    const lines: string[] = panel.render(160);
    const plain = lines.map(line => line.replace(/<\/?(?:b|success|warning|muted|error)>/g, ""));
    assert.match(plain[0]!, /^╭─ PDD Kit · refunds · 19% ─+╮$/);
    assert.match(plain[1]!, /^│ Now:  Writing and checking the contracts +│$/);
    assert.match(plain[2]!, /^│ Next: Reviewers check them +│$/);
    assert.ok(plain.some(line => /^│ ▸ ● Contracts written and checked +now +│$/.test(line)), `the pointer starts on the step under way: ${plain.join("\n")}`);
    assert.ok(plain.some(line => /^│ {3}○ You approve the plan +to do +│$/.test(line)), plain.join("\n"));
    assert.match(plain.at(-1)!, /^╰─ ↑↓ choose · Enter open · g graph · Esc close ─+╯$/);
    const footnote = plain.findLastIndex(line => /^│ +│$/.test(line)) + 1;
    assert.equal(plain.slice(footnote, -1).map(line => line.replace(/^│ | *│$/g, "")).join(" "), "Recorded by pdd-kit on this machine. CI's trust gate decides what's proven.", "the panel ends with the same footnote as pdd-kit tool progress show");
    assert.ok(lines.slice(footnote, -1).every(line => line.includes("<muted>")), "in the muted colour");
    assert.ok(lines.some(line => line.includes("<warning>●</warning> <b>Contracts written and checked</b>") && line.includes("<warning>now</warning>")), "the step under way leads in the warning colour, the theme's orange, and bold");
    assert.ok(lines.some(line => line.includes("<muted>○</muted> <muted>You approve the plan</muted>")), "a step still to do recedes in the muted colour, never the fainter dim");
    assert.ok(lines.every(line => !line.includes("<dim>")));
    assert.equal(panel.handleInput("\x1b"), true);
    await opened;
    await result;
  });

  test("/pdd-graph opens the same panel on the graph, g switches it to the checklist with the same step chosen, and Esc closes it", async t => {
    setVariables(t, { TERM: "xterm-256color", LC_ALL: "C.UTF-8" });
    const project = join(scratch, "progress-project-graph");
    await mkdir(join(project, ".pdd-kit", "state"), { recursive: true });
    await writeFile(join(project, ".pdd-kit", "state", "progress.json"), JSON.stringify({ version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history: [{ step: "plan.spec", at: "2026-12-11T10:00:00.000Z" }] }] }));
    let rendered: () => void = () => {};
    const ready = new Promise<void>(done => void (rendered = done));
    let options: any;
    let panel: any;
    let result: Promise<unknown> | undefined;
    const terminal = { rows: 40 };
    const ui = {
      custom: (factory: any, given: any) => {
        options = given;
        result = new Promise(done => {
          panel = factory({ requestRender: () => rendered(), terminal }, { fg: (_color: string, text: string) => text, bold: (text: string) => text }, {}, done);
        });
        return result;
      },
    };
    const opened = loadExtension().commands.get("pdd-graph").handler("", { cwd: project, hasUI: true, ui });
    await ready;
    assert.equal(options.overlay, true);
    const chosen = (lines: string[]) => lines.filter(line => line.includes("▸")).map(line => line.replace(/^│ | *│$/g, "").replace(/ +/g, " "));
    const graph: string[] = panel.render(100);
    assert.match(graph.at(-1)!, /^╰─ ↑↓ choose · Enter open · g checklist · Esc close ─+╯$/);
    assert.ok(graph.some(line => line.includes("intent") && line.includes("contracts") && line.includes("reviewers")), `the graph names each station: ${graph.join("\n")}`);
    assert.deepEqual(chosen(graph), ["▸ ● Contracts written and checked now"]);
    terminal.rows = 12;
    const compact: string[] = panel.render(100);
    assert.ok(compact.length <= 12 && !compact.some(line => line.includes("Recorded by")), `a short terminal gets the compact line: ${compact.join("\n")}`);
    assert.deepEqual(chosen(compact), ["▸ ● Contracts written and checked now"]);
    terminal.rows = 40;
    assert.deepEqual(panel.render(100), graph, "the map comes back when the terminal grows");
    assert.equal(panel.handleInput("g"), true);
    const checklist: string[] = panel.render(100);
    assert.match(checklist.at(-1)!, /^╰─ ↑↓ choose · Enter open · g graph · Esc close ─+╯$/);
    assert.deepEqual(chosen(checklist), ["▸ ● Contracts written and checked now"]);
    assert.equal(panel.handleInput("\x1b[103u"), true, "g in the Kitty keyboard protocol's form switches the view too");
    assert.match(panel.render(100).at(-1)!, /g checklist/);
    assert.equal(panel.handleInput("\x1b[107u"), true, "k in the Kitty protocol's form moves up");
    assert.equal(panel.handleInput("\x1b[106u"), true, "j in the Kitty protocol's form moves down");
    assert.equal(panel.handleInput("\x1b"), true);
    await opened;
    await result;
  });

  test("when the run waits on the person, the footer paints that phrase alone in the theme's warning colour and bold, and q closes the panel", async () => {
    const project = join(scratch, "progress-project-waiting");
    await mkdir(join(project, ".pdd-kit", "state"), { recursive: true });
    await writeFile(join(project, ".pdd-kit", "state", "progress.json"), JSON.stringify({ version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "plan.intent-review", tries: { review: 0, attack: 0 }, backends: [], history: [{ step: "plan.intent-review", at: "2026-12-11T10:00:00.000Z" }] }] }));
    const theme = { fg: (color: string, text: string) => `<${color}>${text}</${color}>`, bold: (text: string) => `<b>${text}</b>` };
    const status = new Map<string, string | undefined>();
    const extension = loadExtension();
    await inScratchHome(["/usr/bin"], async () => {
      await extension.fire("session_start", { cwd: project, hasUI: true, ui: { setStatus: (key: string, text: string | undefined) => status.set(key, text), theme } });
    });
    assert.equal(status.get("pdd-kit"), "⊢ PDD refunds ▓▓▓▓▓░░░░░░░ 44% · <b><warning>Clarifying your intent</warning></b>");
    await extension.fire("session_shutdown", {});
    let rendered: () => void = () => {};
    const ready = new Promise<void>(done => void (rendered = done));
    let panel: any;
    let result: Promise<unknown> | undefined;
    const ui = { custom: (factory: any) => (result = new Promise(done => { panel = factory({ requestRender: () => rendered() }, theme, {}, done); })) };
    const opened = extension.commands.get("pdd-status").handler("", { cwd: project, hasUI: true, ui });
    await ready;
    assert.ok(panel.render(80).some((line: string) => line.includes("<b><warning>Clarifying your intent</warning></b>")));
    assert.equal(panel.handleInput("x"), false, "only Esc and q close it");
    assert.equal(panel.handleInput("\x1b[113u"), true, "q in the Kitty protocol's form closes it too");
    await opened;
    await result;
  });

  test("in a step's preview, 1 in the Kitty keyboard protocol's form opens the first file, and o in that form opens it in the editor", { skip: needsNativeAddon, timeout: 120_000 }, async t => {
    const project = join(scratch, "progress-project-kitty-files");
    const at = "2026-12-11T10:00:00.000Z";
    await mkdir(join(project, ".pdd-kit", "state"), { recursive: true });
    await mkdir(join(project, "plans", "refunds"), { recursive: true });
    await mkdir(join(project, "src"), { recursive: true });
    await writeFile(join(project, "plans", "refunds", "refund_amount.md"), "Status: draft\n\n# Summary\n\n[Source](../../src/refunds.ts)\n");
    await writeFile(join(project, "src", "refunds.ts"), "export const refund = 1;\n");
    await writeFile(join(project, ".pdd-kit", "state", "progress.json"), JSON.stringify({ version: 1, setup: [], active: { kind: "plan", slug: "refunds/refund_amount" }, plans: [{ slug: "refunds/refund_amount", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history: [{ step: "plan.intent", at }, { step: "plan.spec", at }] }] }));
    // A stand-in for VS Code's code command, which writes the arguments it was started with.
    const bin = join(scratch, "kitty-editor-bin");
    const launched = join(scratch, "kitty-editor-args.txt");
    await mkdir(bin, { recursive: true });
    await writeFile(join(bin, "code"), `#!/bin/sh\nprintf '%s\\n' "$@" > '${launched}'\n`);
    await chmod(join(bin, "code"), 0o755);
    await writeFile(join(bin, "code.cmd"), `@echo %* > "${launched}"\r\n`);
    let rendered: () => void = () => {};
    const ready = new Promise<void>(done => void (rendered = done));
    let panel: any;
    let result: Promise<unknown> | undefined;
    const ui = { custom: (factory: any) => (result = new Promise(done => { panel = factory({ requestRender: () => rendered(), terminal: { rows: 40 } }, { fg: (_color: string, text: string) => text, bold: (text: string) => text }, {}, done); })) };
    // The panel finds the editor when it opens, so only the opening needs the stand-in on PATH.
    const { opened } = await withVariables({ PATH: [bin, process.env.PATH ?? ""].join(delimiter) }, async () => ({ opened: loadExtension().commands.get("pdd-status").handler("", { cwd: project, hasUI: true, ui }) }));
    await ready;
    assert.equal(panel.handleInput("\r"), true);
    await eventually(() => panel.render(90).some((line: string) => line.includes("1. src/refunds.ts")) || undefined, { signal: t.signal });
    assert.equal(panel.handleInput("\x1b[49u"), true, "1 in the Kitty protocol's form opens the first file");
    const file: string[] = await eventually(() => {
      const lines: string[] = panel.render(90);
      return lines.some(line => line.includes("1  export const refund = 1;")) ? lines : undefined;
    }, { signal: t.signal });
    assert.match(file[0]!, /src\/refunds\.ts/);
    assert.match(file.at(-1)!, /o open in editor/);
    assert.equal(panel.handleInput("\x1b[111u"), true, "o in the Kitty protocol's form opens the file in the editor");
    await eventually(async () => (await readFile(launched, "utf8").catch(() => "")).includes(`${join(project, "src", "refunds.ts")}:1`) || undefined, { signal: t.signal });
    assert.equal(panel.handleInput("\x1b"), true);
    assert.equal(panel.handleInput("\x1b"), true);
    assert.equal(panel.handleInput("\x1b"), true);
    await opened;
    await result;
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
