import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { eventually } from "../../../packages/core/test/support/eventually.ts";
import { temporary } from "../../../packages/core/test/support/hermetic.ts";
import { lineRoom, pddKitTui, type LineColours, type ShownLine } from "../tui-plugin.ts";

const pluginFolder = fileURLToPath(new URL("..", import.meta.url));
const scratch = temporary("pdd-kit-opencode-tui-");
after(() => rmSync(scratch, { recursive: true, force: true }));

/** A progress record of the plan `refunds` at `step`, on its second review. */
const planAt = (step: string, note?: string) => JSON.stringify({
  version: 1, setup: [], active: { kind: "plan", slug: "refunds" },
  plans: [{ slug: "refunds", step, tries: { review: 2, attack: 0 }, backends: [], history: [{ step, at: "2026-12-11T10:00:00.000Z", try: 2 }], ...note === undefined ? {} : { note } }],
});

/** A project folder with a progress record of one plan at `step`, or none until `record` writes one. */
function projectAt(name: string, step?: string, note?: string): { folder: string; record(step: string, note?: string): void } {
  const folder = join(scratch, name);
  mkdirSync(join(folder, ".pdd-kit", "state"), { recursive: true });
  const record = (at: string, why?: string) => writeFileSync(join(folder, ".pdd-kit", "state", "progress.json"), planAt(at, why));
  if (step !== undefined) record(step, note);
  return { folder, record };
}

/**
 * A stand-in for tui.tsx's views of the line: each keeps the line it shows, and draws it as text naming its colours,
 * the phrase in angle brackets with its own colour.
 */
function fakeViews() {
  const views: { line?: ShownLine; shown: (ShownLine | undefined)[] }[] = [];
  const plugin = pddKitTui(colours => {
    const view: { line?: ShownLine; shown: (ShownLine | undefined)[] } = { shown: [] };
    views.push(view);
    const draw = () => {
      const { muted, ...tones } = colours() as LineColours & Record<string, string>;
      const line = view.line;
      if (line === undefined) return undefined;
      const phrase = line.phrase === "" ? "" : `<${line.tone === undefined ? muted : tones[line.tone]}>${line.phrase}</>`;
      return `${String(muted)}: ${line.before}${phrase}${line.after}` as never;
    };
    return { show: line => { view.line = line; view.shown.push(line); }, draw, drawRow: () => `row ${String(draw())}` as never };
  });
  return { views, plugin };
}

/** OpenCode's renderer: its width in columns, and a resize event. */
const terminal = (width: number) => Object.assign(new EventEmitter(), { width });

const openCode1Theme = { current: { textMuted: "muted", warning: "warning", error: "error" } };
const openCode2Theme = { text: { muted: "muted", feedback: { warning: { base: "warning" }, error: { base: "error" } } } };

const reviewing = "⊢ PDD refunds 31% · Reviewers are checking the contracts (try 2 of 5)";
const reviewingWithBar = "⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5)";

test("the TUI plugin is the package's exports[\"./tui\"], and its default passes both OpenCode loaders' checks", () => {
  const manifest = JSON.parse(readFileSync(join(pluginFolder, "package.json"), "utf8"));
  assert.deepEqual(manifest.exports, { ".": "./server.ts", "./tui": "./tui.tsx" }, "no ./server key, which OpenCode 1 would load before main");
  assert.equal(manifest.main, "./index.ts");
  assert.ok(existsSync(join(pluginFolder, "tui.tsx")));
  const { plugin } = fakeViews();
  assert.equal(plugin.id, "pdd-kit", "OpenCode 1 needs an id for a file:// plugin; OpenCode 2 needs a non-empty one");
  assert.equal(typeof plugin.tui, "function", "OpenCode 1 calls tui()");
  assert.equal(typeof plugin.setup, "function", "OpenCode 2 calls setup()");
  assert.ok(!("server" in plugin), "OpenCode 1 refuses a module with both server() and tui()");
});

test("each place gives the line the room OpenCode's own words leave, as measured at 80, 120 and 160 columns", () => {
  const rooms = Object.fromEntries(Object.entries(lineRoom).map(([place, room]) => [place, [80, 120, 160].map(room)]));
  assert.deepEqual(rooms, {
    session1: [35, 72, 72],
    home1: [72, 72, 72],
    session2: [15, 55, 53],
    home2: [50, 90, 130],
  });
});

test("OpenCode 1: the line sits right of a session's prompt and under the home prompt, follows the record and the terminal's width, and stops at unload", async t => {
  const project = projectAt("opencode-1", "plan.review");
  const { views, plugin } = fakeViews();
  const slots: Record<string, () => unknown>[] = [];
  const disposers: (() => void)[] = [];
  const renderer = terminal(160);
  await plugin.tui({
    state: { path: { directory: project.folder } },
    theme: openCode1Theme,
    renderer,
    slots: { register: ({ slots: registered }: { slots: Record<string, () => unknown> }) => { slots.push(registered); return "pdd-kit"; } },
    lifecycle: { onDispose: (dispose: () => void) => { disposers.push(dispose); return () => {}; } },
  } as never);
  assert.deepEqual(slots.map(registered => Object.keys(registered).sort()), [["home_bottom", "session_prompt_right"]]);
  await eventually(() => views.every(view => view.line), { signal: t.signal });
  assert.equal(slots[0]!.session_prompt_right!(), `muted: ${reviewing}`, "the phrase is whole at 160 columns");
  assert.equal(slots[0]!.home_bottom!(), `row muted: ${reviewing}`);

  renderer.width = 80;
  renderer.emit("resize");
  await eventually(() => views[0]!.line?.before !== reviewing, { signal: t.signal });
  assert.equal(views[0]!.line?.before, "⊢ PDD refunds 31% · Reviewers are …", "35 columns beside the agent and model");
  assert.equal(views[1]!.line?.before, reviewing, "the home row keeps its 72 columns");

  project.record("plan.ready");
  await eventually(() => views[1]!.line?.tone, { signal: t.signal });
  assert.equal(slots[0]!.session_prompt_right!(), "muted: <warning>⊢ PDD refunds 56% · Waiting for yo…</>", "a cut line that waits on the person is all in the warning colour");

  for (const dispose of disposers) dispose();
  assert.deepEqual(views.map(view => view.line), [undefined, undefined], "unloading hides the line");
  assert.equal(renderer.listenerCount("resize"), 0, "and stops following the terminal");
});

