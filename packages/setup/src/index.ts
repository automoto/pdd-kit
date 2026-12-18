import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { agents, type Agent, type Outcome } from "./agents.ts";
import { installSummary } from "./install-summary.ts";
import { AgentProgram, machineFor, readState, writeState } from "./machine.ts";
import { findProgram } from "./programs.ts";
import { offerStatusLine, type StatusLineChoice } from "./status-line.ts";

export { agents } from "./agents.ts";
export { runUninstall, uninstallHelp, type UninstallIo } from "./uninstall.ts";

/** Where a command prints, and how it asks the person a question: undefined when no one is there to answer. */
export interface SetupIo {
  out(text: string): void;
  err(text: string): void;
  ask?: (question: string) => Promise<string>;
}

const agentList = agents.map(agent => agent.id).join(", ");
/** `names` in a sentence: "A", "A and B", "A, B and C". */
const listed = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const statusLineLabels = listed(agents.filter(agent => agent.statusLine).map(agent => agent.label));

export const setupHelp = [
  "Sets up PDD Kit for each coding agent on this machine, or updates it.",
  ["Usage:", "  pdd-kit setup [--agents LIST] [--status-line yes|no] [--dry-run]"].join("\n"),
  [
    "Setup finds each agent's command in an absolute PATH folder, then installs PDD Kit's plugin, extension or package with",
    "the agent's own commands. It never takes over a plugin, extension or server named pdd-kit that comes from another",
    "source, and running it again updates what it set up. It ends by saying whether ast_grep can run here: the agents'",
    "structural search needs PDD Kit's native module, which the installer downloads or builds.",
  ].join("\n"),
  [
    `For ${statusLineLabels}, setup offers to show PDD Kit's verification progress in the agent's status line. It`,
    "asks first, then changes only the statusLine setting in the agent's settings file. A status line you have keeps",
    "showing, above PDD Kit's. Setup remembers a no and doesn't ask again; pdd-kit uninstall puts back what was there.",
  ].join("\n"),
  [
    "Options:",
    `  --agents LIST         Only these agents, comma-separated: ${agentList}.`,
    "  --status-line yes|no  Adds PDD Kit's status line without asking, or doesn't add it. Without this option and",
    "                        without a terminal to ask in, setup doesn't add it.",
    "  --dry-run             Prints what setup would change, and changes nothing.",
    "  -h, --help            Prints this help and exits.",
  ].join("\n"),
  ["Exit codes:", "  0  Every agent setup found is set up.", "  1  Setting up at least one agent failed; its row says why.", "  2  An option or agent wasn't recognized."].join("\n"),
  ["Example:", "  pdd-kit setup --agents claude,codex"].join("\n"),
].join("\n\n");

type Parsed = { help: true } | { problem: string } | { selected: readonly Agent[] | undefined; dryRun: boolean; statusLine: StatusLineChoice };

function parse(args: readonly string[]): Parsed {
  let values;
  try {
    ({ values } = parseArgs({
      args: [...args],
      strict: true,
      options: { agents: { type: "string" }, "status-line": { type: "string" }, "dry-run": { type: "boolean" }, help: { type: "boolean", short: "h" } },
    }));
  } catch (error) {
    return { problem: (error as Error).message };
  }
  if (values.help) return { help: true };
  const statusLine = values["status-line"];
  if (statusLine !== undefined && statusLine !== "yes" && statusLine !== "no") return { problem: `--status-line takes yes or no, not "${statusLine}".` };
  const options = { dryRun: values["dry-run"] === true, statusLine: statusLine as StatusLineChoice };
  if (values.agents === undefined) return { selected: undefined, ...options };
  const ids = values.agents.split(",").map(id => id.trim()).filter(Boolean);
  const unknown = ids.filter(id => !agents.some(agent => agent.id === id));
  if (ids.length === 0 || unknown.length) return { problem: `pdd-kit setup knows no agent "${unknown[0] ?? values.agents}". Agents: ${agentList}.` };
  return { selected: agents.filter(agent => ids.includes(agent.id)), ...options };
}

/** A table whose columns line up, under a heading row. */
function table(rows: readonly (readonly string[])[]): string {
  const widths = rows[0]!.map((_, column) => Math.max(...rows.map(row => row[column]!.length)));
  return rows.map(row => row.map((cell, column) => (column === row.length - 1 ? cell : cell.padEnd(widths[column]!))).join("  ").trimEnd()).join("\n");
}

/** Whether the native module ast_grep needs loads from PDD Kit's folder `app`; when it doesn't, the loader's own account of why and what to do. */
async function astGrepLine(app: string, compact: boolean): Promise<string> {
  const natives = join(app, "packages", "natives");
  const { nativeModuleProblem } = (await import(pathToFileURL(join(natives, "binding.mjs")).href)) as { nativeModuleProblem(directory: string): string | undefined };
  const problem = nativeModuleProblem(natives);
  if (problem !== undefined) return `ast_grep is unavailable: ${problem.replaceAll("\n", "\n  ")}`;
  return compact ? "" : "ast_grep: PDD Kit's native module loads.";
}

