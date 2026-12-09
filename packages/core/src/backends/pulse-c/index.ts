import { join } from "node:path";

import { shellQuote } from "../../workflows/lib/processes.ts";
import { fstarSkills, pulseLibraries } from "../fstar-kit/index.ts";
import { unitSource } from "../layout.ts";
import { isBuiltCheckout, pinnedCheckout, type PinnedTool } from "../install.ts";
import { filesOnDisk } from "../planned.ts";
import { requirePinnedRustup, rustupInstall } from "../rustup.ts";
import type { Command, ProjectLayout, ProofBackend, Support, ToolPin, Unit } from "../types.ts";
import { extractionFolder, extractionModule, extractorCommand, referenceCommand } from "./extraction.ts";
import { cFiles, palCheckout, palHome, palPaths, palPin, survey } from "./pal.ts";
import { pulseCTerms } from "./terms.ts";
import { pulseCTools } from "./tools.ts";
import { fstarInstallCommand, fstarPin, fstarArchive, fstarChecksums, karamelPin } from "./toolchain.ts";
import { specQualityTools } from "../spec-quality-tools.ts";
import { sourceTool } from "../source.ts";
import { trustGateFile, trustGateFolder } from "../trust-kit/file.ts";
import { palArgvFile } from "./build.ts";
import { palIrFile } from "./trust.ts";
import { palLlvmPackages, palLlvmReady } from "./llvm.ts";
import { pulseCSources } from "./sources.ts";

/** A library's one spec header, beside its C: annotated prototypes of the outside functions its files call, preincluded for verification only. */
export const specHeader = "pal_specs.h";

/**
 * A shell function, `pal_dirs <file.c>…`, that prints, one per line, the folders PAL needs on its include path for those
 * files: each file's own folder, and the folder each header a quoted `#include "…"` names is found from, followed
 * through the headers it finds: `include/` for `#include "ringbuf.h"` when the project tracks `include/ringbuf.h`, as a
 * Makefile's `-Iinclude` has it. A path relative to the including file needs nothing, since PAL looks beside the file
 * first. Headers are looked for among the project's tracked files.
 */
const palDirsFunction = [
    "pal_dirs() {",
    '    found=""; todo="$*"; seen=""',
    '    for f in "$@"; do found="$found $(dirname "$f")"; done',
    '    while [ -n "$todo" ]; do',
    '        next=""',
    "        for f in $todo; do",
    "            for p in $(sed -n 's/^[[:space:]]*#[[:space:]]*include[[:space:]]*\"\\([^\"]*\\)\".*/\\1/p' \"$f\" 2>/dev/null); do",
    '                case " $seen " in *" $p "*) continue;; esac',
    '                seen="$seen $p"',
    '                for h in $(git ls-files -- "$p" "*/$p" 2>/dev/null); do',
    '                    root="${h%"$p"}"; root="${root%/}"',
    '                    found="$found ${root:-.}"; next="$next $h"',
    "                done",
    "            done",
    "        done",
    '        todo="$next"',
    "    done",
    "    printf '%s\\n' $found | sort -u",
    "}",
];

/**
 * Shell lines that put into "$@" an `-I` for each folder `pal_dirs` gives for `files` (shell words), and a `--include` of
 * the library spec header any of them holds, so only verification reads it; none when the shell condition `noSpecs`
 * holds. `$incs` gets the `-I`s alone, and `$spec_headers` each spec header preincluded.
 */
const palArguments = (files: string, noSpecs?: string) => [
    "set --",
    'incs=""; spec_headers=""',
    `for dir in $(pal_dirs ${files}); do`,
    '    set -- "$@" -I "$dir"; incs="$incs -I $dir"',
    `    ${noSpecs === undefined ? "" : `${noSpecs} || `}[ ! -e "$dir/${specHeader}" ] || { set -- "$@" --include "$dir/${specHeader}"; spec_headers="$spec_headers $dir/${specHeader}"; }`,
    "done",
];

/**
 * Shell lines that set `$pal_files` to every tracked C file that includes pal.h, directly or through a header that does,
 * however deep: the headers are followed by name until no new one includes a header found so far. Each loop tests with
 * `if`, so a last file that includes none doesn't end the loop, and the script under `set -e`, with a failure. A library's own header
 * with its annotated prototypes includes pal.h, and a C file that includes only that header is still PAL's to check. A
 * file that includes a header of the same name as one of those is checked too, which costs a translation and hides
 * nothing.
 */
