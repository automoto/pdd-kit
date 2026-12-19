import { setVariables, temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { setImmediate as settle } from "node:timers/promises";

import { registry } from "../src/backends/registry.ts";
import { resolveProgram, spawnProgramSync } from "../src/program-launch.ts";
import { writeTrustGate } from "../src/backends/trust-kit/file.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { columnsOf, fitColumns } from "../src/progress/columns.ts";
import { fileSpans, previewOf, previewSpans, selectedFileLine } from "../src/progress/chat-preview.ts";
import { readProgress } from "../src/progress/progress-record.ts";
import { progressChecklistRows } from "../src/progress/render.ts";
import { cut, fileViewLines, headingAnchors, readFileView, vsCodeOpener } from "../src/progress/file-view.ts";
import { besideKind, codePermalinks, namedFor, provesCode, sourceLinks, stepFiles, type StepFiles } from "../src/progress/step-files.ts";
import { fileRows, panelCues, previewRows, progressPanel, type PanelKey } from "../src/progress/view.ts";
import { eventually } from "./support/eventually.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

const native = { skip: needsNativeAddon };
const noAgents = Object.fromEntries(["ATOMIC_SESSION_ID", "PI_SESSION_ID", "CLAUDE_CODE_SESSION_ID", "COPILOT_AGENT_SESSION_ID", "CODEX_THREAD_ID", "CODEX_SESSION_ID", "FACTORY_SESSION_ID", "KIRO_SESSION_ID", "GEMINI_CLI", "AMP_THREAD_ID", "OPENCODE_SESSION_ID"].map(name => [name, undefined]));

async function project(t: TestContext, files: Record<string, string>): Promise<string> {
  const root = temporary("pdd-kit-step-files-");
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5 }));
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  return root;
}

async function record(root: string, ...args: string[]): Promise<void> {
  const err: string[] = [];
  const code = await runTool("progress", "record", [...args, "--project", root], { out: () => undefined, err: text => void err.push(text) }, new AbortController().signal, registry);
  assert.equal(code, 0, err.join(""));
}

async function openStep(root: string, label: string) {
  const record = await readProgress(root);
  const target = progressChecklistRows(record, {}, { decisions: [] }).flatMap(row => row.open === undefined ? [] : [row.open]).find(open => open.kind === "step" && open.label === label);
  assert.ok(target, `no recorded step "${label}"`);
  return { target, files: await stepFiles(root, target) };
}

const draftPlan = `Status: draft

# \`refundAmount\` Specification

# Summary

- **What it does:** Refunds at most what was paid.

[Module](__plan__.md) · [Research](../../research/refunds/refund_amount.md) · [Source](../../src/refunds.ts)

## Decisions

- **What does a request above the payment refund?** **Answer:** The payment.

# Entrypoints

Not written yet
`;

test("headingAnchors names each heading as GitHub links it, outside code fences", () => {
  const anchors = headingAnchors("# Summary\n## Decisions\n```md\n## Not a heading\n```\n### Formal Spec\n## Proof strategy");
  assert.deepEqual([...anchors], ["summary", "decisions", "formal-spec", "proof-strategy"]);
});

test("sourceLinks keeps a plan's relative links to the project's own files, not to plans, research or the web", () => {
  assert.deepEqual(sourceLinks(draftPlan, "plans/refunds"), ["src/refunds.ts"]);
  assert.deepEqual(sourceLinks("[a](https://example.com/a.ts) [b](../../../outside.ts) [c](../x.md)", "plans/refunds"), []);
  assert.deepEqual(sourceLinks("[Report](../../reports/100%.pdf) [Source](../../src/refunds.ts)", "plans/refunds"), ["src/refunds.ts"], "a link that can't be decoded drops only itself");
  assert.deepEqual(codePermalinks([
    "[a](https://github.com/o/r/blob/0123456/src/a.ts#L1-L3)",
    "[b](https://dev.azure.com/o/p/_git/r?path=/lib/b.ts&version=GC0123456)",
    "[issue](https://github.com/o/r/issues/1)",
  ].join(" ")), ["https://github.com/o/r/blob/0123456/src/a.ts", "https://dev.azure.com/o/p/_git/r?path=/lib/b.ts&version=GC0123456"]);
});

test("files beside a source are the ones named for it, and only a non-test proof proves the code", () => {
  assert.ok(namedFor("src/refunds.ts", "refunds.test.ts"));
  assert.ok(namedFor("src/refunds.ts", "refunds.def.lean"));
  assert.ok(!namedFor("src/refunds.ts", "refunds.ts"));
  assert.ok(!namedFor("src/refunds.ts", "refundsx.ts"));
  assert.ok(provesCode("src/refunds.proof.lean"));
  assert.ok(!provesCode("src/refunds.test.proof.lean"));
  assert.equal(besideKind("src/refunds.test.ts").label, "SPOTs: exact answers the contracts must imply");
  assert.equal(besideKind("src/refunds.types.lean").label, "Generated from the source, never edited");
});

