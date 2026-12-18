import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { PassThrough, Writable } from "node:stream";
import { test, type TestContext } from "node:test";

import { resolveProgram, spawnProgram } from "../src/program-launch.ts";
import { runProgress } from "../src/progress/progress-cli.ts";
import { progressFile, type ProgressRecord } from "../src/progress/progress-record.ts";
import { columnsOf, fitColumns, panelKeyOf, screenLines, splitKeys, unfinishedKeys, watchPanel, watchRefusal, withoutAnsi } from "../src/progress/watch.ts";
import { eventually } from "./support/eventually.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

const native = { skip: needsNativeAddon };

test("keys split whole, and an escape sequence cut between two reads waits for its end", () => {
  assert.deepEqual(splitKeys("jk\r"), { keys: ["j", "k", "\r"], rest: "" });
  assert.deepEqual(splitKeys("\x1b[A\x1b[B\x1bOA\x1b[5~\x1b[6~"), { keys: ["\x1b[A", "\x1b[B", "\x1bOA", "\x1b[5~", "\x1b[6~"], rest: "" });
  const first = splitKeys("j\x1b[");
  assert.deepEqual(first, { keys: ["j"], rest: "\x1b[" });
  assert.deepEqual(splitKeys(`${first.rest}6`), { keys: [], rest: "\x1b[6" });
  assert.deepEqual(splitKeys(`${first.rest}6~q`), { keys: ["\x1b[6~", "q"], rest: "" });
  assert.deepEqual(splitKeys("\x1b"), { keys: [], rest: "\x1b" });
  assert.deepEqual(splitKeys("\x1bO"), { keys: [], rest: "\x1bO" });
});

test("a lone Esc is the Esc key once nothing follows it in time; Esc Esc is two, and Esc with a key is Alt with it", () => {
  assert.deepEqual(unfinishedKeys("\x1b"), ["\x1b"]);
  assert.deepEqual(unfinishedKeys("\x1b[1;"), [], "a sequence cut off for good is no key");
  assert.deepEqual(splitKeys("\x1b\x1b[B").keys, ["\x1b", "\x1b[B"]);
  assert.deepEqual(splitKeys("\x1bq").keys, ["\x1bq"], "Alt-q doesn't close the panel");
  assert.deepEqual(splitKeys("é✓").keys, ["é", "✓"]);
});

test("the panel's keys are the arrows, Enter and the page keys, in both cursor modes; j, k and the rest are left to the panel", () => {
  assert.deepEqual(["\x1b[A", "\x1bOA", "\x1b[B", "\x1bOB", "\r", "\x1b[5~", "\x1b[6~"].map(panelKeyOf), ["up", "up", "down", "down", "open", "page-up", "page-down"]);
  assert.deepEqual(["j", "k", "q", "\x1b", "\x1b[1;5A", "constructor"].map(panelKeyOf), [undefined, undefined, undefined, undefined, undefined, undefined]);
});

test("columns count as a terminal draws them: the panel's marks, box lines and bar take one, colour none, wide letters and emoji two", () => {
  assert.equal(columnsOf("╭─│╰╯ ✓●○✗ ▓░ ▸ ⊢ · …"), 21);
  assert.equal(columnsOf("\x1b[1mPDD Kit\x1b[22m \x1b[32m✓\x1b[39m"), 9);
  assert.equal(columnsOf("退款"), 4);
  assert.equal(columnsOf("ok 👍"), 5);
  assert.equal(columnsOf("1️⃣"), 2);
  assert.equal(columnsOf("e\u0301"), 1);
});

test("fit cuts to the columns given, ends in an ellipsis, and resets the colour it cut through", () => {
  assert.equal(fitColumns("Reviewers agree", 20), "Reviewers agree");
  assert.equal(fitColumns("Reviewers agree", 8), "Reviewe…");
  assert.equal(fitColumns("Reviewers agree", 8, "..."), "Revie...");
  assert.equal(fitColumns("\x1b[32m✓ done\x1b[39m and more", 6), "\x1b[32m✓ don\x1b[0m…");
  assert.equal(fitColumns("\x1b[32m✓ done\x1b[39m and more", 7), "\x1b[32m✓ done\x1b[39m\x1b[0m…");
  assert.equal(fitColumns("退款退款", 5), "退款…");
  assert.equal(columnsOf(fitColumns("退款退款", 4)), 3, "a wide letter that doesn't fit isn't half drawn");
});

