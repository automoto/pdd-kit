import { realpath } from "node:fs/promises";
import { isAbsolute, relative } from "node:path";

import { insideFolder } from "./mcp/protocol-rules.ts";

/**
 * Whether `relativePath`, what `path.relative(folder, path)` gives, leads out of `folder`: it is absolute, as for a path
 * on another drive, or its first segment, up to the first `/` or `\`, is `..` itself. A name that merely starts with
 * two dots, such as `..cache`, stays inside. It is the roots rule `pdd-kit mcp` proves, `insideFolder`, negated.
 */
export const leavesFolder = (relativePath: string): boolean => !insideFolder(relativePath, isAbsolute(relativePath));

/**
 * `path`'s path relative to `folder`, both followed through every link, or undefined when it leads out of `folder`, as
 * through a link inside `folder` that leads outside, or when either can't be resolved.
 */
export async function realPathWithin(folder: string, path: string): Promise<string | undefined> {
  const [realFolder, real] = await Promise.all([realpath(folder).catch(() => undefined), realpath(path).catch(() => undefined)]);
  if (realFolder === undefined || real === undefined) return undefined;
  const within = relative(realFolder, real);
  return leavesFolder(within) ? undefined : within;
}
