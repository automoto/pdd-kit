import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { imports, type Repository } from "./test-plan.ts";

/**
 * Committed units, each by its TypeScript source, grouped so that a unit and every unit it imports from share a group,
 * and so on through those units' own imports. The trust gate takes a function a unit imports as proved only when it
 * checks the file the import names, so a trust gate run over one group finds every proof the group's units import. A
 * unit that reaches another only through a module that isn't a unit, or by naming its file, imports no proof from it.
 */
export function unitGroups(repository: Repository, units: readonly string[]): string[][] {
  const edges = imports(repository);
  const group = new Map(units.map(unit => [unit, unit]));
  const find = (unit: string): string => {
    const parent = group.get(unit)!;
    if (parent === unit) return unit;
    const root = find(parent);
    group.set(unit, root);
    return root;
  };
  for (const unit of units) {
    for (const imported of edges.get(unit) ?? []) if (group.has(imported)) group.set(find(imported), find(unit));
  }
  const groups = new Map<string, string[]>();
  for (const unit of units) groups.set(find(unit), [...(groups.get(find(unit)) ?? []), unit]);
  return [...groups.values()];
}

/** Groups spread over `total` runners, the largest first, each to the runner with the fewest units so far. */
export function runnerParts(groups: readonly (readonly string[])[], total: number): string[][] {
  const parts: string[][] = Array.from({ length: total }, () => []);
  for (const group of [...groups].sort((left, right) => right.length - left.length || left[0]!.localeCompare(right[0]!))) {
    parts.reduce((fewest, part) => (part.length < fewest.length ? part : fewest)).push(...group);
  }
  return parts;
}

/**
 * The units runner `shard` of `total` proves, as the generated files that name them: each tracked `.def.lean` names the
 * unit of the TypeScript file beside it, and one with no TypeScript file beside it stands alone, so the runners' parts
 * together hold every tracked `.def.lean` and each just once.
 */
export function runnerUnits(repository: Repository, shard: number, total: number): { generated: string[]; mine: Set<string> } {
  const tracked = new Set(repository.files);
  const generated = repository.files.filter(file => file.endsWith(".def.lean"));
  const unitOf = (file: string) => {
    const source = `${file.slice(0, -".def.lean".length)}.ts`;
    return tracked.has(source) ? source : file;
  };
  const units = generated.map(unitOf);
  const part = new Set(runnerParts(unitGroups(repository, units), total)[shard - 1]);
  return { generated, mine: new Set(generated.filter(file => part.has(unitOf(file)))) };
}

/** A runner's place, `SHARD/TOTAL`, both whole numbers from 1, with SHARD at most TOTAL; undefined for anything else. */
export function runnerPlace(text: string): { shard: number; total: number } | undefined {
  const match = /^(\d+)\/(\d+)$/.exec(text);
  if (!match) return undefined;
  const [shard, total] = [Number(match[1]), Number(match[2])];
  return shard >= 1 && total >= 1 && shard <= total ? { shard, total } : undefined;
}

function main(argv: readonly string[]): number {
  const place = runnerPlace(argv[0] ?? "");
  if (!place) {
    console.error("usage: unit-shards.ts SHARD/TOTAL, two whole numbers from 1 with SHARD at most TOTAL");
    return 2;
  }
  const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
  const { generated, mine } = runnerUnits({ files, read: path => readFileSync(path, "utf8") }, place.shard, place.total);
  console.log(`Runner ${place.shard} of ${place.total} proves ${mine.size} of the ${generated.length} units' generated files:`);
  for (const file of mine) console.log(`  ${file}`);
  const others = generated.filter(file => !mine.has(file));
  if (others.length > 0) execFileSync("git", ["--literal-pathspecs", "rm", "--cached", "--quiet", "--", ...others]);
  const kept = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(file => file.endsWith(".def.lean"));
  const missing = [...mine].filter(file => !kept.includes(file));
  const extra = kept.filter(file => !mine.has(file));
  if (missing.length > 0 || extra.length > 0) {
    console.error(`The index doesn't hold exactly this runner's part: missing ${JSON.stringify(missing)}, extra ${JSON.stringify(extra)}`);
    return 1;
  }
  return 0;
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