test("a step's files say in words whether each is there, so the mark never stands alone", () => {
  const lines = fileSpans({ files: [{ path: "plans/a.md", anchor: "decisions", label: "Decisions", exists: true }, { path: "research/a.md", label: "Evidence", exists: false }], evidence: { holds: false, text: "No run of the proof is recorded" } }, 60, { ascii: true })
    .map(spans => spans.map(span => span.text).join(""));
  assert.deepEqual(lines, ["Files", "  [x] plans/a.md#decisions", "    Decisions", "  [ ] research/a.md", "    Not written yet: Evidence", "", "Evidence now", "  [!] No run of the proof is recorded"]);
});

test("the contracts step lists the source and its SPOTs as soon as they are written, before the plan quotes them", native, async t => {
  setVariables(t, noAgents);
  const root = await project(t, {
    "plans/refunds/refund_amount.md": draftPlan,
    "src/refunds.ts": "//@ ensures \\result <= paid\nexport function refundAmount(paid: number, requested: number): number { return Math.min(paid, requested); }\n",
    "src/refunds.test.ts": "// pdd_spot: a partial refund\n",
    "src/refunds.proof.lean": "-- proof\n",
    "src/other.ts": "export const other = 1;\n",
  });
  await record(root, "refunds/refund_amount", "plan.intent");
  await record(root, "refunds/refund_amount", "plan.spec");
  const { target, files } = await openStep(root, "Contracts written and checked");
  assert.deepEqual(files?.files.map(file => [file.path, file.label]), [
    ["src/refunds.ts", "Source with its contracts"],
    ["src/refunds.test.ts", "SPOTs: exact answers the contracts must imply"],
  ]);
  const shown = previewSpans(previewOf(target, files), 70).map(spans => spans.map(span => span.text).join(""));
  assert.ok(shown.indexOf("Files") < shown.indexOf("Recorded"), shown.join("\n"));
});

test("the intent step points into the plan's decisions, and no step lists research pages or folder indexes", native, async t => {
  setVariables(t, noAgents);
  const root = await project(t, {
    "plans/refunds/refund_amount.md": draftPlan,
    "plans/refunds/__plan__.md": "# refunds\n",
    "research/refunds/refund_amount.md": "# `refundAmount`: evidence\n\n## Proof strategy\n",
    "research/refunds/__research__.md": "# refunds\n",
  });
  await record(root, "refunds/refund_amount", "plan.intent");
  const { files } = await openStep(root, "What it should do, and how to check it");
  assert.deepEqual(files?.files.map(file => [file.path, file.anchor, file.exists]), [["plans/refunds/refund_amount.md", "decisions", true]]);
  for (const step of ["plan.backend", "plan.spec", "plan.check", "plan.review", "plan.write"]) await record(root, "refunds/refund_amount", step, ...step === "plan.backend" ? ["--backend", "lemmascript"] : step === "plan.review" ? ["--try", "1"] : []);
  for (const label of ["Reviewers agree with the contracts", "Plan written for you to read"]) {
    const paths = (await openStep(root, label)).files?.files.map(file => file.path) ?? [];
    assert.ok(paths.every(path => !path.startsWith("research/") && !/__\w+__\.md$/.test(path)), `${label}: ${paths.join(", ")}`);
  }
});

test("the proof step says when no proof run backs it", native, async t => {
  setVariables(t, noAgents);
  const root = await project(t, { "plans/refunds/refund_amount.md": draftPlan, "src/refunds.ts": "export const x = 1;\n", "src/refunds.proof.lean": "-- proof\n" });
  for (const step of ["plan.intent", "plan.backend", "plan.spec"]) await record(root, "refunds/refund_amount", step, ...step === "plan.backend" ? ["--backend", "lemmascript"] : []);
  const plan = (await readProgress(root)).plans[0]!;
  plan.step = "prove.implement";
  plan.history.push({ step: "prove.implement", at: "2026-12-18T00:00:00.000Z" });
  await writeFile(join(root, ".pdd-kit", "state", "progress.json"), JSON.stringify({ version: 1, setup: [], plans: [plan], active: { kind: "plan", slug: plan.slug } }));
  const { files } = await openStep(root, "Code and its proof");
  assert.deepEqual(files?.files.map(file => file.path), ["src/refunds.ts", "src/refunds.proof.lean"]);
  assert.equal(files?.evidence?.holds, false);
});

