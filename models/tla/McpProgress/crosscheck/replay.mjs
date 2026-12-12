import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { PassThrough } from "node:stream";
import { pathToFileURL } from "node:url";
import { tlaJar } from "../../../../packages/core/src/backends/tla/pins.ts";
import { traceVerdict } from "../../../../packages/core/src/backends/tla/replay-rules.ts";
import { runMcpServer } from "../../../../packages/core/src/mcp/server.ts";
import { execProgramSync, resolveProgram, spawnProgramSync, thisNode } from "../../../../packages/core/src/program-launch.ts";

const here = import.meta.dirname;
const cli = resolve(here, "../../../../bin/pdd-kit.mjs");
const seed = process.env.PDD_SEED ?? "639";
const cases = Number(process.env.PDD_CASES ?? 8);
assert(Number.isSafeInteger(cases) && cases >= 0);
const edges = [
  { call: "tool", roots: ["B", "A"] }, { call: "A", roots: ["B", "A"] },
  { call: "B", roots: ["A"] }, { call: "sub", roots: ["sub"] }, { call: "sub", roots: ["A"] },
  { call: "default", roots: [], plugin: true }, { call: "tool", roots: ["A"], replace: [] },
  { call: "default", roots: ["A"], replace: ["B"] }, { call: "tool", roots: [], error: true },
  { call: "B", plugin: true }, { call: "tool", plugin: true }, { call: "other", roots: [] },
  { call: "tool", roots: ["A", "B"] },
  { call: "default", outcome: "diagnostic" }, { call: "tool", outcome: "absent" },
];
function generated(i) {
  const bytes = createHash("sha256").update(`${seed}:${i}`).digest();
  const lists = [[], ["A"], ["B"], ["A", "B"], ["B", "A"], ["sub"]];
  return { call: ["A", "B", "sub", "default", "tool"][bytes[0] % 5], roots: lists[bytes[1] % 6],
    replace: bytes[2] % 2 ? lists[bytes[3] % 6] : undefined, plugin: bytes[4] % 2 === 0 };
}

const uri = "ui://pdd-kit/statusline";
const scratch = realpathSync(mkdtempSync(join(tmpdir(), "mcp-progress-")));
const folders = { A: join(scratch, "A"), B: join(scratch, "B"), sub: join(scratch, "A", "sub") };
function records(outcome) {
  for (const name of ["A", "B"]) {
    const state = join(folders[name], ".pdd-kit", "state");
    mkdirSync(state, { recursive: true });
    const file = join(state, "progress.json");
    const slug = name === "A" ? "alpha" : "beta";
    const plan = { slug, step: "plan.review", tries: { review: 2, attack: 0 }, backends: [], history: [] };
    if (outcome === "absent") rmSync(file, { force: true });
    else writeFileSync(file, outcome === "diagnostic" ? "{" : JSON.stringify({ version: 1, setup: [], plans: [plan], active: { kind: "plan", slug } }));
  }
}
function response(result) {
  if (result.contents?.length === 0) return ["empty"];
  let text;
  if (result.content) {
    assert.equal(result.content.length, 1);
    assert.equal(result.content[0].type, "text");
    assert(!result.isError);
    text = result.content[0].text;
  } else {
    assert.equal(result.contents.length, 1);
    const item = result.contents[0];
    assert.equal(item.uri, uri);
    assert.equal(item.mimeType, "application/json");
    const tree = JSON.parse(item.text);
    assert.equal(tree.type, "text");
    assert.equal(tree.props.maxLines, 1);
    assert.equal(tree.children.length, 1);
    text = tree.children[0];
  }
  const line = text === "⊢ PDD · No verification in progress" ? "neutral"
    : text === "⊢ PDD · The progress record can't be read: run pdd-kit tool progress show for why" ? "unreadable"
    : text.startsWith("⊢ PDD alpha ") ? "A" : text.startsWith("⊢ PDD beta ") ? "B" : "unexpected";
  return [result.content ? "text" : "tree", line];
}

