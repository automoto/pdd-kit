import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

import { formatEntries, formatToolHelp, type ToolHelp } from "./backends/tool-help.ts";

/** This pdd-kit's version, from its package.json. */
export const pddKitVersion = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version;

/**
 * pdd-kit's commands: `tool` runs the proof backends' tools, `mcp` serves ast_grep to an agent, `setup` and
 * `uninstall` add PDD Kit to the agents on this machine and take it out again, `help` prints help.
 */
export const commands = ["tool", "mcp", "setup", "uninstall", "help"] as const;
export type Command = (typeof commands)[number];

export type CliRequest =
  | { command: "tool"; args: string[] }
  | { command: "mcp" }
  | { command: "setup" | "uninstall"; args: string[] }
  | { command: "help"; topic?: "mcp" }
  | { command: "version" }
  | { command: "usage-error"; problem: string };

export interface CliIo {
  out(text: string): void;
  err(text: string): void;
}

const overviews: Record<Command, string> = {
  tool: "Runs a proof backend's tools, routes a unit to its backend, checks plans, and prints an agent shell's environment.",
  mcp: "Serves the ast_grep tool to a coding agent over the Model Context Protocol (MCP), on stdin and stdout.",
  setup: "Sets up PDD Kit for each coding agent on this machine, or updates it.",
  uninstall: "Removes PDD Kit from each coding agent and from this machine.",
  help: "Prints this help, or one command's help.",
};

const helpOption = { term: "-h, --help", description: "Prints this help text and exits. Pass --help after a command for its own help." };

const exitCodes = [
  { term: "0", description: "The command ran." },
  { term: "1", description: "The command couldn't run, or a gate failed. Each command's help lists its own codes." },
  { term: "2", description: "A command, argument, or option wasn't recognized." },
];

/** What `pdd-kit mcp --help` and `pdd-kit help mcp` print. */
export const mcpHelp: ToolHelp = {
  summary: overviews.mcp,
  usage: "pdd-kit mcp",
  details: [
    "Your agent starts it from its MCP configuration; you don't run it by hand. It serves ast_grep, the structural code search that agents with a PDD Kit extension get as a built-in tool, with the same parameters and output.",
    "An agent that supports MCP roots decides where ast_grep may search: only inside the local folders it shares as roots, with relative paths resolved from the first; nothing, until it shares one. With an agent that doesn't support roots, relative paths resolve from the folder it starts the server in; when that is its plugin folder (PLUGIN_ROOT), ast_grep asks for absolute paths.",
  ],
  options: [],
  exitCodes: [
    { term: "0", description: "The agent closed the connection." },
    { term: "1", description: "The server stopped on an error, which it wrote to stderr." },
    { term: "2", description: "An argument or option wasn't recognized." },
  ],
  example: '{ "mcpServers": { "pdd-kit": { "command": "pdd-kit", "args": ["mcp"] } } }',
  expectedOutput: "Nothing on the terminal: the agent lists ast_grep among its tools.",
};

/** What `pdd-kit --help` and `pdd-kit help` print, or `pdd-kit help mcp`. `pdd-kit help tool` is `pdd-kit tool --help` (parseCommandLine). */
export function usage(topic?: "mcp"): string {
  if (topic === "mcp") return formatToolHelp(mcpHelp);
  return [
    "Runs PDD Kit's proof-backend tools, and serves its ast_grep tool to coding agents.",
    ["Usage:", "  pdd-kit <command> [args…]", "  pdd-kit help [<command>]"].join("\n"),
    ["Commands:", ...formatEntries(commands.map(command => ({ term: command, description: overviews[command] })))].join("\n"),
    ["Options:", ...formatEntries([helpOption, { term: "-v, --version", description: "Prints the pdd-kit version and exits." }])].join("\n"),
    ["Exit codes:", ...formatEntries(exitCodes)].join("\n"),
    ["Example:", "  pdd-kit tool backend src/parser.rs::parse"].join("\n"),
    ["Expected output:", "  parse (src/parser.rs, rust): verus, in place", "  verus is the default backend for rust."].join("\n"),
  ].join("\n\n");
}

const usageHint = "Run pdd-kit help for every command and option, or pdd-kit help <command> for one.";

const isCommand = (word: string | undefined): word is Command => (commands as readonly string[]).includes(word ?? "");

/**
 * The request `args` (pdd-kit's arguments, without node and the script) make. `pdd-kit tool` hands everything after
 * `tool` to the tool as it is, options included, so only the words before it are pdd-kit's.
 */
export function parseCommandLine(args: readonly string[]): CliRequest {
  if (args[0] === "tool") return { command: "tool", args: args.slice(1) };
  // setup and uninstall read their own options, and print their own help.
  const [first, second, ...more] = args;
  if (first === "setup" || first === "uninstall") return { command: first, args: args.slice(1) };
  if (first === "help" && (second === "setup" || second === "uninstall") && more.length === 0) return { command: second, args: ["--help"] };
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      allowPositionals: true,
      strict: true,
      options: { help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" } },
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    const option = /'([^']+)'/.exec((error as Error).message)?.[1];
    if (code === "ERR_PARSE_ARGS_UNKNOWN_OPTION" && option) return { command: "usage-error", problem: `pdd-kit has no option ${option}.` };
    if (code === "ERR_PARSE_ARGS_INVALID_OPTION_VALUE" && option) return { command: "usage-error", problem: `pdd-kit ${/--[a-z-]+/.exec(option)?.[0] ?? option} takes no value.` };
    return { command: "usage-error", problem: (error as Error).message };
  }
  const { values, positionals } = parsed;
  const [command, ...rest] = positionals;
  if (command !== undefined && !isCommand(command)) return { command: "usage-error", problem: `pdd-kit has no command "${command}".` };
  if (values.version) return command === undefined ? { command: "version" } : { command: "usage-error", problem: "--version takes no command." };
  if (command === undefined) return values.help ? { command: "help" } : { command: "usage-error", problem: "Name a command." };
  if (command === "tool") {
    if (values.help && !rest.length) return { command: "tool", args: ["--help"] };
    return { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." };
  }
  if (command === "mcp") {
    if (values.help) return { command: "help", topic: "mcp" };
    return rest.length === 0 ? { command: "mcp" } : { command: "usage-error", problem: `pdd-kit mcp takes no arguments, not "${rest.join(" ")}".` };
  }
  const [topic, ...extra] = rest;
  if (topic !== undefined && (!isCommand(topic) || extra.length)) return { command: "usage-error", problem: `pdd-kit help takes one command, not "${rest.join(" ")}".` };
  if (topic === "tool") return { command: "tool", args: ["--help"] };
  return topic === "mcp" ? { command: "help", topic } : { command: "help" };
}

/**
 * Runs one request but `tool`, which bin/pdd-kit.mjs runs with the backends, `mcp`, which serves until the agent closes
 * it, and `setup` and `uninstall`, which run from @githubnext/pdd-kit-setup; resolves with the exit code.
 */
export async function runCli(request: Exclude<CliRequest, { command: "tool" | "mcp" | "setup" | "uninstall" }>, io: CliIo): Promise<number> {
  switch (request.command) {
    case "usage-error":
      io.err(`${request.problem}\n${usageHint}\n`);
      return 2;
    case "help":
      io.out(`${usage(request.topic)}\n`);
      return 0;
    case "version":
      io.out(`pdd-kit ${pddKitVersion}\n`);
      return 0;
  }
}
