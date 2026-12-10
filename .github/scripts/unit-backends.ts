import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename } from "node:path";

import { imports, type Repository } from "./test-plan.ts";

/**
 * Each committed LemmaScript unit, as `pdd-kit tool backend` takes one: its name, and its files, which are its
 * TypeScript source, its test file when that is committed too, and the source of every unit those import, and so on
 * through those units' own imports, since the backend refuses a helper's contract unless the helper's file is in the
 * unit. A unit is a tracked `.def.lean` that isn't a test's, with its TypeScript file beside it; one with none is no
 * unit this check can read. Units are checked apart, so one unit's code never counts in another's checks.
 */
export function committedUnits(repository: Repository): { name: string; files: string[] }[] {
  const tracked = new Set(repository.files);
  const sourceOf = (generated: string) => `${generated.slice(0, -".def.lean".length)}.ts`;
  const generated = repository.files.filter(file => file.endsWith(".def.lean"));
  const sources = new Set(generated.map(sourceOf).filter(source => tracked.has(source)));
  const edges = imports(repository);
  return generated.filter(file => !file.endsWith(".test.def.lean") && tracked.has(sourceOf(file))).map(file => {
    const source = sourceOf(file);
    const test = `${source.slice(0, -".ts".length)}.test.ts`;
    const own = sources.has(test) ? [source, test] : [source];
    const files = new Set(own);
    const queue = [...own];
    while (queue.length > 0) {
      for (const imported of edges.get(queue.pop()!) ?? []) {
        if (!sources.has(imported) || imported.endsWith(".test.ts") || files.has(imported)) continue;
        files.add(imported);
        queue.push(imported);
      }
    }
    return { name: basename(source, ".ts"), files: [...files] };
  });
}

/**
 * Runs `pdd-kit tool backend --backend lemmascript` on each committed unit in git's index, from this checkout's
 * pdd-kit, and fails when one is refused, as a person who runs it locally sees it. A listing git can't give fails too;
 * an index with no units passes.
 *
 *   node .github/scripts/unit-backends.ts
 */
function main(): number {
  const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
  const units = committedUnits({ files, read: path => readFileSync(path, "utf8") });
  if (units.length === 0) {
    console.log("No committed LemmaScript unit is in git's index.");
    return 0;
  }
  const refused: string[] = [];
  for (const unit of units) {
    console.log(`${unit.name}: ${unit.files.join(" ")}`);
    // The tool reads a word that starts with - as an option, and takes no --, so such a path goes by ./ instead.
    const paths = unit.files.map(file => (file.startsWith("-") ? `./${file}` : file));
    const run = spawnSync(process.execPath, ["bin/pdd-kit.mjs", "tool", "backend", "--backend", "lemmascript", "--name", unit.name, ...paths], { stdio: "inherit" });
    if (run.status !== 0) refused.push(unit.name);
  }
  if (refused.length > 0) {
    console.error(`pdd-kit tool backend refused ${refused.length} of ${units.length} committed units: ${refused.join(", ")}`);
    return 1;
  }
  return 0;
}

if (import.meta.main) process.exitCode = main();
