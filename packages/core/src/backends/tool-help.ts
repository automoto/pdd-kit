/**
 * Uniform A6 CLI help formatting for every `pdd-kit tool` command.
 *
 * Every help screen uses the same section order:
 *   1. One-line summary
 *   2. Usage
 *   3. Optional short description paragraphs
 *   4. Arguments (when positional arguments exist)
 *   5. Options (always ending with `-h, --help`)
 *   6. Exit codes
 *   7. Example
 *   8. Expected output
 */

import { readOptionWords } from "./option-rules.ts";

export interface ToolHelpEntry {
  readonly term: string;
  readonly description: string;
}

export interface ToolHelp {
  /** One-line third-person present summary ending in a period. */
  readonly summary: string;
  /** Command synopsis line(s) without the `Usage:` prefix. */
  readonly usage: string | readonly string[];
  /** Optional short explanatory paragraphs shown after Usage. */
  readonly details?: readonly string[];
  /** Positional arguments, when the command takes any. */
  readonly arguments?: readonly ToolHelpEntry[];
  /** Command flags parsed by code (`-h, --help` is added automatically if omitted). */
  readonly options: readonly ToolHelpEntry[];
  /** Exit codes verified against the implementation. */
  readonly exitCodes: readonly ToolHelpEntry[];
  /** One runnable command example. */
  readonly example: string;
  /** Realistic expected output printed by the example. */
  readonly expectedOutput: string;
}

/**
 * A call a `pdd-kit tool` command can't understand: an argument it needs is missing, or an option is missing its value or
 * given one it can't take. `pdd-kit tool` prints its message and how to see the command's help, and exits 2.
 */
export class UsageError extends Error {}

/**
 * `args` as the tool reads them, or why they aren't a call the help screen `help` describes: the first option it doesn't
 * list, a listed option missing its value, or a flag given one. A listed option's `--name=value` comes back as two
 * words, `--name` and `value`, the form every tool reads. A tool that `forwards` the options it doesn't list to the
 * program it runs keeps those as they are, and only its own options are checked. `command` is how a message names the
 * command, as `pdd-kit tool verus report`. The decisions are option-rules.ts's, which LemmaScript proves.
 */
export function readOptions(command: string, args: readonly string[], help: ToolHelp, forwards = false): { args: string[] } | { problem: string } {
  const reading = readOptionWords([...args], help.options.map(entry => entry.term), forwards);
  if (reading.ok) return { args: reading.words };
  const name = reading.name;
  if (reading.problem === "unknown") {
    const listed = help.options.filter(entry => !entry.term.includes("--help")).map(entry => entry.term);
    return { problem: `${command} has no option ${name}. ${listed.length ? `Its options are ${listed.join(", ")}.` : "It takes no options."} Run ${command} --help for what each does.` };
  }
  if (reading.problem === "takes-no-value") return { problem: `${command} ${name} takes no value: pass ${name} alone. Run ${command} --help for its options.` };
  return { problem: `${command} ${name} needs a value. Run ${command} --help for its options.` };
}

const maxLineWidth = 96;
const maxInlineTermWidth = 26;
const helpOption: ToolHelpEntry = { term: "-h, --help", description: "Prints this help text and exits." };

/** Wraps plain prose `text` to `width` characters, indenting continuation lines with `indent`. */
function wrapText(text: string, firstIndent: string, restIndent: string, width = maxLineWidth): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let indent = firstIndent;
  let current = `${indent}${words[0]!}`;
  for (let index = 1; index < words.length; index++) {
    const word = words[index]!;
    if (current.length + 1 + word.length <= width) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      indent = restIndent;
      current = `${indent}${word}`;
    }
  }
  lines.push(current);
  return lines;
}

/** Formats an aligned two-column list of entries under a section heading. */
export function formatEntries(entries: readonly ToolHelpEntry[], indent = "  "): string[] {
  const inlineWidths = entries.map(entry => entry.term.length).filter(length => length <= maxInlineTermWidth);
  const column = inlineWidths.length ? Math.max(...inlineWidths) : 0;
  const lines: string[] = [];
  for (const entry of entries) {
    if (entry.term.length <= maxInlineTermWidth) {
      const prefix = `${indent}${entry.term.padEnd(column)}  `;
      const continuation = " ".repeat(prefix.length);
      lines.push(...wrapText(entry.description, prefix, continuation));
    } else {
      lines.push(`${indent}${entry.term}`);
      const continuation = `${indent}    `;
      lines.push(...wrapText(entry.description, continuation, continuation));
    }
  }
  return lines;
}

/** Indents every line of `block` by `indent`. */
const indentBlock = (block: string, indent = "  "): string[] =>
  block.split("\n").map(line => (line.length ? `${indent}${line}` : ""));

/** Renders `help` in the uniform A6 CLI help layout. */
export function formatToolHelp(help: ToolHelp): string {
  const usageLines = Array.isArray(help.usage) ? help.usage : [help.usage];
  const hasHelp = help.options.some(entry => entry.term.includes("--help"));
  const options = hasHelp ? help.options : [...help.options, helpOption];

  const sections: string[] = [
    help.summary,
    ["Usage:", ...usageLines.map(line => `  ${line}`)].join("\n"),
  ];

  if (help.details?.length) {
    sections.push(help.details.map(paragraph => wrapText(paragraph, "", "").join("\n")).join("\n\n"));
  }
  if (help.arguments?.length) {
    sections.push(["Arguments:", ...formatEntries(help.arguments)].join("\n"));
  }
  sections.push(["Options:", ...formatEntries(options)].join("\n"));
  sections.push(["Exit codes:", ...formatEntries(help.exitCodes)].join("\n"));
  sections.push(["Example:", ...indentBlock(help.example)].join("\n"));
  sections.push(["Expected output:", ...indentBlock(help.expectedOutput)].join("\n"));

  return sections.join("\n\n");
}
