import assert from "node:assert/strict";
import { test } from "node:test";

import { installSummary } from "./install-summary.ts";

// pdd_spot: No agents means no first prompt.
//@ ensures \result === "PDD Kit 1.0.0 installed.\n\nInstall a supported coding agent, then run pdd-kit setup.\n"
export function spotNoAgents(): string {
  return installSummary("1.0.0", "", []);
}
test("spotNoAgents", () => assert.equal(spotNoAgents(), "PDD Kit 1.0.0 installed.\n\nInstall a supported coding agent, then run pdd-kit setup.\n"));

// pdd_spot: A single agent gets its own instruction.
//@ ensures \result === "PDD Kit 1.0.0 installed for Codex.\n\nIn your project folder, restart Codex.\nThen ask your agent: “Verify my codebase.”\n"
export function spotOneAgent(): string {
  return installSummary("1.0.0", "Codex", ["restart Codex"]);
}
test("spotOneAgent", () => assert.equal(spotOneAgent(), "PDD Kit 1.0.0 installed for Codex.\n\nIn your project folder, restart Codex.\nThen ask your agent: “Verify my codebase.”\n"));

// pdd_spot: A configured agent without instructions still gets a restart step.
//@ ensures \result === "PDD Kit 1.0.0 installed for Codex.\n\nIn your project folder, restart your preferred agent.\nThen ask your agent: “Verify my codebase.”\n"
export function spotNoActions(): string {
  return installSummary("1.0.0", "Codex", []);
}
test("spotNoActions", () => assert.equal(spotNoActions(), "PDD Kit 1.0.0 installed for Codex.\n\nIn your project folder, restart your preferred agent.\nThen ask your agent: “Verify my codebase.”\n"));

// pdd_spot: Two agents offer a choice of how to start.
//@ ensures \result === "PDD Kit 1.0.0 installed for Atomic and Claude Code.\n\nIn your project folder, start a new Atomic session or restart Claude Code.\nThen ask your agent: “Verify my codebase.”\n"
export function spotTwoAgents(): string {
  return installSummary("1.0.0", "Atomic and Claude Code", ["start a new Atomic session", "restart Claude Code"]);
}
test("spotTwoAgents", () => assert.equal(spotTwoAgents(), "PDD Kit 1.0.0 installed for Atomic and Claude Code.\n\nIn your project folder, start a new Atomic session or restart Claude Code.\nThen ask your agent: “Verify my codebase.”\n"));

// pdd_spot: Three agents get one short restart instruction.
//@ ensures \result === "PDD Kit 1.0.0 installed for Atomic, Pi and Codex.\n\nIn your project folder, restart your preferred agent.\nThen ask your agent: “Verify my codebase.”\n"
export function spotManyAgents(): string {
  return installSummary("1.0.0", "Atomic, Pi and Codex", ["start a new Atomic session", "start a new Pi session", "restart Codex"]);
}
test("spotManyAgents", () => assert.equal(spotManyAgents(), "PDD Kit 1.0.0 installed for Atomic, Pi and Codex.\n\nIn your project folder, restart your preferred agent.\nThen ask your agent: “Verify my codebase.”\n"));

// pdd_refute: prompt_without_an_agent
//@ skip
//@ ensures \result === "Then ask your agent: “Verify my codebase.”\n"
export function refuteNoAgents(): string {
  return installSummary("1.0.0", "", []);
}
