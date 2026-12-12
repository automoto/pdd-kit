import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { closeSync, existsSync, openSync } from "node:fs";
import { loadNativeBinding } from "@githubnext/pdd-kit-natives/binding";
import { chmod, mkdir, readFile, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { test, type TestContext } from "node:test";

import { registry } from "../src/backends/registry.ts";
import { checkedTargets, receiptTargets, runTool } from "../src/backends/tool-cli.ts";
import type { ToolHelp } from "../src/backends/tool-help.ts";
import { changeProgress, declarePlans, keepsProgress, parseRecord, progressFile, RecordBusy, writeState, readProgress, RecordUnreadable, type ProgressRecord } from "../src/progress/progress-record.ts";
import { issueReceipt, readReceipt, worktreeState } from "../src/progress/receipts.ts";
import { readIndexEntries } from "../src/readers/git-index.ts";
import { progressDisplay, progressPanel } from "../src/progress/view.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

const native = { skip: needsNativeAddon };

/** Whether this host lets a test make a symbolic link: Windows needs a right to, which a runner may not have. */
const linksMade = async () => {
  const at = temporary("pdd-kit-progress-link-probe-");
  try {
    await symlink(at, `${at}-link`, "dir");
    await rm(`${at}-link`);
    return true;
  } catch {
    return false;
  } finally {
    await rm(at, { recursive: true, force: true });
  }
};
const noLinks = needsNativeAddon || (await linksMade() ? false : "this host makes no symbolic link");

async function project(t: TestContext, git = false): Promise<string> {
  const root = temporary("pdd-kit-progress-");
  t.after(() => rm(root, { recursive: true, force: true }));
  if (git) {
    execFileSync("git", ["init", "-q", root]);
    await writeFile(join(root, "lib.rs"), "fn f() {}\n");
  }
  return root;
}

async function progress(root: string, ...args: string[]): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const [name, ...rest] = args;
  const code = await runTool("progress", name, [...rest, "--project", root], { out: text => void out.push(text), err: text => void err.push(text) }, new AbortController().signal, registry);
  return { code, out: name === "record" && code === 0 ? withoutChatMark(out.join("")) : out.join(""), err: err.join("") };
}

/** A recorded step's output without its last line, the chat mark, which is new each time: it must be there. */
function withoutChatMark(printed: string): string {
  const mark = /\nChat mark: pk[0-9a-f]{8}\n$/.exec(printed);
  assert.ok(mark, `record printed no chat mark: ${JSON.stringify(printed)}`);
  return printed.slice(0, mark.index + 1);
}

async function seed(root: string, record: ProgressRecord): Promise<void> {
  await mkdir(join(root, ".pdd-kit", "state"), { recursive: true });
  await writeFile(progressFile(root), JSON.stringify(record));
}

/** A plan.md for `slug` whose one invariant's formal spec links each of `files`. */
async function planLinking(root: string, slug: string, files: readonly string[]): Promise<void> {
  const folder = join(root, ".pdd-kit", "plans", slug);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "plan.md"), [
    "# Refunds", "", "# Summary", "", "- **What it does:** refunds an order.", "- **Entrypoints:**", "  - `refund` → `refund`: Refunds an order once.", "",
    "# Entrypoints", "", "## 1. `refund` → `refund`", "", "- **Description:** Refunds an order once.", "",
    "<details>", "<summary>An order is refunded at most once</summary>", "", "**Formal spec**", "",
    ...files.flatMap(file => [`[\`${file}\`](${file})`, "", "```rust", "fn f() {}", "```", ""]),
    "</details>", "",
  ].join("\n"));
}

const at = "2026-12-11T10:00:00.000Z";
const planAt = (slug: string, step: NonNullable<ProgressRecord["plans"][number]["step"]>, extra: Partial<ProgressRecord["plans"][number]> = {}): ProgressRecord => ({
  version: 1, setup: [], active: { kind: "plan", slug },
  plans: [{ slug, step, tries: { review: 0, attack: 0 }, backends: ["verus"], history: [{ step, at }], ...extra }],
});

test("a first step goes into a record that ignores itself in git, and the status line says it", native, async t => {
  const root = await project(t);
  const recorded = await progress(root, "record", "refunds", "plan.intent");
  assert.equal(recorded.code, 0, recorded.err);
  assert.equal(recorded.out, "⊢ PDD refunds ▓░░░░░░░░░░░ 6% · Working out what it should do · Next: choose how to check it\n");
  assert.equal(await readFile(join(root, ".pdd-kit", "state", ".gitignore"), "utf8"), "*\n");
  assert.equal((await readProgress(root)).plans[0]!.step, "plan.intent");
  const shown = await progress(root, "show");
  assert.equal(shown.out, recorded.out);
});

test("a project with no record shows that nothing is in progress", async t => {
  const root = await project(t);
  assert.deepEqual(await progress(root, "show"), { code: 0, out: "⊢ PDD · No verification in progress\n", err: "" });
  assert.deepEqual(await progress(root, "show", "--format", "checklist"), { code: 0, out: "", err: "" });
});