test("a file view starts at its anchor's heading and numbers the lines of a file it doesn't render", async t => {
  const root = await project(t, { "plans/a.md": "# Title\n\n## Decisions\n\n- one\n", "src/a.ts": "const a = 1;\n\tconst b = 2;\n" });
  const plan = await readFileView(root, { path: "plans/a.md", anchor: "decisions", label: "Decisions", exists: true });
  assert.deepEqual(plan && { text: plan.text, firstLine: plan.firstLine }, { text: "## Decisions\n\n- one\n", firstLine: 3 });
  assert.deepEqual(fileViewLines(plan!, 40), ["3  ## Decisions", "4  ", "5  - one"]);
  assert.deepEqual(fileViewLines(plan!, 40, { renderMarkdown: text => [`rendered ${text.length}`] }), ["rendered 19"]);
  const source = await readFileView(root, { path: "src/a.ts", label: "Source", exists: true });
  assert.deepEqual(fileViewLines(source!, 40), ["1  const a = 1;", "2    const b = 2;"]);
  assert.equal(await readFileView(root, { path: "src/gone.ts", label: "Source", exists: false }), undefined);
});

test("in a step's preview the arrows choose a file, Enter opens it inside the panel, o opens it in the editor, and Esc goes back", native, async t => {
  setVariables(t, noAgents);
  const root = await project(t, {
    "plans/refunds/refund_amount.md": draftPlan,
    "src/refunds.ts": "export const refund = 1;\n",
    "src/refunds.test.ts": "// pdd_spot: one\nexport const spot = 1;\n",
  });
  await record(root, "refunds/refund_amount", "plan.intent");
  await record(root, "refunds/refund_amount", "plan.spec");
  const opened: [string, number][] = [];
  let wake = () => {};
  const rendered = () => new Promise<void>(done => void (wake = done));
  let next = rendered();
  const panel = progressPanel(root, {
    measure: text => [...text].length, fit: (text, width) => [...text].slice(0, width).join(""),
    requestRender: () => wake(), close: () => {}, isClose: data => data === "\x1b",
    keyOf: data => ({ "\r": "open", "\x1b[A": "up", "\x1b[B": "down", "\x1b[6~": "page-down" } as Record<string, PanelKey>)[data],
    rows: () => 30, ascii: false, openInEditor: (path, line) => void opened.push([path, line]),
  });
  t.after(() => panel.dispose());
  await next;
  next = rendered();
  panel.handleInput("\r");
  await next;
  const preview = await eventually(() => {
    const lines = panel.render(90);
    return lines.some(line => line.includes("2. src/refunds.test.ts")) ? lines : undefined;
  }, { signal: t.signal });
  assert.ok(preview.some(line => line.includes("▸ ✓ 1. src/refunds.ts")), preview.join("\n"));
  assert.ok(preview.at(-1)!.includes("↑↓ choose file · Enter open"), preview.at(-1));
  assert.equal(panel.handleInput("\x1b[B"), true);
  assert.ok(panel.render(90).some(line => line.includes("▸ ✓ 2. src/refunds.test.ts")), "Down moves the pointer to the next file");
  assert.equal(panel.handleInput("\x1b[B"), true);
  assert.ok(panel.render(90).some(line => line.includes("▸ ✓ 2. src/refunds.test.ts")), "the pointer stops at the last file");
  next = rendered();
  assert.equal(panel.handleInput("\r"), true);
  await next;
  const file = panel.render(90);
  assert.ok(file[0]!.includes("src/refunds.test.ts"), file[0]);
  assert.ok(file.some(line => line.includes("2  export const spot = 1;")), file.join("\n"));
  assert.ok(file.at(-1)!.includes(panelCues.file.join(" · ")), file.at(-1));
  assert.equal(panel.handleInput("o"), true);
  await eventually(() => opened.length > 0 || undefined, { signal: t.signal });
  assert.deepEqual(opened, [[join(root, "src/refunds.test.ts"), 1]]);
  assert.equal(panel.handleInput("\x1b"), true);
  assert.ok(panel.render(90).some(line => line.includes("▸ ✓ 2. src/refunds.test.ts")), "Esc goes back to the preview, the pointer where it was");
  next = rendered();
  assert.equal(panel.handleInput("1"), true, "a number opens its file directly");
  await next;
  assert.ok(panel.render(90).some(line => line.includes("▸ ✓ 1. src/refunds.ts")), "the pointer moves before the read finishes");
  await rendered();
  assert.ok(panel.render(90)[0]!.includes("src/refunds.ts"));
});

