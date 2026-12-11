/**
 * The reader of git's index as `git ls-files -s -z` prints it: each entry is `<mode> <object> <stage>\t<path>` and
 * ends with a NUL, so a path is read exactly as git names it. An entry of any other shape is unread, never guessed at.
 */
import { readNulList } from "./git-list.ts";

/** One entry of git's index: the file's mode, its blob's id (SHA-1 or SHA-256), its merge stage, and its path. */
export interface IndexEntry { mode: string; object: string; stage: string; path: string }

const entryShape = /^([0-7]{6}) ([0-9a-f]{40}|[0-9a-f]{64}) ([0-3])\t([\s\S]+)$/;

/** The entries of `git ls-files -s -z`, in git's order, and each part of it that isn't one. */
export function readIndexEntries(output: string | Uint8Array): { records: IndexEntry[]; unread: string[] } {
  const listed = readNulList(output);
  const records: IndexEntry[] = [];
  const unread = [...listed.unread];
  for (const record of listed.records) {
    const read = entryShape.exec(record);
    if (read === null) unread.push(`"${record}" isn't an index entry: <mode> <object> <stage>, a tab, then the path`);
    else records.push({ mode: read[1]!, object: read[2]!, stage: read[3]!, path: read[4]! });
  }
  return { records, unread };
}
