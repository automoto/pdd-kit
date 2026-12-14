import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { coreReaders } from "@githubnext/pdd-kit-core";
import { eventually } from "../../../packages/core/test/support/eventually.ts";
import { temporary } from "../../../packages/core/test/support/hermetic.ts";
import { registerStatusDialog } from "../tui-plugin.ts";

/** A project with the plan `refunds` past its contracts, and one answered question in its decisions.md. */
function project(linked = false): string {
  const folder = temporary("pdd-kit-opencode-status-");
  const entry = (step: string, at: string, marker: string) => ({
    step, at, chat: linked ? { marker, at, sessions: [{ agent: "opencode", session: "ses_example" }] } : undefined,
  });
  mkdirSync(join(folder, ".pdd-kit", "state"), { recursive: true });
  mkdirSync(join(folder, ".pdd-kit", "plans", "refunds"), { recursive: true });
  writeFileSync(join(folder, ".pdd-kit", "state", "progress.json"), JSON.stringify({
    version: 1, setup: [], active: { kind: "plan", slug: "refunds" },
    plans: [{ slug: "refunds", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history: [
      entry("plan.intent", "2026-12-11T10:00:00.000Z", "pk11111111"),
      entry("plan.spec", "2026-12-11T10:05:00.000Z", "pk22222222"),
    ] }],
  }));
  writeFileSync(join(folder, ".pdd-kit", "plans", "refunds", "decisions.md"), "Status: draft\n\n- **Rounding.** **Answer:** half up.\n");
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
