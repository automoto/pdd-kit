import { printedText } from "../workflows/lib/printed-path.ts";

/** What `dotnet --list-sdks` printed, read whole: the version of each SDK it lists, and each line that isn't one. */
export type DotnetSdks = { records: string[]; unread: string[] };

/**
 * The SDKs `dotnet --list-sdks` lists, one a line as `<version> [<folder>]`, by version; and each other line that holds
 * anything, so a listing that can't be read is told from one that lists no SDK.
 */
export function readDotnetSdks(listing: string): DotnetSdks {
  const records: string[] = [];
  const unread: string[] = [];
  for (const line of listing.split(/\r?\n/).map(entry => entry.trim()).filter(Boolean)) {
    const listed = /^(\S+) \[.+\]$/.exec(line);
    if (listed) records.push(listed[1]!);
    else unread.push(`"${printedText(line)}" isn't an SDK's version and folder`);
  }
  return { records, unread };
}