const palFilesShell = [
  'includes() { for n in $names; do grep -Eq "#[[:space:]]*include[[:space:]]*[\\"<]([^\\">]*/)?$n[\\">]" "$1" && return 0; done; return 1; }',
  'names="pal.h"',
  "while :; do",
  '  more="$(git ls-files "*.h" | while read -r h; do b="$(basename "$h")"; case " $names " in (*" $b "*) continue;; esac; if includes "$h"; then echo "$b"; fi; done | sort -u | tr "\\n" " ")"',
  '  [ -n "${more% }" ] || break',
  '  names="$names $more"',
  "done",
  'pal_files="$(git ls-files "*.c" | while read -r c; do if includes "$c"; then echo "$c"; fi; done)"',
];

/**
 * Shell lines that fail when a library's copy of pal.h, which its plain build includes, isn't the pinned PAL's own
 * `test/pal.h` (in `$d`): a copy that defines an annotation another way would let the build and the proof read the code
 * differently.
 */
const palHeaderCopies = [
    'for h in $(git ls-files "pal.h" "*/pal.h" 2>/dev/null); do',
    '  cmp -s "$h" "$d/test/pal.h" || { echo "$h is not the pinned PAL\'s own test/pal.h: copy it again from $d/test/pal.h" >&2; exit 1; }',
    "done",
];

export const pulseCLayout = {
    root: "<library>",
    model: "<library>/<Module>/<Module>.fst, beside the original C, for a unit PAL can't annotate",
    spec: unitSource,
    specModule: `<library>/${specHeader}`,
    env: "<library>/pal.h, a copy of the pinned PAL's own, which the plain build includes",
    spots: "<library>'s own C tests: a function marked pdd_spot that calls the code and assert()s its answer",
    clients: "<library>'s own C tests, as the SPOTs",
    crosscheck: "<library>/<Module>/crosscheck, beside the rewrite, for a unit PAL can't annotate; otherwise <library>'s own C tests",
} as const satisfies ProjectLayout;

/** Installs the pinned F* from its release archive, which must have the sha256 pdd-kit pins for it (`fstarChecksums`), and holds the `fstar.exe`, `krml`, krmllib and Z3 it pins. */
const fstarInstall = fstarInstallCommand(fstarChecksums);

/**
 * Installs Clang 20 and the LLVM and libclang development packages PAL links ({@link palLlvmPackages}), unless they are
 * there and work ({@link palLlvmReady}). They come from the distribution's own apt packages, after an apt-get update when apt has no
 * candidate for them yet: apt.llvm.org has no archive for a release newer than its list, such as Ubuntu 26.04 (resolute),
 * where its llvm.sh adds a source apt can't read. Only when the distribution has none does llvm.sh add apt.llvm.org's
 * archive. When that fails, the apt sources and key it added are removed, and the command stops naming Clang 20, what
 * failed and apt.llvm.org.
 */
export const llvmInstall: Command = {
    argv: ["sh", "-c", [
        `p="${palLlvmPackages}"`,
        `! ${palLlvmReady} 2>/dev/null || exit 0`,
        'candidate() { apt-get install --simulate $p >/dev/null 2>&1; }',
        "if candidate || { sudo apt-get update; candidate; }; then exec sudo apt-get install -y $p; fi",
        `fail() { echo "Clang 20 isn't installed: apt has no $p here, and $1. That install downloads from apt.llvm.org: allow it, or install those packages, then run this again." >&2; exit 1; }`,
        `eval "$(apt-config shell parts Dir::Etc::sourceparts/d list Dir::Etc::sourcelist/f keys Dir::Etc::trustedparts/d)" && [ -d "\${parts:-}" ] || fail "apt-config can't say where apt's sources are, so apt.llvm.org's llvm.sh can't add its own"`,
        'w="$(mktemp -d)"',
        "trap 'rm -rf \"$w\"' EXIT",
        'ls -A "$parts" >"$w/sources"',
        '[ ! -e "$list" ] || cp "$list" "$w/list"',
        'key="${keys}apt.llvm.org.asc"; [ ! -e "$key" ] || key=',
        'curl -fsSL https://apt.llvm.org/llvm.sh -o "$w/llvm.sh" && sudo bash "$w/llvm.sh" 20 && sudo apt-get install -y $p && exit 0',
        "s=$?",
        'for f in "$parts"*; do ! grep -qs apt.llvm.org "$f" || grep -qxF "${f##*/}" "$w/sources" || sudo rm -f "$f"; done',
        '[ ! -e "$w/list" ] || cmp -s "$list" "$w/list" || sudo cp "$w/list" "$list"',
        '[ -z "$key" ] || sudo rm -f "$key"',
        `fail "installing them with apt.llvm.org's llvm.sh 20 failed (exit $s), so the apt sources and key it added are removed"`,
    ].join("\n")],
};
const rustup: Command = rustupInstall("cargo", "stable");

