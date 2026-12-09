import { mkdtemp, readFile, rm } from "node:fs/promises";
import { access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { processFailure, runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import { programOnPath } from "../path-program.ts";
import type { ToolPin, Unit } from "../types.ts";

/** PAL at the commit the backend pins; it has no releases, only nightly tags. */
export const palPin = { tool: "pal", version: "124d56f895fe5c09529c577e8b3ae87fe8aa7603", source: "https://github.com/FStarLang/pal" } as const satisfies ToolPin;

/** Where pdd-setup checks PAL out and builds it, under the project: git-ignored, like every pinned checkout pdd-kit vendors. */
export const palCheckout = ".pdd-kit/vendor/pal";

/** The PAL checkout to use: PDD_KIT_PAL_HOME when set, else the one pdd-setup makes in the project. */
export const palHome = (cwd: string, env: NodeJS.ProcessEnv = process.env) => resolve(cwd, env.PDD_KIT_PAL_HOME || palCheckout);

/** The pieces of a PAL checkout the commands use: `cargo build`'s `pal`, the annotation header, and the Palow library with its checked files. */
export const palPaths = (home: string) => ({
    pal: join(home, "target", "debug", "pal"),
    header: join(home, "test", "pal.h"),
    library: join(home, "pulse"),
    libraryCache: join(home, "pulse", "_cache"),
});

/** One diagnostic PAL wrote to diagnostics.json, in LSP's shape: `severity` 1 is an error. */
export interface PalDiagnostic { file: string; line: number; column: number; severity: number; message: string }

/** What one PAL run produced in `out`. */
/** What one PAL run produced; `startError` says why `pal` couldn't start, when it couldn't. */
export interface PalRun { command: string; exitCode: number | null; startError?: string; problems: string[]; diagnostics: PalDiagnostic[]; out: string; output: string }

const fromUri = (uri: string) => uri.startsWith("file://") ? fileURLToPath(uri) : uri;

/** The diagnostics in PAL's diagnostics.json, by file, 1-based; and a problem when it is missing or isn't that shape. */
async function readDiagnostics(out: string): Promise<{ diagnostics: PalDiagnostic[]; problems: string[] }> {
    const text = await readFile(join(out, "diagnostics.json"), "utf8").catch(() => undefined);
    if (text === undefined) return { diagnostics: [], problems: ["PAL wrote no diagnostics.json"] };
    try {
        const value = JSON.parse(text) as Record<string, { range?: { start?: { line?: number; character?: number } }; severity?: number; message?: string }[]>;
        const diagnostics = Object.entries(value).flatMap(([uri, entries]) => entries.map(entry => ({
            file: fromUri(uri),
            line: (entry.range?.start?.line ?? -1) + 1,
            column: (entry.range?.start?.character ?? -1) + 1,
            severity: entry.severity ?? 1,
            message: entry.message ?? "",
        })));
        return { diagnostics, problems: [] };
    } catch (error) {
        return { diagnostics: [], problems: [`PAL's diagnostics.json isn't JSON in LSP's shape: ${error instanceof Error ? error.message : String(error)}`] };
    }
}

/**
 * Runs the pinned `pal` over the C files `files`, writing one Pulse module per declaration into `out`, and reads its
 * diagnostics. Never with `--palow-permissive`: at the pinned commit that flag only stops PAL reporting what Palow
 * can't translate as errors, leaving it as comments in the modules (src/main.rs:371-406 at 124d56f8), and PAL runs every
 * pass and writes every output without it. PAL exits 0 even when it reports errors, so its errors are the
 * error-severity entries of diagnostics.json. The include path is each file's folder and its headers' (see
 * `includeFolders`), and the `pal_specs.h` any of them holds is preincluded with `--include`, as the check does.
 */
export async function runPal(home: string, files: readonly string[], out: string, options: { signal: AbortSignal; timeoutMs?: number }): Promise<PalRun> {
    const paths = palPaths(home);
    const includes = [...new Set([dirname(paths.header), ...await includeFolders(files, options.signal)])];
    const specHeaders = (await Promise.all(includes.slice(1).map(dir => join(dir, "pal_specs.h")).map(async header => await access(header).then(() => header, () => undefined)))).filter((header): header is string => header !== undefined);
    const argv = [paths.pal, ...includes.flatMap(dir => ["-I", dir]), ...specHeaders.flatMap(header => ["--include", header]), "--outdir", out, ...files];
    const run = await runProcess(argv, { cwd: dirname(files[0] ?? out), timeoutMs: options.timeoutMs, signal: options.signal, maxStdoutBytes: 1024 * 1024 });
    const failure = processFailure(run, options.timeoutMs);
    const read = await readDiagnostics(out);
    return { command: argv.map(shellQuote).join(" "), exitCode: run.exit_code, ...run.error === undefined ? {} : { startError: run.error }, problems: [...failure ? [`pal ${failure}`] : [], ...read.problems], diagnostics: read.diagnostics, out, output: `${run.stdout}${run.stderr}` };
}

/**
 * The folders PAL needs on its include path for the C files `files`, as the check finds them: each file's own folder,
 * and the folder each header a quoted `#include "…"` names is found from among the project's tracked files, as the git
 * PATH's absolute folders name lists them, followed through the headers it finds (`include/` for `#include "ringbuf.h"`
 * found at `include/ringbuf.h`).
 */
export async function includeFolders(files: readonly string[], signal: AbortSignal): Promise<string[]> {
    const found = new Set(files.map(file => dirname(file)));
    if (!files.length) return [...found];
    const git = programOnPath("git");
    if (git === undefined) return [...found];
    const top = await runProcess([git, "rev-parse", "--show-toplevel"], { cwd: dirname(files[0]!), signal, timeoutMs: 60_000 });
    if (top.exit_code !== 0) return [...found];
    const root = top.stdout.trim();
    const listed = await runProcess([git, "ls-files", "--", "*.h"], { cwd: root, signal, timeoutMs: 60_000 });
    const headers = listed.stdout.split("\n").filter(Boolean);
    const seen = new Set<string>();
    let todo = [...files];
    while (todo.length) {
        const next: string[] = [];
        for (const file of todo) {
            const text = await readFile(file, "utf8").catch(() => "");
            for (const match of text.matchAll(/^[ \t]*#[ \t]*include[ \t]*"([^"]*)"/gm)) {
                const name = match[1]!;
                if (seen.has(name)) continue;
                seen.add(name);
                for (const header of headers.filter(path => path === name || path.endsWith(`/${name}`))) {
                    found.add(join(root, header.slice(0, header.length - name.length).replace(/\/$/, "")));
                    next.push(join(root, header));
                }
            }
        }
        todo = next;
    }
    return [...found];
}

/** A diagnostic as one line to quote: where it is and what PAL said. */
export const diagnosticLine = (diagnostic: PalDiagnostic, cwd: string) =>
    `${diagnostic.file.startsWith(`${cwd}/`) ? diagnostic.file.slice(cwd.length + 1) : diagnostic.file}:${diagnostic.line}:${diagnostic.column}: ${diagnostic.message}`;

/** PAL's errors, the follow-on "(internal, …)" lines dropped when a first-hand error says the same thing first. */
export const palErrors = (run: PalRun) => {
    const errors = run.diagnostics.filter(diagnostic => diagnostic.severity === 1);
    const firstHand = errors.filter(diagnostic => !diagnostic.message.startsWith("(internal"));
    return firstHand.length ? firstHand : errors;
};

/** The unit's C translation units: its `.c` files, absolute. */
export const cFiles = (unit: Pick<Unit, "files">, cwd: string) => unit.files.filter(file => file.endsWith(".c")).map(file => resolve(cwd, file));

/**
 * A diagnostic from one of PAL's later passes ("(internal, after merge) ..."): a type error on the code as it stands,
 * which an annotation usually fixes, not a construct PAL names as unsupported. PAL's checker writes every one of them
 * as `(internal, after <pass>) <message>` (src/pass/check.rs:17-23 at 124d56f8).
 */
export const isPassError = (diagnostic: PalDiagnostic) => diagnostic.message.startsWith("(internal");

/**
 * The C-path survey: the pinned `pal` over `files`, reading what PAL 124d56f8 reports as errors in diagnostics.json.
 * Two kinds name a construct PAL can't annotate: its clang front end's own ("block-scope static storage is not
 * supported", cpp/impl.cpp:3668-3670, reported through src/clang.rs:540-552), and each place Palow can't translate
 * ("`Func_f`: its body is not translated: …", "its contract is weakened: …", "… is skipped: …", "it is not translated:
 * …"), which src/pass/emit_palow.rs:1471-1492 reads from the generated module and src/main.rs:371-406 reports as an
 * error unless `--palow-permissive` is given. So the survey runs without that flag; with it, every Palow gap would
 * be a comment the survey never sees, and the unit would go in place. An empty `lines` means the code can be
 * annotated and verified in place. The surveyed C usually carries no annotations yet, so PAL's later passes also
 * report type errors on it ("(internal, after normalize_casts) not an array type": `_array` on a pointer that is
 * indexed fixes it); those are `passErrors`, shown to the agent and never a reason to rewrite. `setUp` is false when
 * the pinned PAL isn't built to run.
 */
export async function survey(files: readonly string[], cwd: string, signal: AbortSignal): Promise<{ lines: string[]; passErrors: string[]; problems: string[]; command: string; setUp: boolean; startError?: string }> {
    const home = palHome(cwd);
    const { pal } = palPaths(home);
    if (!files.length) return { lines: [], passErrors: [], problems: ["no .c file for PAL to translate"], command: "", setUp: true };
    if (!await access(pal).then(() => true, () => false)) return { lines: [], passErrors: [], problems: [`PAL isn't built at ${pal}: run pdd-setup, which clones PAL at ${palPin.version} and builds it`], command: "", setUp: false };
    const out = await mkdtemp(join(tmpdir(), "pdd-kit-pal-survey-"));
    try {
        const run = await runPal(home, files, out, { signal });
        const errors = run.diagnostics.filter(diagnostic => diagnostic.severity === 1);
        const quoted = (list: readonly PalDiagnostic[]) => [...new Set(list.map(diagnostic => diagnosticLine(diagnostic, cwd)))];
        return { lines: quoted(errors.filter(diagnostic => !isPassError(diagnostic))), passErrors: quoted(errors.filter(isPassError)), problems: run.problems, command: run.command, setUp: true, ...run.startError === undefined ? {} : { startError: run.startError } };
    } finally {
        await rm(out, { recursive: true, force: true });
    }
}
