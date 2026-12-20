import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { printedPath, printedTail } from "../../workflows/lib/printed-path.ts";
import { tail } from "../../workflows/lib/processes.ts";
import { gobraMarkers } from "./annotations.ts";
import { gobraErrorLines, runGobra, type GobraMemberStat } from "./gobra-run.ts";
import { gobraSoundnessProblems } from "./soundness.ts";

/** Environment variables that could affect a manual Gobra invocation outside pdd-kit's pinned runner. */
export function gobraEnvironmentNotes(env: NodeJS.ProcessEnv): string[] {
  const notes: string[] = [];
  for (const name of ["Z3_EXE", "BOOGIE_EXE", "JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS", "JDK_JAVA_OPTIONS"] as const) {
    if (env[name]) notes.push(`${name} is set`);
  }
  return notes;
}

/** Summarizes Gobra `stats.json` member statuses consistently with `gobraTrust` (never marking empty callables `VERIFIED`). */
export function summarizeStats(stats: readonly GobraMemberStat[]): string[] {
  const lines: string[] = [];
  for (const member of stats) {
    const local = member.viperMembers.filter(v => !v.fromImport);
    if (!local.length && member.nodeType === "Package") continue;
    const isCallable = member.nodeType === "FunctionDeclaration" || member.nodeType === "MethodDeclaration";
    const status = member.trusted
      ? "TRUSTED"
      : member.abstract
        ? "ABSTRACT"
        : local.some(v => !v.success)
          ? "FAILED"
          : !local.length || local.some(v => v.hasBody && !v.verified) || (isCallable && !local.some(v => v.verified))
            ? "UNVERIFIED"
            : "VERIFIED";
    lines.push(`  ${status.padEnd(10)} ${member.name}${member.args} (${member.nodeType})`);
  }
  return lines;
}

/** Runs Gobra on `files` and formats diagnostics, `stats.json` member status, soundness checks, and source markers. */
export async function gobraReport(files: readonly string[], cwd: string, signal: AbortSignal): Promise<string> {
  const lines: string[] = [];
  const resolved = files.map(file => resolve(cwd, file));

  for (let i = 0; i < files.length; i++) {
    const shown = printedPath(files[i]!);
    const text = await readFile(resolved[i]!, "utf8").catch(() => "");
    for (const problem of gobraSoundnessProblems(shown, text)) {
      lines.push(`UNSOUND ${problem.message}`);
    }
    for (const marker of gobraMarkers(text, shown)) {
      if (marker.marker !== "trusted" && marker.marker !== "axiom") continue;
      lines.push(`Go ${shown}:${marker.line}: ${marker.marker}: ${marker.text}`);
    }
  }

  const run = await runGobra(resolved, { cwd, checkConsistency: true, collectStats: true }, signal);
  lines.push(`$ ${run.command}`, `exit ${run.exitCode ?? "none"}`);

  const errors = gobraErrorLines(run.output);
  if (errors.length) {
    lines.push("Gobra errors:", ...errors.map(err => `  ${err}`));
  } else if (run.exitCode === 0) {
    lines.push("Gobra reported 0 errors.");
  } else {
    lines.push("--- last output ---", printedTail(tail(run.output, 1_500)));
  }

  if (run.stats) {
    const summary = summarizeStats(run.stats);
    lines.push(summary.length ? "Gobra stats.json members:" : "Gobra stats.json recorded no members.", ...summary);
  } else if (run.statsError) {
    lines.push(`PROBLEM ${run.statsError}`);
  }

  const envNotes = gobraEnvironmentNotes(process.env);
  lines.push(envNotes.length ? `Environment notes: ${envNotes.join("; ")}` : "No environment variable that changes Gobra is set.");
  return lines.join("\n");
}