/** Where the commands find PAL: PDD_KIT_PAL_HOME when set, else the checkout pdd-setup makes in the project, as `palHome` resolves it. */
const home = `\${PDD_KIT_PAL_HOME:-${palCheckout}}`;

/**
 * Clones PAL at its pinned commit under .pdd-kit/vendor/pal, or into PDD_KIT_PAL_HOME when that is set, and builds `pal` and the Palow library's checked files.
 * PAL's build script runs `clang++` and `llvm-config` by those names and needs both from one LLVM, so the build sees
 * Clang 20's under them, from a directory of links in the checkout's git-ignored target/.
 */
export const palInstall: Command = {
    argv: ["sh", "-c", [
        "set -eu",
        `d="${home}"`,
        `[ -d "$d/.git" ] || git clone https://github.com/FStarLang/pal "$d"`,
        `git -C "$d" fetch --quiet origin ${palPin.version}`,
        `git -C "$d" checkout --quiet --detach ${palPin.version}`,
        `mkdir -p "$d/target/llvm-20-bin"`,
        `for tool in clang clang++ llvm-config; do ln -sf "$(command -v "$tool-20")" "$d/target/llvm-20-bin/$tool"; done`,
        `PATH="$(cd "$d" && pwd)/target/llvm-20-bin:$PATH:\${CARGO_HOME:-$HOME/.cargo}/bin" make -C "$d" rust lib`,
    ].join("\n")],
};

/** The F* flags that check one generated module the way PAL's own tests do: its libraries from their checked files, PAL's library and the generated modules searched. */
const fstarFlags = `--cache_checked_modules --cache_dir "$w/cache" --already_cached ${pulseLibraries.join(",")} --include "$d/pulse" --include "$d/pulse/_cache" --include "$w/out"`;

/**
 * F* on every module PAL wrote into `$w/out`, interfaces first, with `flags`: each module's JSON messages are kept in
 * `<module file>.messages`, which the trust gate reads, and printed.
 */
const fstarEachModule = (flags: string, indent = "") => [
    `${indent}for f in "$w"/out/*.fsti "$w"/out/*.fst; do`,
    `${indent}  [ -e "$f" ] || continue`,
    `${indent}  s=0; fstar.exe ${flags} --report_assumes warn --message_format json "$f" > "$f.messages" 2>&1 || s=$?`,
    `${indent}  cat "$f.messages"`,
    `${indent}  [ "$s" -eq 0 ] || exit "$s"`,
    `${indent}done`,
];

/**
 * PAL over a unit's C, then F* on every module it wrote, interfaces first, the way the pinned PAL's own test makefile
 * does. Each library's spec header, `pal_specs.h` beside its C, is preincluded with `--include`, so only verification
 * reads the annotated prototypes of the outside functions its files call. PAL exits 0 even when it reports errors, so a
 * diagnostics.json other than `{}` is printed and stops the run. `--report_assumes warn` has F* print each escape hatch
 * it sees. The check stops there; prove then runs the trust gate (`pdd-kit tool pulse-c trust`, see trust.ts) on what PAL
 * and F* wrote, and under CI (the CI variable set to anything but empty, 0 or false) fails unless the committed trust
 * gate is the one this pdd-kit writes, since the CI step decides with it.
 */