/**
 * An agent's row once setup offered its status line: what install did, then what became of the status line; unasked
 * when setup had no terminal to ask in.
 */
async function withStatusLine(installed: string, ...offer: Parameters<typeof offerStatusLine>): Promise<{ outcome: Outcome; unasked?: true; notice?: string }> {
  let offered;
  try {
    offered = await offerStatusLine(...offer);
  } catch (error) {
    offered = { ok: false, why: (error as Error).message } as const;
  }
  if (!offered.ok) return { outcome: { ok: false, why: `${installed}, but the status line wasn't added: ${offered.why}` } };
  if (offered.done === undefined) return { outcome: { ok: true, done: installed }, unasked: true };
  return { outcome: { ok: true, done: `${installed}; ${offered.done}` }, ...(offered.notice && { notice: offered.done }) };
}

function nextSteps(configured: Agent[]): string {
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
  const actions = configured.map(agent => {
    if (agent.installerAction) return agent.installerAction;
    const instruction = agent.afterwards ?? `Restart ${agent.label}.`;
    return instruction.charAt(0).toLowerCase() + instruction.slice(1).replace(/\.$/, "");
  });
  return installSummary(version, listed(configured.map(agent => agent.label)), actions);
}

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
  const installer = !request.dryRun && (env.PDD_KIT_INSTALL === "1" || env.PDD_KIT_INSTALL === "verbose");
  const compact = installer && env.PDD_KIT_INSTALL !== "verbose";
  const machine = machineFor({
    env, platform, dryRun: request.dryRun,
    say(line, kind) {
      if (!compact) io.out(`${line}\n`);
      else if (kind === "notice") io.err(`${line.trimStart()}\n`);
    },
  });
  const state = readState(machine);
  const rows: string[][] = [["Agent", "Result", "Check"]];
  const configured: Agent[] = [];
  const unasked: string[] = [];
  let failures = 0;
  for (const agent of agents) {
    const named = request.selected?.includes(agent) ?? false;
    if (request.selected !== undefined && !named) continue;
    if (agent.platforms !== undefined && !agent.platforms.includes(platform)) {
      if (named) {
        rows.push([agent.label, `not set up on ${platform}`, ""]);
        if (compact) io.err(`${agent.label}: not set up on ${platform}.\n`);
      }
      continue;
    }
    const file = findProgram(agent.program, env, platform);
    if (file === undefined) {
      const reason = `not found: no ${agent.program} in an absolute PATH folder`;
      rows.push([agent.label, reason, ""]);
      if (compact && named) io.err(`${agent.label}: ${reason}.\n`);
      continue;
    }
    if (!compact) io.out(`Setting up PDD Kit for ${agent.label}\n`);
    let outcome: Outcome;
    try {
      outcome = agent.install(new AgentProgram(machine, file, agent.program), machine, state);
    } catch (error) {
      outcome = { ok: false, why: (error as Error).message };
    }
    if (outcome.ok && agent.statusLine) {
      const offered = await withStatusLine(outcome.done, { ...agent, statusLine: agent.statusLine }, machine, state, request.statusLine, io.ask);
      outcome = offered.outcome;
      if (offered.unasked) unasked.push(agent.label);
      if (compact && offered.notice) io.err(`${agent.label}: ${offered.notice}\n`);
    }
    if (outcome.ok) {
      rows.push([agent.label, outcome.done, agent.check]);
      configured.push(agent);
    } else {
      failures++;
      rows.push([agent.label, `failed: ${outcome.why}`, ""]);
      if (compact) io.err(`${agent.label} setup failed: ${outcome.why}\n`);
    }
  }
  if (request.selected !== undefined) state.agents = request.selected.map(agent => agent.id);
  else delete state.agents;
  writeState(machine, state);
  if (!compact) {
    io.out(`\n${table(rows)}\n`);
    const afterwards = configured.flatMap(agent => agent.afterwards ? [`  ${agent.label}: ${agent.afterwards}`] : []);
    if (machine.dryRun) io.out("\nDry run: nothing changed.\n");
    else if (!installer && afterwards.length) io.out(`\nWhat's left:\n${afterwards.join("\n")}\n`);
    if (unasked.length) io.out(`\nTo show verification progress in the status line of ${listed(unasked)}, run pdd-kit setup in a terminal, or pdd-kit setup --status-line yes.\n`);
  }
  const native = await astGrepLine(machine.app, compact);
  if (compact && native) io.err(`${native}\n`);
  else if (native) io.out(`\n${native}\n`);
  if (installer) {
    if (failures && !configured.length) io.err("Fix the errors above, then run pdd-kit setup.\n");
    else io.out((compact ? "" : "\n") + nextSteps(configured));
  }
  return failures ? 1 : 0;
}