test("a number redraws the pointer even when its file has been deleted", native, async t => {
  setVariables(t, noAgents);
  const root = await project(t, { "plans/refunds/refund_amount.md": draftPlan, "src/refunds.ts": "", "src/refunds.test.ts": "" });
  await record(root, "refunds/refund_amount", "plan.spec");
  let frame: string[] = [];
  const panel = progressPanel(root, {
    measure: columnsOf, fit: fitColumns, rows: () => 3, ascii: false,
    requestRender() { frame = panel.render(90); }, close() {}, isClose: () => false, keyOf: key => key === "\r" ? "open" : undefined,
  });
  t.after(() => panel.dispose());
  await eventually(() => frame.length || undefined, t);
  panel.handleInput("\r");
  await eventually(() => frame[1]?.includes("▸ ✓ 1. src/refunds.ts") || undefined, t);
  panel.handleInput("j");
  assert.match(frame[1]!, /▸ ✓ 2\. src\/refunds\.test\.ts/);
  panel.handleInput("k");
  assert.match(frame[1]!, /▸ ✓ 1\. src\/refunds\.ts/);
  await rm(join(root, "src/refunds.test.ts"));
  assert.equal(panel.handleInput("2"), true);
  assert.match(frame[1]!, /▸ ✓ 2\. src\/refunds\.test\.ts/);
});

test("in a one-row viewport either arrow keeps the chosen file visible", native, async t => {
  setVariables(t, noAgents);
  const root = await project(t, { "plans/refunds/refund_amount.md": draftPlan, "src/refunds.ts": "", "src/refunds.test.ts": "" });
  await record(root, "refunds/refund_amount", "plan.spec");
  const ready = Promise.withResolvers<void>();
  const panel = progressPanel(root, {
    measure: columnsOf, fit: fitColumns, rows: () => 3, ascii: false,
    requestRender: ready.resolve, close() {}, isClose: () => false, keyOf: key => key === "\r" ? "open" : undefined,
  });
  t.after(() => panel.dispose());
  await ready.promise;
  panel.render(28);
  panel.handleInput("\r");
  await eventually(() => panel.render(28).some(line => line.includes("▸ ✓ 1.")) || undefined, t);
  panel.handleInput("j");
  assert.match(panel.render(28)[1]!, /▸ ✓ 2\./);
  panel.handleInput("k");
  assert.match(panel.render(28)[1]!, /▸ ✓ 1\./);
});

for (const [dimension, width, height] of [["width", 90, 3], ["height", 28, 24]] as const) {
  test(`changing only the panel's ${dimension} keeps the selected file visible without undoing page scroll`, native, async t => {
    setVariables(t, noAgents);
    const root = await project(t, { "plans/refunds/refund_amount.md": draftPlan, "src/refunds.ts": "" });
    await record(root, "refunds/refund_amount", "plan.spec");
    let rows: number = height;
    const ready = Promise.withResolvers<void>();
    const panel = progressPanel(root, {
      measure: columnsOf, fit: fitColumns, rows: () => rows, ascii: false,
      requestRender: ready.resolve, close() {}, isClose: () => false,
      keyOf: key => key === "\r" ? "open" : key === "\x1b[6~" ? "page-down" : undefined,
    });
    t.after(() => panel.dispose());
    await ready.promise;
    panel.render(width);
    panel.handleInput("\r");
    await eventually(() => panel.render(width).some(line => line.includes("▸ ✓ 1.")) || undefined, t);
    rows = 3;
    assert.match(panel.render(28)[1]!, /▸ ✓ 1\./);
    assert.equal(panel.handleInput("\x1b[6~"), true);
    assert.match(panel.render(28)[1]!, /Source with/);
    assert.match(panel.render(29)[1]!, /Source with/);
  });
}

test("moving the pointer down a long list of files scrolls the preview to keep it in view", () => {
  const files = Array.from({ length: 12 }, (_, index) => ({ path: `src/f${index}.ts`, label: "Source", exists: true }));
  const preview = { title: "t", files: { files }, card: [], chat: { state: "none" as const } };
  const host = { measure: (text: string) => [...text].length, fit: (text: string, width: number) => [...text].slice(0, width).join("") };
  const shown = previewRows(preview, 60, 10, 0, host, 11);
  assert.ok(!shown.some(line => line.includes("f11.ts")), "a fixed scroll leaves the last file below the box");
  const line = selectedFileLine(preview, 56, 11)!;
  assert.ok(previewRows(preview, 60, 10, line - 1, host, 11).some(line => line.includes("▸ ✓ src/f11.ts")), "scrolled to it, the pointer shows, unnumbered past nine");
});

test("a file view and a file's label show a project's control characters as text, Markdown included", () => {
  const view = { path: "plans/a.md", text: "# Title\x1b]0;pwned\x07\nnext\n", firstLine: 1 };
  const rendered: string[] = [];
  fileViewLines(view, 40, { renderMarkdown: text => (rendered.push(text), []) });
  assert.equal(rendered[0], "# Title\\u{1b}]0;pwned\\u{7}\nnext");
  const lines = fileSpans({ files: [{ path: "plans/a.md", label: "The plan, \x1b[2Jready", exists: true }] }, 60).map(spans => spans.map(span => span.text).join(""));
  assert.ok(lines.includes("    The plan, \\u{1b}[2Jready"), lines.join("\n"));
});