function palAndFStar(unit: Pick<Unit, "files">, strict: boolean): Command {
    const files = unit.files.filter(file => file.endsWith(".c"));
    return {
        argv: ["sh", "-c", [
            "set -eu",
            `d="${home}"`,
            ...palHeaderCopies,
            'w="$(mktemp -d)"',
            "trap 'rm -rf \"$w\"' EXIT",
            ...palDirsFunction,
            ...palArguments(files.map(shellQuote).join(" ")),
            `"$d/target/debug/pal" -I "$d/test" "$@" --outdir "$w/out" ${files.map(shellQuote).join(" ")}`,
            '[ "$(cat "$w/out/diagnostics.json")" = "{}" ] || { cat "$w/out/diagnostics.json"; exit 1; }',
            ...strict ? [
                ...fstarEachModule(fstarFlags),
                ...trustGateInputs(files.map(shellQuote).join(" ")),
                `pdd-kit tool pulse-c trust --run "$w/out" ${files.map(shellQuote).join(" ")} $spec_gate`,
                `case "\${CI:-}" in "" | 0 | false) ;; *) pdd-kit tool pulse-c trust-gate --check --dir "$(git rev-parse --show-toplevel 2>/dev/null || pwd)/${trustGateFolder}" ;; esac`,
            ] : [`for f in "$w"/out/*.fsti "$w"/out/*.fst; do [ -e "$f" ] || continue; fstar.exe ${fstarFlags} --report_assumes warn "$f"; done`],
        ].join("\n")],
    };
}

/**
 * Shell lines, after PAL has translated `files` into `$w/out` and F* has checked it, that keep what the trust gate reads
 * beside it: PAL's command line, from which it runs PAL's preprocessor and the build's on each file; PAL's IR
 * (`--print-ir`); and PAL's translation of each preincluded spec header on its own, which places each contract the
 * header states. `$spec_gate` gets the gate's arguments for those headers.
 */
const trustGateInputs = (files: string, indent = "") => [
    `printf '%s\\n' "$d/target/debug/pal" -I "$d/test" "$@" > "$w/out/${palArgvFile}"`,
    `"$d/target/debug/pal" -I "$d/test" "$@" --print-ir ${files} > "$w/out/${palIrFile}"`,
    'spec_gate=""',
    "s=0",
    "for h in $spec_headers; do",
    '    s=$((s + 1))',
    '    "$d/target/debug/pal" -I "$d/test" $incs --outdir "$w/spec$s" "$h" >/dev/null 2>&1 || true',
    '    spec_gate="$spec_gate --spec $h --spec-out $w/spec$s"',
    "done",
].map(line => `${indent}${line}`);

/** setup is done when the pinned PAL translates a smoke C file with no error and the pinned F* verifies every module it wrote. */
export const palSmoke: Command = {
    argv: ["sh", "-c", [
        "set -eu",
        `d="${home}"`,
        'w="$(mktemp -d)"',
        "trap 'rm -rf \"$w\"' EXIT",
        `printf '%s\\n' '#include "pal.h"' '#include <stdint.h>' 'int32_t inc(int32_t x) _requires(x < 100) _ensures(return == x + 1) { return x + 1; }' > "$w/smoke.c"`,
        `"$d/target/debug/pal" -I "$d/test" --outdir "$w/out" "$w/smoke.c"`,
        `[ "$(cat "$w/out/diagnostics.json")" = "{}" ]`,
        `for f in "$w"/out/*.fsti "$w"/out/*.fst; do fstar.exe --cache_checked_modules --cache_dir "$w/cache" --already_cached ${pulseLibraries.join(",")} --include "$d/pulse" --include "$d/pulse/_cache" --include "$w/out" "$f"; done`,
    ].join("\n")],
};

const pins: readonly ToolPin[] = [
    palPin,
    { tool: "fstar", version: fstarPin.version, source: `${fstarArchive}, sha256 ${fstarChecksums.archive}` },
    { tool: "z3", version: fstarPin.z3, source: `bundled with the F* release, the version its --z3version defaults to; sha256 ${fstarChecksums.z3}` },
    karamelPin,
    { tool: "clang", version: "20.x with libclang-20-dev, libclang-cpp20-dev and llvm-config", source: "the distribution's own apt packages, else https://apt.llvm.org's llvm.sh" },
    { tool: "rust", version: "stable, crates pinned by PAL's Cargo.lock", source: "https://rustup.rs" },
];

/** The pinned PAL as pdd-kit installs it for itself: its checkout, built by the same setup commands pdd-setup runs, in a folder of its own. */
export const palTool: PinnedTool = {
    tool: "pal",
    version: palPin.version,
    installed: async dir => isBuiltCheckout(dir, palPin.version, palPaths(dir).pal),
    install: () => {
        requirePinnedRustup("pal", palPin.version, "cargo");
        return [fstarInstall, llvmInstall, rustup, palInstall];
    },
    env: dir => ({ PDD_KIT_PAL_HOME: dir }),
    hosts: ["github.com", "release-assets.githubusercontent.com", "apt.llvm.org", "static.rust-lang.org", "index.crates.io", "static.crates.io"],
    relocatable: false,
};

