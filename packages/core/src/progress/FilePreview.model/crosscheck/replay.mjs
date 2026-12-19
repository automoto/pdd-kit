import { pinnedTools, temporary } from "../../../../test/support/hermetic.ts";
import "../../../../test/support/setup.ts";
import { eventually } from "../../../../test/support/eventually.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { delimiter, join, relative, sep } from "node:path";
import { setImmediate as turn } from "node:timers/promises";
import { parseTlcOutput } from "../../../backends/tla/output.ts";
import { javaRuntimePin, tlaJar } from "../../../backends/tla/pins.ts";
import { runTlc } from "../../../backends/tla/tlc.ts";
import { closesPanel, panelKeyOf } from "../../watch.ts";

const view = new URL("../../view.ts?file-preview", import.meta.url).href;
function delayed(module, name) {
  const real = JSON.stringify(new URL(module, view).href);
  return `data:text/javascript,${encodeURIComponent(`
    export * from ${real};
    import { ${name} as read } from ${real};
    export const calls = [];
    export function ${name}(...args) {
      const gate = Promise.withResolvers();
      const result = read(...args);
      calls.push({ result, release: gate.resolve });
      return gate.promise.then(() => result);
    }
  `)}`;
}
const lists = delayed("./step-files.ts", "stepFiles");
const reads = delayed("./file-view.ts", "readFileView");
const hooks = registerHooks({
  resolve(name, context, next) {
    if (context.parentURL === view && name === "./step-files.ts") return { shortCircuit: true, url: lists };
    if (context.parentURL === view && name === "./file-view.ts") return { shortCircuit: true, url: reads };
    return next(name, context);
  },
});
const { progressPanel } = await import(view);
const calls = { list: (await import(lists)).calls, read: (await import(reads)).calls };
const keys = { open: "\r", down: "\x1b[B", up: "\x1b[A", esc: "q" };
const paths = { a: "plans/a.md#decisions", c: "src/a.ts", d: "src/a.test.ts" };
function symbol(path) {
  const id = Object.keys(paths).find(key => paths[key] === path);
  assert.ok(id, `Unexpected path: ${path}`);
  return id;
}
const file = f => symbol(f.anchor ? `${f.path}#${f.anchor}` : f.path);
const history = ["plan.intent", "plan.spec"].map(step => ({ step, at: "2026-12-12T09:00:00.000Z" }));
const plan = { slug: "a", backends: [], tries: { review: 0, attack: 0 }, step: "plan.spec", history };
const record = { version: 1, setup: [], active: { kind: "plan", slug: "a" }, plans: [plan] };

async function trace(initial, script) {
  const project = temporary("file-preview-");
  const state = join(project, ".pdd-kit/state");
  const add = key => writeFile(join(project, paths[key]), `export const ${key} = 1;\n`);
  for (const dir of [state, join(project, "plans"), join(project, "src")]) await mkdir(dir, { recursive: true });
  await writeFile(join(state, "progress.json"), JSON.stringify(record));
  await writeFile(join(project, "plans/a.md"), "Status: draft\n\n[Source](../src/a.ts) [Tests](../src/a.test.ts)\n\n## Decisions\n");
  for (const key of initial) await add(key);
  calls.list.length = calls.read.length = 0;
  const sent = [], log = [];
  const start = Promise.withResolvers();
  const panel = progressPanel(project, {
    requestRender: start.resolve, close() {}, isClose: closesPanel, keyOf: panelKeyOf,
    ascii: false, measure: text => [...text].length, fit: (text, width) => [...text].slice(0, width).join(""), rows: () => 30,
    openInEditor(path, line) {
      const name = relative(project, path).split(sep).join("/");
      sent.push([name, line]);
    },
  });
  function observe(...event) {
    const rows = panel.render(90);
    const title = /PDD Kit · (\S+) /.exec(rows[0])?.[1];
    const mode = rows.at(-1).includes("Esc close") ? "list" : title ? "file" : "preview";
    const entries = rows.map(line => /(▸ )?✓ \d\. (\S+)/.exec(line)).filter(Boolean);
    const pointer = entries.find(entry => entry[1]);
    const editor = sent.map(([name, line]) => {
      assert.equal(line, name === "plans/a.md" ? 5 : 1);
      return symbol(name === "plans/a.md" ? `${name}#decisions` : name);
    });
    log.push([event, [mode, mode === "file" ? symbol(title) : "", entries.map(entry => symbol(entry[2])), pointer ? symbol(pointer[2]) : "", editor]]);
  }
  const timeout = setTimeout(() => {
    console.error(`Timed out: ${script}`);
    process.exit(125);
  }, 15000);
  const issued = { list: 0, read: 0 };
  async function started(kind) {
    const index = issued[kind]++;
    const job = await eventually(() => calls[kind][index], { signal: AbortSignal.timeout(10000) });
    await job.result;
  }
  try {
    await start.promise;
    observe("init");
    for (const action of script) {
      const reply = /^(list|read)(\d)$/.exec(action);
      if (reply) {
        const [, kind, id] = reply;
        const job = calls[kind][Number(id) - 1];
        const result = await job.result;
        job.release();
        await turn();
        if (kind === "read") observe(kind, Number(id), result ? file(result) : "");
        else if (result === undefined) observe("unavailable", Number(id));
        else observe(kind, Number(id), result.files.filter(f => f.exists).map(file));
      } else if (action === "refresh" || action === "unreadable") {
        await writeFile(join(state, "next"), action === "refresh" ? JSON.stringify(record, null, 2) : "{");
        await rename(join(state, "next"), join(state, "progress.json"));
        await started("list");
        observe("refresh");
      } else if (action.startsWith("+")) await add(action[1]);
      else if (action.startsWith("-")) await rm(join(project, paths[action[1]]));
      else if (action === "dispatch") {
        await turn();
        observe(action);
      } else {
        const mode = log.at(-1)[1][0];
        assert.equal(panel.handleInput(keys[action] ?? action), true, `${action} in ${script}`);
        observe(action);
        if (["open", "1", "2"].includes(action)) await started(mode === "list" ? "list" : "read");
      }
    }
    return log;
  } finally {
    clearTimeout(timeout);
    panel.dispose();
  }
}

