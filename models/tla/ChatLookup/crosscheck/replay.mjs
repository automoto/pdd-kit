import "../../../../packages/core/test/support/setup.ts";
import { pinnedTools, temporary } from "../../../../packages/core/test/support/hermetic.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, realpathSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { coreReaders, findChatPlace, withHostReaders } from "../../../../packages/core/src/progress/chat-find.ts";
import { storedSessionReader } from "../../../../packages/core/src/progress/chat-readers/session-format.ts";
import { parseTlcOutput } from "../../../../packages/core/src/backends/tla/output.ts";
import { tlaJar } from "../../../../packages/core/src/backends/tla/pins.ts";
import { runTlc } from "../../../../packages/core/src/backends/tla/tlc.ts";

const marker = "pk1234abcd";
const at = "2026-12-12T09:00:00.000Z";
const line = `Chat mark: ${marker}`;
const link = `[chat, 12 Dec 09:00 UTC](pdd-chat:${marker}?at=2026-12-12T09%3A00%3A00.000Z)`;
const record = message => ({ type: "message", message });
const output = (content, toolCallId) => record({ role: "toolResult", toolName: "bash", content, toolCallId });
const rows = {
  absent: record({ role: "user", content: "hello" }),
  unread: { type: "unknown", content: line },
  user: record({ role: "user", content: line }),
  inline: output(`quoted ${line}`, "c2"),
  "other-call": output(line, "c1"),
  mark: output(line, "c2"),
  link: output(link, "c2"),
  "output-label": output(`Output: ${link}`, "c2"),
  "invalid-reference": output(`[chat, 12 Dec 09:00 UTC](pdd-chat:${marker}?at=x)`, "c2"),
  "wrong-label": output(link.replace("09:00", "12:00"), "c2"),
  "link-prefix": output(link.replace(marker, `${marker}01`), "c2"),
  "quoted-link": output(`> ${link}`, "c2"),
  error: record({ role: "toolResult", toolName: "bash", toolCallId: "c2", content: line, isError: true }),
  shell: record({ role: "bashExecution", command: "pdd-kit tool progress record", output: `${line}\r\n` }),
  "shell-quote": record({ role: "bashExecution", command: `echo\n${line}`, output: "not here" }),
  "no-id": output(line),
  command: record({ role: "assistant", content: [{ type: "toolCall", name: "bash", arguments: { command: `echo\n${line}` } }] }),
  prefix: output(`${line}12`, "c2"),
};
const edges = [
  [undefined], [[]], [["excerpt"], 2, 512, 1], [["excerpt", "online"], 2, 512, 2],
  [["reject", "online"], 2, 512, 2], [["reject", "online"]], [["reject", "excerpt"]],
  [["read-refused"]], [["history-not-found", "excerpt"]], [["online", ["user"]]], [[["user"], "online"]],
  [[["user", "mark"]], 1], [[["user", "mark"]], 2], [[["unread", "user"]]], [[["other-call"], ["link"]]],
  [[["user"], ["mark"]], 1], [[["mark"]], 2, 1], [[["mark"]], 0],
  ...["no-id", "command", "prefix", "error", "link-prefix", "quoted-link", "output-label", "invalid-reference", "wrong-label"].map(item => [[[item], ["mark"]]]),
  ...["no-id", "command", "shell-quote", "shell", "error"].map(item => [[[item], ["link"]], 2, 512, 0, false]),
];
const cases = Number(process.env.PDD_CASES ?? 100);
const seed = process.env.PDD_SEED ?? "lookup";
const generated = Array.from({ length: cases }, (_, index) => {
  const bytes = createHash("sha256").update(`${seed}:${index}`).digest();
  const items = Object.keys(rows);
  const pick = i => items[bytes[i] % items.length];
  return [[[pick(0), pick(1)], [pick(2)]], bytes[3] % 4, [0, 100, 200, 512][bytes[4] % 4], 0, bytes[5] % 2 === 0];
});
const tuple = values => `<<${values.join(",")}>>`;
const reply = (i, kind) => `Reply(${i},"${kind}")`;
const kindOf = found => found.excerpt ? "excerpt" : found.unreachable.kind;

