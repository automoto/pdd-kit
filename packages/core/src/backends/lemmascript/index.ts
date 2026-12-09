import { shellQuote } from "../../workflows/lib/processes.ts";
import { lakeBuildWithoutSorry } from "../lean-kit/build.ts";
import { elanInstallLines, leanToolchainInstallLines, pinnedLeanLines, pinnedLeanPackageLines } from "../lean-kit/elan.ts";
import { elanPin, leanToolchainPin } from "../lean-kit/pins.ts";
import { legacyRoot, unitSource } from "../layout.ts";
import { absolutePathLines } from "../path-program.ts";
import { posixSh } from "../sh.ts";
import type { Command, ProjectLayout, ProofBackend, ToolPin, Translator, Unit } from "../types.ts";
import { lscPin, pinnedLsc } from "./lsc.ts";
import { lemmascriptSupports } from "./support.ts";
import { lemmascriptTerms } from "./terms.ts";
import { lemmascriptTools } from "./tools.ts";
import { sourcePath, unitFiles } from "./unit.ts";
import { specQualityTools } from "../spec-quality-tools.ts";
import { auditProgramFile, trustGateFile, trustGateFolder } from "../trust-kit/file.ts";
import { sourceTool } from "../source.ts";
import { lemmascriptSources } from "./sources.ts";


/**
 * LemmaScript proves the TypeScript in place: each `//@` contract on its function in the user's file, and the Lean files
 * lsc writes beside it. It needs no spec module: an imported function's contract sits beside its import, an
 * `//@ extern <name>` on a type-only `declare function` that TypeScript erases, so nothing extra ships. The Lake package
 * is the TypeScript package itself: `lakefile.lean` and `lean-toolchain` beside its package.json. The SPOTs and client
 * proofs are the package's own tests, in `<file>.test.ts` beside the code.
 */
export const lemmascriptLayout = {
  root: "<package>",
  spec: unitSource,
  env: "<package>/lakefile.lean, with lean-toolchain beside the package.json",
  spots: "<package>'s own tests: an exported function marked pdd_spot in <file>.test.ts beside the code, with its //@ ensures and a test() that runs it",
  clients: "<package>'s own tests, as the SPOTs",
  crosscheck: "<package>'s own tests",
} as const satisfies ProjectLayout;

/** The earlier layout's one Lake package, still built when a package has no lakefile of its own. */
const legacyPackage = legacyRoot("lemmascript");

/**
 * LemmaScript's own checkout and Velvet's, siblings under .pdd-kit/vendor/, since LemmaScript's lakefile requires Velvet
 * at ../velvet. A package's lakefile requires LemmaScript from there, by its path from the package to the project root.
 */
const vendor = ".pdd-kit/vendor";

const npmInstall: Command = { argv: ["npm", "install", "--global", `lemmascript@${lscPin.version}`] };
const elan: Command = { argv: [posixSh, "-c", elanInstallLines().join("\n")] };
const toolchain: Command = { argv: [posixSh, "-c", leanToolchainInstallLines().join("\n")] };
const checkouts: Command = {
  argv: [posixSh, "-c", [
    "set -eu",
    ...absolutePathLines,
    `mkdir -p ${vendor}`,
    `[ -d ${vendor}/LemmaScript/.git ] || git clone --quiet https://github.com/midspiral/LemmaScript ${vendor}/LemmaScript`,
    `git -C ${vendor}/LemmaScript checkout --quiet ${lscPin.commit}`,
    `[ -d ${vendor}/velvet/.git ] || git clone --quiet --branch lemma2 https://github.com/namin/velvet ${vendor}/velvet`,
    `git -C ${vendor}/velvet checkout --quiet ${lscPin.velvetCommit}`,
  ].join("\n")],
};
/** A function lsc translates, which the ready check writes when the project has no smoke file. */
const smoke = "//@ ensures \\result === x + 1\nexport function smoke(x: number): number {\n  return x + 1;\n}\n";

/**
 * Shell lines that add to `$mods` a Lake module target, `+«<name>.<part>»`, for each Lean file lsc and the prover keep
 * beside the TypeScript file `$f`: the generated types and def, and the hand-written spec and proof. lsc's module names
 * are the file names, flat, so the package finds them wherever the TypeScript lives.
 */
const addModules = [
  'b="${f%.*}"',
  'for part in types def spec proof; do [ ! -e "$b.$part.lean" ] || mods="$mods +«$(basename "$b").${part}»"; done',
];