/**
 * How the unit is verified, by the C-path rule. The survey, `pal` over its translation units (see `survey`), comes
 * first: with no construct PAL can't translate, the unit is verified in place and erasure is compiling the same C
 * without C2PULSE. Otherwise it is a Pulse rewrite extracted with KaRaMeL, the original C kept as the reference, and
 * `why` quotes the survey. When PAL can't survey the unit at all, neither path applies, and it names no fallback. A PAL
 * that isn't built at the pinned commit is installed first (see `pinnedCheckout`), and one that can't be installed stops
 * resolution instead of sending the unit elsewhere. PAL surveys only the C the project has: C
 * the plan will create isn't there to translate, and is written in what PAL annotates, so a unit with only new C is
 * verified in place.
 */
async function supports(unit: Unit, signal: AbortSignal, project?: string): Promise<Support> {
    const cwd = project ?? process.cwd();
    const { existing, planned } = await filesOnDisk(unit.files, cwd);
    const files = cFiles({ files: existing }, cwd);
    if (files.length) await pinnedCheckout(palHome(cwd), "PDD_KIT_PAL_HOME", palTool, home => palPaths(home).pal, signal);
    const result = await survey(files, cwd, signal);
    if (!result.setUp) throw new Error(`pulse-c can't survey ${unit.name}: ${result.problems.join("; ")}`);
    if (result.lines.length) {
        return { ok: true, relation: { kind: "extraction", extractor: extractorCommand(unit), reference: referenceCommand(unit) }, why: `PAL can't annotate it in place, so it is a Pulse rewrite, ${extractionFolder(unit)}/${extractionModule(unit)}.fst, extracted to C with KaRaMeL and tested against the original: ${result.lines.join("; ")}.` };
    }
    const onlyNewC = !files.length && planned.some(file => file.endsWith(".c"));
    if (result.problems.length && !onlyNewC) return { ok: false, reasons: result.problems.map(problem => `PAL can't survey it, so neither PAL nor a Pulse rewrite applies: ${problem}`) };
    const header = join(palPaths(palHome(cwd)).header, "..");
    return { ok: true, relation: { kind: "in-place", erasure: { argv: ["cc", "-c", "-o", "/dev/null", "-I", header, ...unit.files.filter(file => file.endsWith(".c"))] } } };
}

