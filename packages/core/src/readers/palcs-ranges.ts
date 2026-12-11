import { printedText } from "../workflows/lib/printed-path.ts";

/**
 * The reader of palcs's `source_range_info.json` (pal-csharp's R2.2): for each construct palcs emitted, the module it is
 * in, its name, and the C# span it came from. The shape is palcs's own, at the pinned pal-csharp (Pal.Tool's
 * `Provenance`): an array of `{ module, file, construct, source: { file, range: { start, end } } }`, each position a
 * 0-based `{ line, character }`. Every entry not in that shape is unread, so a caller refuses rather than take a construct
 * it can't place for one palcs never emitted. Which entries are records and which are unread, every entry one or the
 * other, in order, is decided in palcs-ranges-rules.ts, proved with LemmaScript.
 */
import { readRecords, unreadEntries, type PalcsConstruct, type RangeEntry } from "./palcs-ranges-rules.ts";

export type { PalcsConstruct };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const hasExactly = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
/** Whether `value` is a position in palcs's shape: exactly a line and a character, both safe integers. Whether they are 0 or more, palcs-ranges-rules.ts decides. */
const isPosition = (value: unknown): value is { line: number; character: number } =>
  isObject(value) && hasExactly(value, ["line", "character"]) && Number.isSafeInteger(value.line) && Number.isSafeInteger(value.character);

/** An entry not in palcs's shape, as palcs-ranges-rules.ts takes one. */
const unshaped: RangeEntry = { shaped: false, module: "", construct: "", file: "", startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0 };

/** One entry of the array as palcs-ranges-rules.ts reads it: whether it is in palcs's shape, and its fields when it is. */
function entryOf(entry: unknown): RangeEntry {
  if (!isObject(entry) || !hasExactly(entry, ["module", "file", "construct", "source"])) return unshaped;
  const { module, file, construct, source } = entry;
  if (typeof module !== "string" || typeof file !== "string" || typeof construct !== "string" || !isObject(source) || !hasExactly(source, ["file", "range"])) return unshaped;
  const { range } = source;
  if (typeof source.file !== "string" || !isObject(range) || !hasExactly(range, ["start", "end"]) || !isPosition(range.start) || !isPosition(range.end)) return unshaped;
  return { shaped: true, module, construct, file: source.file, startLine: range.start.line, startCharacter: range.start.character, endLine: range.end.line, endCharacter: range.end.character };
}

/** What `source_range_info.json` holds, read whole: each construct, and each entry, or the whole text, it can't read. */
export function readSourceRanges(text: string): { records: PalcsConstruct[]; unread: string[] } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { records: [], unread: [`source_range_info.json isn't JSON: ${printedText(error instanceof Error ? error.message : String(error))}`] };
  }
  if (!Array.isArray(value)) return { records: [], unread: ["source_range_info.json isn't a list of constructs"] };
  const listed: unknown[] = value;
  const entries = listed.map(entryOf);
  const unread = unreadEntries(entries).map(at => `source_range_info.json's entry ${at} isn't a construct and its C# span: ${printedText(String(JSON.stringify(listed[at])).slice(0, 200))}`);
  return { records: readRecords(entries), unread };
}
