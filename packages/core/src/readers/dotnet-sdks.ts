import { printedText } from "../workflows/lib/printed-path.ts";
import { readSdkLines } from "./dotnet-sdk-lines.ts";

/** What `dotnet --list-sdks` printed, read whole: the version of each SDK it lists, and each line that isn't one. */
export type DotnetSdks = { records: string[]; unread: string[] };

/**
 * The SDKs `dotnet --list-sdks` lists, one a line as `<version> [<folder>]`, by version; and each other line that holds
 * anything, so a listing that can't be read is told from one that lists no SDK. The lines are read by dotnet-sdk-lines.ts's
 * proved reader; the words of each unread line are this file's.
 */
export function readDotnetSdks(listing: string): DotnetSdks {
  const read = readSdkLines(listing);
  return { records: read.records, unread: read.unread.map(line => `"${printedText(line)}" isn't an SDK's version and folder`) };
}
