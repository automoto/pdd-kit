import { insideFolder } from "./mcp/protocol-rules.ts";

/**
 * A path as a repository shows it, read from `relativePath`, what `path.relative(folder, path)` gives, whether that is
 * absolute, and the separator the system writes between names: `.` for the folder itself, undefined for a path the
 * folder rule counts as outside it, and otherwise the same names with `/` between them.
 */
export function fromRelative(relativePath: string, isAbsolute: boolean, separator: string): string | undefined {
  if (relativePath === "") return ".";
  if (!insideFolder(relativePath, isAbsolute)) return undefined;
  let shown = "";
  let at = 0;
  while (at < relativePath.length) {
    const char = relativePath.slice(at, at + 1);
    shown = shown + (char === separator ? "/" : char);
    at = at + 1;
  }
  return shown;
}