test("a screen too short for the box keeps its edges and scrolls to the row the pointer is on", () => {
  const body = Array.from({ length: 10 }, (_, index) => `│   row ${index} │`);
  body[7] = "│ \x1b[1m▸ \x1b[22mrow 7 │";
  const lines = ["╭─ top ─╮", ...body, "╰─ keys ─╯"];
  assert.deepEqual(screenLines(lines, 20, false), lines);
  for (const invalid of [NaN, Infinity, 3.5, Number.MAX_SAFE_INTEGER + 1]) assert.deepEqual(screenLines(lines, invalid, false), []);
  assert.deepEqual(screenLines(lines, 5, false), ["╭─ top ─╮", "│   row 5 │", "│   row 6 │", body[7], "╰─ keys ─╯"]);
  assert.deepEqual(screenLines(lines, 4, false), ["╭─ top ─╮", body[6], body[7], "╰─ keys ─╯"]);
  const ascii = ["+- top -+", "|   a |", "| > b |", "+- keys -+"];
  assert.deepEqual(screenLines(ascii, 3, true), ["+- top -+", "| > b |", "+- keys -+"]);
});

test("watch refuses, with exit 2 and one line pointing to show, when its input or output isn't a terminal", async () => {
  assert.equal(watchRefusal({ isTTY: true }, { isTTY: true }), undefined);
  assert.equal(watchRefusal({ isTTY: true }, {}), "pdd-kit tool progress watch needs a terminal to draw in and read keys from, and its output isn't one: run pdd-kit tool progress show --format checklist instead.");
  assert.match(watchRefusal({}, {})!, /its input and output aren't terminals: run pdd-kit tool progress show --format checklist instead\.$/);
  const err: string[] = [];
  const out: string[] = [];
  const pipe = Object.assign(new PassThrough(), { isTTY: false });
  const code = await runProgress("watch", [], { out: text => void out.push(text), err: text => void err.push(text) }, {}, new AbortController().signal, pipe, terminalOutput(false).stream);
  assert.equal(code, 2);
  assert.deepEqual(out, []);
  assert.equal(err.join("").split("\n").length, 2, "one line");
  assert.match(err.join(""), /input and output aren't terminals/);
});

/** A terminal's output, as a test sees what was written to it. */
function terminalOutput(tty = true, columns = 80, rows = 30) {
  const written: string[] = [];
  const stream = Object.assign(new Writable({ write(chunk, _encoding, done) { written.push(String(chunk)); done(); } }), { isTTY: tty, columns, rows });
  return { stream, written, text: () => written.join(""), plain: () => withoutAnsi(written.join("")), last: () => withoutAnsi(written.at(-1) ?? "") };
}

/** A terminal's keyboard in raw mode or not, as a test types into it. */
function terminalInput() {
  const modes: boolean[] = [];
  const stream = Object.assign(new PassThrough(), { isTTY: true, isRaw: false, setRawMode(mode: boolean) { stream.isRaw = mode; modes.push(mode); return stream; } });
  return { stream, modes };
}


const at = "2026-12-11T10:00:00.000Z";
const record: ProgressRecord = {
  version: 1, setup: [], active: { kind: "plan", slug: "refunds" },
  plans: [{ slug: "refunds", step: "plan.review", tries: { review: 1, attack: 0 }, backends: ["verus"], history: [{ step: "plan.intent", at }, { step: "plan.spec", at }, { step: "plan.check", at }, { step: "plan.review", try: 1, at }] }],
};

async function project(t: TestContext, seeded: ProgressRecord | null = record): Promise<string> {
  const root = temporary("pdd-kit-watch-");
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5 }));
  if (seeded !== null) {
    await mkdir(join(root, ".pdd-kit", "state"), { recursive: true });
    await writeFile(progressFile(root), JSON.stringify(seeded));
  }
  return root;
}