const edges = [
  ["c", ["open", "esc", "+d", "open", "list2", "list1"]],
  ["d", ["open", "esc", "open", "list2", "+c", "refresh", "list3", "list1"]],
  ["c", ["open", "list1", "unreadable", "list2"]],
  ["cd", ["open", "list1", "1", "2", "read2", "read1", "o", "esc", "dispatch"]],
  ["c", ["open", "list1", "1", "esc", "open", "list2", "read1"]],
  ["cd", ["open", "list1", "esc", "-d", "open", "down", "list2", "open", "read1"]],
  ["d", ["open", "list1", "+c", "refresh", "list2", "open", "read1"]],
  ["c", ["open", "+d", "refresh", "list2", "list1"]],
  ["c", ["open", "list1", "-c", "1", "read1"]],
  ["c", ["up", "open", "list1", "open", "read1", "o", "esc", "dispatch"]],
];
const cases = Number(process.env.PDD_CASES ?? 100);
assert.ok(Number.isSafeInteger(cases) && cases >= 0);
const generated = Array.from({ length: cases }, (_, i) => {
  const bytes = createHash("sha256").update(`${process.env.PDD_SEED ?? "717"}:${i}`).digest();
  const moves = Array.from(bytes.subarray(0, 6), n => n % 2 ? "up" : "down");
  const choose = index => ["1", "2", "open"][bytes[index] % 3];
  const order = bytes[8] % 2 ? ["read1", "read2"] : ["read2", "read1"];
  return ["cd", ["open", "list1", ...moves.slice(0, 3), choose(6), ...moves.slice(3), choose(7), ...order, "o", "esc", "dispatch"]];
});
const logs = [];
for (const fixture of [...edges, ...generated]) logs.push(await trace(...fixture));
hooks.deregister();

const cwd = temporary("file-preview-tlc-");
const tla = value => Array.isArray(value) ? `<<${value.map(tla).join(", ")}>>` : JSON.stringify(value);
await copyFile(join(import.meta.dirname, "../FilePreview.tla"), join(cwd, "FilePreview.tla"));
await copyFile(join(import.meta.dirname, "TraceFilePreview.tla"), join(cwd, "TraceFilePreview.tla"));
await writeFile(join(cwd, "Recorded.tla"), `---- MODULE Recorded ----\nTraces == <<\n${logs.map(tla).join(",\n")}\n>>\n====\n`);
const config = "INIT Start\nNEXT Tick\nCONSTANTS MaxLists = 3 MaxReads = 2\nINVARIANT Agrees\nCHECK_DEADLOCK TRUE\n";
await writeFile(join(cwd, "TraceFilePreview.cfg"), config);
const java = join(pinnedTools, javaRuntimePin.tool, javaRuntimePin.version, "bin");
const env = { ...process.env, PATH: `${java}${delimiter}${process.env.PATH}` };
const run = await runTlc("TraceFilePreview.tla", { cwd, env, signal: new AbortController().signal, jar: tlaJar(pinnedTools) });
const outcome = parseTlcOutput(run.output, { ...run, config });
const expected = logs.reduce((sum, log) => sum + log.length, 0);
if (outcome.kind !== "pass" || outcome.distinct !== expected) {
  console.error(run.output, `Expected ${expected} trace states. No complete replay.`);
  process.exit(outcome.kind === "counterexample" ? 1 : 125);
}
console.log(`TLC matched ${expected} observations.`);
console.log(JSON.stringify({ cases, edge_cases: edges.length, disagreements: 0, replayed: logs.length, examples: [] }));