test("a file view cuts lines to the columns the host counts, so wide characters stay inside the box", () => {
  const wide = (text: string) => [...text].reduce((columns, character) => columns + (/\p{Script=Han}/u.test(character) ? 2 : 1), 0);
  assert.deepEqual(cut("界界界ab", 4, wide), ["界界", "界ab"]);
  assert.deepEqual(cut("界界界abc", 4, wide), ["界界", "界ab", "c"]);
  const lines = fileViewLines({ path: "src/a.ts", text: "界".repeat(37), firstLine: 1 }, 40, { measure: wide });
  assert.ok(lines.every(line => wide(line) <= 40), lines.join("\n"));
  assert.deepEqual(cut("  x", 8, text => [...text].length), ["  x"]);
  assert.deepEqual(fileViewLines({ path: "a.ts", firstLine: 1, text: "abcdefgh" }, 10), ["1  abcdefg", "   h"]);
  assert.deepEqual(cut("abcde\u0301f", 5, wide), ["abcd", "e\u0301f"]);
});

test("on Windows VS Code opens through the code.cmd launcher in PATH's absolute folders", () => {
  const launcher = "C:\\Tools\\VS Code\\bin\\code.cmd";
  const exists = (path: string) => path === launcher;
  assert.equal(typeof vsCodeOpener({ Path: "C:\\nowhere;C:\\Tools\\VS Code\\bin" }, "win32", exists), "function");
  assert.equal(vsCodeOpener({ Path: "Tools\\VS Code\\bin" }, "win32", exists), undefined, "a relative folder is never searched");
});

test("in a long file, Up moves the view right after paging past its end", native, async t => {
  setVariables(t, noAgents);
  const root = await project(t, { "plans/refunds/refund_amount.md": draftPlan, "src/refunds.ts": Array.from({ length: 60 }, (_, index) => `const line${index + 1} = ${index + 1};`).join("\n") });
  await record(root, "refunds/refund_amount", "plan.intent");
  await record(root, "refunds/refund_amount", "plan.spec");
  let wake = () => {};
  const rendered = () => new Promise<void>(done => void (wake = done));
  let next = rendered();
  const panel = progressPanel(root, {
    measure: text => [...text].length, fit: (text, width) => [...text].slice(0, width).join(""),
    requestRender: () => wake(), close: () => {}, isClose: data => data === "\x1b",
    keyOf: data => ({ "\r": "open", "\x1b[A": "up", "\x1b[6~": "page-down" } as Record<string, PanelKey>)[data], rows: () => 12, ascii: false, openInEditor: () => {},
  });
  t.after(() => panel.dispose());
  await next;
  panel.handleInput("\r");
  await eventually(() => panel.render(90).some(line => line.includes("1. src/refunds.ts")) || undefined, { signal: t.signal });
  next = rendered();
  panel.handleInput("\r");
  await next;
  for (let page = 0; page < 20; page++) panel.handleInput("\x1b[6~");
  const bottom = panel.render(90);
  assert.ok(bottom.some(line => line.includes("const line60")), bottom.join("\n"));
  panel.handleInput("\x1b[A");
  assert.notDeepEqual(panel.render(90), bottom, "one Up moves the view");
});

test("in a narrow panel, a file view wraps its lines to the box, so every character of the file is on screen", native, async t => {
  setVariables(t, noAgents);
  const root = await project(t, { "plans/refunds/refund_amount.md": draftPlan, "src/refunds.ts": "abcdefghij\n" });
  await record(root, "refunds/refund_amount", "plan.intent");
  await record(root, "refunds/refund_amount", "plan.spec");
  let wake = () => {};
  const rendered = () => new Promise<void>(done => void (wake = done));
  let next = rendered();
  const panel = progressPanel(root, {
    measure: text => [...text].length, fit: (text, width) => [...text].slice(0, width).join(""),
    requestRender: () => wake(), close: () => {}, isClose: data => data === "\x1b",
    keyOf: data => data === "\r" ? "open" : undefined, rows: () => 30, ascii: false, openInEditor: () => {},
  });
  t.after(() => panel.dispose());
  await next;
  panel.handleInput("\r");
  await eventually(() => panel.render(90).some(line => line.includes("1. src/refunds.ts")) || undefined, { signal: t.signal });
  next = rendered();
  panel.handleInput("\r");
  await next;
  for (let width = 5; width <= 14; width++) {
    const box = panel.render(width);
    const inside = box.slice(1, -1).map(line => line.slice(2, -2));
    assert.equal(inside.join("").replace(/[\d ]/g, ""), "abcdefghij", `at ${width} columns:\n${box.join("\n")}`);
  }
});

