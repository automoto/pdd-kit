import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

import { leavesFolder } from "../../leaves-folder.ts";
import type { Unit } from "../types.ts";

/** Whether `path` is a Go or Gobra file that Gobra reads as input. */
export const isGoFile = (path: string): boolean => /\.(?:go|gobra)$/i.test(path);

/** Whether `path` is a PDD Kit SPOT file (`*_spots_test.go`), verified by Gobra without importing `testing`. */
export const isGoSpotFile = (path: string): boolean => /_spots_test\.go$/i.test(path);

/** Whether `path` is a PDD Kit refuted SPOT file (`*_refute_*.go`), guarded by `//go:build pdd_refute_<name>`. */
export const isGoRefuteFile = (path: string): boolean => /_refute_[^/\\]*\.go$/i.test(path);

/** The nearest folder at or above `file` (stopping at `stop`) that holds `go.mod`, or `stop` when none does. */
export function goModuleRoot(file: string, stop: string): string {
  const top = resolve(stop);
  let dir = dirname(resolve(top, file));
  while (!leavesFolder(relative(top, dir))) {
    if (existsSync(join(dir, "go.mod"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return top;
}

/** The module path declared by `go.mod` in `moduleRoot`, or `""` when absent or unreadable. */
export function goModuleName(moduleRoot: string): string {
  try {
    const text = readFileSync(join(moduleRoot, "go.mod"), "utf8");
    const match = /^\s*module\s+("([^"]+)"|(\S+))/m.exec(text);
    return match?.[2] ?? match?.[3] ?? "";
  } catch {
    return "";
  }
}

/** Every `.go` and `.gobra` file belonging to `unit` (including SPOT files when present), deduplicated in order. */
export function gobraUnitFiles(unit: Pick<Unit, "files" | "spots"> & { source?: string }): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const sourceFile = unit.files.length === 0 && unit.source ? [unit.source.split("::")[0]!] : [];
  for (const file of [...unit.files, ...sourceFile, ...(unit.spots ?? [])]) {
    if (!isGoFile(file) || seen.has(file)) continue;
    seen.add(file);
    out.push(file);
  }
  return out;
}
