import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { coreReaders } from "@githubnext/pdd-kit-core";
import { eventually } from "../../../packages/core/test/support/eventually.ts";
import { temporary } from "../../../packages/core/test/support/hermetic.ts";
import { registerStatusCommand, registerStatusDialog } from "../tui-plugin.ts";

function project(linked = false): string {
  const folder = temporary("pdd-kit-opencode-status-");
  const entry = (step: string, at: string, marker: string) => ({
    step, at, chat: linked ? { marker, at, sessions: [{ agent: "opencode", session: "ses_example" }] } : undefined,
  });
  mkdirSync(join(folder, ".pdd-kit", "state"), { recursive: true });
  mkdirSync(join(folder, "plans"), { recursive: true });
  writeFileSync(join(folder, ".pdd-kit", "state", "progress.json"), JSON.stringify({
    version: 1, setup: [], active: { kind: "plan", slug: "refunds" },
    plans: [{ slug: "refunds", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history: [
      entry("plan.intent", "2026-12-11T10:00:00.000Z", "pk11111111"),
      entry("plan.spec", "2026-12-11T10:05:00.000Z", "pk22222222"),
    ] }],
  }));
  writeFileSync(join(folder, "plans", "refunds.md"), "Status: draft\n\n# Summary\n\n## Decisions\n\n- **Rounding.** **Answer:** half up.\n");
  return folder;
}

/** OpenCode 1's command layer and dialogs as fakes: what is registered, and what each dialog was given. */
function fakeApi(directory: string) {
  const commands: { name: string; slashName: string; run(): void }[] = [];
  const dialogs: { kind: "select" | "alert"; props: Record<string, any> }[] = [];
  let close: (() => void) | undefined;
  const dialog = {
    replace(render: () => unknown, onClose?: () => void) {
      close?.();
      close = onClose;
      render();
    },
    clear() { close?.(); close = undefined; },
  };
  const api = {
    state: { path: { directory } },
    keymap: { registerLayer(layer: { commands: typeof commands }) { commands.push(...layer.commands); return () => void commands.splice(0); } },
    ui: {
      dialog,
      DialogSelect(props: Record<string, any>) { dialogs.push({ kind: "select", props }); return null; },
      DialogAlert(props: Record<string, any>) { dialogs.push({ kind: "alert", props }); return null; },
    },
  };
  const confirm = () => {
    dialogs.at(-1)!.props.onConfirm?.();
    dialog.clear();
  };
  return { api: api as never, commands, dialogs, dialog, confirm };
}

test("OpenCode 1's /pdd-status lists each recorded step under its stage and each answered question, and opens one's card", async t => {
  const { api, commands, dialogs, confirm } = fakeApi(project());
  const unregister = registerStatusDialog(api);
  assert.deepEqual(commands.map(command => [command.name, command.slashName]), [["pdd-kit.status", "pdd-status"]]);
  commands[0]!.run();
  await eventually(() => dialogs.at(-1)?.kind === "select", t);
  const list = dialogs.at(-1)!.props;
  assert.match(list.title, /^PDD Kit · refunds · 19% · Writing and checking the contracts$/);
  assert.deepEqual(list.options.map((option: Record<string, string>) => [option.category, option.title, option.description]), [
    ["Plan", "✓ What it should do, and how to check it", "done"],
    ["Plan", "● Contracts written and checked", "now"],
    ["Decisions", "Rounding", ""],
  ]);
  list.onSelect({ value: list.options[1].value });
  const card = dialogs.at(-1)!;
  assert.equal(card.kind, "alert");
  assert.equal(card.props.title, "Contracts written and checked");
  assert.match(card.props.message, /^Wrote the contracts · 11 Dec 10:05 UTC\n\nThis step was recorded before pdd-kit kept links to the\nchat\.$/);
  confirm();
  await eventually(() => dialogs.filter(dialog => dialog.kind === "select").length === 2, t);
  unregister!();
  assert.equal(commands.length, 0);
});

