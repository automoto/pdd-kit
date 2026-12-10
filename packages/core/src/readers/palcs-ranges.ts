/**
 * The reader of palcs's `source_range_info.json` (pal-csharp's R2.2): for each construct palcs emitted, the module it is
 * in, its name, and the C# span it came from. The shape is palcs's own, at the pinned pal-csharp (Pal.Tool's
 * `Provenance`): an array of `{ module, file, construct, source: { file, range: { start, end } } }`, each position a
 * 0-based `{ line, character }`. Every entry not in that shape is unread, so a caller refuses rather than take a construct
 * it can't place for one palcs never emitted.
 */

/** One construct palcs emitted: its module, its name, the C# file it came from, and where it starts there, 0-based. */
export type PalcsConstruct = { module: string; construct: string; file: string; line: number; character: number };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const hasExactly = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const isPosition = (value: unknown): value is { line: number; character: number } =>
  isObject(value) && hasExactly(value, ["line", "character"]) && Number.isSafeInteger(value.line) && Number.isSafeInteger(value.character) && (value.line as number) >= 0 && (value.character as number) >= 0;

/** The construct one entry of the array names, or undefined when the entry isn't in palcs's shape. */
function constructOf(entry: unknown): PalcsConstruct | undefined {
  if (!isObject(entry) || !hasExactly(entry, ["module", "file", "construct", "source"])) return undefined;
  const { module, file, construct, source } = entry;
  if (typeof module !== "string" || typeof file !== "string" || typeof construct !== "string" || !isObject(source) || !hasExactly(source, ["file", "range"])) return undefined;
  const { range } = source;
  if (typeof source.file !== "string" || !isObject(range) || !hasExactly(range, ["start", "end"]) || !isPosition(range.start) || !isPosition(range.end)) return undefined;
  return { module, construct, file: source.file, line: range.start.line, character: range.start.character };
}

/** What `source_range_info.json` holds, read whole: each construct, and each entry, or the whole text, it can't read. */
export function readSourceRanges(text: string): { records: PalcsConstruct[]; unread: string[] } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { records: [], unread: [`source_range_info.json isn't JSON: ${error instanceof Error ? error.message : String(error)}`] };
  }
  if (!Array.isArray(value)) return { records: [], unread: ["source_range_info.json isn't a list of constructs"] };
  const records: PalcsConstruct[] = [];
  const unread: string[] = [];
  value.forEach((entry, at) => {
    const read = constructOf(entry);
    if (read === undefined) unread.push(`source_range_info.json's entry ${at} isn't a construct and its C# span: ${JSON.stringify(entry).slice(0, 200)}`);
    else records.push(read);
  });
  return { records, unread };
}
