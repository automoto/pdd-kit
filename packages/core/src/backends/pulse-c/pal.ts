import { existsSync } from "node:fs";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { processFailure, runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import { programOnPath } from "../path-program.ts";
import { isBuiltCheckout, toolsHome } from "../install.ts";
import type { ToolPin, Unit } from "../types.ts";
import { printedPath, printedText } from "../../workflows/lib/printed-path.ts";

/** PAL at the commit the backend pins; it has no releases, only nightly tags. */
export const palPin = { tool: "pal", version: "5bff9b42a0fce69d8b991746b64f40ce8830725f", source: "https://github.com/FStarLang/pal" } as const satisfies ToolPin;

export const palCheckout = ".pdd-kit/vendor/pal";

const managedPal = (env: NodeJS.ProcessEnv) => resolve(toolsHome(env), palPin.tool, palPin.version);

export function externalPalArchive(cwd: string, env: NodeJS.ProcessEnv = process.env) {
    if (!env.PDD_KIT_PAL_HOME) return;
    const home = resolve(cwd, env.PDD_KIT_PAL_HOME);
    if (home !== managedPal(env) && existsSync(join(home, "pdd-kit-build.json"))) return home;
}

export function palHome(cwd: string, env: NodeJS.ProcessEnv = process.env) {
    const archive = externalPalArchive(cwd, env);
    if (archive) return archive;
    const checkout = resolve(cwd, env.PDD_KIT_PAL_HOME || palCheckout);
    const managed = managedPal(env);
    if (checkout === managed || !existsSync(managed)) return checkout;
    return isBuiltCheckout(checkout, palPin.version, join(checkout, "target", "debug", "pal")) ? checkout : managed;
}

export function palPaths(home: string) {
    const packaged = existsSync(join(home, "pdd-kit-build.json"));
    return {
        pal: packaged ? join(home, "bin", process.platform === "win32" ? "pal.exe" : "pal") : join(home, "target", "debug", "pal"),
        header: join(home, packaged ? "include" : "test", "pal.h"),
        library: join(home, "pulse"),
        libraryCache: join(home, "pulse", "_cache"),
    };
}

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
            // PAL's text, which the survey and the runner quote, so each control in it is written as \u{…}.
            message: printedText(entry.message ?? ""),
        })));
        return { diagnostics, problems: [] };
    } catch (error) {
        return { diagnostics: [], problems: [`PAL's diagnostics.json isn't JSON in LSP's shape: ${printedText(error instanceof Error ? error.message : String(error))}`] };
    }
}

/**
 * Runs the pinned `pal` over the C files `files`, writing one Pulse module per declaration into `out`, and reads its
 * diagnostics. Never with `--palow-permissive`: at the pinned commit that flag only stops PAL reporting what Palow
 * can't translate as errors, leaving it as comments in the modules (src/main.rs:384-421 at 5bff9b42), and PAL runs every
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
    `${printedPath(diagnostic.file.startsWith(`${cwd}/`) ? diagnostic.file.slice(cwd.length + 1) : diagnostic.file)}:${diagnostic.line}:${diagnostic.column}: ${diagnostic.message}`;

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
 * as `(internal, after <pass>) <message>` (src/pass/check.rs:17-23 at 5bff9b42).
 */
export const isPassError = (diagnostic: PalDiagnostic) => diagnostic.message.startsWith("(internal");