test("OpenCode 2: the line is under a session's prompt and in the home screen's footer, and setup's cleanup takes it away", async t => {
  const project = projectAt("opencode-2", "plan.review");
  const { views, plugin } = fakeViews();
  const claims = new Map<string, (input?: { sessionID?: string }) => unknown>();
  const renderer = terminal(120);
  const cleanup = plugin.setup({
    location: { directory: project.folder },
    renderer,
    theme: openCode2Theme,
    keymap: { layer() {} },
    ui: { slot: ({ append, render }: { append: string; render: (input?: { sessionID?: string }) => unknown }) => { claims.set(append, render); return () => void claims.delete(append); } },
  } as never);
  assert.deepEqual([...claims.keys()].sort(), ["home.footer.status", "prompt.footer.status"]);
  await eventually(() => views.every(view => view.line), { signal: t.signal });
  const underPrompt = (input: { sessionID?: string }) => (claims.get("prompt.footer.status")!(input) as () => unknown)();
  assert.equal(underPrompt({ sessionID: "ses_1" }), "muted: ⊢ PDD refunds 31% · Reviewers are checking the contrac…", "55 columns beside esc interrupt and the key hints");
  assert.equal(underPrompt({}), undefined, "the home screen's prompt leaves it to the footer, so it shows once");
  assert.equal(claims.get("home.footer.status")!(), `muted: ${reviewingWithBar}`, "90 columns in the footer keep the bar");

  renderer.width = 80;
  renderer.emit("resize");
  await eventually(() => views[0]!.line === undefined, { signal: t.signal });
  assert.equal(views[1]!.line?.before, "⊢ PDD refunds 31% · Reviewers are checking the co…", "under 20 columns of room the session shows nothing rather than the plan's name alone; the footer still has room");

  cleanup();
  assert.deepEqual([...claims.keys()], []);
  assert.deepEqual(views.map(view => view.line), [undefined, undefined]);
  assert.equal(renderer.listenerCount("resize"), 0);
});

test("what needs the person is in the theme's warning colour, a stopped run in its error colour, and only that phrase when the line fits whole", async t => {
  const project = projectAt("tones", "plan.ready");
  const { views, plugin } = fakeViews();
  const claims = new Map<string, () => unknown>();
  const cleanup = plugin.setup({ location: { directory: project.folder }, renderer: terminal(200), theme: openCode2Theme, keymap: { layer() {} }, ui: { slot: ({ append, render }: { append: string; render: () => unknown }) => { claims.set(append, render); return () => {}; } } } as never);
  t.after(cleanup);
  await eventually(() => views[1]!.line, { signal: t.signal });
  assert.equal(claims.get("home.footer.status")!(), "muted: ⊢ PDD refunds ▓▓▓▓▓▓▓░░░░░ 56% · <warning>Waiting for you: approve the plan to start proving (.pdd-kit/plans/refunds/plan.md)</>");

  project.record("blocked", "the spec needs a decision");
  await eventually(() => views[1]!.line?.tone === "stopped", { signal: t.signal });
  assert.equal(claims.get("home.footer.status")!(), "muted: ⊢ PDD refunds ▓▓▓▓▓▓▓▓▓▓░░ ✗ 81% · <error>Blocked: the spec needs a decision</>");

  project.record("plan.spec");
  await eventually(() => views[1]!.line?.tone === undefined, { signal: t.signal });
  assert.equal(claims.get("home.footer.status")!(), "muted: ⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Writing and checking the contracts · Next: reviewers check them", "every other step is all muted");
});

test("the session and home lines go idle together five seconds after completion and follow new work", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-12-11T10:00:04.999Z") });
  const project = projectAt("completed", "ship.done");
  const { views, plugin } = fakeViews();
  const renderer = terminal(120);
  const cleanup = plugin.setup({ location: { directory: project.folder }, renderer, theme: openCode2Theme, keymap: { layer() {} }, ui: { slot: () => () => {} } } as never);
  t.after(cleanup);
  await eventually(() => views.every(view => view.line?.before.includes("100%")), { signal: t.signal });
  t.mock.timers.tick(1);
  await eventually(() => views.every(view => view.line === undefined), { signal: t.signal });
  project.record("plan.review");
  renderer.emit("resize");
  await eventually(() => views.every(view => view.line?.before.includes("31%")), { signal: t.signal });
  assert.equal(views[1]!.line?.before, reviewingWithBar);
});

test("a project with no progress record shows no line until a record appears", async t => {
  const project = projectAt("no-record");
  const { views, plugin } = fakeViews();
  const cleanup = plugin.setup({ location: { directory: project.folder }, renderer: terminal(120), theme: openCode2Theme, keymap: { layer() {} }, ui: { slot: () => () => {} } } as never);
  t.after(cleanup);
  await eventually(() => views.every(view => view.shown.length > 0), { signal: t.signal });
  assert.deepEqual(views.map(view => view.shown), [[undefined], [undefined]]);
  project.record("plan.review");
  await eventually(() => views[1]!.line, { signal: t.signal });
  assert.equal(views[1]!.line?.before, reviewingWithBar);
});
