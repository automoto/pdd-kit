import { mkdtemp, readdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";

import { fstarSkills } from "../fstar-kit/index.ts";
import { unitSource } from "../layout.ts";
import { isBuiltCheckout, pinnedCheckout, requireBuild, toolsHome, type PinnedTool } from "../install.ts";
import { filesOnDisk } from "../planned.ts";
import type { Command, ProjectLayout, ProofBackend, Support, Unit } from "../types.ts";
import { csharpFiles, palcsDotnet, palcsHome, palcsLine, runPalcs } from "./palcs.ts";
import { dotnetInstall, ocamlInstall, palcsFStar, palcsInstall, palcsLines, palcsPaths, palcsPin, palcsCheckout, palcsSdkPin, palcsSmoke, pins } from "./setup.ts";
import { lemmaConditionalAwk } from "./markers.ts";
import { pulseCsharpTerms } from "./terms.ts";
import { pulseCsharpTools } from "./tools.ts";
import { shellQuote } from "../../workflows/lib/processes.ts";
import { specQualityTools } from "../spec-quality-tools.ts";
import { sourceTool } from "../source.ts";
import { trustGateFile, trustGateFolder } from "../trust-kit/file.ts";
import { csharpProjectFiles, palcsIrFile } from "./trust.ts";
import { dotnetProgram, dotnetSdk, dotnetSdkHome, projectSdk } from "./dotnet.ts";
import { pulseCsharpSources } from "./sources.ts";
import { pathFrom } from "../../workflows/lib/repository-paths.ts";
import { leavesFolder, realPathWithin } from "../../leaves-folder.ts";
import { printedPath } from "../../workflows/lib/printed-path.ts";

export const pulseCsharpLayout = {
    root: "<project>",
    spec: unitSource,
    specModule: "<project>/PalSpecs.cs, compiled only with PAL defined",
    spots: "<project>'s own test project: a test method marked pdd_spot that calls the code, with Pal.Assert for palcs and the runner's Assert",
    clients: "<project>'s own test project, as the SPOTs",
    crosscheck: "<project>'s own test project",
} as const satisfies ProjectLayout;

const home = `\${PDD_KIT_PALCS_HOME:-${palcsCheckout}}`;

/** pal-csharp's F* flags that check one generated module: its libraries from their checked files, the Pulse library and the generated modules searched. */
const fstarFlags = '--cache_checked_modules --cache_dir "$w/cache" --already_cached Prims,FStar,Pulse,Pulse.Main,Pulse.Nolib,Pulse.Class,Pulse.Lib,PulseCore --include "$d/pulse" --include "$d/pulse/_cache" --include "$w/out"';

/**
 * A shell line that fails, naming each, when a `[Lemma]` in the C# files `files` (shell words) lacks `[Conditional("PAL")]`,
 * or an attribute holds what C# may read as white space and the check doesn't. awk reads bytes under LC_ALL=C, whatever
 * locale the caller has.
 */
const lemmasErased = (files: string) => `LC_ALL=C awk ${shellQuote(lemmaConditionalAwk)} ${files} </dev/null`;

/**
 * pal-csharp's F* on every module palcs wrote into `$w/out`, interfaces first: each module's JSON messages are kept in
 * `<module file>.messages`, which the trust gate reads, and printed.
 */
const fstarEachModule = (indent = "") => [
    `${indent}for f in "$w"/out/*.fsti "$w"/out/*.fst; do`,
    `${indent}  [ -e "$f" ] || continue`,
    `${indent}  s=0; "$d/tools/fstar/bin/fstar.exe" ${fstarFlags} --report_assumes warn --message_format json "$f" > "$f.messages" 2>&1 || s=$?`,
    `${indent}  cat "$f.messages"`,
    `${indent}  [ "$s" -eq 0 ] || exit "$s"`,
    `${indent}done`,
];

/**
 * After palcs exited with status `$s`, other than 0: 125 for its own failure (1 to 125), since palcs exits 0 with warnings
 * only, so it refused to translate the C# and no contract was checked, as a check that can't test what it was given exits;
 * any other status (126 or 127, a program that can't run, or a signal) as it is.
 */
const palcsRefused = 'if [ "$s" -lt 126 ]; then exit 125; fi; exit "$s";';

/**
 * palcs over a unit's C#, then pal-csharp's F* on every module it wrote, interfaces first, after checking that every
 * `[Lemma]` is erased from a normal build. palcs exits 0 with warnings only, so its diagnostics.json is printed whatever
 * the exit code, and a failure of its own ends the run with exit status 125 (see palcsRefused); `--report_assumes warn`
 * has F* print each escape hatch. The check stops there; prove then runs the trust gate (`pdd-kit tool pulse-csharp
 * trust`, see trust.ts) on what palcs and F* wrote, and under CI (the CI variable set to anything but empty, 0 or false)
 * fails unless the committed trust gate is the one this pdd-kit writes, since the CI step decides with it.
 */
function palcsAndFStar(unit: Pick<Unit, "files" | "spots">, strict: boolean): Command {
    // The unit's C#, then its SPOTs: palcs compiles only the files it is given, and a SPOT calls the code.
    const files = [...new Set([...unit.files, ...unit.spots ?? []])].filter(file => file.endsWith(".cs"));
    return {
        argv: ["sh", "-c", [
            "set -eu",
            `d="${home}"`,
            ...palcsLines,
            lemmasErased(files.map(shellQuote).join(" ")),
            'w="$(mktemp -d)"',
            "trap 'rm -rf \"$w\"' EXIT",
            ...strict
                ? ['mkdir -p "$w/out"', `palcs -o "$w/out" --print-ir ${files.map(shellQuote).join(" ")} > "$w/out/${palcsIrFile}" 2>&1 || { s=$?; tail -n 20 "$w/out/${palcsIrFile}"; cat "$w/out/diagnostics.json" 2>/dev/null; ${palcsRefused} }`]
                : [`palcs -o "$w/out" ${files.map(shellQuote).join(" ")} || { s=$?; cat "$w/out/diagnostics.json" 2>/dev/null; ${palcsRefused} }`],
            'cat "$w/out/diagnostics.json"',
            ...strict ? [
                ...fstarEachModule(),
                `pdd-kit tool pulse-csharp trust --out "$w/out" --palcs "$d" ${files.map(shellQuote).join(" ")}`,
                `case "\${CI:-}" in "" | 0 | false) ;; *) pdd-kit tool pulse-csharp trust-gate --check --dir "$(git rev-parse --show-toplevel 2>/dev/null || pwd)/${trustGateFolder}" ;; esac`,
            ] : [`for f in "$w"/out/*.fsti "$w"/out/*.fst; do [ -e "$f" ] || continue; "$d/tools/fstar/bin/fstar.exe" ${fstarFlags} --report_assumes warn "$f"; done`],
        ].join("\n")],
    };
}

/**
 * The C# files the unit's project compiles with PAL defined, project-relative: the Compile items, as MSBuild evaluates
 * them, of the one .csproj in the nearest folder above the unit's first C# file that has any, which references
 * pal-csharp's annotations and compiles every C# file of the unit, its SPOTs (the files holding pdd_spot) among them, as the
 * CI step translates that project; and how they were read. dotnet is `dotnetProgram`'s, from PATH's absolute folders,
 * and must run the pinned SDK in pdd-kit's own projects (`dotnetSdk`), as palcs's build after it does. `csharpProjectFiles`
 * evaluates each project in the project's own folder, after the project file's real path is checked inside the project,
 * so the SDK the project's global.json picks for its own build is the one that reads it, and `how` names that SDK as
 * `projectSdk` gives it there. Every folder, project
 * and file is followed to its real path and must be inside the project. Anything else throws: palcs would translate the
 * unit without the files it needs.
 */
async function projectSources(unit: Unit, project: string, signal: AbortSignal): Promise<{ files: string[]; how: string }> {
    const files = unit.files.filter(file => file.endsWith(".cs"));
    if (!files.length) throw new Error(`${unit.name} names no C# file, so palcs has no C# file to translate.`);
    const root = await realpath(project);
    const within = (path: string) => !leavesFolder(relative(root, path));
    let folder = dirname(resolve(project, files[0]!));
    let projects: string[] = [];
    for (;;) {
        const real = await realpath(folder).catch(() => undefined);
        if (real === undefined || !within(real)) break;
        projects = (await readdir(real)).filter(name => name.endsWith(".csproj")).map(name => join(real, name));
        if (projects.length || real === root) break;
        folder = dirname(folder);
    }
    if (!projects.length) throw new Error(`no .csproj in the project holds ${printedPath(files[0]!)}, so palcs has no C# file to translate it with: its project's files.`);
    const dotnet = dotnetProgram();
    await dotnetSdk();
    const mutated = await Promise.all(files.map(file => realpath(resolve(project, file)).catch(() => resolve(project, file))));
    const matches: { csproj: string; compiled: string[] }[] = [];
    for (const csproj of projects) {
        const inside = await realPathWithin(root, csproj);
        if (inside === undefined) throw new Error(`${printedPath(pathFrom(root, csproj))} leads out of the project, so its compilation isn't the project's.`);
        const path = join(root, inside);
        const listed = await csharpProjectFiles(path, dirname(path));
        if (typeof listed === "string") throw new Error(listed);
        const compiled = await Promise.all(listed.map(file => realpath(file)));
        if (compiled.some(file => !within(file))) throw new Error(`${printedPath(relative(root, csproj))} compiles a file outside the project, which mutate never copies.`);
        if (compiled.length && mutated.every(file => compiled.includes(file))) matches.push({ csproj: path, compiled });
    }
    if (matches.length > 1) throw new Error(`more than one .csproj beside ${printedPath(relative(root, projects[0]!))} compiles ${files.map(printedPath).join(", ")} with pal-csharp's annotations, so which compilation palcs translates is unclear.`);
    const match = matches[0];
    if (match === undefined) throw new Error(`no .csproj above ${printedPath(files[0]!)} that references pal-csharp's annotations compiles ${files.map(printedPath).join(", ")}, so palcs has no C# file to translate it with.`);
    const version = await projectSdk(dotnet, dirname(match.csproj));
    const name = relative(root, match.csproj).split(sep).join("/");
    // The project's whole compilation, as the CI step translates it: its SPOTs, the files holding pdd_spot, included.
    return {
        files: match.compiled.map(file => relative(root, file).split(sep).join("/")),
        how: `the Compile items of ${name}, evaluated in its folder by .NET SDK ${version}, the SDK dotnet selects in that folder`,
    };
}

/** The pinned pal-csharp as pdd-kit installs it for itself: its checkout, built by the same setup commands pdd-setup runs, in a folder of its own. */
export const palcsTool: PinnedTool = {
    tool: "pal-csharp",
    version: palcsPin.version,
    // palcs runs as palcs.dll under the pinned SDK's dotnet (see palcsDotnet), so that is what a build must leave.
    installed: async dir => isBuiltCheckout(dir, palcsPin.version, palcsPaths(dir).palcsDll, false),
    install: () => {
        // pal-csharp's F* checks with its Z3: where that Z3 has no build, it stops before it downloads anything.
        requireBuild({ tool: "pal-csharp", version: palcsPin.version }, `pal-csharp's Z3 ${palcsFStar.z3}`, Object.keys(palcsFStar.z3Builds));
        return [dotnetInstall, ocamlInstall, palcsInstall];
    },
    // The commands run in the install's own folder: the tools folder they install the pinned SDK in is the one pdd-kit
    // reads, made absolute from where pdd-kit runs.
    env: dir => ({ PDD_KIT_PALCS_HOME: dir, PDD_KIT_TOOLS_HOME: resolve(toolsHome()) }),
    // On macOS, Homebrew's formulae API and its bottles (ghcr.io, which redirects to pkg-containers.githubusercontent.com)
    // too: F*'s build installs GNU make and tools there (macosBuildFormulae), and opam the libraries' system packages.
    hosts: ["github.com", "dot.net", "builds.dotnet.microsoft.com", "api.nuget.org", "opam.ocaml.org", "formulae.brew.sh", "ghcr.io", "pkg-containers.githubusercontent.com"],
    relocatable: false,
};

/**
 * Whether pal-csharp can translate the unit: `palcs` on its C# files, translation only. Any error-level PALCS
 * diagnostic is a refusal, with each diagnostic's id and line as a reason, and names no fallback. At
 * pal-csharp b569258c, src/Pal.Compiler/Diagnostics/Catalog.cs lists every id with its severity (an interface,
 * PALCS0594, and general LINQ, PALCS0622, are errors at lines 103 and 115; `[Admit]`, PALCS0900, and `Pal.Assume`,
 * PALCS0902, are warnings at lines 147 and 149), and src/Pal.Compiler/Diagnostics/Diagnostics.cs:78 writes the
 * severity into diagnostics.json in lower case, so an error is `"error"`. An F*
 * failure isn't a refusal. A palcs that isn't built at the pinned commit is installed first (see `pinnedCheckout`); one that
 * can't be installed, or that crashes without a diagnostic, stops resolution instead.
 * palcs translates only the C# the project has: C# the plan will create isn't there to translate, and is written in what
 * palcs takes, so a unit with only new C# is verified in place.
 */
async function supports(unit: Unit, signal: AbortSignal, project?: string): Promise<Support> {
    const cwd = project ?? process.cwd();
    const all = csharpFiles(unit, cwd);
    if (!all.length) return { ok: false, reasons: [`${unit.name} names no .cs file for palcs to translate`] };
    const inPlace: Support = { ok: true, relation: { kind: "in-place", erasure: { argv: ["dotnet", "build", "-c", "Release"], cwd: relative(cwd, dirname(all[0]!)) || "." } } };
    const { existing: files } = await filesOnDisk(all, cwd);
    if (!files.length) return inPlace;
    const palcsHome_ = await pinnedCheckout(palcsHome(cwd), "PDD_KIT_PALCS_HOME", palcsTool, home => palcsPaths(home).palcsDll, signal, false);
    const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-palcs-supports-"));
    try {
        const translation = await runPalcs(palcsHome_, files, join(scratch, "out"), cwd, signal);
        const refusals = translation.diagnostics.filter(diagnostic => diagnostic.severity === "error");
        if (refusals.length) return { ok: false, reasons: refusals.map(diagnostic => `palcs refuses it: ${palcsLine(diagnostic, cwd)}`) };
        if (translation.problems.length) throw new Error(`pulse-csharp can't translate ${unit.name}: ${translation.problems.join("; ")}`);
        return inPlace;
    } finally {
        await rm(scratch, { recursive: true, force: true });
    }
}

/** pulse-csharp: C# verified in place, annotated with PalLang attributes and calls, translated by palcs into Pulse and checked by pal-csharp's F*. */
export const pulseCsharp = {
    id: "pulse-csharp",
    title: "Pulse through pal-csharp, verifying the C# in place",
    languages: ["csharp"],
    supports,
    // The check and prove commands run palcs only on the tools folder's SDK, so it is installed there too.
    ensureTool: async (cwd, signal) => { await pinnedCheckout(palcsHome(cwd), "PDD_KIT_PALCS_HOME", palcsTool, home => palcsPaths(home).palcsDll, signal, false); await palcsDotnet(cwd, signal); },
    setup: { pins, layout: pulseCsharpLayout, install: [dotnetInstall, ocamlInstall, palcsInstall], ready: palcsSmoke },
    translators: [{
        id: "palcs",
        tool: "palcs",
        repository: palcsPin.source,
        pin: palcsPin,
        direction: "to-formal",
        preference: "preferred",
        languages: ["csharp"],
        run: (unit, out) => ({ argv: [join(dotnetSdkHome(), "dotnet"), palcsPaths(palcsCheckout).palcsDll, "-o", out, ...unit.files.filter(file => file.endsWith(".cs"))] }),
        notes: "One Pulse module per translated member. palcs exits 0 with warnings only, and [Admit] (PALCS0900) and Pal.Assume (PALCS0902) are warnings (src/Pal.Compiler/Diagnostics/Catalog.cs:147,149 at b569258c; src/Pal.Tool/Program.cs:148 exits 1 only on an error), so read diagnostics.json, not the exit code.",
    }],
    commands: { check: unit => palcsAndFStar(unit, false), prove: unit => palcsAndFStar(unit, true), checksTogether: true, sources: projectSources },
    ci: {
        install: [
            { name: `Install the .NET SDK pdd-kit pins (${palcsSdkPin.version}) that pal-csharp builds with`, run: dotnetInstall, cacheKey: [`dotnet-sdk-${palcsSdkPin.version}`] },
            { name: "Install OCaml 5.3.0 and the opam packages pal-csharp's F* source build needs, unless that F* is already built", run: ocamlInstall, cacheKey: ["ocaml-5.3.0"] },
            { name: "Check out pal-csharp at its pinned commit and build its F* (about 35 minutes on a 4-core runner, and nothing when the cache holds it), palcs and its Pulse library", run: palcsInstall, cacheKey: ["pal-csharp-fstar", palcsFStar.commit], cachePath: `${palcsCheckout}/tools/fstar` },
        ],
        files: [{
            path: `${trustGateFolder}/${trustGateFile}`,
            write: { argv: ["pdd-kit", "tool", "pulse-csharp", "trust-gate"] },
            describe: "the trust gate `pdd-kit tool pulse-csharp trust` runs, as one script that runs with Node.js 18 or later: over what palcs and F* wrote, it exits 1 on an [Admit] (PALCS0900) or a Pal.Assume (PALCS0902), on any escape F* reports, on any assume or admit in the generated F*, and unless each trusted attribute ([PulseBody], [IncludePulse], [IncludePulseFile], [PulseType], [SpecBinding], [SpecType], [SpecOp], [SpecCtor], [SpecCase], [RegionOp], [NonNull]), as the compiler binds it in palcs's own compilation, and each Pal.InlinePulse in palcs's IR carries its own `// TRUSTED: <why>` comment, with no TRUSTED comment elsewhere, and unless what palcs proved is what the project's Release build compiles, member for member and ghost for ghost, and that build doesn't check overflow where [Wrapping] says arithmetic wraps. It also lists, for the CI step, the files each project that references Pal.Annotations compiles. Write it again whenever pdd-kit changes",
        }],
        steps: [{
            name: `For each project that references Pal.Annotations, check every [Lemma] carries [Conditional(\"PAL\")], translate the files MSBuild compiles for it with palcs, check each module with pal-csharp's F*, and run the committed ${trustGateFolder}/${trustGateFile}; then fail on a C# file naming PalLang that no such project compiles`,
            run: {
                argv: ["sh", "-c", [
                    "set -eu",
                    `d="${home}"`,
                    ...palcsLines,
                    'top="$(mktemp -d)"',
                    "trap 'rm -rf \"$top\"' EXIT",
                    'covered=""',
                    "i=0",
                    // Each project that references pal-csharp's annotations, translated as the one compilation it is: the
                    // C# files MSBuild compiles for it with PAL defined.
                    "for p in $(git ls-files '*.csproj'); do",
                    `  files="$(node ${trustGateFolder}/${trustGateFile} pulse-csharp-files "$p")"`,
                    '  [ -n "$files" ] || continue',
                    '  covered="$covered $(echo $files)"',
                    '  i=$((i + 1)); w="$top/$i"; mkdir -p "$w/out"',
                    `  ${lemmasErased("$files")}`,
                    `  palcs -o "$w/out" --print-ir $files > "$w/out/${palcsIrFile}" 2>&1 || { tail -n 20 "$w/out/${palcsIrFile}"; cat "$w/out/diagnostics.json" 2>/dev/null; exit 1; }`,
                    ...fstarEachModule("  "),
                    `  node ${trustGateFolder}/${trustGateFile} pulse-csharp --out "$w/out" --palcs "$d" --project "$p" $files`,
                    "done",
                    // A C# file that names PalLang in no project that compiles it with the annotations is verified by nothing.
                    "for f in $(git ls-files '*.cs' | xargs grep -l PalLang 2>/dev/null); do",
                    '  case " $covered " in *" $(pwd)/$f "*) ;; *) echo "$f names PalLang, and no project that references Pal.Annotations compiles it" >&2; exit 1;; esac',
                    "done",
                ].join("\n")],
            },
        }],
    },
    skills: ["pulse-csharp", ...fstarSkills],
    tools: { ...pulseCsharpTools, ...specQualityTools("in-place", pins), source: sourceTool("pulse-csharp", pulseCsharpSources) },
    terms: pulseCsharpTerms,
} satisfies ProofBackend;

export { palcsFStar };
