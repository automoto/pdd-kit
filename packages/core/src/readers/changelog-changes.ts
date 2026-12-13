import { readNulList } from "./git-list.ts";

/** A partial diff can omit a fragment, so it can't tell us which packages need reminders. */
export function completeNulList(output: string | Uint8Array): { records: string[] } | { problems: string[] } {
  const { records, unread } = readNulList(output);
  return unread.length ? { problems: unread } : { records };
}
