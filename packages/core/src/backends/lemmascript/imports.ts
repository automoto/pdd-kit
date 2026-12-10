/**
 * Where a TypeScript import points inside the repository, found the way the TypeScript compiler finds it: a relative
 * specifier from the importing file's folder, or one of the `paths` aliases in the repository's tsconfig.json, from its
 * `baseUrl` (the tsconfig's folder when it names none). A package import, a path that leaves the repository or enters
 * `node_modules`, a file a link in the repository leads out of it to, a tsconfig.json that can't be parsed, and an alias
 * it only inherits through `extends` resolve to nothing, and the caller refuses what it can't read.
 */
import { readFile, stat } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

import { realPathWithin } from "../../leaves-folder.ts";
import { chooseAlias, compiledSource, fillTarget, isRelativeSpecifier, isTypeScriptPath, staysInRoot } from "./import-rules.ts";

const typeScript = [".ts", ".mts", ".cts"];

/** tsconfig.json as it is written, JSON with comments and trailing commas, parsed, or nothing when it isn't that. */
function parseJsonc(text: string): unknown {
  let plain = "";
  for (let at = 0; at < text.length; at++) {
    const char = text[at]!;
    if (char === "\"") {
      let end = at + 1;
      while (end < text.length && text[end] !== "\"") end += text[end] === "\\" ? 2 : 1;
      plain += text.slice(at, end + 1);
      at = end;
    } else if (char === "/" && text[at + 1] === "/") {
      while (at < text.length && text[at] !== "\n") at++;
      plain += "\n";
    } else if (char === "/" && text[at + 1] === "*") {
      const end = text.indexOf("*/", at + 2);
      if (end < 0) return undefined;
      at = end + 1;
    } else plain += char;
  }
  try {
    return JSON.parse(plain.replace(/,(\s*[}\]])/g, "$1"));
  } catch {
    return undefined;
  }
}

type Aliases = { base: string; paths: [pattern: string, targets: string[]][] };

/** The `paths` aliases of `root`'s tsconfig.json and the folder they resolve from, or none when it has none or can't be read. */
export async function tsconfigAliases(root: string): Promise<Aliases | undefined> {
  const text = await readFile(join(root, "tsconfig.json"), "utf8").catch(() => undefined);
  const config = text === undefined ? undefined : parseJsonc(text) as { compilerOptions?: { baseUrl?: unknown; paths?: unknown } } | undefined;
  const options = config?.compilerOptions;
  if (typeof options?.paths !== "object" || options.paths === null) return undefined;
  const paths = Object.entries(options.paths).filter((entry): entry is [string, string[]] => Array.isArray(entry[1]) && entry[1].every(target => typeof target === "string"));
  return { base: resolve(root, typeof options.baseUrl === "string" ? options.baseUrl : "."), paths };
}

/**
 * The paths an alias maps `specifier` to, as TypeScript matches `paths`: the key the alias rule picks, and only its
 * targets, in order, each with the text the key's `*` captured in place of its own one `*`, as written when it has none,
 * and skipped when it has more.
 */
function aliasTargets(aliases: Aliases | undefined, specifier: string): string[] {
  if (aliases === undefined) return [];
  const choice = chooseAlias(aliases.paths.map(([pattern]) => pattern), specifier);
  if (choice.index < 0) return [];
  return aliases.paths[choice.index]![1].flatMap(target => {
    const filled = fillTarget(target, choice.captured);
    return filled.usable ? [resolve(aliases.base, filled.path)] : [];
  });
}

const isFile = (path: string) => stat(path).then(found => found.isFile(), () => false);

/** The TypeScript file a module path names: itself when it ends in `.ts`, `.mts` or `.cts`, the TypeScript a `.js`, `.mjs` or `.cjs` is compiled from, or the path with one of those added, or its `index.ts`. */
async function typeScriptFile(path: string): Promise<string | undefined> {
  const compiled = compiledSource(path);
  const candidates = isTypeScriptPath(path) ? [path]
    : compiled.found ? [compiled.source]
    : [...typeScript.map(extension => `${path}${extension}`), join(path, "index.ts")];
  for (const candidate of candidates) if (await isFile(candidate)) return candidate;
  return undefined;
}

/** Whether `path` is in `root` and not in `node_modules`, both as written and with every link followed. */
const inside = async (root: string, path: string) => {
  for (const within of [relative(root, path), await realPathWithin(root, path)]) {
    if (within === undefined || !staysInRoot(within, isAbsolute(within), sep)) return false;
  }
  return true;
};

/** The TypeScript file in `root` that `specifier`, imported by `from`, names, or nothing when no relative path or tsconfig alias leads to one. */
export async function resolveImport(specifier: string, from: string, root: string, aliases: Aliases | undefined): Promise<string | undefined> {
  const paths = isRelativeSpecifier(specifier) ? [resolve(dirname(from), specifier)] : aliasTargets(aliases, specifier);
  for (const path of paths) {
    const file = await typeScriptFile(path);
    if (file !== undefined && await inside(root, file)) return file;
  }
  return undefined;
}
