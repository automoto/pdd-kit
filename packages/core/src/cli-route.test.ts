import assert from "node:assert/strict";
import { test } from "node:test";

import { isCommandWord, type LeadingRoute, routeLeadingWords, routeParsed, type RoutedRequest } from "./cli-route.ts";

// pdd_spot: uninstall names a pdd-kit command, and Uninstall, in another case, names none.
//@ ensures \result === true
export function spotCommandWords(): boolean {
  return isCommandWord("uninstall") && !isCommandWord("Uninstall");
}
test("spotCommandWords", () => assert.equal(spotCommandWords(), true));

// pdd_spot: pdd-kit tool hands the tool its options as they are, --help included.
//@ ensures \result === { command: "tool", args: ["verus", "--help", "-x", "--"] }
export function spotToolKeepsOptions(): LeadingRoute {
  return routeLeadingWords(["tool", "verus", "--help", "-x", "--"]);
}
test("spotToolKeepsOptions", () => assert.deepEqual(spotToolKeepsOptions(), { command: "tool", args: ["verus", "--help", "-x", "--"] }));

// pdd_spot: pdd-kit setup hands setup every word after it, options it doesn't know included.
//@ ensures \result === { command: "setup", args: ["--dry-run", "--agents", "claude", "--no-such-option"] }
export function spotSetupKeepsWords(): LeadingRoute {
  return routeLeadingWords(["setup", "--dry-run", "--agents", "claude", "--no-such-option"]);
}
test("spotSetupKeepsWords", () => assert.deepEqual(spotSetupKeepsWords(), { command: "setup", args: ["--dry-run", "--agents", "claude", "--no-such-option"] }));

// pdd_spot: pdd-kit uninstall hands setup every word after it.
//@ ensures \result === { command: "uninstall", args: ["--yes", "--purge"] }
export function spotUninstallKeepsWords(): LeadingRoute {
  return routeLeadingWords(["uninstall", "--yes", "--purge"]);
}
test("spotUninstallKeepsWords", () => assert.deepEqual(spotUninstallKeepsWords(), { command: "uninstall", args: ["--yes", "--purge"] }));

// pdd_spot: pdd-kit help uninstall asks uninstall for its own help.
//@ ensures \result === { command: "uninstall", args: ["--help"] }
export function spotHelpUninstall(): LeadingRoute {
  return routeLeadingWords(["help", "uninstall"]);
}
test("spotHelpUninstall", () => assert.deepEqual(spotHelpUninstall(), { command: "uninstall", args: ["--help"] }));

// pdd_spot: an option before tool leaves the words to parseArgs.
//@ ensures \result === { command: "parse" }
export function spotOptionFirstParses(): LeadingRoute {
  return routeLeadingWords(["--help", "tool"]);
}
test("spotOptionFirstParses", () => assert.deepEqual(spotOptionFirstParses(), { command: "parse" }));

// pdd_spot: a command pdd-kit doesn't have is a usage error that names it.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit has no command \"provision\"." }
export function spotUnknownCommand(): RoutedRequest {
  return routeParsed(["provision"], false, false);
}
test("spotUnknownCommand", () => assert.deepEqual(spotUnknownCommand(), { command: "usage-error", problem: 'pdd-kit has no command "provision".' }));

// pdd_spot: an unknown command is a usage error even with --help and --version.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit has no command \"provision\"." }
export function spotUnknownCommandBeatsOptions(): RoutedRequest {
  return routeParsed(["provision", "tool"], true, true);
}
test("spotUnknownCommandBeatsOptions", () => assert.deepEqual(spotUnknownCommandBeatsOptions(), { command: "usage-error", problem: 'pdd-kit has no command "provision".' }));

// pdd_spot: pdd-kit help with a topic that names no command is a usage error.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"provision\"." }
export function spotUnknownHelpTopic(): RoutedRequest {
  return routeParsed(["help", "provision"], false, false);
}
test("spotUnknownHelpTopic", () => assert.deepEqual(spotUnknownHelpTopic(), { command: "usage-error", problem: 'pdd-kit help takes one command, not "provision".' }));