/**
 * The C-path survey: the pinned `pal` over `files`, reading what PAL 5bff9b42 reports as errors in diagnostics.json.
 * Two kinds name a construct PAL can't annotate: its clang front end's own ("block-scope static storage is not
 * supported", cpp/impl.cpp:3816-3818, reported through src/clang.rs:544-556), and each place Palow can't translate
 * ("`Func_f`: its body is not translated: …", "its contract is weakened: …", "… is skipped: …", "it is not translated:
 * …"), which src/pass/emit_palow.rs:1875-1896 reads from the generated module and src/main.rs:384-421 reports as an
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
    if (!await access(pal).then(() => true, () => false)) return { lines: [], passErrors: [], problems: [`PAL isn't built at ${pal}: run pdd-setup, which installs PAL at ${palPin.version}`], command: "", setUp: false };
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

/**
 * Intel macOS's LLVM for the tool set's PAL build. Homebrew builds no LLVM for Intel macOS, so that build installs
 * conda-forge's packages of it with micromamba, from exactly these files: llvmdev, clangdev and libclang-cpp 23.1.7 for
 * osx-64, and every package they depend on, as conda-forge's solver chose them. Each file, micromamba too, must have its
 * SHA-256 before anything is installed, and micromamba installs them from those files with no network, so the build
 * resolves no version. `license` is the package's own, as conda-forge records it; the archive carries the license files
 * of each package it bundles a file of.
 *
 * `sources` is the exact source of each package under the LGPL (or GPL) that the archive bundles a file of, which the tool
 * set release carries unchanged as `file`, so a person can rebuild that library and put it in place of the bundled one.
 * libiconv's is GNU's release the package was built from, and conda-forge's recipe with its patch at the feedstock commit
 * the package records (info/recipe/meta.yaml, extra.sha). The build stops on a bundled LGPL or GPL package with no source here.
 * A source with a `mirror` is fetched from it when `url` doesn't answer, as GNU's server sometimes doesn't, and must
 * have the pinned SHA-256 from either.
 */
