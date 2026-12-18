/**
 * `pdd-kit tool progress status-line` and `hook`, which agents run every few seconds or after each tool: this module
 * loads only what draws the line, never the backends or the evidence a record needs, so the pdd-kit command starts
 * them without loading the rest of pdd-kit tool.
 */
import { formatToolHelp, readOptions, type ToolHelp } from "../backends/tool-help.ts";
import { hookAgents, progressHook, readAgentInput, statusLine, statusLineAgents, type HookAgent, type StatusLineAgent } from "./agent-progress.ts";

type Io = { out(text: string): void; err(text: string): void };

const agentExitCodes = (always: string) => [
  { term: "0", description: `Always, once the agent is named, ${always}.` },
  { term: "2", description: "The agent wasn't named, or an argument wasn't recognized." },
];

export const progressStatusLineHelp: ToolHelp = {
  summary: "Prints the status line an agent's statusLine setting shows: the agent's own, then PDD Kit's.",
  usage: "pdd-kit tool progress status-line <claude|copilot|droid>",
  details: [
    "pdd-kit setup puts it in the agent's statusLine setting, after the person says yes. The agent runs it with its session's JSON on stdin, and the project is the folder that JSON names (workspace.project_dir, workspace.current_dir or cwd), else the current folder.",
    "When the agent already had a status line, setup keeps its command in ~/.pdd-kit/statusline/<agent>.json, and this runs it first, with bash, in the project folder, with the same stdin, for at most 4 seconds, and prints what it prints. A command that fails or runs too long prints nothing. On Windows it isn't run.",
    "PDD Kit's line follows, when the project has a progress record. It is coloured unless NO_COLOR is set or TERM is dumb, uses ASCII marks for TERM=dumb or a locale that isn't UTF-8, and fits COLUMNS less 2 when COLUMNS is set, as Claude Code sets it. With neither line it prints nothing, except for droid: Droid reads a status line that prints nothing as a failing one and says so in its row, so droid gets PDD · No verification in progress, as show prints it.",
  ],
  arguments: [{ term: "<claude|copilot|droid>", description: "The agent whose status line it is: Claude Code, Copilot CLI or Droid." }],
  options: [],
  exitCodes: agentExitCodes("even when the agent's own status line fails or the record can't be read"),
  example: "echo '{\"cwd\":\"/work/shop\"}' | pdd-kit tool progress status-line claude",
  expectedOutput: "⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Writing and checking the contracts · Next: reviewers check them",
};

export const progressHookHelp: ToolHelp = {
  summary: "Prints what a plugin's hook shows: an update notice, and the status line when it changed.",
  usage: "pdd-kit tool progress hook <gemini|copilot|session-start>",
  details: [
    "PDD Kit's Gemini CLI and Copilot CLI plugins run it after each tool, with the hook's JSON on stdin. The session is its session_id (or sessionId), and the project its cwd, else GEMINI_PROJECT_DIR or COPILOT_PROJECT_DIR, else the current folder. The session-start hook of PDD Kit's Claude Code, Droid and Codex plugins runs it as session-start, for the update notice only.",
    "It prints the plain status line, with no colour and without the bar's cells, which a screen reader reads out one by one, only when the project has a progress record and the line differs from the last one shown to that session, which it keeps in .pdd-kit/state/shown/. Every line it prints stays in the session's history, so it prints a line only when it changed.",
    "Above it, at most once a day, it prints \"PDD Kit <new> is available (installed: <old>). Run `pdd-kit update` to update.\" when the last lookup found a newer stable release. It looks the latest release up in the background at most once a day, keeps it in ~/.pdd-kit/state/update-check.json, and never waits for it. PDD_KIT_NO_UPDATE_CHECK=1 or PDD_KIT_OFFLINE=1 turns the lookup and the notice off; a source checkout never shows it.",
    "gemini: {\"systemMessage\":\"<lines>\"}, else {}. copilot: one line {\"type\":\"progress\",\"message\":\"<lines>\"}, else nothing. session-start: {\"systemMessage\":\"<notice>\"}, else nothing.",
  ],
  arguments: [{ term: "<gemini|copilot|session-start>", description: "The hook that runs it: Gemini CLI's or Copilot CLI's after each tool, or the session-start hook of Claude Code, Droid or Codex." }],
  options: [],
  exitCodes: agentExitCodes("even when the record can't be read or the line shown can't be kept"),
  example: "echo '{\"session_id\":\"6338fc5c\",\"cwd\":\"/work/shop\"}' | pdd-kit tool progress hook gemini",
  expectedOutput: "{\"systemMessage\":\"⊢ PDD refunds 19% · Checking the contracts · Next: reviewers check them\"}",
};

/** `pdd-kit tool progress status-line <agent>` or `hook <agent>`: reads the agent's stdin and prints what the agent shows. */
export async function runAgentProgress(kind: "status-line" | "hook", args: readonly string[], io: Io, stdin: NodeJS.ReadableStream & { isTTY?: boolean }, signal: AbortSignal): Promise<number> {
  const command = `pdd-kit tool progress ${kind}`;
  const help = kind === "status-line" ? progressStatusLineHelp : progressHookHelp;
  const agents: readonly string[] = kind === "status-line" ? statusLineAgents : hookAgents;
  if (args.some(arg => arg === "-h" || arg === "--help")) {
    io.out(`${formatToolHelp(help)}\n`);
    return 0;
  }
  const read = readOptions(command, args, help);
  if ("problem" in read) {
    io.err(`${read.problem}\n`);
    return 2;
  }
  const agent = read.args[0];
  if (read.args.length !== 1 || !agents.includes(agent!)) {
    io.err(`Name the agent: ${command} <${agents.join("|")}>\nRun ${command} --help for what it prints.\n`);
    return 2;
  }
  const call = { input: await readAgentInput(stdin), env: process.env, cwd: process.cwd(), signal };
  const printed = kind === "status-line" ? await statusLine(agent as StatusLineAgent, call) : await progressHook(agent as HookAgent, call);
  if (printed !== "") io.out(printed);
  return 0;
}
