import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { pluginRoot, skip, world } from "./world.ts";

// A run that is killed partway (a crash, a closed terminal) must leave what the next setup or uninstall finishes from,
// and must never make setup take as its own what it can't tell it made: only a command that succeeded in the same run
// makes an integration setup's. Each test kills a run in a child process at a step a fake agent names, then runs setup
// or uninstall again.

type World = ReturnType<typeof world>;
const record = (w: World) => {
  const path = join(w.home, ".pdd-kit", "setup.json");
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>) : {};
};
/** Runs a fake agent's command by hand, as the person would. */
const byHand = (w: World, program: string, ...args: string[]) => assert.equal(spawnSync(join(w.bin, program), args, { env: w.env }).status, 0);
const power = (w: World) => join(w.home, ".kiro", "powers", "installed", "pdd-kit");
const kiroStopped = /stopped while it changed Kiro CLI's power named pdd-kit, so setup can't tell whether this one is PDD Kit's\. If it is, remove it with `kiro-cli powers uninstall pdd-kit`/;
const exactCopies = (w: World) => writeFileSync(join(w.state, "kiro-exact"), "");
const identicalPowerByHand = (w: World) => {
  mkdirSync(join(power(w), ".."), { recursive: true });
  cpSync(pluginRoot("kiro-cli"), power(w), { recursive: true });
};
const ampSettings = (w: World) => join(w.home, ".config", "amp", "settings.json");
const pldbUrl = "https://pldb.kirancodes.me/mcp";
const ampStopped = /stopped while it changed Amp's pldb server, so setup can't tell whether this one is PDD Kit's\. If it is, remove it with `amp mcp remove pldb`/;
const pldbByHand = (w: World, server: unknown) => {
  mkdirSync(join(w.home, ".config", "amp"), { recursive: true });
  writeFileSync(ampSettings(w), JSON.stringify({ "amp.mcpServers": { pldb: server } }));
};
const hasPldb = (w: World) => existsSync(ampSettings(w)) && readFileSync(ampSettings(w), "utf8").includes("pldb");

test("a power Kiro CLI installed in a setup killed before it returned stays, setup and uninstall say how to remove it, and setup installs it again after", { skip }, async () => {
  const w = world(["kiro-cli"]);
  exactCopies(w);
  w.killAfter("powers-install");
  assert.equal(w.inChild("setup", "--agents", "kiro").signal, "SIGKILL");
  assert.ok(existsSync(power(w)));
  const again = await w.setup("--agents", "kiro");
  assert.equal(again.status, 1, again.out);
  assert.match(again.out, kiroStopped);
  const kept = await w.uninstall(["--yes"]);
  assert.match(kept.out, kiroStopped);
  assert.ok(existsSync(power(w)));
  assert.ok(!w.calls().includes("kiro-cli powers uninstall pdd-kit"), w.calls().join("\n"));
  byHand(w, "kiro-cli", "powers", "uninstall", "pdd-kit");
  assert.equal((await w.setup("--agents", "kiro")).status, 0);
  assert.equal((await w.uninstall(["--yes"])).status, 0);
  assert.ok(!existsSync(power(w)));
});

test("a power identical to setup's, copied in by hand after a setup killed before Kiro CLI ran, stays, and setup and uninstall say how to remove it", { skip }, async () => {
  const w = world(["kiro-cli"]);
  w.killAfter("before-powers-install");
  assert.equal(w.inChild("setup", "--agents", "kiro").signal, "SIGKILL");
  identicalPowerByHand(w);
  const again = await w.setup("--agents", "kiro");
  assert.equal(again.status, 1, again.out);
  assert.match(again.out, kiroStopped);
  assert.match((await w.uninstall(["--yes"])).out, kiroStopped);
  assert.ok(existsSync(power(w)));
  assert.ok(!w.calls().includes("kiro-cli powers uninstall pdd-kit"), w.calls().join("\n"));
});

