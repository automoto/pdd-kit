import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { access, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { eventually, untilEvent, untilExit, untilFile } from "./support/eventually.ts";
import { removeTestFolder } from "./support/test-folders.ts";

test("eventually returns the first result that holds, however many checks that takes", async t => {
  let checks = 0;
  const seen = await eventually(() => ++checks === 5 && `on check ${checks}`, { signal: t.signal });
  assert.equal(seen, "on check 5");
  assert.equal(checks, 5);
});

test("eventually awaits a check that returns a promise", async t => {
  let ready = false;
  setImmediate(() => { ready = true; });
  assert.equal(await eventually(async () => ready, { signal: t.signal }), true);
});

test("eventually stops checking once its signal aborts, and rejects with the abort", async () => {
  const stop = new AbortController();
  let checks = 0;
  const waiting = eventually(() => { checks++; return false; }, { signal: stop.signal });
  setImmediate(() => stop.abort());
  await assert.rejects(waiting, { name: "AbortError" });
  const after = checks;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(checks, after, "no check runs after the abort");
});

test("eventually ends a check that never settles once its signal aborts", async () => {
  const stop = new AbortController();
  const waiting = eventually(() => new Promise<boolean>(() => {}), { signal: stop.signal });
  setImmediate(() => stop.abort());
  await assert.rejects(waiting, { name: "AbortError" });
  const stopping = new AbortController();
  const abortedInCheck = eventually(() => { stopping.abort(); return new Promise<boolean>(() => {}); }, { signal: stopping.signal });
  await assert.rejects(abortedInCheck, { name: "AbortError" }, "a check that aborts the signal itself ends the wait too");
});

test("untilEvent resolves with the event's arguments, and rejects when its signal aborts first", async t => {
  const emitter = new EventEmitter();
  setImmediate(() => emitter.emit("ready", 1, "two"));
  assert.deepEqual(await untilEvent(emitter, "ready", { signal: t.signal }), [1, "two"]);
  const stop = new AbortController();
  const waiting = untilEvent(emitter, "never", { signal: stop.signal });
  stop.abort();
  await assert.rejects(waiting, { name: "AbortError" });
});

test("untilExit tells how a child ended, at once when it already has", async t => {
  const child = spawn(process.execPath, ["-e", "process.exit(3)"], { stdio: "ignore" });
  assert.deepEqual(await untilExit(child, { signal: t.signal }), { code: 3, signal: null });
  assert.deepEqual(await untilExit(child, { signal: t.signal }), { code: 3, signal: null }, "a child that already ended answers at once");
  const killed = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
  killed.kill("SIGKILL");
  assert.deepEqual(await untilExit(killed, { signal: t.signal }), { code: null, signal: "SIGKILL" });
});

test("untilFile resolves once the file is there", async t => {
  const dir = await mkdtemp(join(tmpdir(), "pdd-kit-eventually-"));
  t.after(() => removeTestFolder(dir));
  const file = join(dir, "written");
  setImmediate(() => void writeFile(file, ""));
  await untilFile(file, { signal: t.signal });
  await access(file);
});