const utf8Terminal = { TERM: "xterm-256color", LANG: "en_US.UTF-8" };
const sgrColour = /\x1b\[3[1-6]m/;

test("the panel opens on the alternate screen in raw mode, takes its keys, and q puts the terminal back as it was", native, async t => {
  const root = await project(t);
  const input = terminalInput();
  const output = terminalOutput();
  const closed = watchPanel(root, input.stream, output.stream, new AbortController().signal, utf8Terminal);
  await eventually(() => output.plain().includes("PDD Kit · refunds · 31%"), t);
  assert.ok(output.text().startsWith("\x1b[?1049h\x1b[?25l"), "the alternate screen, the cursor hidden");
  assert.deepEqual(input.modes, [true]);
  assert.match(output.text(), sgrColour, "coloured in a colour terminal");
  assert.match(output.plain(), /▸ ● Reviewers agree with the contracts/);
  input.stream.write("\x1b[");
  input.stream.write("A");
  await eventually(() => /▸ ✓ Contracts written and checked/.test(output.last()), t);
  input.stream.write("q");
  assert.equal(await closed, 0);
  assert.ok(output.text().endsWith("\x1b[?7h\x1b[?25h\x1b[?1049l"), "the cursor shown, the main screen back");
  assert.deepEqual(input.modes, [true, false]);
});

test("a three-row terminal can page through a preview to its last line", native, async t => {
  const root = await project(t);
  const input = terminalInput();
  const output = terminalOutput(true, 100, 3);
  const stop = new AbortController();
  t.after(() => stop.abort());
  const closed = watchPanel(root, input.stream, output.stream, stop.signal, utf8Terminal);
  await eventually(() => output.last().includes("refunds"), t);
  input.stream.write("\r");
  await eventually(() => output.last().includes("Esc back"), t);
  input.stream.write("\x1b[6~".repeat(8));
  await eventually(() => output.last().includes("before pdd-kit kept links"), t);
  input.stream.write("\x03");
  assert.equal(await closed, 0);
});

test("a lone Esc closes the list once no sequence follows it, and Ctrl-C closes it at once", native, async t => {
  const root = await project(t);
  for (const key of ["\x1b", "\x03"]) {
    const input = terminalInput();
    const output = terminalOutput();
    const closed = watchPanel(root, input.stream, output.stream, new AbortController().signal, utf8Terminal);
    await eventually(() => output.plain().includes("refunds"), t);
    input.stream.write(key);
    assert.equal(await closed, 0);
    assert.ok(output.text().endsWith("\x1b[?1049l"));
  }
});

test("a dumb terminal gets ASCII and no colour, NO_COLOR keeps the marks and drops the colour, and an abort puts the terminal back", native, async t => {
  const root = await project(t);
  for (const [env, box, coloured] of [[{ TERM: "dumb", LANG: "en_US.UTF-8" }, "+- PDD Kit - refunds - 31%", false], [{ ...utf8Terminal, NO_COLOR: "1" }, "╭─ PDD Kit · refunds · 31%", false], [{ TERM: "xterm", LANG: "C" }, "+- PDD Kit - refunds - 31%", true]] as const) {
    const input = terminalInput();
    const output = terminalOutput();
    const stop = new AbortController();
    const closed = watchPanel(root, input.stream, output.stream, stop.signal, env);
    await eventually(() => output.plain().includes(box), t);
    assert.equal(sgrColour.test(output.text()), coloured, JSON.stringify(env));
    stop.abort();
    assert.equal(await closed, 0);
    assert.ok(output.text().endsWith("\x1b[?1049l"));
  }
});

test("with no record the panel says so and fills in when a run starts; a resize draws it again to the new width", native, async t => {
  const root = await project(t, null);
  const input = terminalInput();
  const output = terminalOutput(true, 100, 30);
  const closed = watchPanel(root, input.stream, output.stream, new AbortController().signal, utf8Terminal);
  await eventually(() => output.plain().includes("No verification in progress in this project."), t);
  await mkdir(join(root, ".pdd-kit", "state"), { recursive: true });
  await writeFile(progressFile(root), JSON.stringify(record));
  await eventually(() => output.plain().includes("PDD Kit · refunds · 31%"), t);
  output.stream.columns = 40;
  output.stream.emit("resize");
  const fitsIn = (width: number) => {
    const last = output.written.at(-1) ?? "";
    return last.includes("PDD Kit") && last.split(/\x1b\[\d+;1H/).every(part => columnsOf(part) <= width);
  };
  assert.equal(fitsIn(40), false);
  await eventually(() => fitsIn(40), t);
  input.stream.write("q");
  assert.equal(await closed, 0);
});

test("the open panel draws again when a step is recorded", native, async t => {
  const root = await project(t);
  const input = terminalInput();
  const output = terminalOutput();
  const closed = watchPanel(root, input.stream, output.stream, new AbortController().signal, utf8Terminal);
  await eventually(() => output.last().includes("PDD Kit · refunds · 31%"), t);
  const plan = record.plans[0]!;
  await writeFile(progressFile(root), JSON.stringify({ ...record, plans: [{ ...plan, step: "plan.write", history: [...plan.history, { step: "plan.write", at }] }] }));
  await eventually(() => output.last().includes("Now:  Writing the plan for you to read"), t);
  input.stream.write("q");
  assert.equal(await closed, 0);
});

test("a panel that throws puts the terminal back before the error is reported", native, async t => {
  const root = await project(t);
  const input = terminalInput();
  const output = terminalOutput();
  Object.defineProperty(output.stream, "columns", { get: () => { throw new Error("no columns"); } });
  const err: string[] = [];
  const code = await runProgress("watch", ["--project", root], { out: () => {}, err: text => void err.push(text) }, {}, new AbortController().signal, input.stream, output.stream);
  assert.equal(code, 1);
  assert.equal(err.join(""), "pdd-kit tool progress couldn't run: no columns\n");
  assert.ok(output.text().endsWith("\x1b[?1049l"));
  assert.deepEqual(input.modes, [true, false]);
});

test("a failed terminal setup restores the keyboard and releases the panel listeners", native, async t => {
  const root = await project(t);
  const input = terminalInput();
  const output = terminalOutput();
  const stop = new AbortController();
  t.after(() => stop.abort());
  input.stream.setEncoding = () => { throw new Error("keyboard disconnected"); };
  await assert.rejects(watchPanel(root, input.stream, output.stream, stop.signal), /keyboard disconnected/);
  assert.deepEqual(input.modes, [true, false]);
  assert.equal(input.stream.listenerCount("data"), 0);
  assert.equal(output.stream.listenerCount("resize"), 0);
  assert.equal(output.text(), "");
});

test("closed terminal streams end the watch and restore the previous raw mode", native, async t => {
  const root = await project(t);
  for (const side of ["input", "output"]) {
    const input = terminalInput();
    input.stream.isRaw = true;
    const output = terminalOutput();
    const stop = new AbortController();
    t.after(() => stop.abort());
    const closed = watchPanel(root, input.stream, output.stream, stop.signal);
    await eventually(() => output.plain().includes("refunds"), t);
    (side === "input" ? input.stream : output.stream).emit("close");
    stop.abort();
    assert.equal(await closed, side === "input" ? 0 : 1);
    assert.deepEqual(input.modes, [true, true]);
    assert.equal(output.text().endsWith("\x1b[?1049l"), side === "input");
  }
});

const script = process.platform === "linux" ? resolveProgram("script") : undefined;
const noPty = needsNativeAddon || (script === undefined ? "util-linux script, which runs the command under a pseudo-terminal, isn't on this host" : false);

test("under a real pseudo-terminal, pdd-kit tool progress watch draws the panel and q leaves the terminal as it found it", { skip: noPty }, async t => {
  const root = await project(t);
  const bin = resolve(import.meta.dirname, "..", "..", "..", "bin", "pdd-kit.mjs");
  const quoted = (word: string) => `'${word.replaceAll("'", "'\\''")}'`;
  const command = `stty cols 90 rows 30; exec ${[process.execPath, bin, "tool", "progress", "watch", "--project", root].map(quoted).join(" ")}`;
  const child = spawnProgram(script!, ["-qec", command, "/dev/null"], { env: { ...process.env, SHELL: "/bin/sh", TERM: "xterm-256color", LC_ALL: "C.UTF-8" } });
  t.after(() => child.kill());
  let shown = "";
  child.stdout.on("data", chunk => void (shown += String(chunk)));
  const exited = new Promise<number | null>(done => child.on("close", code => done(code)));
  await eventually(() => shown.includes("Esc close"), t);
  assert.match(shown, /PDD Kit · refunds · 31%/);
  child.stdin.on("error", () => {});
  child.stdin.write("q");
  assert.equal(await exited, 0);
  assert.ok(shown.trimEnd().endsWith("\x1b[?1049l"), JSON.stringify(shown.slice(-40)));
});
