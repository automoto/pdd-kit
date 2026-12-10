/**
 * A reader of what the LemmaScript trust account's reading of a Lean file, command by command, prints (`commandsProgram`,
 * run with `lean --run`): one JSON object a line. The first gives the file's header: the byte after its last token, each
 * import it read as another module, by its range and that module, and whether it imported one the file doesn't. Each next
 * line is a command (the commands its `in`s chain, each with its syntax kind and range, and the ranges of its arguments
 * when the reading gives them), and the last counts the commands. In their place, a line can give the error Lean reported reading the file.
 * A range is a pair of UTF-8 byte offsets, of a source's first byte and of the byte after it. The reader reads its input
 * whole: a line that is none of these is returned as unread, on which the caller refuses rather than guess where a command
 * starts or ends.
 */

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

/** `stdout`, the reading's output, read whole. */
export function readLeanCommands(stdout: string): LeanCommands {
  const read: LeanCommands = { header: undefined, records: [], count: undefined, error: undefined, unread: [] };
  for (const line of stdout.split("\n")) {
    if (line.trim() === "") continue;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      read.unread.push(line);
      continue;
    }
    const entry = (typeof value === "object" && value !== null ? value : {}) as { header?: unknown; renamed?: unknown; added?: unknown; parts?: unknown; args?: unknown; commands?: unknown; error?: { line?: unknown; text?: unknown } };
    const keys = Object.keys(entry).sort().join(",");
    if (keys === "added,header,renamed" && Number.isSafeInteger(entry.header) && (entry.header as number) >= 0 && Array.isArray(entry.renamed) && entry.renamed.every(isRenamed) && typeof entry.added === "boolean" && read.header === undefined && !read.records.length) {
      read.header = { end: entry.header as number, renamed: entry.renamed, added: entry.added };
    } else if ((keys === "parts" || keys === "args,parts") && Array.isArray(entry.parts) && entry.parts.length && entry.parts.every(isPart)
      && (entry.args === undefined || Array.isArray(entry.args) && entry.args.every(arg => arg === null || isRange(arg))) && read.count === undefined) {
      read.records.push({ parts: entry.parts, ...entry.args === undefined ? {} : { args: entry.args as (ByteRange | null)[] } });
    } else if (keys === "commands" && Number.isSafeInteger(entry.commands) && read.count === undefined) read.count = entry.commands as number;
    else if (keys === "error" && typeof entry.error?.text === "string" && (entry.error.line === undefined || Number.isSafeInteger(entry.error.line))) {
      read.error ??= { line: entry.error.line as number | undefined, text: entry.error.text };
    } else read.unread.push(line);
  }
  return read;
}