/** pulse-c: C verified in place, annotated with pal.h, translated by PAL into Pulse and checked by F*; or, where PAL can't annotate it, a Pulse rewrite extracted to C with KaRaMeL. */
export const pulseC = {
    id: "pulse-c",
    title: "Pulse through PAL, verifying the C in place, or extracted with KaRaMeL",
    languages: ["c"],
    supports,
    ensureTool: async (cwd, signal) => { await pinnedCheckout(palHome(cwd), "PDD_KIT_PAL_HOME", palTool, home => palPaths(home).pal, signal); },
    setup: { pins, layout: pulseCLayout, install: [fstarInstall, llvmInstall, rustup, palInstall], ready: palSmoke },
    translators: [{
        id: "pal",
        tool: "pal",
        repository: palPin.source,
        pin: palPin,
        direction: "to-formal",
        preference: "preferred",
        languages: ["c"],
        run: (unit, out) => {
            const files = unit.files.filter(file => file.endsWith(".c"));
            return { argv: ["sh", "-c", [`d="${home}"`, ...palDirsFunction, ...palArguments(files.map(shellQuote).join(" ")), `exec "$d/target/debug/pal" -I "$d/test" "$@" --outdir ${shellQuote(out)} ${files.map(shellQuote).join(" ")}`].join("\n")] };
        },
        notes: "One Pulse module per C declaration. PAL exits 0 even when it reports errors; they are diagnostics.json's error entries, and TranslationErrors.fst then holds `let _ = assert False`, so F* fails too.",
    }, {
        id: "karamel",
        tool: "krml",
        repository: "https://github.com/FStarLang/karamel",
        pin: karamelPin,
        direction: "to-source",
        preference: "alternative",
        languages: ["c"],
        via: { tool: "F* Custard (--codegen KrmlC)", repository: "https://github.com/FStarLang/FStar" },
        run: unit => extractorCommand(unit),
        notes: "Only for a unit PAL can't annotate in place: its Pulse rewrite is extracted with F*'s Custard and KaRaMeL, every KaRaMeL warning fatal, into <Module>/ beside the original C, the rewrite's own folder. Extracting again writes the same bytes, so a diff against the committed C shows a hand edit; crosscheck runs that C against the original.",
    }],
    commands: {
        check: unit => palAndFStar(unit, false),
        prove: unit => palAndFStar(unit, true),
        extract: unit => extractorCommand(unit),
        checksTogether: true,
        checkSkipsSpots: true,
    },
    ci: {
        install: [
            { name: "Install the pinned F* from its release archive, checked against pdd-kit's checksum; it bundles Pulse, KaRaMeL and its Z3", run: fstarInstall, cacheKey: [fstarPin.version, fstarChecksums.archive] },
            { name: "Install Clang 20 with libclang's development packages, which PAL links", run: llvmInstall, cacheKey: ["llvm-20"] },
            { name: "Install Rust, which builds PAL, where the runner has none, from rustup's pinned rustup-init, checked against pdd-kit's SHA-256", run: rustup },
            { name: "Check out PAL at its pinned commit and build it and the Palow library", run: palInstall, cacheKey: [fstarPin.version, palPin.version] },
        ],
        files: [{
            path: `${trustGateFolder}/${trustGateFile}`,
            write: { argv: ["pdd-kit", "tool", "pulse-c", "trust-gate"] },
            describe: "the trust gate `pdd-kit tool pulse-c trust` runs, as one script that runs with Node.js 18 or later: over what PAL and F* wrote for every C file, reading only PAL's and F*'s output, it exits 1 on an escape F* reports beyond PAL's three target facts, on any assume or admit in the generated F* beyond what PAL itself writes, on `_pal_admit` in the C PAL's preprocessor prints, on a repository file the build's preprocessor prints otherwise, on a line directive in one or a C standard the build reads that PAL doesn't, on a proved function with external linkage the build's objects don't show is the one strong definition, and unless each outside function PAL assumes (but one another file's run proves with the same contract, which the build's objects show is the one definition the link binds), each `_include_pulse` module and each `_inline_pulse` in PAL's IR carries its own `// TRUSTED: <why>` comment where PAL places it, with no TRUSTED comment elsewhere. Write it again whenever pdd-kit changes",
        }],
        steps: [{
            name: `Check each library's copy of pal.h is the pinned PAL's, then translate every C file that includes pal.h, directly or through a header, with PAL, its library's pal_specs.h preincluded, check each module with F*, and run the committed ${trustGateFolder}/${trustGateFile} over all of it`,
            run: {
                argv: ["sh", "-c", [
                    "set -eu",
                    `d="${home}"`,
                    ...palHeaderCopies,
                    ...palFilesShell,
                    ...palDirsFunction,
                    'top="$(mktemp -d)"',
                    "trap 'rm -rf \"$top\"' EXIT",
                    'runs=""',
                    "i=0",
                    'for c in $pal_files; do',
                    '  i=$((i + 1)); w="$top/$i"',
                    // A proof-oriented test (pdd_spot) gets no preincluded spec header: pal.h's checked `assert` would
                    // come first, and the test's own <assert.h> would put the C library's back, which PAL doesn't check.
                    ...palArguments('"$c"', 'grep -q pdd_spot "$c"').map(line => `  ${line}`),
                    `  "$d/target/debug/pal" -I "$d/test" "$@" --outdir "$w/out" "$c"`,
                    '  [ "$(cat "$w/out/diagnostics.json")" = "{}" ] || { cat "$w/out/diagnostics.json"; exit 1; }',
                    ...fstarEachModule(fstarFlags, "  "),
                    ...trustGateInputs('"$c"', "  "),
                    '  rm -rf "$w/cache"',
                    '  runs="$runs --run $w/out $c $spec_gate"',
                    "done",
                    `[ -z "$runs" ] || node ${trustGateFolder}/${trustGateFile} pulse-c --whole $runs`,
                ].join("\n")],
            },
        }],
    },
    skills: ["pulse-c", "pal-proving", ...fstarSkills],
    tools: { ...pulseCTools, ...specQualityTools("in-place", pins), source: sourceTool("pulse-c", pulseCSources) },
    terms: pulseCTerms,
} satisfies ProofBackend;
