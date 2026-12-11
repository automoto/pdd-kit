#!/usr/bin/env node
// Checks an installed release folder the way a person's agent uses it: `pdd-kit --version` names the release, and
// `pdd-kit mcp` answers an ast_grep call through the release's own native module.
//
//   node scripts/release-smoke.mjs <app folder> <version>
//
// Run it after `npm ci --omit=dev --ignore-scripts` in the folder, as the installer does.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";

import { printedTail, printedText } from "../packages/core/src/workflows/lib/printed-path.ts";

const [app, version] = process.argv.slice(2);
if (!app || !version) {
  console.error("Usage: node scripts/release-smoke.mjs <app folder> <version>");
  process.exit(2);
}
const pddKit = resolve(app, "bin", "pdd-kit.mjs");

const fail = message => {
  console.error(`release smoke: ${message}`);
  process.exit(1);
};

const versionRun = spawnSync(process.execPath, [pddKit, "--version"], { encoding: "utf8" });
if (versionRun.status !== 0 || versionRun.stdout !== `pdd-kit ${version}\n`) {
  fail(`pdd-kit --version printed ${printedText(JSON.stringify(versionRun.stdout))} (exit ${versionRun.status}), not "pdd-kit ${version}": ${printedTail(versionRun.stderr)}`);
}

const project = mkdtempSync(join(tmpdir(), "pdd-kit-release-smoke-"));
writeFileSync(join(project, "lib.rs"), "pub fn add(a: u32, b: u32) -> u32 { a + b }\n");
try {
  const server = spawn(process.execPath, [pddKit, "mcp"], { cwd: project, stdio: ["pipe", "pipe", "inherit"] });
  const answers = new Map();
  createInterface({ input: server.stdout }).on("line", line => {
    const message = JSON.parse(line);
    answers.set(message.id, message);
  });
  const exited = new Promise(resolveExit => server.on("exit", code => resolveExit(code)));
  const send = message => server.stdin.write(`${JSON.stringify(message)}\n`);
  send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "release-smoke", version } } });
  send({ jsonrpc: "2.0", method: "notifications/initialized" });
  send({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "ast_grep", arguments: { pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: ["lib.rs"] } } });
  server.stdin.end();
  const code = await exited;
  const text = answers.get(2)?.result?.content?.[0]?.text ?? "";
  if (code !== 0 || !text.startsWith("1 match in 1 file\n[lib.rs]") || !text.includes("NAME=add")) {
    fail(`pdd-kit mcp exited ${code} and answered ast_grep with ${JSON.stringify(answers.get(2) ?? null)}`);
  }
  console.log(`release smoke passed: pdd-kit ${version} on ${process.platform}-${process.arch} found add() through pdd-kit mcp`);
} finally {
  rmSync(project, { recursive: true, force: true });
}