/**
 * A shell function, `lake_package <file.ts>`, that prints the Lake package a TypeScript file builds in: its package's
 * root, the nearest folder at or above it with a package.json (the project root when there is none), where the
 * lakefile sits beside the package.json; or the earlier layout's verified/lemmascript when the package has no lakefile
 * and that one has. Never a lakefile found elsewhere above the file, so a module the package's lakefile doesn't list
 * fails the build as an unknown module, and a unit the package doesn't cover can't pass unchecked.
 */
export const lakePackageFunction = [
  "lake_package() {",
  '  top="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"',
  '  dir="$(cd "$(dirname "$1")" && pwd)"',
  '  while [ ! -e "$dir/package.json" ] && [ "$dir" != "$top" ] && [ "$dir" != / ]; do dir="$(dirname "$dir")"; done',
  '  [ -e "$dir/package.json" ] || dir="$top"',
  `  if [ ! -e "$dir/lakefile.lean" ] && [ ! -e "$dir/lakefile.toml" ] && { [ -e "$top/${legacyPackage}/lakefile.lean" ] || [ -e "$top/${legacyPackage}/lakefile.toml" ]; }; then dir="$top/${legacyPackage}"; fi`,
  "  printf '%s\\n' \"$dir\"",
  "}",
];

/** The pinned lake's `lake build` of `$mods` in the Lake package `$pkg`, failing on `declaration uses sorry` when `strict`. */
const buildModules = (strict: boolean) => {
  const build = '"$LAKE" build $mods';
  return ['cd "$pkg"', ...pinnedLeanPackageLines(), ...(strict ? lakeBuildWithoutSorry(build).split("\n") : [build])];
};

/**
 * Ready is `lake --version` first, since lsc says nothing when it is missing, then lsc translating a smoke file in a
 * scratch folder, then a build of every Lake package the project has beside a package.json (or the earlier
 * verified/lemmascript). It runs `lsc gen`, not `lsc check`: check needs a proof file, which no set-up project has. With
 * no such package it isn't ready: setup writes the lakefile first.
 */
const ready: Command = {
  argv: [posixSh, "-c", [
    "set -eu",
    ...absolutePathLines,
    ...pinnedLeanLines(),
    '"$LAKE" --version',
    'w="$(mktemp -d)"',
    "trap 'rm -rf \"$w\"' EXIT",
    `printf '%s' ${shellQuote(smoke)} > "$w/smoke.ts"`,
    'lsc gen --backend=lean "$w/smoke.ts"',
    "found=0",
    `for lakefile in $(git ls-files 'lakefile.lean' '*/lakefile.lean' 'lakefile.toml' '*/lakefile.toml' 2>/dev/null); do`,
    '  pkg="$(dirname "$lakefile")"',
    `  [ -e "$pkg/package.json" ] || [ "$pkg" = ${legacyPackage} ] || continue`,
    "  found=1",
    `  (${['cd "$pkg"', ...pinnedLeanPackageLines(), '"$LAKE" build'].join("\n")}\n  )`,
    "done",
    `[ "$found" = 1 ] || { echo "no Lake package beside a package.json yet: setup writes lakefile.lean and lean-toolchain there" >&2; exit 1; }`,
  ].join("\n")],
};

/**
 * lsc over each TypeScript file of a unit, wherever in the project it lives, and over its `<file>.test.ts` when that
 * holds proof-oriented tests (`pdd_spot`), then a build of the Lean modules beside each file in the unit's Lake package
 * (see `lake_package`). Strict also fails on `declaration uses sorry`: lsc and a plain build exit 0 with one in the proof,
 * and `lake build --wfail` fails on a warning a dependency such as LemmaScript itself logs, so the build's output is read
 * instead. Then strict runs the trust gate over the same files (`pdd-kit tool lemmascript trust`, see trust.ts), and under
 * CI (the CI variable set to anything but empty, 0 or false) fails unless the committed trust gate is the one this
 * pdd-kit writes, since the CI step decides with it.
 */
