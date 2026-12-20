import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { printedPath } from "../../workflows/lib/printed-path.ts";
import { posixSh } from "../sh.ts";
import type { Support, Unit } from "../types.ts";
import { gobraErrorLines, runGobra } from "./gobra-run.ts";
import { gobraSoundnessProblems } from "./soundness.ts";
import { gobraUnitFiles } from "./unit.ts";

/** Stock Go build erasure command: Gobra annotations are standard Go comments, so `go build ./...` compiles them unchanged. */
export const goErasureCommand = { argv: [posixSh, "-c", "go build ./..."] } as const;

/**
 * Decides whether Gobra can verify `unit` in place: checks ONLY existing Go files of the unit (never files a plan has
 * not created yet), runs `gobraSoundnessProblems()`, and runs the pinned Gobra with `--noVerify --overflow` on them.
 */
export async function gobraSupports(unit: Unit, signal: AbortSignal, cwd = process.cwd()): Promise<Support> {
  const existing = gobraUnitFiles(unit)
    .map(file => ({ given: file, full: resolve(cwd, file) }))
    .filter(({ full }) => existsSync(full));

  if (!existing.length) {
    return {
      ok: true,
      relation: { kind: "in-place", erasure: goErasureCommand },
      why: "No Go files exist for this unit yet; Gobra verifies Go in place once they are written.",
    };
  }

  const soundnessReasons: string[] = [];
  for (const { given, full } of existing) {
    const text = await readFile(full, "utf8");
    for (const problem of gobraSoundnessProblems(printedPath(given), text)) {
      soundnessReasons.push(problem.message);
    }
  }
  if (soundnessReasons.length) {
    return { ok: false, reasons: soundnessReasons };
  }

  const run = await runGobra(
    existing.map(({ full }) => full),
    { cwd, noVerify: true },
    signal,
  );
  if (run.exitCode === 0) {
    return {
      ok: true,
      relation: { kind: "in-place", erasure: goErasureCommand },
    };
  }

  const errors = gobraErrorLines(run.output);
  return {
    ok: false,
    reasons: errors.length ? errors : [`Gobra refused the unit with exit code ${run.exitCode ?? "none"}`],
  };
}
