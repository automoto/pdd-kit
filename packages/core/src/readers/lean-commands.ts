import { printedText } from "../workflows/lib/printed-path.ts";

/**
 * A reader of what the LemmaScript trust account's reading of a Lean file, command by command, prints (`commandsProgram`,
 * run with `lean --run`): one JSON object a line. The first gives the file's header: the byte after its last token, each
 * import it read as another module, by its range and that module, and whether it imported one the file doesn't. Each next
 * line is a command (the commands its `in`s chain, each with its syntax kind and range, and the ranges of its arguments
 * when the reading gives them), and the last counts the commands. In their place, a line can give the error Lean reported reading the file.
 * A range is a pair of UTF-8 byte offsets, of a source's first byte and of the byte after it. The reader reads its input
 * whole: a line that is none of these is returned as unread, on which the caller refuses rather than guess where a command
 * starts or ends. Which line is which, by their order, is lean-commands-rules.ts's to decide, as LemmaScript proves it.
 */

import { placeLines } from "./lean-commands-rules.ts";

/** A range of a file's source: the UTF-8 byte offsets of its first byte and of the byte after its last. */
export type ByteRange = [number, number];

/** One command of the file: the commands its `in`s chain, in order (`a in b in c` as `a`, `b` and `c`), and its last one's arguments' ranges, when the reading gives them (null for an argument with no source). */
export type LeanCommand = { parts: { kind: string; range: ByteRange }[]; args?: (ByteRange | null)[] };

/** The file's header as the reading took it: the byte after its last token (0 when it has none), each import it read as another module, and whether it imported one the file doesn't, after the header's own. */
export type LeanHeader = { end: number; renamed: { range: ByteRange; module: string }[]; added: boolean };

/** The reading, read whole: the header, the commands, their count as the last line gives it, the error Lean reported, and each line that is none of these. */
export type LeanCommands = { header: LeanHeader | undefined; records: LeanCommand[]; count: number | undefined; error: { line: number | undefined; text: string } | undefined; unread: string[] };

const isRange = (value: unknown): value is ByteRange =>
  Array.isArray(value) && value.length === 2 && value.every(Number.isSafeInteger) && 0 <= value[0] && value[0] <= value[1];

const isRenamed = (value: unknown): value is { range: ByteRange; module: string } =>
  typeof value === "object" && value !== null && typeof (value as { module?: unknown }).module === "string" && isRange((value as { range?: unknown }).range);

const isPart = (value: unknown): value is { kind: string; range: ByteRange } =>
  typeof value === "object" && value !== null && typeof (value as { kind?: unknown }).kind === "string" && isRange((value as { range?: unknown }).range);

/** What one line of the reading holds once its JSON is read: its kind, as lean-commands-rules.ts numbers them, and its entry. */
type Line = { kind: number; entry: Entry };

type Entry = { header?: unknown; renamed?: unknown; added?: unknown; parts?: unknown; args?: unknown; commands?: unknown; error?: { line?: unknown; text?: unknown } };

/**
 * What one line holds, by its JSON's shape alone: blanks (0), no JSON (1), a header (2), a command (3), the count (4),
 * an error (5) or any other JSON (6). Where the line goes, by the lines before it, is lean-commands-rules.ts's to decide.
 */
function lineOf(line: string): Line {
  if (line.trim() === "") return { kind: 0, entry: {} };
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return { kind: 1, entry: {} };
  }
  const entry = (typeof value === "object" && value !== null ? value : {}) as Entry;
  const keys = Object.keys(entry).sort().join(",");
  if (keys === "added,header,renamed" && Number.isSafeInteger(entry.header) && (entry.header as number) >= 0 && Array.isArray(entry.renamed) && entry.renamed.every(isRenamed) && typeof entry.added === "boolean") return { kind: 2, entry };
  if ((keys === "parts" || keys === "args,parts") && Array.isArray(entry.parts) && entry.parts.length && entry.parts.every(isPart)
    && (entry.args === undefined || Array.isArray(entry.args) && entry.args.every(arg => arg === null || isRange(arg)))) return { kind: 3, entry };
  if (keys === "commands" && Number.isSafeInteger(entry.commands)) return { kind: 4, entry };
  if (keys === "error" && typeof entry.error?.text === "string" && (entry.error.line === undefined || Number.isSafeInteger(entry.error.line))) return { kind: 5, entry };
  return { kind: 6, entry };
}

/** `stdout`, the reading's output, read whole. */
export function readLeanCommands(stdout: string): LeanCommands {
  const texts = stdout.split("\n");
  const lines = texts.map(lineOf);
  const placed = placeLines(lines.map(line => line.kind));
  const at = (index: number) => lines[index]!.entry;
  const header = placed.header < 0 ? undefined : at(placed.header);
  const error = placed.error < 0 ? undefined : at(placed.error).error!;
  return {
    header: header === undefined ? undefined : { end: header.header as number, renamed: header.renamed as LeanHeader["renamed"], added: header.added as boolean },
    records: placed.records.map(index => {
      const { parts, args } = at(index);
      return { parts: parts as LeanCommand["parts"], ...args === undefined ? {} : { args: args as (ByteRange | null)[] } };
    }),
    count: placed.count < 0 ? undefined : at(placed.count).commands as number,
    error: error === undefined ? undefined : { line: error.line as number | undefined, text: error.text as string },
    // A line the reading can't place is Lean's own text, which a refusal quotes, so each control in it is written as \u{…}.
    unread: placed.unread.map(index => printedText(texts[index]!)),
  };
}
