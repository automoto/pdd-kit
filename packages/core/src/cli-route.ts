/**
 * The command line rule: the request pdd-kit's words make. Node's parseArgs reads the options in cli.ts; this file
 * routes the words before it and the positionals after it, and LemmaScript proves it (cli-route.proof.lean).
 */

/** What one pdd-kit command line asks for, as the rule writes it: a help request with no topic has topic undefined. */
export type RoutedRequest =
  | { command: "tool"; args: string[] }
  | { command: "mcp" }
  | { command: "update" }
  | { command: "setup"; args: string[] }
  | { command: "uninstall"; args: string[] }
  | { command: "help"; topic: "mcp" | "update" | undefined }
  | { command: "version" }
  | { command: "usage-error"; problem: string };

/** The request the words before parseArgs make, or `parse` when parseArgs reads them. */
export type LeadingRoute =
  | { command: "tool"; args: string[] }
  | { command: "setup"; args: string[] }
  | { command: "uninstall"; args: string[] }
  | { command: "parse" };

/** Whether `word` names one of pdd-kit's commands: tool, mcp, update, setup, uninstall or help. */
export function isCommandWord(word: string): boolean {
  //@ ensures \result <==> word === "tool" || word === "mcp" || word === "update" || word === "setup" || word === "uninstall" || word === "help"
  return word === "tool" || word === "mcp" || word === "update" || word === "setup" || word === "uninstall" || word === "help";
}

/**
 * The request pdd-kit's words make before parseArgs reads any: `pdd-kit tool` hands everything after `tool` to the tool
 * as it is, options included, and setup and uninstall read their own options and print their own help.
 */
export function routeLeadingWords(args: string[]): LeadingRoute {
  // The command line rule hands every word after tool to the tool unchanged, options included
  //@ ensures args.length > 0 && args[0] === "tool" ==> \result === { command: "tool", args: args.slice(1) }
  // The command line rule hands every word after setup or uninstall to setup unchanged
  //@ ensures args.length > 0 && args[0] === "setup" ==> \result === { command: "setup", args: args.slice(1) }
  //@ ensures args.length > 0 && args[0] === "uninstall" ==> \result === { command: "uninstall", args: args.slice(1) }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "setup" ==> \result === { command: "setup", args: ["--help"] }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "uninstall" ==> \result === { command: "uninstall", args: ["--help"] }
  //@ ensures (args.length === 0 || (args[0] !== "tool" && args[0] !== "setup" && args[0] !== "uninstall")) && !(args.length === 2 && args[0] === "help" && (args[1] === "setup" || args[1] === "uninstall")) ==> \result === { command: "parse" }
  if (args.length > 0 && args[0] === "tool") return { command: "tool", args: args.slice(1) };
  if (args.length > 0 && args[0] === "setup") return { command: "setup", args: args.slice(1) };
  if (args.length > 0 && args[0] === "uninstall") return { command: "uninstall", args: args.slice(1) };
  if (args.length === 2 && args[0] === "help" && args[1] === "setup") return { command: "setup", args: ["--help"] };
  if (args.length === 2 && args[0] === "help" && args[1] === "uninstall") return { command: "uninstall", args: ["--help"] };
  return { command: "parse" };
}

/**
 * The request parseArgs's `positionals` make, with whether it read `--help` and `--version`: the first positional
 * names the command, and `help`, `setup` and `uninstall` take one command after it as the help's topic.
 */