test("proving before the person approves is refused, and the record is left as it was", native, async t => {
  const root = await project(t);
  await progress(root, "record", "refunds", "plan.spec");
  const before = await readFile(progressFile(root), "utf8");
  const refused = await progress(root, "record", "refunds", "prove.attack", "--try", "1");
  assert.equal(refused.code, 1);
  assert.match(refused.err, /^prove\.attack wasn't recorded: proving starts only after the person approves the plan/);
  assert.equal(await readFile(progressFile(root), "utf8"), before);
});

test("approval needs the plan at plan.ready, and plan.ready needs a plan that passes its check and says it is ready", native, async t => {
  const root = await project(t);
  await progress(root, "record", "refunds", "plan.write");
  const early = await progress(root, "record", "refunds", "approved");
  assert.equal(early.code, 1);
  assert.match(early.err, /record plan\.ready first/);
  const missing = await progress(root, "record", "refunds", "plan.ready");
  assert.equal(missing.code, 1);
  assert.match(missing.err, /there is no \.pdd-kit\/plans\/refunds\/plan\.md to approve/);
  assert.doesNotMatch(missing.err, /\\/, "the plan's path is shown with / on every system");
  await mkdir(join(root, ".pdd-kit", "plans", "refunds"), { recursive: true });
  await writeFile(join(root, ".pdd-kit", "plans", "refunds", "plan.md"), "# Not a plan\n");
  const failing = await progress(root, "record", "refunds", "plan.ready");
  assert.equal(failing.code, 1);
  assert.match(failing.err, /doesn't pass its check .*run pdd-kit tool plan check \.pdd-kit\/plans\/refunds\/plan\.md/);
  assert.doesNotMatch(failing.err, /\\/, "the plan's path is shown with / on every system");
});

test("reviewer tries go one at a time, may start over, and stop at five", native, async t => {
  const root = await project(t);
  assert.equal((await progress(root, "record", "refunds", "plan.review")).code, 1, "a counting step needs --try");
  assert.equal((await progress(root, "record", "refunds", "plan.review", "--try", "1")).code, 0);
  const skipped = await progress(root, "record", "refunds", "plan.review", "--try", "3");
  assert.equal(skipped.code, 1);
  assert.match(skipped.err, /try 3 doesn't follow try 1: the next try is 2/);
  const second = await progress(root, "record", "refunds", "plan.review", "--try", "2");
  assert.equal(second.out, "⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan\n");
  await seed(root, planAt("refunds", "plan.review", { tries: { review: 5, attack: 0 } }));
  const sixth = await progress(root, "record", "refunds", "plan.review", "--try", "6");
  assert.equal(sixth.code, 1);
  assert.match(sixth.err, /reviewers get at most 5 tries, and this is try 6: stop and ask the person/);
});

test("a record pdd-kit can't read is never overwritten", native, async t => {
  const root = await project(t);
  await mkdir(join(root, ".pdd-kit", "state"), { recursive: true });
  await writeFile(progressFile(root), "{ not json");
  const result = await progress(root, "record", "refunds", "plan.intent");
  assert.equal(result.code, 1);
  assert.match(result.err, /progress\.json isn't JSON .*remove it to start the progress record again/);
  assert.equal(await readFile(progressFile(root), "utf8"), "{ not json");
  assert.equal((await progress(root, "show")).code, 1);
});

test("a record that names a backend by anything but a backend's name is unread, so no receipt is looked for outside the receipts", native, async t => {
  const plan = planAt("refunds", "prove.repair");
  for (const backend of ["..", "../../outside", "verus/../..", "a/b", "a\\b", "/etc", "Verus", "-x", ""]) {
    const named = [
      { ...plan, plans: [{ ...plan.plans[0]!, backends: [backend] }] },
      { ...plan, plans: [{ ...plan.plans[0]!, history: [{ step: "plan.backend", at, backend }] }] },
      { ...plan, setup: [{ backend, step: "setup.ready", at }] },
      { ...plan, active: { kind: "setup", backend } },
    ];
    for (const record of named) assert.throws(() => parseRecord(JSON.stringify(record), "progress.json"), RecordUnreadable, `${JSON.stringify(backend)} in ${JSON.stringify(record)}`);
  }
  assert.throws(() => parseRecord(JSON.stringify({ ...plan, active: { kind: "plan", slug: "../refunds" } }), "progress.json"), RecordUnreadable, "an active plan is named by its slug");
  const root = await project(t, true);
  await seed(root, { ...plan, plans: [{ ...plan.plans[0]!, backends: ["../../outside"] }] });
  const refused = await progress(root, "record", "refunds", "proved");
  assert.equal(refused.code, 1);
  assert.match(refused.err, /progress\.json isn't a progress record this pdd-kit reads/);
});

test("records made at once each land, under the record's lock", native, async t => {
  const root = await project(t);
  const slugs = ["a", "b", "c", "d", "e", "f"];
  const results = await Promise.all(slugs.map(slug => progress(root, "record", slug, "plan.intent")));
  assert.deepEqual(results.map(result => result.code), slugs.map(() => 0), results.map(result => result.err).join(""));
  assert.deepEqual((await readProgress(root)).plans.map(plan => plan.slug).sort(), slugs);
});

test("the record's lock is the system's lock on its file: a lock file a stopped pdd-kit left never holds a record up, and a lock another holds is never taken, however old its file looks", native, async t => {
  const root = await project(t);
  await mkdir(join(root, ".pdd-kit", "state"), { recursive: true });
  const lock = join(root, ".pdd-kit", "state", "progress.lock");
  await writeFile(lock, "");
  const first = await progress(root, "record", "a", "plan.intent");
  assert.equal(first.code, 0, first.err);
  // Another holds the system's lock on the file, whose text says it was taken long ago: the record waits, then says so.
  await writeFile(lock, `1 ${Date.now() - 600_000}\n`);
  const native = await loadNativeBinding();
  const held = openSync(lock, "r");
  t.after(() => { try { closeSync(held); } catch {} });
  assert.equal(native.installLockTry(held), true);
  await assert.rejects(changeProgress(root, async record => declarePlans(record, ["taken"])), RecordBusy);
  assert.ok(existsSync(lock), "the lock file is never removed");
  closeSync(held);
  const after = await progress(root, "record", "b", "plan.intent");
  assert.equal(after.code, 0, after.err);
  assert.deepEqual((await readProgress(root)).plans.map(plan => plan.slug).sort(), ["a", "b"]);
});

test("proved needs the plan's backend to have passed its trust account on the files as they are now", native, async t => {
  const root = await project(t, true);
  await planLinking(root, "refunds", ["lib.rs"]);
  await seed(root, planAt("refunds", "prove.repair"));
  const none = await progress(root, "record", "refunds", "proved");
  assert.equal(none.code, 1);
  assert.match(none.err, /no run of pdd-kit tool verus trust is recorded/);
  assert.ok(await issueReceipt(root, "verus", "trust", 1));
  assert.match((await progress(root, "record", "refunds", "proved")).err, /the last run of pdd-kit tool verus trust failed \(exit 1\)/);
  assert.ok(await issueReceipt(root, "verus", "trust", 0, [{ path: "lib.rs", folder: false }]));
  await writeFile(join(root, "lib.rs"), "fn f() { g() }\n");
  assert.match((await progress(root, "record", "refunds", "proved")).err, /the project's files changed since pdd-kit tool verus trust last passed/);
  assert.ok(await issueReceipt(root, "verus", "trust", 0, [{ path: "lib.rs", folder: false }]));
  const proved = await progress(root, "record", "refunds", "proved");
  assert.equal(proved.code, 0, proved.err);
  assert.equal(proved.out, "⊢ PDD refunds ▓▓▓▓▓▓▓▓▓▓▓░ 88% · Proven · Next: make the build and CI check the proof\n");
});

test("a failed run's receipt records no fingerprint of the files, so passing it off as a pass shows nothing proved", native, async t => {
  const root = await project(t, true);
  await seed(root, planAt("refunds", "prove.repair"));
  assert.ok(await issueReceipt(root, "verus", "trust", 1));
  const file = join(root, ".pdd-kit", "state", "receipts", "verus-trust.json");
  const receipt = JSON.parse(await readFile(file, "utf8")) as { runs: Record<string, unknown>[] };
  assert.equal(receipt.runs[0]!.exitCode, 1);
  assert.equal(receipt.runs[0]!.worktree, undefined, "a failed run records no fingerprint");
  await writeFile(file, JSON.stringify({ ...receipt, runs: [{ ...receipt.runs[0], exitCode: 0 }] }));
  const passedOff = await progress(root, "record", "refunds", "proved");
  assert.equal(passedOff.code, 1, passedOff.out);
  assert.match(passedOff.err, /the project's files changed since pdd-kit tool verus trust last passed/);
});

test("proved needs passing runs that checked each file the plan's formal specs link, and names the ones they didn't", native, async t => {
  const root = await project(t, true);
  await writeFile(join(root, "other.rs"), "fn g() {}\n");
  await writeFile(join(root, "lib.spec.lean"), "theorem t : True := trivial\n");
  await planLinking(root, "refunds", ["lib.rs", "lib.spec.lean", "other.rs"]);
  await seed(root, planAt("refunds", "prove.repair"));
  // A run on lib.rs covers it and the spec beside it named like it, but not other.rs.
  assert.ok(await issueReceipt(root, "verus", "trust", 0, [{ path: "lib.rs", folder: false }]));
  const refused = await progress(root, "record", "refunds", "proved");
  assert.equal(refused.code, 1, refused.out);
  assert.equal(refused.err, "proved wasn't recorded: proved needs a passing run of pdd-kit tool verus trust covering: other.rs.\n");
  // A run on an unrelated file covers none of them.
  await writeFile(join(root, "unrelated.rs"), "fn h() {}\n");
  assert.ok(await issueReceipt(root, "verus", "trust", 0, [{ path: "unrelated.rs", folder: false }]));
  assert.match((await progress(root, "record", "refunds", "proved")).err, /covering: lib\.rs, lib\.spec\.lean, other\.rs\.\n$/);
  // A run on the crate at the project's top covers every file in it.
  assert.ok(await issueReceipt(root, "verus", "trust", 0, [{ path: "", folder: true }]));
  const proved = await progress(root, "record", "refunds", "proved");
  assert.equal(proved.code, 0, proved.err);
});

test("a plan checked with TLA+ is proved by a passing TLC run on its model's folder, and a TLC receipt from before runs recorded TLC's verdict shows nothing", native, async t => {
  const root = await project(t, true);
  await mkdir(join(root, "models", "tla", "Handshake"), { recursive: true });
  await writeFile(join(root, "models", "tla", "Handshake", "HandshakeSpec.tla"), "---- MODULE HandshakeSpec ----\n====\n");
  await planLinking(root, "refunds", ["models/tla/Handshake/HandshakeSpec.tla"]);
  await seed(root, planAt("refunds", "prove.repair", { backends: ["tla"] }));
  const receipt = join(root, ".pdd-kit", "state", "receipts", "tla-tlc.json");
  // A receipt as pdd-kit wrote one before a TLC run's exit code was its verdict: exit 0 whatever TLC found.
  await mkdir(dirname(receipt), { recursive: true });
  await writeFile(receipt, JSON.stringify({ backend: "tla", tool: "tlc", exitCode: 0, worktree: await worktreeState(root), targets: [{ path: "models/tla/Handshake", folder: true }], at }));
  assert.match((await progress(root, "record", "refunds", "proved")).err, /no run of pdd-kit tool tla tlc is recorded/);
  assert.ok(await issueReceipt(root, "tla", "tlc", 1, [{ path: "models/tla/Handshake", folder: true }]));
  assert.match((await progress(root, "record", "refunds", "proved")).err, /the last run of pdd-kit tool tla tlc failed \(exit 1\)/);
  assert.ok(await issueReceipt(root, "tla", "tlc", 0, [{ path: "models/tla/Handshake", folder: true }]));
  const proved = await progress(root, "record", "refunds", "proved");
  assert.equal(proved.code, 0, proved.err);
});

test("proved takes the passing runs of each set of targets together, and a later run of the same targets replaces the earlier", native, async t => {
  const root = await project(t, true);
  for (const crate of ["a", "b"]) {
    await mkdir(join(root, "crates", crate, "src"), { recursive: true });
    await writeFile(join(root, "crates", crate, "src", "lib.rs"), `fn ${crate}() {}\n`);
  }
  await planLinking(root, "refunds", ["crates/a/src/lib.rs", "crates/b/src/lib.rs"]);
  await seed(root, planAt("refunds", "prove.repair"));
  assert.ok(await issueReceipt(root, "verus", "trust", 0, [{ path: "crates/a", folder: true }]));
  assert.ok(await issueReceipt(root, "verus", "trust", 0, [{ path: "crates/b", folder: true }]));
  assert.ok(await issueReceipt(root, "verus", "trust", 1, [{ path: "crates/b", folder: true }]));
  const refused = await progress(root, "record", "refunds", "proved");
  assert.equal(refused.code, 1, refused.out);
  assert.equal(refused.err, "proved wasn't recorded: proved needs a passing run of pdd-kit tool verus trust covering: crates/b/src/lib.rs.\n");
  // The same targets named twice are the same set, whose run replaces the earlier one.
  assert.ok(await issueReceipt(root, "verus", "trust", 0, [{ path: "crates/b", folder: true }, { path: "crates/b", folder: true }]));
  assert.equal((await readReceipt(root, "verus", "trust"))!.runs.length, 2);
  const proved = await progress(root, "record", "refunds", "proved");
  assert.equal(proved.code, 0, proved.err);
});

test("proved needs a plan whose formal specs link the files it proves", native, async t => {
  const root = await project(t, true);
  await seed(root, planAt("refunds", "prove.repair"));
  assert.ok(await issueReceipt(root, "verus", "trust", 0, [{ path: "", folder: true }]));
  const missing = await progress(root, "record", "refunds", "proved");
  assert.equal(missing.code, 1);
  assert.match(missing.err, /pdd-kit can't read \.pdd-kit\/plans\/refunds\/plan\.md, whose formal specs link the files the proof is of/);
  await planLinking(root, "refunds", []);
  assert.match((await progress(root, "record", "refunds", "proved")).err, /plan\.md's formal specs link no file of the project, so pdd-kit can't tell which files the proof ran on: link each file the plan proves/);
});

test("a gate's run is bound to what it was given to check: its files, Verus's crate, TLC's spec's folder, and nothing outside the project", () => {
  const helpOf = (backend: string, tool: string) => {
    const help = (registry.find(entry => entry.id === backend)!.tools as Record<string, { help?: ToolHelp | ((backendId: string) => ToolHelp) }>)[tool]!.help!;
    return typeof help === "function" ? help(backend) : help;
  };
  const root = resolve("/p");
  const src = join(root, "src");
  assert.deepEqual(checkedTargets("lemmascript", "trust", ["--root", "x", "a.ts", "b.test.ts"], helpOf("lemmascript", "trust"), src, root),
    [{ path: "src/a.ts", folder: false }, { path: "src/b.test.ts", folder: false }], "the files, never an option's value");
  assert.deepEqual(checkedTargets("lemmascript", "trust", ["../../etc/a.ts", resolve("/elsewhere/b.ts"), "."], helpOf("lemmascript", "trust"), root, root), [], "nothing outside the project, and no file at its top");
  assert.deepEqual(checkedTargets("pulse-c", "trust", ["--run", "out", "ring.c"], helpOf("pulse-c", "trust"), root, root), [{ path: "ring.c", folder: false }]);
  assert.deepEqual(checkedTargets("verus", "trust", ["--crate", "crates/k", "--files", "src/a.rs"], helpOf("verus", "trust"), root, root), [{ path: "crates/k", folder: true }]);
  assert.deepEqual(checkedTargets("verus", "trust", [], helpOf("verus", "trust"), src, root), [{ path: "src", folder: true }], "the crate it ran in");
  assert.deepEqual(checkedTargets("verus", "trust", [], helpOf("verus", "trust"), root, root), [{ path: "", folder: true }], "the project's top");
  assert.deepEqual(checkedTargets("tla", "tlc", ["models/tla/H/MCH.tla", "-workers", "2"], helpOf("tla", "tlc"), root, root), [{ path: "models/tla/H", folder: true }]);
  // TLC's own reading of its arguments names the spec, never --config's value, and the run is bound only when the
  // configuration TLC read is the project's too, so the files' fingerprint covers it.
  assert.deepEqual(checkedTargets("tla", "tlc", ["--config", "other/MC.tla", "models/tla/H/MCH.tla"], helpOf("tla", "tlc"), root, root), [{ path: "models/tla/H", folder: true }], "the spec, not a configuration named like one");
  assert.deepEqual(checkedTargets("tla", "tlc", ["--config", "models/tla/cfg/MCH.cfg", "models/tla/H/MCH.tla"], helpOf("tla", "tlc"), root, root), [{ path: "models/tla/H", folder: true }], "a configuration of the project elsewhere");
  assert.deepEqual(checkedTargets("tla", "tlc", ["--config", resolve("/elsewhere/MCH.cfg"), "models/tla/H/MCH.tla"], helpOf("tla", "tlc"), root, root), [], "a configuration outside the project binds nothing");
  assert.deepEqual(checkedTargets("tla", "tlc", ["--config", "../MCH.cfg", "models/tla/H/MCH.tla"], helpOf("tla", "tlc"), root, root), [], "nor one just above it");
});

test("a run's targets bind only files the fingerprint reads: a TLC run's spec and configuration, and a file given to check, that git reads as files", { skip: needsNativeAddon || process.platform === "win32" }, async t => {
  const root = await project(t, true);
  const helpOf = (backend: string, tool: string) => {
    const help = (registry.find(entry => entry.id === backend)!.tools as Record<string, { help?: ToolHelp | ((backendId: string) => ToolHelp) }>)[tool]!.help!;
    return typeof help === "function" ? help(backend) : help;
  };
  const model = join(root, "models", "tla", "H");
  await mkdir(model, { recursive: true });
  await writeFile(join(model, "MCH.tla"), "---- MODULE MCH ----\n====\n");
  await writeFile(join(model, "MCH.cfg"), "INIT Init\n");
  const tlc = () => receiptTargets("tla", "tlc", ["models/tla/H/MCH.tla"], helpOf("tla", "tlc"), root, root);
  assert.deepEqual(await tlc(), [{ path: "models/tla/H", folder: true }], "both files git reads");
  assert.deepEqual(await receiptTargets("tla", "tlc", ["models/tla/H/MCH.tla", "-config", "models/tla/H/MCH.cfg"], helpOf("tla", "tlc"), root, root), [], "TLC's own -config, which tla tlc refuses, binds nothing");
  await writeFile(join(root, ".gitignore"), "*.cfg\n");
  assert.deepEqual(await tlc(), [], "a configuration git ignores binds nothing");
  await writeFile(join(root, ".gitignore"), "");
  await writeFile(join(root, "real.cfg"), "INIT Init\n");
  await rm(join(model, "MCH.cfg"));
  await symlink(join(root, "real.cfg"), join(model, "MCH.cfg"));
  assert.deepEqual(await tlc(), [], "nor a configuration that is a link, whose target the fingerprint doesn't read");
  await writeFile(join(root, "kept.ts"), "export const a = 1;\n");
  await writeFile(join(root, "ignored.ts"), "export const b = 1;\n");
  await writeFile(join(root, ".gitignore"), "ignored.ts\n");
  assert.deepEqual(await receiptTargets("lemmascript", "trust", ["kept.ts", "ignored.ts"], helpOf("lemmascript", "trust"), root, root), [{ path: "kept.ts", folder: false }], "a file git ignores binds nothing");
});

test("a file reached through a folder that is a link binds nothing, though git still lists it", { skip: needsNativeAddon || process.platform === "win32" }, async t => {
  const root = await project(t, true);
  const helpOf = (backend: string, tool: string) => {
    const help = (registry.find(entry => entry.id === backend)!.tools as Record<string, { help?: ToolHelp | ((backendId: string) => ToolHelp) }>)[tool]!.help!;
    return typeof help === "function" ? help(backend) : help;
  };
  const model = join(root, "models", "tla", "H");
  await mkdir(model, { recursive: true });
  await writeFile(join(model, "Main.tla"), "---- MODULE Main ----\n====\n");
  await writeFile(join(model, "Main.cfg"), "INIT Init\n");
  execFileSync("git", ["-C", root, "add", "models"]);
  const tlc = () => receiptTargets("tla", "tlc", ["models/tla/H/Main.tla"], helpOf("tla", "tlc"), root, root);
  assert.deepEqual(await tlc(), [{ path: "models/tla/H", folder: true }]);
  // The tracked folder becomes a link to a folder outside the project: git's index still lists its files, but the
  // fingerprint reads only the link's text, so what TLC reads there could change unseen.
  const outside = temporary("pdd-kit-outside-model-");
  t.after(() => rm(outside, { recursive: true, force: true }));
  await writeFile(join(outside, "Main.tla"), "---- MODULE Main ----\n====\n");
  await writeFile(join(outside, "Main.cfg"), "INIT Init\n");
  await rm(model, { recursive: true });
  await symlink(outside, model, "dir");
  assert.deepEqual(await tlc(), [], "a folder that is a link binds nothing");
});

test("proved needs each file the plan proves to be one the fingerprint reads, never a link", { skip: needsNativeAddon || process.platform === "win32" }, async t => {
  const root = await project(t, true);
  // A file git ignores is no file of the project the plan's links name; a link is one, whose target the fingerprint doesn't read.
  await writeFile(join(root, "real.rs"), "fn f() {}\n");
  await rm(join(root, "lib.rs"));
  await symlink("real.rs", join(root, "lib.rs"));
  await planLinking(root, "refunds", ["lib.rs"]);
  await seed(root, planAt("refunds", "prove.repair"));
  assert.ok(await issueReceipt(root, "verus", "trust", 0, [{ path: "", folder: true }]));
  const refused = await progress(root, "record", "refunds", "proved");
  assert.equal(refused.code, 1, refused.out);
  assert.match(refused.err, /lib\.rs isn't among the files whose fingerprint shows a run current \(git ignores it, or it is a link\)/);
});

test("a receipt is left only in a project that keeps a progress record", native, async t => {
  const root = await project(t, true);
  assert.equal(await issueReceipt(root, "verus", "trust", 0), false);
});

test("setup.ready needs a passing ready check through pdd-kit", native, async t => {
  const root = await project(t, true);
  assert.equal((await progress(root, "record", "--setup", "verus", "setup.install")).out, "⊢ PDD · Setting up Verus: installing it\n");
  const refused = await progress(root, "record", "--setup", "verus", "setup.ready");
  assert.match(refused.err, /run pdd-kit tool verus ready, and record setup\.ready once it passes/);
  await issueReceipt(root, "verus", "ready", 0);
  assert.equal((await progress(root, "record", "--setup", "verus", "setup.ready")).out, "⊢ PDD · Verus is set up\n");
  assert.equal((await progress(root, "record", "--setup", "nope", "setup.ready")).code, 2);
});

test("inline work shows as a quick check until it is done", native, async t => {
  const root = await project(t);
  assert.equal((await progress(root, "record", "--quick", "quick.checking", "--note", "proving clamp()")).out, "⊢ PDD · quick check · proving clamp()\n");
  assert.equal((await progress(root, "record", "--quick", "quick.done")).out, "⊢ PDD · No verification in progress\n");
});

test("declared plans keep their order, and the line counts them", native, async t => {
  const root = await project(t);
  assert.equal((await progress(root, "plans", "refunds", "ledger", "payouts")).out, "⊢ PDD refunds (1 of 3) ░░░░░░░░░░░░ 0% · Not started\n");
  assert.equal((await progress(root, "record", "ledger", "plan.spec")).out, "⊢ PDD ledger (2 of 3) ▓▓░░░░░░░░░░ 19% · Writing the contracts · Next: check them\n");
  assert.equal((await progress(root, "plans", "Bad Slug")).code, 2);
});

test("show --format json carries the line, the checklist, who the run waits on and the record", native, async t => {
  const root = await project(t);
  await seed(root, planAt("refunds", "plan.intent-review"));
  const shown = JSON.parse((await progress(root, "show", "--format", "json")).out) as { line: string; waitingOn: string; checklist: string[] };
  assert.equal(shown.waitingOn, "you");
  assert.equal(shown.line, "⊢ PDD refunds ▓▓▓▓▓░░░░░░░ 44% · Waiting for you: does the plan say what you meant?");
  assert.equal(shown.checklist[0], "refunds · 44% done");
});

test("show's checklist ends by saying it is what pdd-kit recorded on this machine, and that CI's trust gate decides", native, async t => {
  const root = await project(t);
  await seed(root, planAt("refunds", "plan.intent-review"));
  const lines = (await progress(root, "show", "--format", "checklist", "--width", "60")).out.split("\n");
  assert.deepEqual(lines.slice(-4), ["", "Recorded by pdd-kit on this machine. CI's trust gate decides", "what's proven.", ""]);
  assert.equal((await progress(root, "show")).out.split("\n").length, 2, "the status line stays one line");
  assert.equal(JSON.parse((await progress(root, "show", "--format", "json")).out).checklist.at(-1), "  ○ Build and CI check the proof             to do", "JSON carries the checklist alone");
});

test("a command or a backend named like one of every object's own properties is no command and has no title", native, async t => {
  const root = await project(t);
  for (const name of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
    for (const args of [[name], [name, "--help"]]) {
      const ran = await progress(root, ...args);
      assert.equal(ran.code, 2, `${args.join(" ")}: ${ran.out}${ran.err}`);
      assert.equal(ran.err, `pdd-kit tool progress has no command "${name}": its commands are record, ref, plans, show, open, status-line and hook.\nRun pdd-kit tool progress --help for what each does.\n`);
    }
  }
  await seed(root, { version: 1, setup: [{ backend: "constructor", step: "setup.install", at }], plans: [], active: { kind: "setup", backend: "constructor" } });
  assert.equal((await progress(root, "show")).out, "⊢ PDD · Setting up constructor: installing it\n");
});

test("progress and ready can't be shadowed: no backend is named for a pdd-kit tool command, and none has a ready tool", () => {
  for (const backend of registry) {
    assert.ok(!["backend", "plan", "env", "progress"].includes(backend.id), backend.id);
    assert.ok(!Object.hasOwn(backend.tools, "ready") && !Object.hasOwn(backend.tools, "knowledge"), backend.id);
  }
});

test("ship.done needs each gate backend's trust gate to be current", native, async t => {
  const root = await project(t, true);
  await seed(root, planAt("refunds", "ship.ci"));
  const refused = await progress(root, "record", "refunds", "ship.done");
  assert.equal(refused.code, 1);
  assert.match(refused.err, /the project's trust gate for verus is missing: run pdd-kit tool verus trust-gate --check for what to do/);
});

test("a display draws the record's line, redraws it when the record changes with no tool event, and clears it when stopped", native, async t => {
  const root = await project(t);
  const status: (string | undefined)[] = [];
  let drawn: () => void = () => {};
  const firstLine = new Promise<void>(done => void (drawn = done));
  const display = progressDisplay();
  t.after(() => display.stop());
  await display.start(root, { setStatus: (_key, text) => { status.push(text); if (text !== undefined) drawn(); } });
  assert.equal(status.at(-1), undefined, "a project with no record shows nothing");
  await progress(root, "record", "refunds", "plan.intent");
  await firstLine;
  assert.equal(status.at(-1), "⊢ PDD refunds ▓░░░░░░░░░░░ 6% · Working out what it should do · Next: choose how to check it");
  display.stop();
  assert.equal(status.at(-1), undefined);
});

const plainHost = { measure: (text: string) => [...text].length, fit: (text: string, width: number) => [...text].slice(0, width).join("") };

test("the panel follows the record while open and closes on Esc, and only on Esc", native, async t => {
  const root = await project(t);
  await progress(root, "record", "refunds", "plan.spec");
  let renders = 0;
  let wake: () => void = () => {};
  const rendered = () => new Promise<void>(done => void (wake = done));
  let closed = false;
  let first = rendered();
  const panel = progressPanel(root, { ...plainHost, requestRender: () => { renders++; wake(); }, close: () => void (closed = true), isClose: data => data === "\x1b" });
  t.after(() => panel.dispose());
  await first;
  assert.ok(panel.render(80).some(line => line.includes("● Contracts written and checked")));
  assert.match(panel.render(80)[0]!, /^╭─ PDD Kit · refunds · 19% ─+╮$/);
  first = rendered();
  await progress(root, "record", "refunds", "plan.check");
  await first;
  assert.ok(renders >= 2);
  assert.equal(panel.handleInput("q"), false);
  assert.equal(closed, false);
  assert.equal(panel.handleInput("\x1b"), true);
  assert.equal(closed, true);
});

test("the files' fingerprint follows their content: a touched file keeps it; an edit, a new file or a removed one changes it; .pdd-kit never does", native, async t => {
  const root = await project(t, true);
  execFileSync("git", ["-C", root, "add", "."]);
  execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base"]);
  const base = await worktreeState(root);
  assert.match(base ?? "", /^[0-9a-f]{64}$/);
  await utimes(join(root, "lib.rs"), new Date(2001, 1, 1), new Date(2001, 1, 1));
  assert.equal(await worktreeState(root), base, "a new timestamp on the same content");
  await mkdir(join(root, ".pdd-kit", "plans", "p"), { recursive: true });
  await writeFile(join(root, ".pdd-kit", "plans", "p", "plan.md"), "# a plan\n");
  assert.equal(await worktreeState(root), base, "plans and state are left out");
  await writeFile(join(root, "lib.rs"), "fn f() { 1 }\n");
  const edited = await worktreeState(root);
  assert.notEqual(edited, base);
  await writeFile(join(root, "lib.rs"), "fn f() {}\n");
  assert.equal(await worktreeState(root), base, "the same content again");
  await writeFile(join(root, "new.rs"), "fn g() {}\n");
  assert.notEqual(await worktreeState(root), base);
  await rm(join(root, "new.rs"));
  await rm(join(root, "lib.rs"));
  assert.notEqual(await worktreeState(root), base);
  assert.equal(await worktreeState(await project(t)), undefined, "a folder outside git has none");
});

test("a link is fingerprinted as git stores it, by its target's text, and a link put where a file was changes the fingerprint", { skip: needsNativeAddon || process.platform === "win32" }, async t => {
  const root = await project(t, true);
  await symlink("lib.rs", join(root, "link"));
  execFileSync("git", ["-C", root, "add", "."]);
  execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base"]);
  const base = await worktreeState(root);
  await rm(join(root, "link"));
  await symlink("elsewhere", join(root, "link"));
  assert.notEqual(await worktreeState(root), base);
  await rm(join(root, "link"));
  await symlink("lib.rs", join(root, "link"));
  assert.equal(await worktreeState(root), base, "the restored link hashes to the id git stored for it");
  await rm(join(root, "lib.rs"));
  await symlink("/etc/hostname", join(root, "lib.rs"));
  assert.notEqual(await worktreeState(root), base, "a link where a file was is read as a link, never followed");
});

test("a link put where a file was, whose target's text is the file's content, changes the fingerprint: each entry is named with its mode", { skip: needsNativeAddon || process.platform === "win32" }, async t => {
  const root = await project(t, true);
  await writeFile(join(root, "named"), "lib.rs");
  execFileSync("git", ["-C", root, "add", "."]);
  execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base"]);
  const base = await worktreeState(root);
  await rm(join(root, "named"));
  await symlink("lib.rs", join(root, "named"));
  assert.notEqual(await worktreeState(root), base, "a link and a file holding its target's text are told apart");
  await rm(join(root, "named"));
  await writeFile(join(root, "named"), "lib.rs");
  await chmod(join(root, "named"), 0o755);
  assert.notEqual(await worktreeState(root), base, "so are a file and the same file made executable");
});

test("a changed file that can't be read leaves the files with no fingerprint, never one that hides its content", { skip: needsNativeAddon || process.platform === "win32" || process.getuid?.() === 0 }, async t => {
  const root = await project(t, true);
  execFileSync("git", ["-C", root, "add", "."]);
  execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base"]);
  await writeFile(join(root, "lib.rs"), "fn f() { 1 }\n");
  await chmod(join(root, "lib.rs"), 0o000);
  assert.equal(await worktreeState(root), undefined);
});

test("a changed file reached through a link to a folder elsewhere is never read: the files then have no fingerprint", { skip: needsNativeAddon || process.platform === "win32" }, async t => {
  const root = await project(t, true);
  await mkdir(join(root, "src"));
  await writeFile(join(root, "src", "a.rs"), "fn a() {}\n");
  execFileSync("git", ["-C", root, "add", "."]);
  execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base"]);
  const elsewhere = temporary("pdd-kit-progress-elsewhere-");
  t.after(() => rm(elsewhere, { recursive: true, force: true }));
  await writeFile(join(elsewhere, "a.rs"), "fn elsewhere() {}\n");
  await rm(join(root, "src"), { recursive: true });
  await symlink(elsewhere, join(root, "src"));
  // git lists src/a.rs as changed, comparing through the link; reading it would read the file elsewhere.
  assert.equal(await worktreeState(root), undefined);
});

test("the fingerprint is the project's own: git's repository variables and its file monitor are never taken from the caller", native, async t => {
  const root = await project(t, true);
  execFileSync("git", ["-C", root, "add", "."]);
  execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base"]);
  const base = await worktreeState(root);
  const other = await project(t, true);
  await writeFile(join(other, "lib.rs"), "fn other() {}\n");
  await writeFile(join(other, "extra.rs"), "fn extra() {}\n");
  execFileSync("git", ["-C", other, "add", "."]);
  execFileSync("git", ["-C", other, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "other"]);
  const saved = { dir: process.env.GIT_DIR, index: process.env.GIT_INDEX_FILE };
  t.after(() => {
    for (const [name, value] of [["GIT_DIR", saved.dir], ["GIT_INDEX_FILE", saved.index]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  process.env.GIT_DIR = join(other, ".git");
  assert.equal(await worktreeState(root), base, "GIT_DIR naming another repository");
  delete process.env.GIT_DIR;
  process.env.GIT_INDEX_FILE = join(other, ".git", "index");
  assert.equal(await worktreeState(root), base, "GIT_INDEX_FILE naming another index");
  delete process.env.GIT_INDEX_FILE;
  const marker = join(other, "fsmonitor-ran");
  const hook = join(other, "fsmonitor.sh");
  await writeFile(hook, `#!/bin/sh\ntouch '${marker}'\nexit 1\n`, { mode: 0o755 });
  if (process.platform !== "win32") {
    execFileSync("git", ["-C", root, "config", "core.fsmonitor", hook]);
    await writeFile(join(root, "lib.rs"), "fn f() { 2 }\n");
    await worktreeState(root);
    assert.ok(!existsSync(marker), "the repository's file monitor never runs");
  }
});

test("a project reached through a link above it, as macOS's /var is, reads its record; a link at .pdd-kit is still refused", { skip: noLinks }, async t => {
  const outer = temporary("pdd-kit-progress-linked-parent-");
  t.after(() => rm(outer, { recursive: true, force: true }));
  const root = join(outer, "real", "project");
  await mkdir(join(root, ".pdd-kit", "state"), { recursive: true });
  await writeFile(progressFile(root), JSON.stringify(planAt("refunds", "plan.spec")));
  await symlink(join(outer, "real"), join(outer, "linked"), "dir");
  const linked = join(outer, "linked", "project");
  assert.deepEqual((await readProgress(linked)).plans.map(plan => plan.slug), ["refunds"]);
  assert.equal(await keepsProgress(linked), true);
  const shown = await progress(linked, "show");
  assert.equal(shown.code, 0, shown.err);
  assert.match(shown.out, /refunds/);
  await rm(join(root, ".pdd-kit"), { recursive: true });
  await mkdir(join(outer, "elsewhere", "state"), { recursive: true });
  await writeFile(join(outer, "elsewhere", "state", "progress.json"), JSON.stringify(planAt("refunds", "plan.spec")));
  await symlink(join(outer, "elsewhere"), join(root, ".pdd-kit"), "dir");
  await assert.rejects(readProgress(linked), RecordUnreadable, "a link at .pdd-kit, below the project's root");
});

test("a record, a receipt or a plan file reached through a link is never read: each read takes the project's own files only", { skip: noLinks }, async t => {
  const root = await project(t, true);
  const elsewhere = temporary("pdd-kit-progress-elsewhere-");
  t.after(() => rm(elsewhere, { recursive: true, force: true }));
  // A record and a passing receipt elsewhere, as one committed in the project could point at.
  await mkdir(join(elsewhere, "state", "receipts"), { recursive: true });
  await writeFile(join(elsewhere, "state", "progress.json"), JSON.stringify({ version: 1, setup: [], plans: [] }));
  await writeFile(join(elsewhere, "state", "receipts", "verus-trust.json"), JSON.stringify({ backend: "verus", tool: "trust", exitCode: 0, worktree: await worktreeState(root), at }));
  await mkdir(join(root, ".pdd-kit", "state", "receipts"), { recursive: true });
  await symlink(join(elsewhere, "state", "progress.json"), progressFile(root), "file");
  await assert.rejects(readProgress(root), RecordUnreadable, "a record that is a link");
  await rm(progressFile(root));
  await symlink(join(elsewhere, "state", "receipts", "verus-trust.json"), join(root, ".pdd-kit", "state", "receipts", "verus-trust.json"), "file");
  assert.equal(await readReceipt(root, "verus", "trust"), undefined, "a receipt that is a link");
  assert.equal(await readReceipt(root, "../../../elsewhere", "trust"), undefined, "a receipt named outside the receipts folder");
  // The whole .pdd-kit folder a link: no record, no receipt, and the project keeps no progress.
  await rm(join(root, ".pdd-kit"), { recursive: true });
  await mkdir(join(elsewhere, "plans", "refunds"), { recursive: true });
  await writeFile(join(elsewhere, "plans", "refunds", "plan.md"), "# a plan elsewhere\n");
  await symlink(elsewhere, join(root, ".pdd-kit"), "dir");
  await assert.rejects(readProgress(root), RecordUnreadable, "a record behind a linked .pdd-kit");
  assert.equal(await readReceipt(root, "verus", "trust"), undefined, "a receipt behind a linked .pdd-kit");
  assert.equal(await keepsProgress(root), false, "a linked .pdd-kit keeps no progress");
  // A plan file that is a link is no plan to approve.
  await rm(join(root, ".pdd-kit"));
  await mkdir(join(root, ".pdd-kit", "plans", "refunds"), { recursive: true });
  await symlink(join(elsewhere, "plans", "refunds", "plan.md"), join(root, ".pdd-kit", "plans", "refunds", "plan.md"), "file");
  await progress(root, "record", "refunds", "plan.write");
  const linked = await progress(root, "record", "refunds", "plan.ready");
  assert.equal(linked.code, 1);
  assert.match(linked.err, /plan\.md (can't be read|to approve)/);
});

test("the state folder takes a write only at a name of its own, and ignores everything in it in git whatever its .gitignore held", native, async t => {
  const root = await project(t, true);
  await mkdir(join(root, ".pdd-kit", "state"), { recursive: true });
  await assert.rejects(writeState(root, join("..", "..", "pwned.txt"), "hijacked\n"), /isn't a name in the state folder/);
  await assert.rejects(writeState(root, join(root, "pwned.txt"), "hijacked\n"), /isn't a name in the state folder/);
  assert.ok(!existsSync(join(root, "pwned.txt")), "nothing is written outside the state folder");
  // A write there makes the folder ignore itself, as a record does.
  assert.equal(await writeState(root, join("receipts", "verus-trust.json"), "{}\n"), true);
  assert.equal(await readFile(join(root, ".pdd-kit", "state", ".gitignore"), "utf8"), "*\n");
  // A .gitignore that ignores less, or nothing, is made to ignore everything again.
  for (const held of ["", "!*\n", "progress.json\n"]) {
    await writeFile(join(root, ".pdd-kit", "state", ".gitignore"), held);
    await progress(root, "record", "refunds", "plan.spec");
    assert.equal(await readFile(join(root, ".pdd-kit", "state", ".gitignore"), "utf8"), "*\n", JSON.stringify(held));
    assert.equal(execFileSync("git", ["-C", root, "status", "--porcelain", "--", ".pdd-kit"], { encoding: "utf8" }), "", `${JSON.stringify(held)}: nothing in the state folder shows in git`);
  }
});

test("git's index reads entry by entry, and an entry of another shape is unread", () => {
  const sha = "a".repeat(40);
  assert.deepEqual(readIndexEntries(`100644 ${sha} 0\tsrc/a b.rs\u0000120000 ${"b".repeat(64)} 2\tlink\0`).records, [
    { mode: "100644", object: sha, stage: "0", path: "src/a b.rs" },
    { mode: "120000", object: "b".repeat(64), stage: "2", path: "link" },
  ]);
  assert.equal(readIndexEntries(`100644 ${sha} 0 no tab\0`).unread.length, 1);
  assert.equal(readIndexEntries(`100644 ${sha} 0\tcut`).unread.length, 1);
});