test("a setup killed before Kiro CLI ran leaves a claim the next uninstall drops when no power is there", { skip }, async () => {
  const w = world(["kiro-cli"]);
  w.killAfter("before-powers-install");
  assert.equal(w.inChild("setup", "--agents", "kiro").signal, "SIGKILL");
  assert.equal((await w.uninstall(["--yes"])).status, 0);
  assert.equal(record(w).kiroPending, undefined);
  identicalPowerByHand(w);
  assert.match((await w.setup("--agents", "kiro")).out, /setup didn't install/);
});

test("an uninstall killed right after Kiro CLI removed the power leaves no record that a power copied in later matches", { skip }, async () => {
  const w = world(["kiro-cli"]);
  exactCopies(w);
  assert.equal((await w.setup("--agents", "kiro")).status, 0);
  w.killAfter("powers-uninstall");
  assert.equal(w.inChild("uninstall", "--yes").signal, "SIGKILL");
  assert.equal(record(w).kiroPower, undefined);
  identicalPowerByHand(w);
  assert.match((await w.uninstall(["--yes"])).out, kiroStopped);
  assert.ok(existsSync(power(w)));
});

test("a Kiro CLI install that fails records no power and leaves no claim", { skip }, async () => {
  const w = world(["kiro-cli"]);
  writeFileSync(join(w.state, "fail-powers-install"), "");
  assert.equal((await w.setup("--agents", "kiro")).status, 1);
  assert.equal(record(w).kiroPending, undefined);
  assert.equal(record(w).kiroPower, undefined);
});

test("an uninstall killed at a later agent keeps what it recorded for the agents before it", { skip }, async () => {
  const w = world(["kiro-cli", "amp"]);
  assert.equal((await w.setup()).status, 0);
  w.killAfter("before-mcp-remove");
  assert.equal(w.inChild("uninstall", "--yes").signal, "SIGKILL");
  assert.ok(!existsSync(power(w)));
  assert.equal(record(w).kiroPower, undefined);
  assert.equal(record(w).kiroPending, undefined);
});

test("a pldb server Amp added in a setup killed before it returned stays, uninstall says how to remove it, and setup adds it again after", { skip }, async () => {
  const w = world(["amp"]);
  w.killAfter("mcp-add");
  assert.equal(w.inChild("setup", "--agents", "amp").signal, "SIGKILL");
  assert.ok(hasPldb(w));
  assert.match((await w.setup("--agents", "amp")).out, ampStopped);
  assert.match((await w.uninstall(["--yes"])).out, ampStopped);
  assert.ok(!w.calls().includes("amp mcp remove pldb"), w.calls().join("\n"));
  assert.ok(hasPldb(w));
  byHand(w, "amp", "mcp", "remove", "pldb");
  assert.equal((await w.setup("--agents", "amp")).status, 0);
  assert.equal((await w.uninstall(["--yes"])).status, 0);
  assert.ok(!hasPldb(w));
});

test("a pldb server identical to setup's, added by hand after a setup killed before Amp ran, stays, and uninstall says how to remove it", { skip }, async () => {
  const w = world(["amp"]);
  w.killAfter("before-mcp-add");
  assert.equal(w.inChild("setup", "--agents", "amp").signal, "SIGKILL");
  pldbByHand(w, { url: pldbUrl });
  assert.match((await w.uninstall(["--yes"])).out, ampStopped);
  assert.ok(!w.calls().includes("amp mcp remove pldb"), w.calls().join("\n"));
  assert.ok(hasPldb(w));
});

test("a pldb server with settings of its own, added by hand after a setup killed before Amp ran, stays, and the claim is dropped", { skip }, async () => {
  const w = world(["amp"]);
  w.killAfter("before-mcp-add");
  assert.equal(w.inChild("setup", "--agents", "amp").signal, "SIGKILL");
  pldbByHand(w, { url: pldbUrl, headers: { Authorization: "Bearer mine" } });
  assert.equal((await w.uninstall(["--yes"])).status, 0);
  assert.ok(!w.calls().includes("amp mcp remove pldb"), w.calls().join("\n"));
  assert.match(readFileSync(ampSettings(w), "utf8"), /Bearer mine/);
  assert.equal(record(w).ampPending, undefined);
});

test("a setup killed before Amp added pldb leaves a claim uninstall drops when no server is there, and a pldb added later by hand stays", { skip }, async () => {
  const w = world(["amp"]);
  w.killAfter("before-mcp-add");
  assert.equal(w.inChild("setup", "--agents", "amp").signal, "SIGKILL");
  assert.ok(!hasPldb(w));
  assert.equal((await w.uninstall(["--yes"])).status, 0);
  assert.equal(record(w).ampPending, undefined);
  pldbByHand(w, { url: pldbUrl });
  assert.equal((await w.uninstall(["--yes"])).status, 0);
  assert.ok(!w.calls().includes("amp mcp remove pldb"), w.calls().join("\n"));
  assert.ok(hasPldb(w));
});

test("a saved pldb claim is dropped when Amp holds a pldb server with another URL", { skip }, async () => {
  const w = world(["amp"]);
  w.killAfter("before-mcp-add");
  assert.equal(w.inChild("setup", "--agents", "amp").signal, "SIGKILL");
  pldbByHand(w, { url: "https://example.com/mcp" });
  assert.equal((await w.setup("--agents", "amp")).status, 0);
  assert.equal(record(w).ampPending, undefined);
  assert.equal(record(w).ampPldb, undefined);
});

for (const command of ["setup", "uninstall"] as const) {
  test(`${command} drops a saved pldb claim, and keeps the entry, when Amp's pldb entry isn't an object`, { skip }, async () => {
    const w = world(["amp"]);
    w.killAfter("before-mcp-add");
    assert.equal(w.inChild("setup", "--agents", "amp").signal, "SIGKILL");
    pldbByHand(w, null);
    const again = command === "setup" ? await w.setup("--agents", "amp") : await w.uninstall(["--yes"]);
    assert.equal(again.status, 0, again.out);
    assert.equal(record(w).ampPending, undefined);
    assert.ok(!w.calls().includes("amp mcp remove pldb"), w.calls().join("\n"));
    assert.match(readFileSync(ampSettings(w), "utf8"), /"pldb":null/);
  });
}

test("an uninstall --purge whose setup record was replaced while it asked removes neither Kiro CLI's power nor Amp's pldb server, and says why", { skip }, async () => {
  const w = world(["kiro-cli", "amp"]);
  assert.equal((await w.setup()).status, 0);
  const path = join(w.home, ".pdd-kit", "setup.json");
  const replacement = readFileSync(path, "utf8");
  const removed = await w.uninstall(["--purge"], () => {
    writeFileSync(`${path}.new`, replacement);
    renameSync(`${path}.new`, path);
    return "purge";
  });
  assert.equal(removed.status, 1, removed.out);
  assert.match(removed.out, /Kiro CLI: setup's record \S+setup\.json was replaced while uninstall asked, so uninstall changed nothing here/);
  assert.match(removed.out, /Amp: setup's record \S+setup\.json was replaced while uninstall asked, so uninstall changed nothing here/);
  assert.ok(existsSync(power(w)));
  assert.ok(hasPldb(w));
  assert.ok(!w.calls().includes("kiro-cli powers uninstall pdd-kit"), w.calls().join("\n"));
  assert.ok(!w.calls().includes("amp mcp remove pldb"), w.calls().join("\n"));
  assert.equal(readFileSync(path, "utf8"), replacement);
});

test("an uninstall that can't remove the pdd-kit command says so, and asks to run uninstall again", { skip }, async () => {
  const w = world([]);
  const bin = join(w.home, ".local", "bin");
  writeFileSync(join(bin, "pdd-kit"), "#!/bin/sh\n# Installed by PDD Kit's installer.\n");
  chmodSync(bin, 0o555);
  try {
    const removed = await w.uninstall(["--yes"]);
    assert.equal(removed.status, 1, removed.out);
    assert.match(removed.out, /couldn't remove all of the pdd-kit command[^]*Fix that, then run pdd-kit uninstall again/);
    assert.doesNotMatch(removed.out, /installer again/);
    assert.ok(existsSync(join(bin, "pdd-kit")));
  } finally {
    chmodSync(bin, 0o755);
  }
});