async function linkedDialog(t: TestContext) {
  type ChatFound = Awaited<ReturnType<typeof coreReaders.opencode.find>>;
  const reads: PromiseWithResolvers<ChatFound>[] = [];
  t.mock.method(coreReaders.opencode, "find", () => {
    const read = Promise.withResolvers<ChatFound>();
    reads.push(read);
    return read.promise;
  });
  const host = fakeApi(project(true));
  const unregister = registerStatusDialog(host.api)!;
  host.commands[0]!.run();
  const select = async (index: number) => {
    await eventually(() => host.dialogs.at(-1)?.kind === "select", t);
    const list = host.dialogs.at(-1)!.props;
    list.onSelect(list.options[index]);
    assert.match(host.dialogs.at(-1)!.props.message, /Reading the chat/);
  };
  await select(1);
  return { ...host, unregister, select, reads };
}

for (const row of [1, 0]) {
  test(`an older read cannot replace the newer preview of ${row === 1 ? "the same step" : "another step"}`, async t => {
    const { dialogs, reads, confirm, select, unregister } = await linkedDialog(t);
    t.after(unregister);
    confirm();
    await select(row);
    assert.equal(dialogs.at(-1)!.props.title, row === 1 ? "Contracts written and checked" : "What it should do, and how to check it");
    reads[1]!.resolve({ excerpt: { agent: "opencode", messages: [{ who: "tool", text: "newer result" }], marked: 0 } });
    await setImmediate();
    assert.match(dialogs.at(-1)!.props.message, /newer result/);
    reads[0]!.resolve({ unreachable: { kind: "marker-not-found", agent: "opencode" } });
    await setImmediate();
    assert.match(dialogs.at(-1)!.props.message, /newer result/);
  });
}

for (const end of ["dismissal", "disposal"]) {
  test(`a chat reply after ${end} does not reopen the dialog`, async t => {
    const { dialog, dialogs, reads, unregister } = await linkedDialog(t);
    const shown = dialogs.length;
    if (end === "dismissal") {
      t.after(unregister);
      dialog.clear();
    } else unregister();
    reads[0]!.resolve({ excerpt: { agent: "opencode", messages: [{ who: "tool", text: "late result" }], marked: 0 } });
    await setImmediate();
    assert.equal(dialogs.length, shown);
  });
}

test("a selection from a dismissed list cannot open a card", async t => {
  const { api, commands, dialogs, dialog } = fakeApi(project());
  t.after(registerStatusDialog(api)!);
  commands[0]!.run();
  await eventually(() => dialogs.at(-1)?.kind === "select", t);
  const list = dialogs.at(-1)!.props;
  dialog.clear();
  list.onSelect(list.options[1]);
  assert.equal(dialogs.length, 1);
});

test("without OpenCode's command layer or dialogs, /pdd-status registers nothing", () => {
  assert.equal(registerStatusDialog({ state: { path: { directory: temporary() } } } as never), undefined);
});

/**
 * OpenCode 2's keymap and dialogs as fakes, as packages/tui/src/plugin/api.tsx and ui/dialog.tsx behave at v2.5.1: each
 * dialog replaces the one shown at the medium size, and its promise settles once, with the choice or, when it closes
 * any other way, undefined.
 */
function fakeContext(directory: string, columns = 200) {
  const commands: Record<string, any>[] = [];
  const layers: Record<string, any>[] = [];
  const dialogs: { kind: "select" | "confirm" | "alert"; options: Record<string, any>; size: string; answer(value?: unknown): void }[] = [];
  let close: (() => void) | undefined;
  const show = <T>(kind: "select" | "confirm" | "alert", options: Record<string, any>) => new Promise<T | undefined>(resolve => {
    close?.();
    let settled = false;
    const answer = (value?: unknown) => {
      if (settled) return;
      settled = true;
      resolve(value as T);
    };
    close = () => answer(undefined);
    dialogs.push({ kind, options, size: "medium", answer });
  });
  const ctx = {
    location: { directory },
    renderer: { width: columns },
    keymap: { layer(factory: () => Record<string, any>) { const layer = factory(); layers.push(layer); commands.push(...layer.commands); } },
    ui: {
      dialog: {
        set({ size }: { size: string }) { dialogs.at(-1)!.size = size; },
        alert: (options: Record<string, any>) => show<void>("alert", options),
        confirm: (options: Record<string, any>) => show<boolean>("confirm", options),
        select: (options: Record<string, any>) => show<unknown>("select", options),
      },
    },
  };
  return { ctx: ctx as never, commands, layers, dialogs, escape: () => close?.() };
}

