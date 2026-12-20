import { printedText } from "../workflows/lib/printed-path.ts";

/** The subset of `go list -json` fields that Gobra's trust gate checks for build parity. */
export interface GoListPackage {
  ImportPath?: string;
  Dir?: string;
  GoFiles?: string[];
  TestGoFiles?: string[];
  CgoFiles?: string[];
  Imports?: string[];
  TestImports?: string[];
  Error?: { Err?: string };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isOptionalString = (value: unknown): value is string | undefined =>
  value === undefined || typeof value === "string";

const isOptionalStringArray = (value: unknown): value is string[] | undefined =>
  value === undefined || (Array.isArray(value) && value.every(item => typeof item === "string"));

/**
 * Reads `go list -json .` output whole: parses the package object and verifies the fields the Gobra trust gate
 * inspects, returning any malformed output in `unread` so the caller refuses rather than trusting partial data.
 */
export function readGoList(text: string): { records: GoListPackage[]; unread: string[] } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return {
      records: [],
      unread: [`go list -json output isn't JSON: ${printedText(error instanceof Error ? error.message : String(error))}`],
    };
  }
  if (!isRecord(value)) {
    return { records: [], unread: ["go list -json output isn't a JSON object"] };
  }
  if (
    !isOptionalString(value.ImportPath)
    || !isOptionalString(value.Dir)
    || !isOptionalStringArray(value.GoFiles)
    || !isOptionalStringArray(value.TestGoFiles)
    || !isOptionalStringArray(value.CgoFiles)
    || !isOptionalStringArray(value.Imports)
    || !isOptionalStringArray(value.TestImports)
    || (value.Error !== undefined && (!isRecord(value.Error) || !isOptionalString(value.Error.Err)))
  ) {
    return { records: [], unread: ["go list -json object has unexpected field types"] };
  }
  return {
    records: [{
      ImportPath: value.ImportPath,
      Dir: value.Dir,
      GoFiles: value.GoFiles,
      TestGoFiles: value.TestGoFiles,
      CgoFiles: value.CgoFiles,
      Imports: value.Imports,
      TestImports: value.TestImports,
      Error: value.Error as { Err?: string } | undefined,
    }],
    unread: [],
  };
}