async function observe(claims, files = 2, bytes = 512, cancel = 0, firstNamed = true) {
  const home = temporary("chat-lookup-");
  const controller = new AbortController();
  const context = { home, env: { PI_CODING_AGENT_SESSION_DIR: home }, budget: { files, bytes }, signal: controller.signal };
  const sessions = (claims ?? []).map((item, i) => ({
    agent: Array.isArray(item) ? "pi" : item === "online" ? "amp" : "atomic", session: `s${i + 1}`, ...i === 0 && !firstNamed ? {} : { call: "c2" },
  }));
  const plans = (claims ?? []).map((item, i) => {
    if (!Array.isArray(item)) return `Direct("${item}")`;
    const candidates = item.map((name, j) => {
      const path = join(home, `${j}_${sessions[i].session}.jsonl`);
      const text = JSON.stringify(rows[name]);
      writeFileSync(path, text);
      utimesSync(path, 101 - j, 101 - j);
      return `File(${Buffer.byteLength(text)},"${name}")`;
    });
    return `ReadFiles(${tuple(candidates)},${sessions[i].call === undefined ? "FALSE" : "TRUE"})`;
  });
  const calls = [];
  const reports = [];
  const instrument = base => ({ ...base, async find(claim, place, ctx) {
    const index = sessions.indexOf(claim) + 1;
    assert.equal(claim.agent, base.agent);
    assert.equal(ctx, context);
    calls.push(index);
    if (cancel === 2) controller.abort();
    const item = claims[index - 1];
    if (item === "reject") {
      reports.push(reply(index, "reject"));
      throw Error("synthetic failure");
    }
    const reader = item === "excerpt" || item === "history-not-found"
      ? storedSessionReader(base, async () => item === "excerpt" ? [rows.mark] : undefined) : base;
    const result = await reader.find(claim, place, ctx);
    reports.push(reply(index, kindOf(result)));
    return result;
  } });
  const readers = withHostReaders({ pi: instrument(coreReaders.pi), atomic: instrument(coreReaders.atomic), amp: instrument(coreReaders.amp) });
  if (cancel === 1) controller.abort();
  const place = claims === undefined ? undefined : { marker, at, sessions };
  let answer;
  try {
    const found = await findChatPlace(place, context, readers);
    const result = found.excerpt ?? found.unreachable;
    answer = reply(sessions.findIndex(c => c.session === result.session && c.agent === result.agent) + 1, kindOf(found));
  } catch (error) {
    if (error === controller.signal.reason) answer = reply(0, "abort");
    else if (error.message === "synthetic failure") answer = reply(calls.at(-1), "reject");
    else throw error;
  }
  return `[request |-> Request(${place ? "TRUE" : "FALSE"},${tuple(plans)},${files},${bytes}),cancel |-> ${cancel},` +
    `calls |-> ${tuple(calls)},reports |-> ${tuple(reports)},answer |-> ${answer},files |-> ${context.budget.files},bytes |-> ${context.budget.bytes}]`;
}

const traces = [];
for (const fixture of [...edges, ...generated]) traces.push(await observe(...fixture));
const cwd = realpathSync(temporary("chat-lookup-tlc-"));
copyFileSync(join(import.meta.dirname, "../ChatLookup.tla"), join(cwd, "ChatLookup.tla"));
copyFileSync(join(import.meta.dirname, "TraceChatLookup.tla"), join(cwd, "TraceChatLookup.tla"));
writeFileSync(join(cwd, "Recorded.tla"), `---- MODULE Recorded ----\nEXTENDS ChatLookup\nTraces == <<\n${traces.join(",\n")}\n>>\n====\n`);
const configText = "CONSTANT Inputs <- Requests\nINIT TraceInit\nNEXT TraceNext\nINVARIANT Matches\nCHECK_DEADLOCK TRUE\n";
writeFileSync(join(cwd, "TraceChatLookup.cfg"), configText);
const run = await runTlc("TraceChatLookup.tla", { cwd, signal: new AbortController().signal, jar: tlaJar(pinnedTools) });
const outcome = parseTlcOutput(run.output, { exitCode: run.exitCode, timedOut: run.timedOut, configText });
if (outcome.kind !== "pass") {
  console.error(run.output);
  process.exit(outcome.kind === "counterexample" ? 1 : 125);
}
const replayed = new Set(Array.from(run.output.matchAll(/<<"replayed", (\d+)>>/g), match => Number(match[1])));
for (let t = 1; t <= traces.length; t++) assert.ok(replayed.has(t), `TLC did not reach the end of trace ${t}`);
console.log(JSON.stringify({ cases, edge_cases: edges.length, disagreements: 0, replayed: replayed.size, examples: [] }));