test("the CI step lists the trust gate and the workflow, and its evidence holds once the gate is the one pdd-kit writes", native, async t => {
  setVariables(t, noAgents);
  const root = await project(t, {
    "plans/refunds/refund_amount.md": draftPlan,
    ".github/workflows/verify.yml": "jobs:\n  proof:\n    steps:\n      - run: node .github/pdd-kit/trust-gate.mjs lemmascript src/refunds.ts\n",
    ".github/workflows/lint.yml": "jobs:\n  lint:\n    steps:\n      - run: npm run lint\n",
  });
  await record(root, "refunds/refund_amount", "plan.intent");
  const plan = (await readProgress(root)).plans[0]!;
  plan.step = "ship.ci";
  plan.backends = ["lemmascript"];
  plan.history.push({ step: "ship.ci", at: "2026-12-18T00:00:00.000Z" });
  await writeFile(join(root, ".pdd-kit", "state", "progress.json"), JSON.stringify({ version: 1, setup: [], plans: [plan], active: { kind: "plan", slug: plan.slug } }));
  const before = await openStep(root, "Build and CI check the proof");
  assert.deepEqual(before.files?.files.map(file => file.path), [".github/workflows/verify.yml"]);
  assert.equal(before.files?.evidence?.holds, false, "no gate yet");
  await writeTrustGate(join(root, ".github", "pdd-kit"), "lemmascript");
  const after = await openStep(root, "Build and CI check the proof");
  assert.ok(after.files?.files.some(file => file.path === ".github/pdd-kit/trust-gate.mjs"), after.files?.files.map(file => file.path).join(", "));
  assert.deepEqual(after.files?.evidence, { holds: true, text: "CI's trust gate is current" });
});

test("narrow previews keep the pointer on the chosen file and every row inside the frame", () => {
  const files = [
    { path: "src/old.ts", label: "Not present", exists: false },
    { path: "src/退款.ts", label: "Source", exists: true },
    { path: "src/👩‍💻.ts", label: "SPOTs", exists: true },
  ];
  for (const ascii of [false, true]) {
    const host = { ascii, measure: columnsOf, fit: fitColumns };
    const pointer = ascii ? ">" : "▸";
    const preview = { title: `${pointer} `, card: ["Recorded"], files: { files, evidence: { holds: false, text: "Check again" } }, chat: { state: "loading" as const } };
    for (let width = 1; width <= 40; width++) {
      const lines = previewSpans(preview, width, host, { numberFiles: true, selectedFile: 1 }).map(row => row.map(span => span.text).join(""));
      assert.ok(lines.every(line => columnsOf(line) <= width), `${width}: ${lines.join("\n")}`);
      const selected = selectedFileLine(preview, width, 1, host, columnsOf);
      assert.ok(selected !== undefined && selected > 0 && lines[selected]!.startsWith(pointer));
      const panel = previewRows(preview, width + 4, 12, selected, host, 1);
      assert.ok(panel.every(row => columnsOf(row) <= width + 4), panel.join("\n"));
      assert.ok(panel.some(row => row.includes(pointer)));
    }
  }
});

test("one cell of file content is enough for the frame even when a glyph or a Markdown row is wider", () => {
  const host = { measure: columnsOf, fit: fitColumns };
  const view = { path: "plans/check.md", text: "界", firstLine: 1 };
  for (const width of [1, 2, 5, 9, 10]) {
    const lines = fileViewLines(view, width, { renderMarkdown: () => ["界", "a very long preformatted row"] });
    const rows = fileRows(view, lines, width + 4, 5, 0, host);
    assert.ok(rows.every(row => columnsOf(row) <= width + 4), rows.join("\n"));
    if (width >= 2) assert.ok(rows[1]?.includes("界"));
  }
});

test("file rows wrap to the columns the host counts, so a wide path stays inside the box", () => {
  const wide = (text: string) => [...text].reduce((columns, character) => columns + (/\p{Script=Han}/u.test(character) ? 2 : 1), 0);
  const lines = fileSpans({ files: [{ path: `src/${"界".repeat(37)}.ts`, label: "Source", exists: true }] }, 40, {}, true, 0, wide).map(spans => spans.map(span => span.text).join(""));
  assert.ok(lines.every(line => wide(line) <= 40), lines.join("\n"));
  assert.ok(lines.length > 3, "the path wraps onto more lines");
});

