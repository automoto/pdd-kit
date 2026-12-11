import { printedText } from "../workflows/lib/printed-path.ts";

/**
 * The reader of what F* prints when it checks a file with `--message_format json`: each issue as the JSON line F* prints
 * for it, and each of F*'s own lines that say what it verified or how many errors it reported. Every other line is
 * unread, so a caller refuses rather than take a line it can't read as nothing said.
 *
 * The shapes are F*'s own (FStarC.Errors' `json_of_issue`, FStarC.Range.Type's `json_of_range`, and FStarC.Main's
 * `finished_message`, at the pinned F*): an issue is `{ msg, level, range, number, ctx }`, its level one of `Error`,
 * `Warning`, `Info` and `NotImplemented`, its range `null` or `{ def, use }`, each a file and two positions.
 */

import { readLine, splitOutput } from "./fstar-rules.ts";

/** One issue F* reported: its level, its warning or error number (none for an info), its text, and the file and line it is about. */
export type FStarIssue = { level: "Error" | "Warning" | "Info" | "NotImplemented"; number: number | undefined; text: string; file: string | undefined; line: number };

/** One line F* printed, read: an issue; a module or interface it verified; or the count of errors it reported, 0 when it says every condition was discharged. */
export type FStarRecord =
  | { kind: "issue"; issue: FStarIssue }
  | { kind: "verified"; module: string; iface: boolean }
  | { kind: "errors"; count: number };

const levels = new Set(["Error", "Warning", "Info", "NotImplemented"]);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const hasExactly = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const isPosition = (value: unknown) => isObject(value) && hasExactly(value, ["line", "col"]) && Number.isSafeInteger(value.line) && Number.isSafeInteger(value.col);
const isPlace = (value: unknown): value is { file_name: string; start_pos: { line: number } } =>
  isObject(value) && hasExactly(value, ["file_name", "start_pos", "end_pos"]) && typeof value.file_name === "string" && isPosition(value.start_pos) && isPosition(value.end_pos);
const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every(entry => typeof entry === "string");

/** The issue a JSON line holds, or undefined when the line isn't one in F*'s shape. */
function issueOf(line: string): FStarIssue | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (!isObject(value) || !hasExactly(value, ["msg", "level", "range", "number", "ctx"])) return undefined;
  const { msg, level, range, number, ctx } = value;
  if (!isStrings(msg) || typeof level !== "string" || !levels.has(level) || !isStrings(ctx)) return undefined;
  if (number !== null && !Number.isSafeInteger(number)) return undefined;
  let at: { file_name: string; start_pos: { line: number } } | undefined;
  if (range !== null) {
    if (!isObject(range) || !hasExactly(range, ["def", "use"]) || !isPlace(range.def)) return undefined;
    const use = range.use;
    if (!isPlace(use)) return undefined;
    at = use;
  }
  return { level: level as FStarIssue["level"], number: number === null ? undefined : number as number, text: msg.join(" "), file: at?.file_name, line: at?.start_pos.line ?? 0 };
}

/**
 * Each line of what F* printed, read whole: an issue, a module or interface it verified, or its count of errors; and
 * each other line that isn't blank, unread. fstar-rules.ts splits the output and reads each line's form; a line that
 * starts with `{` is an issue only when it holds one in F*'s shape.
 */
export function readFStarOutput(output: string): { records: FStarRecord[]; unread: string[] } {
  const records: FStarRecord[] = [];
  const unread: string[] = [];
  for (const line of splitOutput(output)) {
    const read = readLine(line);
    if (read.kind === "blank") continue;
    const issue = read.kind === "issue" ? issueOf(line) : undefined;
    if (issue !== undefined) records.push({ kind: "issue", issue });
    else if (read.kind === "verified") records.push({ kind: "verified", module: read.name, iface: read.iface });
    else if (read.kind === "errors") records.push({ kind: "errors", count: read.count });
    else unread.push(printedText(line));
  }
  return { records, unread };
}
