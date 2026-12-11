import { printedText } from "../workflows/lib/printed-path.ts";

/**
 * The reader of the process list `ps -A -o pid= -o ppid=` prints: a line for each process, its id and then its parent's,
 * each a whole number, with blanks around them. A line that isn't two such numbers is unread, for the caller to refuse
 * on, never left out, and so is a list that doesn't end with a line break, which may have been cut short.
 */

/** A process and its parent, by their ids. */
export type ProcessLink = { pid: number; parent: number };

/** Each process the list names, in its order, and each line of it that can't be read. */
export function readProcessList(output: string): { records: ProcessLink[]; unread: string[] } {
  if (output === "") return { records: [], unread: [] };
  const lines = output.split("\n");
  const last = lines.pop()!;
  const unread: string[] = [];
  if (last !== "") unread.push(`"${printedText(last)}" ends the list without a line break, so it may be cut short`);
  const records: ProcessLink[] = [];
  for (const line of lines) {
    const fields = /^[ \t]*(\d{1,10})[ \t]+(\d{1,10})[ \t]*$/.exec(line);
    const pid = Number(fields?.[1]);
    const parent = Number(fields?.[2]);
    if (fields === null || pid > 0x7fff_ffff || parent > 0x7fff_ffff) unread.push(`"${printedText(line)}" isn't a process's id and its parent's`);
    else records.push({ pid, parent });
  }
  return { records, unread };
}