test("the contracts step finds the source from an entrypoint's permalink and LemmaScript's Lean files by their lean-module names", native, async t => {
  setVariables(t, noAgents);
  const plan = draftPlan.replace(" · [Source](../../src/refunds.ts)", "").replace("Not written yet", "## 1. [`refundAmount`](https://github.com/o/r/blob/0123456789abcdef0123456789abcdef01234567/src/refunds.ts#L1-L3)\n\nNot written yet");
  const root = await project(t, {
    "plans/refunds/refund_amount.md": plan,
    "src/refunds.ts": "//@ lean-module Refunds\nexport const refund = 1;\n",
    "src/refunds.test.ts": "//@ lean-module RefundSpots\n// pdd_spot: one\n",
    "src/Refunds.def.lean": "", "src/Refunds.proof.lean": "", "src/RefundSpots.def.lean": "", "src/RefundSpots.proof.lean": "",
  });
  const git = resolveProgram("git")!;
  for (const args of [["init", "-q"], ["add", "-A"]]) assert.equal(spawnProgramSync(git, args, { cwd: root }).status, 0);
  await record(root, "refunds/refund_amount", "plan.intent");
  await record(root, "refunds/refund_amount", "plan.spec");
  const { files } = await openStep(root, "Contracts written and checked");
  assert.deepEqual(files?.files.map(file => [file.path, file.label]), [
    ["src/refunds.ts", "Source with its contracts"],
    ["src/refunds.test.ts", "SPOTs: exact answers the contracts must imply"],
    ["src/RefundSpots.proof.lean", "Proofs that the SPOTs follow from the contracts"],
    ["src/RefundSpots.def.lean", "Generated from the source, never edited"],
    ["src/Refunds.def.lean", "Generated from the source, never edited"],
  ]);
  const plan2 = (await readProgress(root)).plans[0]!;
  plan2.step = "prove.implement";
  plan2.history.push({ step: "prove.implement", at: "2026-12-18T00:00:00.000Z" });
  await writeFile(join(root, ".pdd-kit", "state", "progress.json"), JSON.stringify({ version: 1, setup: [], plans: [plan2], active: { kind: "plan", slug: plan2.slug } }));
  const proof = await openStep(root, "Code and its proof");
  assert.deepEqual(proof.files?.files.map(file => file.path), ["src/refunds.ts", "src/Refunds.proof.lean"]);
});

test("a preview lists the repository once and keeps valid links alongside missing files", native, async t => {
  setVariables(t, noAgents);
  const commit = "https://github.com/o/r/blob/0123456789abcdef0123456789abcdef01234567";
  const root = await project(t, {
    "plans/check.md": `[a](${commit}/src/a.ts) [missing](${commit}/src/gone.ts) [b](${commit}/src/b.ts)`,
    "src/a.ts": "export const a = 1;",
    "src/b.ts": "export const b = 2;",
  });
  const git = resolveProgram("git")!;
  assert.equal(spawnProgramSync(git, ["init", "-q"], { cwd: root }).status, 0);
  await record(root, "check", "plan.spec");
  let starts = 0;
  const count = () => { starts++; };
  subscribe("child_process", count);
  try {
    const { files } = await openStep(root, "Contracts written and checked");
    assert.deepEqual(files?.files.map(file => file.path), ["src/a.ts", "src/b.ts"]);
    assert.equal(starts, 1);
  } finally {
    unsubscribe("child_process", count);
  }
});

test("reopening a step discards the first preview's late file list and evidence", native, async t => {
  setVariables(t, noAgents);
  const root = await project(t, {});
  await record(root, "refunds", "plan.intent");
  const view = new URL("../src/progress/view.ts?delayed", import.meta.url).href;
  const url = `data:text/javascript,${encodeURIComponent(`
    export const requests = [];
    export function stepFiles() {
      const request = Promise.withResolvers();
      requests.push(request);
      return request.promise;
    }
  `)}`;
  const hooks = registerHooks({
    resolve(name, context, next) {
      return context.parentURL === view && name === "./step-files.ts" ? { shortCircuit: true, url } : next(name, context);
    },
  });
  t.after(() => hooks.deregister());
  const { requests }: { requests: PromiseWithResolvers<StepFiles>[] } = await import(url);
  const { progressPanel: create } = await import(view) as typeof import("../src/progress/view.ts");
  const ready = Promise.withResolvers<void>();
  const panel = create(root, {
    measure: text => [...text].length, fit: (text, width) => [...text].slice(0, width).join(""),
    requestRender: ready.resolve, close: () => {}, isClose: data => data === "q",
    keyOf: data => data === "\r" ? "open" : undefined, ascii: false, openInEditor() {},
  });
  t.after(() => panel.dispose());
  await ready.promise;
  assert.equal(panel.handleInput("\r"), true);
  await eventually(() => requests[0], t);
  panel.handleInput("q");
  panel.handleInput("\r");
  const second = await eventually(() => requests[1], t);
  second.resolve({ files: [{ path: "new.ts", label: "Source", exists: true }], evidence: { holds: false, text: "Files changed" } });
  await settle();
  requests[0]!.resolve({ files: [], evidence: { holds: true, text: "Old proof" } });
  await settle();
  const preview = panel.render(90).join("\n");
  assert.match(preview, /1\. new\.ts/);
  assert.match(preview, /Files changed/);
  assert.doesNotMatch(preview, /Old proof/);
});