async function record({ call, roots, replace, plugin, error, outcome }) {
  records(outcome);
  const log = [];
  const input = new PassThrough(), output = new PassThrough();
  const server = runMcpServer({ input, output, cwd: folders.A, pluginRoot: plugin ? folders.A : scratch + "-plugin", log: () => {} });
  const send = message => input.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
  const answer = (n, list) => {
    log.push(["answer", n, list]);
    send({ id: `pdd-kit-${n}`, result: { roots: list.map(f => ({ uri: pathToFileURL(folders[f]).href })) } });
  };
  const lines = createInterface({ input: output, signal: AbortSignal.timeout(10_000) });
  send({ id: 1, method: "initialize", params: { capabilities: roots ? { roots: {} } : {} } });
  for await (const line of lines) {
    const m = JSON.parse(line);
    assert.equal(m.jsonrpc, "2.0");
    assert(!m.error);
    if (m.id === 1) {
      log.push(["call", call]);
      const cwd = call === "tool" ? folders.B : folders[call] ?? "relative";
      const _meta = { "com.openai/codex-statusline-state": { thread: { workspace: { cwd } } } };
      if (call === "tool") send({ id: 2, method: "tools/call", params: { name: "pdd_status", _meta } });
      else send({ id: 2, method: "resources/read", params: { uri: call === "other" ? "ui://pdd-kit/other" : uri, _meta } });
    } else if (m.method === "roots/list") {
      const n = Number(m.id.slice("pdd-kit-".length));
      assert.equal(m.id, `pdd-kit-${n}`);
      log.push(["ask", n]);
      if (error) {
        log.push(["error", n]);
        send({ id: m.id, error: { code: -32603, message: "no roots" } });
      } else if (replace && n === 1) {
        log.push(["notify"]);
        send({ method: "notifications/roots/list_changed" });
      } else {
        answer(n, replace ?? roots);
        if (replace) answer(1, roots);
      }
    } else {
      assert.equal(m.id, 2);
      log.push(["out", response(m.result)]);
      input.end();
      await server;
      output.end();
    }
  }
  assert.equal(log.at(-1)?.[0], "out");
  return log;
}

const tla = value => Array.isArray(value) ? `<<${value.map(tla).join(", ")}>>` : JSON.stringify(value);
function replay(test, log) {
  const module = `---- MODULE Replay ----\nEXTENDS TraceMcpProgress\nRecorded == ${tla(log)}\n====\n`;
  writeFileSync(join(scratch, "Replay.tla"), module);
  writeFileSync(join(scratch, "Replay.cfg"), `CONSTANTS MaxAsks = 2 Log <- Recorded Declared = ${test.roots ? "TRUE" : "FALSE"}
    Startup = "${test.plugin ? "none" : "A"}" Outcome = "${test.outcome ?? "line"}"
INIT TraceInit
NEXT TraceNext
INVARIANT TraceUnfinished
CHECK_DEADLOCK FALSE
`);
  const run = spawnProgramSync(thisNode, [cli, "tool", "tla", "tlc", join(scratch, "Replay.tla")], { encoding: "utf8", cwd: scratch });
  const first = run.stdout?.split("\n")[0] ?? "";
  const violation = /^COUNTEREXAMPLE: invariant (\w+) is violated/.exec(first)?.[1];
  const kind = run.status === 1 && violation ? "counterexample" : run.status === 0 && first.startsWith("PASS:") ? "pass" : "error";
  const verdict = traceVerdict(kind, violation ?? "", "TraceUnfinished");
  if (verdict === "error") throw new Error(run.error?.message ?? `${run.stdout}\n${run.stderr}`);
  return verdict;
}

try {
  const jar = tlaJar();
  Object.assign(process.env, { HOME: scratch, USERPROFILE: scratch, XDG_CONFIG_HOME: scratch, PDD_KIT_TOOLS_HOME: join(scratch, "tools") });
  mkdirSync(dirname(tlaJar()), { recursive: true });
  copyFileSync(jar, tlaJar());
  const git = resolveProgram("git");
  assert(git);
  for (const dir of [folders.A, folders.B]) execProgramSync(git, ["init", "-q", dir]);
  mkdirSync(folders.sub);
  copyFileSync(join(here, "../McpProgress.tla"), join(scratch, "McpProgress.tla"));
  copyFileSync(join(here, "TraceMcpProgress.tla"), join(scratch, "TraceMcpProgress.tla"));
  const examples = [];
  let replayed = 0;
  for (const test of [...edges, ...Array.from({ length: cases }, (_, i) => generated(i))]) {
    const log = await record(test);
    const verdict = replay(test, log);
    replayed++;
    console.log(JSON.stringify({ log, verdict }));
    if (verdict !== "agrees") examples.push({ test, log });
  }
  console.log(JSON.stringify({ cases, edge_cases: edges.length, disagreements: examples.length, replayed, examples }));
  if (examples.length) process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
