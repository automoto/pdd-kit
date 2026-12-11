import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { printedPath, printedText } from "../../workflows/lib/printed-path.ts";
import { processFailure, runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import type { Unit } from "../types.ts";
import { pinnedDotnetProgram } from "./dotnet.ts";
import { palcsCheckout, palcsPaths } from "./setup.ts";

/** The pal-csharp checkout to use: PDD_KIT_PALCS_HOME when set, else the one pdd-setup makes in the project. */
export const palcsHome = (cwd: string, env: NodeJS.ProcessEnv = process.env) => resolve(cwd, env.PDD_KIT_PALCS_HOME || palcsCheckout);

/** One diagnostic palcs wrote to diagnostics.json: its severity, its PALCS id, where it is (1-based) and what it says. */
export interface PalcsDiagnostic { severity: string; code: string; message: string; file: string; line: number }

/** What one palcs run produced in `out`: the F* files it wrote, every interface before its implementation. */
export interface PalcsRun { command: string; exitCode: number | null; startError?: string; problems: string[]; diagnostics: PalcsDiagnostic[]; modules: string[]; out: string; output: string }

/**
 * Runs the pinned `palcs` over `files`, one compilation, writing one Pulse module per translated C# member into `out`,
 * and reads diagnostics.json. palcs exits 0 with warnings only, and `[Admit]` (PALCS0900) and `Pal.Assume` (PALCS0902)
 * are warnings, so a reader looks at every diagnostic, not the exit code.
 */
export async function runPalcs(home: string, files: readonly string[], out: string, cwd: string, signal: AbortSignal): Promise<PalcsRun> {
    // Through the tools folder's dotnet when it has the pinned SDK, so palcs runs on the runtime that folder holds; else its own launcher.
    const via = await pinnedDotnetProgram(cwd);
    const argv = [...via === undefined ? [palcsPaths(home).palcs] : [via, palcsPaths(home).palcsDll], "-o", out, ...files];
    const run = await runProcess(argv, { cwd, signal, maxStdoutBytes: 1024 * 1024 });
    const problems: string[] = [];
    // palcs exits 1 when it reports an error; that is read from its diagnostics, so only a crash is a problem here.
    if (run.error || (run.exit_code !== 0 && run.exit_code !== 1)) problems.push(`palcs ${processFailure(run) ?? "failed"}`);
    let diagnostics: PalcsDiagnostic[] = [];
    const text = await readFile(join(out, "diagnostics.json"), "utf8").catch(() => undefined);
    if (text === undefined) problems.push("palcs wrote no diagnostics.json");
    else {
        try {
            diagnostics = (JSON.parse(text) as { severity?: string; code?: string; message?: string; file?: string; range?: { start?: { line?: number } } }[]).map(entry => ({
                // The code and message are palcs's text, which each refusal and report quotes, so each control in them is written as \u{…}.
                severity: entry.severity ?? "error", code: printedText(entry.code ?? ""), message: printedText(entry.message ?? ""), file: resolve(cwd, entry.file ?? ""), line: (entry.range?.start?.line ?? -1) + 1,
            }));
        } catch (error) {
            problems.push(`palcs's diagnostics.json isn't a list of diagnostics: ${printedText(error instanceof Error ? error.message : String(error))}`);
        }
    }
    const written = (await readdir(out).catch(() => [] as string[])).filter(name => name.endsWith(".fst") || name.endsWith(".fsti")).sort();
    const modules = [...written.filter(name => name.endsWith(".fsti")), ...written.filter(name => name.endsWith(".fst"))];
    return { command: argv.map(shellQuote).join(" "), exitCode: run.exit_code, ...run.error === undefined ? {} : { startError: run.error }, problems, diagnostics, modules, out, output: `${run.stdout}${run.stderr}` };
}

/** A diagnostic as one line to quote: its PALCS id, where it is and what palcs said. */
export const palcsLine = (diagnostic: PalcsDiagnostic, cwd: string) =>
    `${diagnostic.code} ${printedPath(diagnostic.file.startsWith(`${cwd}/`) ? diagnostic.file.slice(cwd.length + 1) : diagnostic.file)}:${diagnostic.line}: ${diagnostic.message}`;

/** The unit's C# files, absolute. */
export const csharpFiles = (unit: Pick<Unit, "files">, cwd: string) => unit.files.filter(file => file.endsWith(".cs")).map(file => resolve(cwd, file));