test("OpenCode 2's /pdd-status, in its slash list and palette, shows the same list in a large dialog, and Back on a card returns to it", async t => {
  const { ctx, commands, layers, dialogs } = fakeContext(project());
  t.after(registerStatusCommand(ctx));
  assert.deepEqual(layers.map(layer => layer.mode), ["global"]);
  assert.deepEqual(commands.map(command => [command.id, command.slash, command.palette]), [["pdd-kit.status", { name: "pdd-status" }, true]]);
  commands[0]!.run();
  await eventually(() => dialogs.at(-1)?.kind === "select", t);
  const list = dialogs.at(-1)!;
  assert.equal(list.size, "large");
  assert.equal(list.options.title, "PDD Kit · refunds · 19% · Writing and checking the contracts");
  assert.deepEqual(list.options.options.map((option: Record<string, string>) => [option.category, option.title, option.footer]), [
    ["Plan", "✓ What it should do, and how to check it", "done"],
    ["Plan", "● Contracts written and checked", "now"],
    ["Decisions", "Rounding", ""],
  ]);
  list.answer(list.options.options[1].value);
  await eventually(() => dialogs.at(-1)?.kind === "confirm", t);
  const card = dialogs.at(-1)!;
  assert.equal(card.size, "large");
  assert.equal(card.options.title, "Contracts written and checked");
  assert.equal(card.options.message, "Wrote the contracts · 11 Dec 10:05 UTC\n\nThis step was recorded before pdd-kit kept links to the chat.", "82 columns, the large dialog's text");
  assert.deepEqual(card.options.label, { confirm: "back", cancel: "close" });
  card.answer(true);
  await eventually(() => dialogs.filter(dialog => dialog.kind === "select").length === 2, t);
});

test("OpenCode 2: a card shows the chat once it is read, and a card closed while it is read stays closed", async t => {
  type ChatFound = Awaited<ReturnType<typeof coreReaders.opencode.find>>;
  const reads: PromiseWithResolvers<ChatFound>[] = [];
  t.mock.method(coreReaders.opencode, "find", () => {
    const read = Promise.withResolvers<ChatFound>();
    reads.push(read);
    return read.promise;
  });
  const { ctx, commands, dialogs, escape } = fakeContext(project(true), 32);
  t.after(registerStatusCommand(ctx));
  const choose = async (row: number) => {
    commands[0]!.run();
    await eventually(() => dialogs.at(-1)?.kind === "select", t);
    const list = dialogs.at(-1)!;
    list.answer(list.options.options[row].value);
    await eventually(() => dialogs.at(-1)?.kind === "confirm" && reads.length > 0, t);
    assert.match(dialogs.at(-1)!.options.message, /Reading the chat/);
  };
  await choose(1);
  const card = dialogs.at(-1)!.options;
  assert.equal(card.title, "Contracts written and checked");
  assert.match(card.message, /^Wrote the contracts /, "the dialog already shows the full title above its 24-column body");
  reads[0]!.resolve({ excerpt: { agent: "opencode", messages: [{ who: "tool", text: "the result" }], marked: 0 } });
  await eventually(() => /the result/.test(dialogs.at(-1)!.options.message), t);
  assert.equal(dialogs.at(-1)!.size, "large");

  escape();
  await choose(0);
  const shown = dialogs.length;
  escape();
  reads[1]!.resolve({ excerpt: { agent: "opencode", messages: [{ who: "tool", text: "late result" }], marked: 0 } });
  await setImmediate();
  assert.equal(dialogs.length, shown);
});

test("OpenCode 2: a project with no progress record says so", async t => {
  const { ctx, commands, dialogs } = fakeContext(temporary("pdd-kit-opencode-empty-"));
  t.after(registerStatusCommand(ctx));
  commands[0]!.run();
  await eventually(() => dialogs.length > 0, t);
  assert.deepEqual(dialogs.map(dialog => [dialog.kind, dialog.options]), [["alert", { title: "PDD Kit", message: "No verification in progress in this project." }]]);
});