// pdd_spot: pdd-kit --help tool is the tool's own help.
//@ ensures \result === { command: "tool", args: ["--help"] }
export function spotHelpTool(): RoutedRequest {
  return routeParsed(["tool"], true, false);
}
test("spotHelpTool", () => assert.deepEqual(spotHelpTool(), { command: "tool", args: ["--help"] }));

// pdd_spot: pdd-kit help mcp is the mcp help.
//@ ensures \result === { command: "help", topic: "mcp" }
export function spotHelpMcp(): RoutedRequest {
  return routeParsed(["help", "mcp"], false, false);
}
test("spotHelpMcp", () => assert.deepEqual(spotHelpMcp(), { command: "help", topic: "mcp" }));

// pdd_spot: pdd-kit mcp --help prints the mcp help, whatever words follow mcp.
//@ ensures \result === { command: "help", topic: "mcp" }
export function spotMcpHelpWithWords(): RoutedRequest {
  return routeParsed(["mcp", "provision"], true, false);
}
test("spotMcpHelpWithWords", () => assert.deepEqual(spotMcpHelpWithWords(), { command: "help", topic: "mcp" }));

// pdd_spot: pdd-kit mcp with words after it is a usage error that quotes them.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit mcp takes no arguments, not \"a b\"." }
export function spotMcpWords(): RoutedRequest {
  return routeParsed(["mcp", "a", "b"], false, false);
}
test("spotMcpWords", () => assert.deepEqual(spotMcpWords(), { command: "usage-error", problem: 'pdd-kit mcp takes no arguments, not "a b".' }));

// pdd_spot: pdd-kit tool with nothing after it hands the tool no words.
//@ ensures \result === { command: "tool", args: [] }
export function spotToolAlone(): LeadingRoute {
  return routeLeadingWords(["tool"]);
}
test("spotToolAlone", () => assert.deepEqual(spotToolAlone(), { command: "tool", args: [] }));

// pdd_spot: pdd-kit setup alone hands setup no words.
//@ ensures \result === { command: "setup", args: [] }
export function spotSetupAlone(): LeadingRoute {
  return routeLeadingWords(["setup"]);
}
test("spotSetupAlone", () => assert.deepEqual(spotSetupAlone(), { command: "setup", args: [] }));

// pdd_spot: pdd-kit uninstall alone hands setup no words.
//@ ensures \result === { command: "uninstall", args: [] }
export function spotUninstallAlone(): LeadingRoute {
  return routeLeadingWords(["uninstall"]);
}
test("spotUninstallAlone", () => assert.deepEqual(spotUninstallAlone(), { command: "uninstall", args: [] }));

// pdd_spot: pdd-kit help setup asks setup for its own help.
//@ ensures \result === { command: "setup", args: ["--help"] }
export function spotHelpSetup(): LeadingRoute {
  return routeLeadingWords(["help", "setup"]);
}
test("spotHelpSetup", () => assert.deepEqual(spotHelpSetup(), { command: "setup", args: ["--help"] }));

// pdd_spot: no words at all leave parseArgs to read them.
//@ ensures \result === { command: "parse" }
export function spotNoWordsParse(): LeadingRoute {
  return routeLeadingWords([]);
}
test("spotNoWordsParse", () => assert.deepEqual(spotNoWordsParse(), { command: "parse" }));

// pdd_spot: help setup with a word after it leaves parseArgs to read them.
//@ ensures \result === { command: "parse" }
export function spotHelpSetupMoreParse(): LeadingRoute {
  return routeLeadingWords(["help", "setup", "x"]);
}
test("spotHelpSetupMoreParse", () => assert.deepEqual(spotHelpSetupMoreParse(), { command: "parse" }));

// pdd_spot: help tool leaves parseArgs to read the words.
//@ ensures \result === { command: "parse" }
export function spotHelpToolParse(): LeadingRoute {
  return routeLeadingWords(["help", "tool"]);
}
test("spotHelpToolParse", () => assert.deepEqual(spotHelpToolParse(), { command: "parse" }));

// pdd_spot: help alone leaves parseArgs to read it.
//@ ensures \result === { command: "parse" }
export function spotHelpAloneParse(): LeadingRoute {
  return routeLeadingWords(["help"]);
}
test("spotHelpAloneParse", () => assert.deepEqual(spotHelpAloneParse(), { command: "parse" }));

