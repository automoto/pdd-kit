import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { agents, type Agent, type Outcome } from "./agents.ts";
import { AgentProgram, machineFor, readState, writeState } from "./machine.ts";
import { findProgram } from "./programs.ts";

export { agents } from "./agents.ts";
export { runUninstall, uninstallHelp, type UninstallIo } from "./uninstall.ts";

/** Where a command prints. */
export interface SetupIo {
  out(text: string): void;
  err(text: string): void;
}

const agentList = agents.map(agent => agent.id).join(", ");

export const setupHelp = [
  "Sets up PDD Kit for each coding agent on this machine, or updates it.",
  ["Usage:", "  pdd-kit setup [--agents LIST] [--dry-run]"].join("\n"),
  [
    "Setup finds each agent's command in an absolute PATH folder, then installs PDD Kit's plugin, extension or package with",
    "the agent's own commands. It never takes over a plugin, extension or server named pdd-kit that comes from another",
    "source, and running it again updates what it set up. It ends by saying whether ast_grep can run here: the agents'",
    "structural search needs PDD Kit's native module, which the installer downloads or builds.",
  ].join("\n"),
  [
    "Options:",
    `  --agents LIST  Only these agents, comma-separated: ${agentList}.`,
    "  --dry-run      Prints what setup would change, and changes nothing.",
    "  -h, --help     Prints this help and exits.",
  ].join("\n"),
  ["Exit codes:", "  0  Every agent setup found is set up.", "  1  Setting up at least one agent failed; its row says why.", "  2  An option or agent wasn't recognized."].join("\n"),
  ["Example:", "  pdd-kit setup --agents claude,codex"].join("\n"),
].join("\n\n");

type Parsed = { help: true } | { problem: string } | { selected: readonly Agent[] | undefined; dryRun: boolean };

function parse(args: readonly string[]): Parsed {
  let values;
  try {
    ({ values } = parseArgs({ args: [...args], strict: true, options: { agents: { type: "string" }, "dry-run": { type: "boolean" }, help: { type: "boolean", short: "h" } } }));
  } catch (error) {
    return { problem: (error as Error).message };
  }
  if (values.help) return { help: true };
  if (values.agents === undefined) return { selected: undefined, dryRun: values["dry-run"] === true };
  const ids = values.agents.split(",").map(id => id.trim()).filter(Boolean);
  const unknown = ids.filter(id => !agents.some(agent => agent.id === id));
  if (ids.length === 0 || unknown.length) return { problem: `pdd-kit setup knows no agent "${unknown[0] ?? values.agents}". Agents: ${agentList}.` };
  return { selected: agents.filter(agent => ids.includes(agent.id)), dryRun: values["dry-run"] === true };
}

/** A table whose columns line up, under a heading row. */
function table(rows: readonly (readonly string[])[]): string {
  const widths = rows[0]!.map((_, column) => Math.max(...rows.map(row => row[column]!.length)));
  return rows.map(row => row.map((cell, column) => (column === row.length - 1 ? cell : cell.padEnd(widths[column]!))).join("  ").trimEnd()).join("\n");
}

/** Whether the native module ast_grep needs loads from PDD Kit's folder `app`; when it doesn't, the loader's own account of why and what to do. */
async function astGrepLine(app: string): Promise<string> {
  const natives = join(app, "packages", "natives");
  const { nativeModuleProblem } = (await import(pathToFileURL(join(natives, "binding.mjs")).href)) as { nativeModuleProblem(directory: string): string | undefined };
  const problem = nativeModuleProblem(natives);
  return problem === undefined ? "ast_grep: PDD Kit's native module loads." : `ast_grep is unavailable: ${problem.replaceAll("\n", "\n  ")}`;
}

/**
 * Runs `pdd-kit setup` with `args`; resolves with the exit code. Every agent setup knows gets a row: what setup did, or
 * why it didn't. The agents named with --agents are the only ones it touches.
 */
export async function runSetup(args: readonly string[], io: SetupIo, env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): Promise<number> {
  const request = parse(args);
  if ("help" in request) {
    io.out(`${setupHelp}\n`);
    return 0;
  }
  if ("problem" in request) {
    io.err(`${request.problem}\nRun pdd-kit setup --help for its options.\n`);
    return 2;
  }
  const machine = machineFor({ env, platform, dryRun: request.dryRun, say: line => io.out(`${line}\n`) });
  const state = readState(machine);
  const rows: string[][] = [["Agent", "Result", "Check"]];
  const afterwards: string[] = [];
  let failures = 0;
  for (const agent of agents) {
    const named = request.selected?.includes(agent) ?? false;
    if (request.selected !== undefined && !named) continue;
    if (agent.platforms !== undefined && !agent.platforms.includes(platform)) {
      if (named) rows.push([agent.label, `not set up on ${platform}`, ""]);
      continue;
    }
    const file = findProgram(agent.program, env, platform);
    if (file === undefined) {
      rows.push([agent.label, `not found: no ${agent.program} in an absolute PATH folder`, ""]);
      continue;
    }
    io.out(`Setting up PDD Kit for ${agent.label}\n`);
    let outcome: Outcome;
    try {
      outcome = agent.install(new AgentProgram(machine, file, agent.program), machine, state);
    } catch (error) {
      outcome = { ok: false, why: (error as Error).message };
    }
    if (outcome.ok) {
      rows.push([agent.label, outcome.done, agent.check]);
      if (agent.afterwards) afterwards.push(`${agent.label}: ${agent.afterwards}`);
    } else {
      failures++;
      rows.push([agent.label, `failed: ${outcome.why}`, ""]);
    }
  }
  writeState(machine, state);
  io.out(`\n${table(rows)}\n`);
  if (machine.dryRun) io.out("\nDry run: nothing changed.\n");
  else if (afterwards.length) io.out(`\nWhat's left:\n${afterwards.map(line => `  ${line}`).join("\n")}\n`);
  io.out(`\n${await astGrepLine(machine.app)}\n`);
  return failures ? 1 : 0;
}