export const palLlvmDarwinX64 = {
    micromamba: {
        version: "2.10.0-0",
        url: "https://conda.anaconda.org/conda-forge/osx-64/micromamba-2.10.0-0.tar.bz2",
        sha256: "17b20c4271d65c030a5c86788f5ca86eb575187209f626edabdb8c6a875c6838",
        executableSha256: "8421462a1ef1df9f7acd114f9e2a24c1332ce4f4e29f44465b4acb44e2755172",
    },
    sources: [
        { package: "libiconv", file: "libiconv-1.18.tar.gz", url: "https://ftp.gnu.org/pub/gnu/libiconv/libiconv-1.18.tar.gz", mirror: "https://mirrors.kernel.org/gnu/libiconv/libiconv-1.18.tar.gz", sha256: "3b08f5f4f9b4eb82f151a7040bfd6fe6c6fb922efe4b1659c66ea933276965e8" },
        { package: "libiconv", file: "libiconv-feedstock-c7fdcb1b68d6579a08d0c5dc5f34cbbf38780538.tar.gz", url: "https://github.com/conda-forge/libiconv-feedstock/archive/c7fdcb1b68d6579a08d0c5dc5f34cbbf38780538.tar.gz", sha256: "2b622d73b331f3129445323170d2d0c9b8a4779ad0325916b19fde143f65cd22" },
    ],
    packages: [
        { url: "https://conda.anaconda.org/conda-forge/noarch/ca-certificates-2026.11.20-hbd8a1cb_0.conda", sha256: "8c104262bf331b14478e36c6cedd63b558d4b7ff96f218742a91878353edeed1", license: "ISC" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/cctools-1030.6.3-llvm23_1_h254e556_7.conda", sha256: "9c667b107eba99f8d6a4cfe352b949996a97e1c79d75710af33977c1262ab61e", license: "APSL-2.0" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/cctools_impl_osx-64-1030.6.3-llvm23_1_h3bd330e_7.conda", sha256: "c79ab3e17cdf217578aed2ce4d46dc87cd8849569fd238b37b59d595aab1f00c", license: "APSL-2.0" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/clang-23.1.7-default_cfg_ha5e5293_0.conda", sha256: "91ca8b88f902bf7dcfb2eeb2baf34452511a7e8b290d0b222610ad7a75cd6bcc", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/clang-23-23.1.7-default_h6e98e1d_0.conda", sha256: "179898b17c8d70154b82a7fa08767ed825e593c90ccfef3ef07bda13aeadde04", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/clang-format-23.1.7-default_h9ad4aa9_0.conda", sha256: "768bff8d2234d2905d3eca4b72ea7acaeeaf7c2bc76d265da5c5351cd71a19b2", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/clang-format-23-23.1.7-default_h1cff6ea_0.conda", sha256: "e79d6b1de012aa8ca0790e5dd2e6c3a781451452f28cc3200ca7b76aef7ea30b", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/clang-scan-deps-23.1.7-default_h1cff6ea_0.conda", sha256: "510b52d987c0da06700f24cd0b28b894ba23d7ce55aae8d2ea4c8ab8e269bdf2", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/clang-tools-23.1.7-default_h23dbcb8_0.conda", sha256: "7e277b38fa3cbddd66e549ed31e3fa689592f362589f453571a3c4d02ba59037", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/clang_impl_osx-64-23.1.7-default_h1cff6ea_0.conda", sha256: "80859f9beecc6612c873f860a827ea0d3d28b335ec81ff5a2bd0d4d24bb1488a", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/clangdev-23.1.7-default_h17ce2c0_0.conda", sha256: "305f2f00a06b3be0e4bcc25c7c7006df0116201e49cbd6e305f076a22b554cef", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/clangxx-23.1.7-default_cfg_h08c323f_0.conda", sha256: "50c088ab7ba22925a843cc82529b3529b68b37ab0023af93d8a85b78c610bbe2", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/clangxx_impl_osx-64-23.1.7-default_h8a146a1_0.conda", sha256: "6f45d804034765c26b89ffe0ebd804cf06213ae6ea14ed4dd29bf958b481b0c4", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/compiler-rt-23.1.7-h694c41f_1.conda", sha256: "c0ade58f26caa13bf560ca03b1ea5114fde862ae568194ee0df74a546f6334a5", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/compiler-rt23-23.1.7-h6158462_1.conda", sha256: "622d47d0e79cf847b830b959c93d8f31ab828fda9f994ea6ccabc00ba43416fb", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/noarch/compiler-rt23_osx-64-23.1.7-h8510e58_1.conda", sha256: "ebda6fd2e4c1c0d33ace28c4ed37a608ae468091c6f65fcb62ff0cacc45cb2c7", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/noarch/compiler-rt_osx-64-23.1.7-h694c41f_1.conda", sha256: "430f44ec6a90885311a33a2edb72a41dfb88dd208f24424fe2bff6bc2a78f400", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/icu-79.1-py314h75928e5_0.conda", sha256: "7fa4934226d42b1afb09734dc6269b1e03d15693568fbdc672e95e67e3bb24b9", license: "MIT" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/ld64-956.6-llvm23_1_h0b736ef_7.conda", sha256: "4161da3ac2880179f9cb5e103824f8cced704499937bc689d605c5d33bf55aa1", license: "APSL-2.0" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/ld64_osx-64-956.6-llvm23_1_h484b24f_7.conda", sha256: "f90253846de7b7e6d9871bffdf9d86e3d0ef166a5f784c935c036caffc5f6222", license: "APSL-2.0" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libclang-23.1.7-default_h2aa76a4_0.conda", sha256: "ac89de7243fd78dc3be7aedecb3bc2bee5de541cd8dce8e8d80a59a51744a56b", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libclang-cpp-23.1.7-default_h6e98e1d_0.conda", sha256: "f8afe0bdcb365e1ad834d970aed5d084592f9251ff62547ecba3956186a0f51e", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libclang-cpp23.1-23.1.7-default_h1cff6ea_0.conda", sha256: "41f7c7490a0b35583d245dd18691a8ca4c81faff8d03e7f4d38597688456a5d1", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libclang13-23.1.7-default_h6e98e1d_0.conda", sha256: "585bc0d24249ac43a6c8fbc9115c43790aca2bc8031d65684914c36e01189bb0", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libcompiler-rt-23.1.7-h6158462_1.conda", sha256: "68aa71f7a1c70a57f1c2c06e7b66cb39560940378dd298f52c131266f837c0f2", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libcxx-23.1.7-h88b51c2_0.conda", sha256: "6c6399d61bc61263ef82a345d2672e3a03745d94d2d5dea3e3a1df2e3baae772", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libcxx-devel-23.1.7-h7c275be_0.conda", sha256: "ac7af057a83dae61e6ae5cb606fff40e55b87e4e7aa9581ad7f51c4c2bf117c4", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/noarch/libcxx-headers-23.1.7-h707e725_0.conda", sha256: "bd09a8f9f991c63823d58bca20acef2de8d129799aaa78a97fb4436ff8344605", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libiconv-1.18-h4ae439b_3.conda", sha256: "2389e03a58ed0f5e8f2469eb4d4ba80d0af378b38854ae5eee65e5b641244082", license: "LGPL-2.1-only" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libllvm23-23.1.7-h982e2a9_0.conda", sha256: "e6426a5b7fa5c3f1b1f4cd6ef25319a6d980b5fbc64440a8170c2f84a608abae", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/liblzma-5.8.5-ha1762fc_0.conda", sha256: "f3239ace7b17f953b8e736d20e3c0f6ca6cd560bbcd75f9f37c96c9c4b97ff4f", license: "0BSD" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libsigtool-0.1.3-h52da363_2.conda", sha256: "1e8081c902412814a76ab9e06a361eff803fa4e6408934217913734bd1ef88ee", license: "MIT" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libxml2-2.15.4-h10ed765_2.conda", sha256: "3acf83af93c57310487df479618bc0ba9ea6a9cd028f43081a4293aff00e1012", license: "MIT" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libxml2-16-2.15.4-h80a421c_2.conda", sha256: "5aec985f2a46eee0293a8dcfb0432d2b52962cf713341268e838dc50a915eba6", license: "MIT" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/libzlib-1.3.2-ha1762fc_4.conda", sha256: "6251fd09aed83011533d5ad3aa5ea3734a4f6bf930284129bc95c7963cb45e05", license: "Zlib" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/llvm-openmp-23.1.7-h6158462_0.conda", sha256: "127c799086f485fb6d742cd15d6c0645b490d5ceb49da0a007a6822578f38fc1", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/llvm-tools-23.1.7-h6158462_0.conda", sha256: "18c075399f50f92734123b814421e4db7ac04107d212f9641335f1ec4a8eb726", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/llvm-tools-23-23.1.7-h58952bc_0.conda", sha256: "48f6584d3a9090726fc4c6b8e3fbf53c6b86d7d9aa4bd565bc6965c0c22de137", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/llvmdev-23.1.7-h58952bc_0.conda", sha256: "67f5cdded6cf5704bcfd1ced27f6a0bc6eece78fc16d070b3c00faed70ddbf6e", license: "Apache-2.0 WITH LLVM-exception" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/ncurses-6.6-hcc0dc9a_1.conda", sha256: "12c1d676b9a0e8109b576672519312c5428308f3f3d7706f8717e2f536d5d9e7", license: "X11 AND BSD-3-Clause" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/openssl-4.1.1-hcf23c39_0.conda", sha256: "7f11bd831882c7e82fa80319803db6cf2999c54defda2f347a0c1c5bfadb8727", license: "Apache-2.0" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/sigtool-codesign-0.1.3-h52da363_2.conda", sha256: "5bbf88e8e0534cd76dce7e78723fbb5c06d9d769239837fb48aaf1407b1f9515", license: "MIT" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/tapi-1600.0.11.8-h44950e2_4.conda", sha256: "045e62838ec78ad75974552ebeeccbee5a4a843272da47c7a67e99fd9cc25d8d", license: "NCSA" },
        { url: "https://conda.anaconda.org/conda-forge/osx-64/zstd-1.6.0-h7710f1d_0.conda", sha256: "d56bf285212f994bd5a5dada92a97a417b4f8c5effdf0e4039c54ad6d57b6b06", license: "BSD-3-Clause" },
    ],
} as const;

/**
 * The exact source of each MSYS2 package under the LGPL that the tool set's PAL build for Windows bundles a DLL of, which
 * the release carries unchanged as `file`: MSYS2's own source package (the upstream release, MSYS2's patches and its
 * PKGBUILD) for exactly `version`. MSYS2 keeps no pinned install, so the build stops when it installed another version
 * of such a package, or bundles a DLL of an LGPL or GPL package with no source here.
 */
export const palWindowsSources = [
    { package: "mingw-w64-ucrt-x86_64-libiconv", version: "1.19.1-1", file: "mingw-w64-libiconv-1.19.1-1.src.tar.zst", url: "https://repo.msys2.org/mingw/sources/mingw-w64-libiconv-1.19.1-1.src.tar.zst", sha256: "ed46bb1b524ad9bd9d843091bf7b18ab23e5cd21fef6de743c8c943bdc11dabe" },
] as const;