test("a TLA-only plan lists CI workflows without claiming a trust gate is current", native, async t => {
  const plan = { slug: "refunds", step: "ship.done", tries: { review: 0, attack: 0 }, backends: ["tla"], history: [{ step: "ship.done", at: "2026-12-18T00:00:00.000Z" }] };
  const root = await project(t, {
    ".github/workflows/check.yml": "run: pdd-kit tool tla tlc Example.tla",
    ".pdd-kit/state/progress.json": JSON.stringify({ version: 1, setup: [], plans: [plan], active: { kind: "plan", slug: plan.slug } }),
  });
  const { files } = await openStep(root, "Build and CI check the proof");
  assert.deepEqual(files?.files.map(file => file.path), [".github/workflows/check.yml"]);
  assert.equal(files?.evidence, undefined);
});

test("the open preview's files follow the record, o opens the file it was pressed on, and an editor that throws leaves the panel working", native, async t => {
  setVariables(t, noAgents);
  const root = await project(t, { "plans/refunds/refund_amount.md": draftPlan, "src/refunds.ts": "export const refund = 1;\n" });
  await record(root, "refunds/refund_amount", "plan.intent");
  await record(root, "refunds/refund_amount", "plan.spec");
  const rejected: unknown[] = [];
  const onRejection = (reason: unknown) => void rejected.push(reason);
  process.on("unhandledRejection", onRejection);
  t.after(() => void process.off("unhandledRejection", onRejection));
  const opened: string[] = [];
  const panel = progressPanel(root, {
    measure: text => [...text].length, fit: (text, width) => [...text].slice(0, width).join(""),
    requestRender: () => {}, close: () => {}, isClose: data => data === "\x1b", keyOf: data => ({ "\r": "open" } as Record<string, PanelKey>)[data],
    rows: () => 30, ascii: false,
    openInEditor: path => {
      opened.push(path);
      throw new Error("the editor refused the path");
    },
  });
  t.after(() => panel.dispose());
  await eventually(() => panel.render(90).some(line => line.includes("Contracts written and checked")) || undefined, { signal: t.signal });
  panel.handleInput("\r");
  await eventually(() => panel.render(90).some(line => line.includes("1. src/refunds.ts")) || undefined, { signal: t.signal });
  await writeFile(join(root, "src", "refunds.test.ts"), "// pdd_spot: one\n");
  await record(root, "refunds/refund_amount", "plan.check");
  await eventually(() => panel.render(90).some(line => line.includes("2. src/refunds.test.ts")) || undefined, { signal: t.signal });
  panel.handleInput("\r");
  await eventually(() => panel.render(90)[0]!.includes("src/refunds.ts") || undefined, { signal: t.signal });
  panel.handleInput("o");
  panel.handleInput("\x1b");
  await eventually(() => opened.length > 0 || undefined, { signal: t.signal });
  assert.deepEqual(opened, [join(root, "src/refunds.ts")]);
  await new Promise<void>(done => setImmediate(done));
  assert.deepEqual(rejected, []);
  assert.ok(panel.render(90).some(line => line.includes("▸ ✓ 1. src/refunds.ts")), "the panel is back on the preview");
});

test("the contracts step finds the source from an entrypoint's Azure DevOps permalink", native, async t => {
  setVariables(t, noAgents);
  const plan = draftPlan.replace(" · [Source](../../src/refunds.ts)", "").replace("Not written yet", "## 1. [`refundAmount`](https://dev.azure.com/o/p/_git/r?path=/src/refunds.ts&version=GC0123456789abcdef0123456789abcdef01234567)\n\nNot written yet");
  const root = await project(t, { "plans/refunds/refund_amount.md": plan, "src/refunds.ts": "export const refund = 1;\n", "src/refunds.test.ts": "// pdd_spot: one\n" });
  const git = resolveProgram("git")!;
  for (const args of [["init", "-q"], ["add", "-A"]]) assert.equal(spawnProgramSync(git, args, { cwd: root }).status, 0);
  await record(root, "refunds/refund_amount", "plan.intent");
  await record(root, "refunds/refund_amount", "plan.spec");
  const { files } = await openStep(root, "Contracts written and checked");
  assert.deepEqual(files?.files.map(file => file.path), ["src/refunds.ts", "src/refunds.test.ts"]);
});