function generateAndBuild(unit: Pick<Unit, "source" | "files">, strict: boolean): Command {
  const files = unitFiles(unit);
  return {
    argv: [posixSh, "-c", [
      "set -eu",
      ...absolutePathLines,
      ...pinnedLeanLines(),
      'here="$(pwd)"',
      ...lakePackageFunction,
      `pkg="$(lake_package ${shellQuote(files[0] ?? ".")})"`,
      'mods=""',
      "set --",
      `for f in ${files.map(shellQuote).join(" ")}; do`,
      '  t="${f%.*}.test.ts"',
      '  for g in "$f" "$t"; do',
      '    [ "$g" = "$f" ] || { [ -e "$g" ] && grep -q pdd_spot "$g"; } || continue',
      '    lsc gen --backend=lean "$g"',
      '    set -- "$@" "$g"',
      '    f0="$f"; f="$g"',
      ...addModules.map(line => `    ${line}`),
      '    f="$f0"',
      "  done",
      "done",
      // The build runs in a subshell, so its `cd` leaves the gate in the project with the files' own paths.
      `(${buildModules(strict).join("\n")}\n)`,
      ...strict ? [
        'cd "$here"',
        'pdd-kit tool lemmascript trust "$@"',
        `case "\${CI:-}" in "" | 0 | false) ;; *) pdd-kit tool lemmascript trust-gate --check --dir "$(git rev-parse --show-toplevel 2>/dev/null || pwd)/${trustGateFolder}" ;; esac`,
      ] : [],
    ].join("\n")],
  };
}

/**
 * The CI steps that need nothing from pdd-kit: regenerate each committed `.def.lean`'s TypeScript and fail on any
 * difference from the committed `.types.lean` and `.def.lean` files (a generated file edited by hand, or a source
 * changed after it was generated), then build every committed unit's modules, wherever its TypeScript lives, in its own
 * package's Lake package (see `lake_package`), failing on any `sorry`.
 */
const regenerate: Command = {
  argv: [posixSh, "-c", [
    "set -eu",
    ...absolutePathLines,
    "git ls-files '*.def.lean' | while read -r generated; do source=\"${generated%.def.lean}.ts\"; [ ! -f \"$source\" ] || lsc gen --backend=lean \"$source\"; done",
    "git diff --exit-code -- '*.types.lean' '*.def.lean'",
  ].join("\n")],
};
const buildStrict: Command = {
  argv: [posixSh, "-c", [
    "set -eu",
    ...absolutePathLines,
    ...pinnedLeanLines(),
    ...lakePackageFunction,
    "top=\"$(pwd)\"",
    "status=0",
    "for pkg in $(for g in $(git ls-files '*.def.lean'); do lake_package \"${g%.def.lean}.ts\"; done | sort -u); do",
    '  mods=""',
    "  for g in $(git ls-files '*.def.lean'); do",
    '    f="${g%.def.lean}.ts"',
    '    [ "$(lake_package "$f")" = "$pkg" ] || continue',
    ...addModules.map(line => `    ${line}`),
    "  done",
    '  echo "== $pkg"',
    `  ( ${["cd \"$pkg\"", ...pinnedLeanPackageLines(), ...lakeBuildWithoutSorry('"$LAKE" build $mods').split("\n")].join("\n")}
  ) || status=1`,
    '  cd "$top"',
    "done",
    'exit "$status"',
  ].join("\n")],
};

/** The committed trust gate over every TypeScript file with a committed `.def.lean`, as the prove command runs it over a unit's. */
const trustGateStep: Command = {
  argv: [posixSh, "-c", [
    "set -eu",
    ...absolutePathLines,
    ...pinnedLeanLines(),
    ...lakePackageFunction,
    "set --",
    "for g in $(git ls-files '*.def.lean'); do f=\"${g%.def.lean}.ts\"; [ ! -f \"$f\" ] || set -- \"$@\" \"$f\"; done",
    `for f in "$@"; do (${['cd "$(lake_package "$f")"', ...pinnedLeanPackageLines()].join("\n")}\n); done`,
    `[ "$#" = 0 ] || node ${trustGateFolder}/${trustGateFile} lemmascript --audit ${trustGateFolder}/${auditProgramFile} "$@"`,
  ].join("\n")],
};

const pins: readonly ToolPin[] = [
  { tool: "lemmascript", version: lscPin.version, source: "https://www.npmjs.com/package/lemmascript" },
  { tool: "LemmaScript", version: lscPin.commit, source: "https://github.com/midspiral/LemmaScript (tag v0.6.6)" },
  { tool: "velvet", version: lscPin.velvetCommit, source: "https://github.com/namin/velvet (branch lemma2)" },
  { tool: "mathlib", version: lscPin.mathlib, source: "LemmaScript's lake-manifest.json" },
  { tool: "lean", version: lscPin.lean, source: `https://github.com/leanprover/lean4 (tag v${leanToolchainPin.version}, commit ${leanToolchainPin.commit}), named by the lean-toolchain beside the package's lakefile` },
  { tool: "elan", version: elanPin.version, source: `https://github.com/leanprover/elan (tag v${elanPin.version}, commit ${elanPin.commit})` },
];

