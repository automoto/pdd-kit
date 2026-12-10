import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { leanHeaderImports } from "./unit-shards.ts";

/** The packages whose prebuilt files Mathlib's cache holds, as `isPartOfMathlibCache` in its Cache/IO.lean names them. */
const cachePackages = new Set(["Mathlib", "Batteries", "BatteriesRecycling", "Aesop", "Cli", "ImportGraph", "LeanSearchClient", "Plausible", "Qq", "ProofWidgets"]);

/** The toolchain's own packages, which come with Lean. */
const toolchainPackages = new Set(["Init", "Lean", "Std", "Lake"]);

/**
 * A part of a module name the cache CLI reads as the module it names, and nothing else: a plain ASCII identifier. An
 * escaped part can hold spaces, dots, slashes or a glob's `*`, and a name whose last part is `lean` reads as a file.
 */
const plainPart = /^[A-Za-z_][A-Za-z0-9_']*$/;

/**
 * The modules of Mathlib's cache the `roots` need, by name, for `lake exe cache get` to fetch with everything they
 * import: each import of a cached package, from the roots and from every file of `files` their other imports lead to,
 * however deep. A module `A.«b.c»` leads to each file whose path ends `A/b.c.lean`, as touchedUnits finds them. A
 * string, why every file of the cache must be fetched instead, when a header can't be read, an import leads nowhere, or
 * a cached module's name isn't plain parts that the cache CLI can only read as that module.
 */
export function cacheModules(files: readonly string[], read: (path: string) => string, roots: readonly string[]): string[] | string {
  const modules = new Set<string>();
  const seen = new Set(roots);
  const pending = [...roots];
  while (pending.length > 0) {
    const file = pending.pop()!;
    const header = leanHeaderImports(read(file));
    if (header === undefined) return `${file}'s header can't be read for its imports`;
    for (const parts of header) {
      if (cachePackages.has(parts[0]!)) {
        if (!parts.every(part => plainPart.test(part)) || parts.at(-1) === "lean") return `${file} imports ${JSON.stringify(parts.join("."))}, which the cache CLI can't be given as one module name`;
        modules.add(parts.join("."));
        continue;
      }
      if (toolchainPackages.has(parts[0]!)) continue;
      const tail = `${parts.join("/")}.lean`;
      const found = files.filter(other => other === tail || other.endsWith(`/${tail}`));
      if (found.length === 0) return `${file} imports ${parts.join(".")}, which no file here holds`;
      for (const next of found) if (!seen.has(next)) { seen.add(next); pending.push(next); }
    }
  }
  return [...modules].sort();
}

/**
 * The Lean files the LemmaScript proof steps build for each committed unit, as the build step names its modules: for
 * each tracked `<stem>.def.lean`, its `<stem>.types`, `.def`, `.spec` and `.proof` files that are tracked.
 */
export function unitLeanFiles(tracked: readonly string[]): string[] {
  const stems = new Set(tracked.filter(file => file.endsWith(".def.lean")).map(file => file.slice(0, -".def.lean".length)));
  return tracked.filter(file => {
    const match = /^(.*)\.(?:types|def|spec|proof)\.lean$/.exec(file);
    return match !== null && stems.has(match[1]!);
  });
}

/**
 * Prints, one per line, the modules of Mathlib's cache that the committed units' Lean files need, at HEAD and through
 * the vendored LemmaScript and Velvet checkouts they import, for `lake exe cache get` to fetch with their imports
 * instead of every file of Mathlib. Prints nothing, so the fetch takes every file, when that can't be told.
 *
 *   lake exe cache get $(node .github/scripts/mathlib-modules.ts)
 */
function main(): number {
  const top = join(import.meta.dirname, "..", "..");
  const listed = (folder: string, ...command: string[]) => execFileSync("git", ["-C", join(top, folder), ...command], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(path => path.endsWith(".lean")).map(path => (folder === "." ? path : `${folder}/${path}`));
  const tracked = listed(".", "ls-tree", "-r", "-z", "--name-only", "HEAD");
  const roots = [...unitLeanFiles(tracked), ".github/pdd-kit/PddKitAudit.lean"];
  const files = [...tracked, ...listed(".pdd-kit/vendor/LemmaScript", "ls-files", "-z"), ...listed(".pdd-kit/vendor/velvet", "ls-files", "-z")];
  const modules = cacheModules(files, path => readFileSync(join(top, path), "utf8"), roots);
  if (typeof modules === "string") {
    console.error(`${modules}, so every file of Mathlib's cache is fetched.`);
    return 0;
  }
  console.error(`The proofs import ${modules.length} modules of Mathlib's cache; the fetch takes them and what they import.`);
  for (const module of modules) console.log(module);
  return 0;
}

if (import.meta.main) process.exitCode = main();