// pdd_spot: a second word other than setup or uninstall after help leaves parseArgs to read them.
//@ ensures \result === { command: "parse" }
export function spotSetupHelpWord(): LeadingRoute {
  return routeLeadingWords(["help", "mcp"]);
}
test("spotSetupHelpWord", () => assert.deepEqual(spotSetupHelpWord(), { command: "parse" }));

// pdd_spot: --version alone is the version.
//@ ensures \result === { command: "version" }
export function spotVersion(): RoutedRequest {
  return routeParsed([], false, true);
}
test("spotVersion", () => assert.deepEqual(spotVersion(), { command: "version" }));

// pdd_spot: --version with a command is a usage error.
//@ ensures \result === { command: "usage-error", problem: "--version takes no command." }
export function spotVersionWithCommand(): RoutedRequest {
  return routeParsed(["tool"], false, true);
}
test("spotVersionWithCommand", () => assert.deepEqual(spotVersionWithCommand(), { command: "usage-error", problem: "--version takes no command." }));

// pdd_spot: --help alone is the help.
//@ ensures \result === { command: "help", topic: undefined }
export function spotHelpNoCommand(): RoutedRequest {
  return routeParsed([], true, false);
}
test("spotHelpNoCommand", () => assert.deepEqual(spotHelpNoCommand(), { command: "help", topic: undefined }));

// pdd_spot: no command at all is a usage error.
//@ ensures \result === { command: "usage-error", problem: "Name a command." }
export function spotNameACommand(): RoutedRequest {
  return routeParsed([], false, false);
}
test("spotNameACommand", () => assert.deepEqual(spotNameACommand(), { command: "usage-error", problem: "Name a command." }));

// pdd_spot: tool after an option, with no --help, is a usage error.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }
export function spotToolNotFirst(): RoutedRequest {
  return routeParsed(["tool"], false, false);
}
test("spotToolNotFirst", () => assert.deepEqual(spotToolNotFirst(), { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }));

// pdd_spot: tool with --help and words after it is a usage error.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }
export function spotToolHelpWords(): RoutedRequest {
  return routeParsed(["tool", "verus"], true, false);
}
test("spotToolHelpWords", () => assert.deepEqual(spotToolHelpWords(), { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }));

// pdd_spot: mcp --help is the mcp help.
//@ ensures \result === { command: "help", topic: "mcp" }
export function spotMcpHelpAlone(): RoutedRequest {
  return routeParsed(["mcp"], true, false);
}
test("spotMcpHelpAlone", () => assert.deepEqual(spotMcpHelpAlone(), { command: "help", topic: "mcp" }));

// pdd_spot: mcp alone serves MCP.
//@ ensures \result === { command: "mcp" }
export function spotMcpAlone(): RoutedRequest {
  return routeParsed(["mcp"], false, false);
}
test("spotMcpAlone", () => assert.deepEqual(spotMcpAlone(), { command: "mcp" }));

// pdd_spot: mcp with one word after it is a usage error that quotes it.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit mcp takes no arguments, not \"a\"." }
export function spotMcpOneWord(): RoutedRequest {
  return routeParsed(["mcp", "a"], false, false);
}
test("spotMcpOneWord", () => assert.deepEqual(spotMcpOneWord(), { command: "usage-error", problem: "pdd-kit mcp takes no arguments, not \"a\"." }));

// pdd_spot: update alone updates PDD Kit.
//@ ensures \result === { command: "update" }
export function spotUpdateAlone(): RoutedRequest {
  return routeParsed(["update"], false, false);
}
test("spotUpdateAlone", () => assert.deepEqual(spotUpdateAlone(), { command: "update" }));

// pdd_spot: update --help is the update help.
//@ ensures \result === { command: "help", topic: "update" }
export function spotUpdateHelp(): RoutedRequest {
  return routeParsed(["update"], true, false);
}
test("spotUpdateHelp", () => assert.deepEqual(spotUpdateHelp(), { command: "help", topic: "update" }));

// pdd_spot: pdd-kit help update is the update help.
//@ ensures \result === { command: "help", topic: "update" }
export function spotHelpUpdate(): RoutedRequest {
  return routeParsed(["help", "update"], false, false);
}
test("spotHelpUpdate", () => assert.deepEqual(spotHelpUpdate(), { command: "help", topic: "update" }));