/** `lsc`, the translator: it writes `<name>.types.lean` and `<name>.def.lean` beside the source. */
const lsc: Translator = {
  id: "lsc",
  tool: "lsc",
  repository: "https://github.com/midspiral/LemmaScript",
  pin: { tool: "lemmascript", version: lscPin.version, source: "https://www.npmjs.com/package/lemmascript" },
  direction: "to-formal",
  preference: "preferred",
  languages: ["javascript"],
  run: unit => ({ argv: ["lsc", "gen", "--backend=lean", sourcePath(unit)] }),
  notes: "Not proved: nothing shows the generated Velvet method has the TypeScript's semantics, so it is the trusted piece lsc-translation. It writes beside the source, not into an output directory.",
};

/** LemmaScript: the real TypeScript, verified in place on Lean for the subset lsc's Lean path accepts, and the default backend for TypeScript. It refuses plain JavaScript, every unit lsc refuses, and every unit with a closure that captures more than primitive `const` literals and parameters (which lsc accepts and mistranslates). */
export const lemmascript = {
  id: "lemmascript",
  title: "LemmaScript on Lean, verifying the TypeScript in place",
  languages: ["javascript"],
  supports: (unit, signal, cwd?: string) => lemmascriptSupports(unit, cwd ?? process.cwd(), signal),
  ensureTool: (cwd, signal) => pinnedLsc(cwd, signal),
  setup: { pins, layout: lemmascriptLayout, install: [npmInstall, elan, toolchain, checkouts], ready },
  translators: [lsc],
  commands: { check: unit => generateAndBuild(unit, false), prove: unit => generateAndBuild(unit, true) },
  ci: {
    install: [
      { name: "Install the pinned lemmascript npm package", run: npmInstall, cacheKey: [lscPin.version] },
      { name: "Install the pinned elan, checking its release archive's SHA-256 before it runs", run: elan, cacheKey: [elanPin.version] },
      { name: "Install the Lean toolchain the package pins where elan finds it, checking its release archive's SHA-256 before it is unpacked", run: toolchain, cacheKey: [lscPin.lean] },
      { name: "Check out LemmaScript's tag and Velvet's lemma2 commit under .pdd-kit/vendor", run: checkouts, cacheKey: [lscPin.commit, lscPin.velvetCommit] },
    ],
    files: [
      {
        path: `${trustGateFolder}/${trustGateFile}`,
        write: { argv: ["pdd-kit", "tool", "lemmascript", "trust-gate"] },
        describe: "the trust gate `pdd-kit tool lemmascript trust` runs, as one script that runs with Node.js 18 or later, lsc and lake: it exits 1 unless every function lsc extracts has a theorem stating its generated contract, no `//@ skip` but a refuted SPOT's and no `//@ verify` that leaves a function out, Lean's audit finds no sorry, native_decide, `@[extern]`, `@[implemented_by]` or axiom but the ones lsc writes for an extern, and each extern carries its own `// TRUSTED: <why>` comment, with no TRUSTED comment elsewhere. Write it again whenever pdd-kit changes",
      },
      {
        path: `${trustGateFolder}/${auditProgramFile}`,
        write: { argv: ["pdd-kit", "tool", "lemmascript", "trust-gate"] },
        describe: "Lean's audit program, which the trust gate runs in each Lake package to list every constant's axioms and replay it through Lean's kernel; the same command writes it beside the trust gate",
      },
    ],
    steps: [
      { name: "Regenerate each committed .def.lean and fail on any difference from the committed generated files", run: regenerate },
      { name: "Build every committed unit's modules in its package's Lake package, failing on any `sorry`", run: buildStrict },
      { name: `Run the committed ${trustGateFolder}/${trustGateFile} over every committed unit, which passes only when each assumption the proofs rest on carries its TRUSTED comment and none is an escape`, run: trustGateStep },
    ],
  },
  skills: ["lemmascript-typescript", "lean4"],
  tools: { ...lemmascriptTools, ...specQualityTools("in-place", pins), source: sourceTool("lemmascript", lemmascriptSources) },
  terms: lemmascriptTerms,
} satisfies ProofBackend;
