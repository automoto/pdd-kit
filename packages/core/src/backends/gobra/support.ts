import { resolve } from "node:path";

import { printedPath, printedTail } from "../../workflows/lib/printed-path.ts";
import { containedFolder } from "../contained-writes.ts";
import { filesOnDisk } from "../planned.ts";
import { posixSh } from "../sh.ts";
import type { Support, Unit } from "../types.ts";
import { gobraErrorLines, runGobra } from "./gobra-run.ts";
import { gobraSoundnessProblems } from "./soundness.ts";
import { gobraUnitFiles } from "./unit.ts";

/** Stock Go build erasure command: Gobra annotations are standard Go comments, so `go build ./...` compiles them unchanged. */
export const goErasureCommand = { argv: [posixSh, "-c", "go build ./..."] } as const;

/**
 * Decides whether Gobra can verify `unit` in place: requires at least one Go/Gobra file, checks ONLY existing files
 * (via `filesOnDisk`), runs `gobraSoundnessProblems()`, and runs the pinned Gobra with `--noVerify --overflow` on them.
 */
export async function gobraSupports(unit: Unit, signal: AbortSignal, cwd = process.cwd()): Promise<Support> {
  const unitFiles = gobraUnitFiles(unit);
  if (!unitFiles.length) {
    return {
      ok: false,
      reasons: ["Gobra verifies Go (.go or .gobra) files, and this unit names none."],
    };
  }

  const { existing } = await filesOnDisk(unitFiles, cwd);
  if (!existing.length) {
    return {
      ok: true,
      relation: { kind: "in-place", erasure: goErasureCommand },
      why: "No Go files exist for this unit yet; Gobra verifies Go in place once they are written.",
    };
  }

  const soundnessReasons: string[] = [];
  const folder = await containedFolder(cwd);
  try {
    for (const given of existing) {
      const full = resolve(cwd, given);
      let text: string;
      try {
        const read = await folder.read(full);
        if (read === undefined) {
          soundnessReasons.push(`${printedPath(given)} could not be read: file not found`);
          continue;
        }
        text = read.text;
      } catch (error) {
        soundnessReasons.push(`${printedPath(given)} could not be read: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
      for (const problem of gobraSoundnessProblems(printedPath(given), text)) {
        soundnessReasons.push(problem.message);
      }
    }
  } finally {
    folder.close();
  }
  if (soundnessReasons.length) {
    return { ok: false, reasons: soundnessReasons };
  }

  const run = await runGobra(
    existing.map(file => resolve(cwd, file)),
    { cwd, noVerify: true },
    signal,
  );
  if (run.error !== undefined || run.exitCode === null) {
    const detail = run.error ?? (run.output.trim() || "process exited without a status code");
    throw new Error(`Could not run Gobra: ${printedTail(detail)}`);
  }
  if (run.exitCode === 0) {
    return {
      ok: true,
      relation: { kind: "in-place", erasure: goErasureCommand },
    };
  }

  const errors = gobraErrorLines(run.output);
  return {
    ok: false,
    reasons: errors.length ? errors : [`Gobra refused the unit with exit code ${run.exitCode}`],
  };
}