// pdd_spot: update with words after it is a usage error that quotes them.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit update takes no arguments, not \"now please\"." }
export function spotUpdateWords(): RoutedRequest {
  return routeParsed(["update", "now", "please"], false, false);
}
test("spotUpdateWords", () => assert.deepEqual(spotUpdateWords(), { command: "usage-error", problem: "pdd-kit update takes no arguments, not \"now please\"." }));

// pdd_spot: help alone is the help.
//@ ensures \result === { command: "help", topic: undefined }
export function spotHelpAlone(): RoutedRequest {
  return routeParsed(["help"], false, false);
}
test("spotHelpAlone", () => assert.deepEqual(spotHelpAlone(), { command: "help", topic: undefined }));

// pdd_spot: setup alone after parseArgs is the help.
//@ ensures \result === { command: "help", topic: undefined }
export function spotSetupHelpOnly(): RoutedRequest {
  return routeParsed(["setup"], false, false);
}
test("spotSetupHelpOnly", () => assert.deepEqual(spotSetupHelpOnly(), { command: "help", topic: undefined }));

// pdd_spot: uninstall alone after parseArgs is the help.
//@ ensures \result === { command: "help", topic: undefined }
export function spotUninstallHelpOnly(): RoutedRequest {
  return routeParsed(["uninstall"], false, false);
}
test("spotUninstallHelpOnly", () => assert.deepEqual(spotUninstallHelpOnly(), { command: "help", topic: undefined }));

// pdd_spot: setup with tool after it is the tool's help.
//@ ensures \result === { command: "tool", args: ["--help"] }
export function spotSetupTopicTool(): RoutedRequest {
  return routeParsed(["setup", "tool"], false, false);
}
test("spotSetupTopicTool", () => assert.deepEqual(spotSetupTopicTool(), { command: "tool", args: ["--help"] }));

// pdd_spot: uninstall with tool after it is the tool's help.
//@ ensures \result === { command: "tool", args: ["--help"] }
export function spotUninstallTopicTool(): RoutedRequest {
  return routeParsed(["uninstall", "tool"], false, false);
}
test("spotUninstallTopicTool", () => assert.deepEqual(spotUninstallTopicTool(), { command: "tool", args: ["--help"] }));

// pdd_spot: help tool after parseArgs is the tool's help.
//@ ensures \result === { command: "tool", args: ["--help"] }
export function spotHelpTopicTool(): RoutedRequest {
  return routeParsed(["help", "tool"], false, false);
}
test("spotHelpTopicTool", () => assert.deepEqual(spotHelpTopicTool(), { command: "tool", args: ["--help"] }));

// pdd_spot: setup with mcp after it is the mcp help.
//@ ensures \result === { command: "help", topic: "mcp" }
export function spotSetupTopicMcp(): RoutedRequest {
  return routeParsed(["setup", "mcp"], false, false);
}
test("spotSetupTopicMcp", () => assert.deepEqual(spotSetupTopicMcp(), { command: "help", topic: "mcp" }));

// pdd_spot: uninstall with mcp after it is the mcp help.
//@ ensures \result === { command: "help", topic: "mcp" }
export function spotUninstallTopicMcp(): RoutedRequest {
  return routeParsed(["uninstall", "mcp"], false, false);
}
test("spotUninstallTopicMcp", () => assert.deepEqual(spotUninstallTopicMcp(), { command: "help", topic: "mcp" }));

// pdd_spot: help help is the help.
//@ ensures \result === { command: "help", topic: undefined }
export function spotHelpTopicHelp(): RoutedRequest {
  return routeParsed(["help", "help"], false, false);
}
test("spotHelpTopicHelp", () => assert.deepEqual(spotHelpTopicHelp(), { command: "help", topic: undefined }));

// pdd_spot: help setup after parseArgs is the help.
//@ ensures \result === { command: "help", topic: undefined }
export function spotHelpTopicSetup(): RoutedRequest {
  return routeParsed(["help", "setup"], false, false);
}
test("spotHelpTopicSetup", () => assert.deepEqual(spotHelpTopicSetup(), { command: "help", topic: undefined }));