export function routeParsed(positionals: string[], help: boolean, version: boolean): RoutedRequest {
  // The command line rule makes a first word, or a help topic, that names no pdd-kit command a usage error
  //@ ensures positionals.length > 0 && !isCommandWord(positionals[0]) ==> \result === { command: "usage-error", problem: "pdd-kit has no command \"" + positionals[0] + "\"." }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && !isCommandWord(positionals[1]) ==> \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"" + positionals[1] + "\"." }
  //@ ensures version && positionals.length === 0 ==> \result === { command: "version" }
  //@ ensures version && positionals.length > 0 && isCommandWord(positionals[0]) ==> \result === { command: "usage-error", problem: "--version takes no command." }
  //@ ensures !version && positionals.length === 0 && help ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length === 0 && !help ==> \result === { command: "usage-error", problem: "Name a command." }
  //@ ensures !version && positionals.length === 1 && positionals[0] === "tool" && help ==> \result === { command: "tool", args: ["--help"] }
  //@ ensures !version && positionals.length > 0 && positionals[0] === "tool" && !(positionals.length === 1 && help) ==> \result === { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }
  //@ ensures !version && positionals.length > 0 && positionals[0] === "mcp" && help ==> \result === { command: "help", topic: "mcp" }
  //@ ensures !version && positionals.length === 1 && positionals[0] === "mcp" && !help ==> \result === { command: "mcp" }
  //@ ensures !version && positionals.length > 1 && positionals[0] === "mcp" && !help ==> \result === { command: "usage-error", problem: "pdd-kit mcp takes no arguments, not \"" + positionals.slice(1).join(" ") + "\"." }
  //@ ensures !version && positionals.length === 1 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && positionals[1] === "tool" ==> \result === { command: "tool", args: ["--help"] }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && positionals[1] === "mcp" ==> \result === { command: "help", topic: "mcp" }
  //@ ensures !version && positionals.length > 0 && positionals[0] === "update" && help ==> \result === { command: "help", topic: "update" }
  //@ ensures !version && positionals.length === 1 && positionals[0] === "update" && !help ==> \result === { command: "update" }
  //@ ensures !version && positionals.length > 1 && positionals[0] === "update" && !help ==> \result === { command: "usage-error", problem: "pdd-kit update takes no arguments, not \"" + positionals.slice(1).join(" ") + "\"." }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && positionals[1] === "update" ==> \result === { command: "help", topic: "update" }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && (positionals[1] === "help" || positionals[1] === "setup" || positionals[1] === "uninstall") ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length > 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") ==> \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"" + positionals.slice(1).join(" ") + "\"." }
  if (positionals.length > 0 && !isCommandWord(positionals[0]!)) return { command: "usage-error", problem: `pdd-kit has no command "${positionals[0]}".` };
  if (version) {
    if (positionals.length === 0) return { command: "version" };
    return { command: "usage-error", problem: "--version takes no command." };
  }
  if (positionals.length === 0) {
    if (help) return { command: "help", topic: undefined };
    return { command: "usage-error", problem: "Name a command." };
  }
  if (positionals[0] === "tool") {
    if (help && positionals.length === 1) return { command: "tool", args: ["--help"] };
    return { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." };
  }
  if (positionals[0] === "mcp") {
    if (help) return { command: "help", topic: "mcp" };
    if (positionals.length === 1) return { command: "mcp" };
    return { command: "usage-error", problem: `pdd-kit mcp takes no arguments, not "${positionals.slice(1).join(" ")}".` };
  }
  if (positionals[0] === "update") {
    if (help) return { command: "help", topic: "update" };
    if (positionals.length === 1) return { command: "update" };
    return { command: "usage-error", problem: `pdd-kit update takes no arguments, not "${positionals.slice(1).join(" ")}".` };
  }
  if (positionals.length > 2 || (positionals.length === 2 && !isCommandWord(positionals[1]!))) return { command: "usage-error", problem: `pdd-kit help takes one command, not "${positionals.slice(1).join(" ")}".` };
  if (positionals.length === 2 && positionals[1] === "tool") return { command: "tool", args: ["--help"] };
  if (positionals.length === 2 && positionals[1] === "mcp") return { command: "help", topic: "mcp" };
  if (positionals.length === 2 && positionals[1] === "update") return { command: "help", topic: "update" };
  return { command: "help", topic: undefined };
}
