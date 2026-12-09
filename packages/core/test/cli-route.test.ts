import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { parseCommandLine } from "../src/cli.ts";
import { isCommandWord, routeLeadingWords, routeParsed } from "../src/cli-route.ts";

/**
 * The proofs read a string as Unicode characters, while JavaScript reads UTF-16 units: an astral character is one
 * character in Lean and two units here, and no Lean string can hold a lone surrogate. The command line rule reads no
 * number, compares only whole words with its ASCII command names, and only copies, joins and quotes words, never
 * reading a length or an index of one. So on words that both readings can hold, astral characters included, the two
 * readings agree and the proof's result holds in Node. A word with a lone surrogate isn't a Lean string at all: for it,
 * these tests pin each contract as Node runs it, with the word kept as it is.
 */
const words = ["tool", "mcp", "setup", "uninstall", "help", "--help", "", "\u{1F600}", "\uD83D", "\uDE00", "tool\uD83D", "\uDE00help", "\u{1F600}mcp"];

/** Every list of up to `n` of `words`, in a fixed order: 2,380 lists for 3. */
function lists(n: number): string[][] {
  const all: string[][] = [[]];
  let layer: string[][] = [[]];
  for (let length = 1; length <= n; length++) {
    layer = layer.flatMap(prefix => words.map(word => [...prefix, word]));
    all.push(...layer);
  }
  return all;
}

/** The contracts' own test of a command word, as `isCommandWord`'s contract states it. */
const named = (word: string) => word === "tool" || word === "mcp" || word === "setup" || word === "uninstall" || word === "help";

/**
 * Checks `result` against each clause of a contract whose condition holds, checks that at least one does, and adds the
 * clauses that hold to `used`.
 */
function holds(result: unknown, clauses: [boolean, unknown][], what: string, used: Set<number>) {
  const applying = clauses.flatMap(([condition], index) => (condition ? [index] : []));
  assert.ok(applying.length > 0, `no clause of the contract covers ${what}`);
  for (const index of applying) {
    assert.deepStrictEqual(result, clauses[index]![1], what);
    used.add(index);
  }
}

test("the command line rule's command words are its ASCII names, and no word with an astral character or a lone surrogate", () => {
  for (const word of words) assert.equal(isCommandWord(word), named(word), JSON.stringify(word));
});

test("the command line rule routes the words before parseArgs as its contract says, for words with astral characters and lone surrogates", () => {
  const all = lists(3);
  assert.equal(all.length, 2380);
  const used = new Set<number>();
  for (const args of all) {
    const [first, second] = args;
    const helpFor = (command: string) => args.length === 2 && first === "help" && second === command;
    holds(routeLeadingWords(args), [
      [args.length > 0 && first === "tool", { command: "tool", args: args.slice(1) }],
      [args.length > 0 && first === "setup", { command: "setup", args: args.slice(1) }],
      [args.length > 0 && first === "uninstall", { command: "uninstall", args: args.slice(1) }],
      [helpFor("setup"), { command: "setup", args: ["--help"] }],
      [helpFor("uninstall"), { command: "uninstall", args: ["--help"] }],
      [(args.length === 0 || (first !== "tool" && first !== "setup" && first !== "uninstall")) && !helpFor("setup") && !helpFor("uninstall"), { command: "parse" }],
    ], JSON.stringify(args), used);
  }
  assert.equal(used.size, 6, "every clause holds for some list");
});

test("the command line rule routes parseArgs's positionals as its contract says, for words with astral characters and lone surrogates", () => {
  const used = new Set<number>();
  for (const p of lists(3)) {
    const [first = "", second = ""] = p;
    const topic = p.length > 0 && (first === "help" || first === "setup" || first === "uninstall");
    for (const help of [false, true]) {
      for (const version of [false, true]) {
        holds(routeParsed(p, help, version), [
          [p.length > 0 && !named(first), { command: "usage-error", problem: "pdd-kit has no command \"" + first + "\"." }],
          [!version && p.length === 2 && topic && !named(second), { command: "usage-error", problem: "pdd-kit help takes one command, not \"" + second + "\"." }],
          [version && p.length === 0, { command: "version" }],
          [version && p.length > 0 && named(first), { command: "usage-error", problem: "--version takes no command." }],
          [!version && p.length === 0 && help, { command: "help", topic: undefined }],
          [!version && p.length === 0 && !help, { command: "usage-error", problem: "Name a command." }],
          [!version && p.length === 1 && first === "tool" && help, { command: "tool", args: ["--help"] }],
          [!version && p.length > 0 && first === "tool" && !(p.length === 1 && help), { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }],
          [!version && p.length > 0 && first === "mcp" && help, { command: "help", topic: "mcp" }],
          [!version && p.length === 1 && first === "mcp" && !help, { command: "mcp" }],
          [!version && p.length > 1 && first === "mcp" && !help, { command: "usage-error", problem: "pdd-kit mcp takes no arguments, not \"" + p.slice(1).join(" ") + "\"." }],
          [!version && p.length === 1 && topic, { command: "help", topic: undefined }],
          [!version && p.length === 2 && topic && second === "tool", { command: "tool", args: ["--help"] }],
          [!version && p.length === 2 && topic && second === "mcp", { command: "help", topic: "mcp" }],
          [!version && p.length === 2 && topic && (second === "help" || second === "setup" || second === "uninstall"), { command: "help", topic: undefined }],
          [!version && p.length > 2 && topic, { command: "usage-error", problem: "pdd-kit help takes one command, not \"" + p.slice(1).join(" ") + "\"." }],
        ], `${JSON.stringify(p)} help=${help} version=${version}`, used);
      }
    }
  }
  assert.equal(used.size, 16, "every clause holds for some list");
});

test("parseCommandLine hands the rule a word with an astral character or a lone surrogate as it is, and names it as it is", () => {
  assert.deepStrictEqual(parseCommandLine(["\uD83D"]), { command: "usage-error", problem: 'pdd-kit has no command "\uD83D".' });
  assert.deepStrictEqual(parseCommandLine(["\u{1F600}", "--help"]), { command: "usage-error", problem: 'pdd-kit has no command "\u{1F600}".' });
  assert.deepStrictEqual(parseCommandLine(["help", "\uDE00"]), { command: "usage-error", problem: 'pdd-kit help takes one command, not "\uDE00".' });
  assert.deepStrictEqual(parseCommandLine(["mcp", "\uD83D", "\u{1F600}"]), { command: "usage-error", problem: 'pdd-kit mcp takes no arguments, not "\uD83D \u{1F600}".' });
  assert.deepStrictEqual(parseCommandLine(["tool", "\uD83D", "--\uDE00", "\u{1F600}"]), { command: "tool", args: ["\uD83D", "--\uDE00", "\u{1F600}"] });
  assert.deepStrictEqual(parseCommandLine(["setup", "\uDE00"]), { command: "setup", args: ["\uDE00"] });
});