// pdd_spot: setup uninstall after parseArgs is the help.
//@ ensures \result === { command: "help", topic: undefined }
export function spotSetupTopicUninstall(): RoutedRequest {
  return routeParsed(["setup", "uninstall"], false, false);
}
test("spotSetupTopicUninstall", () => assert.deepEqual(spotSetupTopicUninstall(), { command: "help", topic: undefined }));

// pdd_spot: uninstall help after parseArgs is the help.
//@ ensures \result === { command: "help", topic: undefined }
export function spotUninstallTopicHelp(): RoutedRequest {
  return routeParsed(["uninstall", "help"], false, false);
}
test("spotUninstallTopicHelp", () => assert.deepEqual(spotUninstallTopicHelp(), { command: "help", topic: undefined }));

// pdd_spot: setup with a word that names no command after it is a usage error.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"provision\"." }
export function spotSetupTopicUnknown(): RoutedRequest {
  return routeParsed(["setup", "provision"], false, false);
}
test("spotSetupTopicUnknown", () => assert.deepEqual(spotSetupTopicUnknown(), { command: "usage-error", problem: "pdd-kit help takes one command, not \"provision\"." }));

// pdd_spot: uninstall with a word that names no command after it is a usage error.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"provision\"." }
export function spotUninstallTopicUnknown(): RoutedRequest {
  return routeParsed(["uninstall", "provision"], false, false);
}
test("spotUninstallTopicUnknown", () => assert.deepEqual(spotUninstallTopicUnknown(), { command: "usage-error", problem: "pdd-kit help takes one command, not \"provision\"." }));

// pdd_spot: help with two words after it is a usage error that quotes both.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"tool mcp\"." }
export function spotHelpTwoTopics(): RoutedRequest {
  return routeParsed(["help", "tool", "mcp"], false, false);
}
test("spotHelpTwoTopics", () => assert.deepEqual(spotHelpTwoTopics(), { command: "usage-error", problem: "pdd-kit help takes one command, not \"tool mcp\"." }));

// pdd_spot: setup with two words after it is a usage error that quotes both.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"a b\"." }
export function spotSetupTwoTopics(): RoutedRequest {
  return routeParsed(["setup", "a", "b"], false, false);
}
test("spotSetupTwoTopics", () => assert.deepEqual(spotSetupTwoTopics(), { command: "usage-error", problem: "pdd-kit help takes one command, not \"a b\"." }));

// pdd_spot: uninstall with two words after it is a usage error that quotes both.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"a b\"." }
export function spotUninstallTwoTopics(): RoutedRequest {
  return routeParsed(["uninstall", "a", "b"], false, false);
}
test("spotUninstallTwoTopics", () => assert.deepEqual(spotUninstallTwoTopics(), { command: "usage-error", problem: "pdd-kit help takes one command, not \"a b\"." }));

// pdd_spot: an unknown command with --version names the command.
//@ ensures \result === { command: "usage-error", problem: "pdd-kit has no command \"provision\"." }
export function spotUnknownWithVersion(): RoutedRequest {
  return routeParsed(["provision"], false, true);
}
test("spotUnknownWithVersion", () => assert.deepEqual(spotUnknownWithVersion(), { command: "usage-error", problem: "pdd-kit has no command \"provision\"." }));

// pdd_refute: tool_drops_its_options
//@ skip
//@ ensures \result === { command: "tool", args: ["verus"] }
export function refuteToolDropsOptions(): LeadingRoute {
  return routeLeadingWords(["tool", "verus", "--help"]);
}

// pdd_refute: setup_reads_its_options_first
//@ skip
//@ ensures \result === { command: "parse" }
export function refuteSetupParsed(): LeadingRoute {
  return routeLeadingWords(["setup", "--help"]);
}

// pdd_refute: unknown_command_with_help_is_help
//@ skip
//@ ensures \result === { command: "help", topic: undefined }
export function refuteUnknownCommandIsHelp(): RoutedRequest {
  return routeParsed(["provision"], true, false);
}

// pdd_refute: unknown_help_topic_is_help
//@ skip
//@ ensures \result === { command: "help", topic: undefined }
export function refuteUnknownHelpTopicIsHelp(): RoutedRequest {
  return routeParsed(["help", "provision"], false, false);
}
