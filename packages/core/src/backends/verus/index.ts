import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

import { runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import { pathFrom } from "../../workflows/lib/repository-paths.ts";
import { unitSource } from "../layout.ts";
import { rustupInstall } from "../rustup.ts";
import { buildGuardLine, systemLine, systemProgramLine } from "../system.ts";
import type { CheckStep, Command, ProjectLayout, ProofBackend, ToolPin, Unit } from "../types.ts";
import { sh } from "../../shell-lines.ts";
import { installVerus, verusBundle, verusToolchain } from "./bundle.ts";
import { verifierInstall, verifierInstallCommand } from "../verifier-archives.ts";
import { verusBundleName, verusPlatforms, verusToolsBundle } from "./account.ts";
import { verusRelease, verusRustPin } from "./release.ts";
import { commandCrate, inProject, pinnedVerus, verusSupports } from "./support.ts";
import { verusTerms } from "./terms.ts";
import { channelOf, entryStep, linkStep, rustFiles, stepVerdict, trustLine, type EntryKind, type StepVerdict } from "./backend-rules.ts";
import { verusTools } from "./tools.ts";
import { cargoPackages, refutedItems, refuteNameProblem, refuteRuns, specModulePaths, type CargoPackage, type RefutedPlace, type RunCommand } from "./account.ts";
import { TrustLedger } from "../../trust/ledger.ts";
import { trustGateFile, trustGateFolder } from "../trust-kit/file.ts";
import { specQualityTools } from "../spec-quality-tools.ts";
import { sourceTool } from "../source.ts";
import { verusSources } from "./sources.ts";
import { printedPath } from "../../workflows/lib/printed-path.ts";

export { verusRelease } from "./release.ts";
export { verusBundle } from "./bundle.ts";

/**
 * Verus proves the crate in place and keeps nothing outside it: each contract on its function in the user's file, the
 * crate's one spec module beside its root, a `// TRUSTED: <why>` comment above each assumption, and the proof-oriented
 * tests with the crate's own tests, each marked `pdd_spot`.
 */
export const verusLayout = {
  root: "<crate>",
  spec: unitSource,
  specModule: "<crate>/src/verus_specs.rs",
  trust: "<crate>, a `// TRUSTED: <why>` comment directly above each assumption, where it is written",
  spots: "<crate>'s own tests (an inline #[cfg(test)] module or tests/), each a #[test] inside verus! marked pdd_spot",
  clients: "<crate>'s own tests, as the SPOTs",
  crosscheck: "<crate>'s own tests",
} as const satisfies ProjectLayout;

/** The Rust channel the pinned Verus runs on, as rustup names it: `1.100.0` from `1.100.0-x86_64-unknown-linux-gnu`. */
const verusChannel = channelOf(verusRustPin.toolchain);

/** A command run in the crate a unit's Rust is in. */
const inCrate = (command: Command, unit: Pick<Unit, "files">, project?: string): Command => ({ ...command, cwd: commandCrate(unit, project) });

/**
 * The checker as a plan's stubs allow, run in the crate: `external_body` is accepted. `--fwd-verus-args-to roots` limits
 * Verus's arguments to the project's own packages, and `--tests` takes in the crate's test targets, where its SPOTs are,
 * which Verus proves from the contracts: so a contract too weak to give a SPOT its answer fails the check. When cargo or
 * rustc refuses the crate (a failure of its own, 1 to 125) and no verification result counts an error, it exits 125, as a
 * check does that can't test what it was given: no contract was checked. A dependency Verus verified first, such as vstd
 * in a fresh target folder, prints its own result with no error, so only a result with an error is a contract judged.
 */
export const verusCheck: Command = {
  argv: ["sh", "-c", [
    systemProgramLine,
    'tools="${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}"',
    'case "$(system_run uname -s)" in MINGW* | MSYS* | CYGWIN*) tools="$(system_run cygpath -u -- "$tools")" || exit 125; exe=.exe ;; *) exe= ;; esac',
    sh`v="$tools/verus/"${verusRelease.version}/.verus/verus-${verusBundleName()}`.text,
    'if [ -f "$v/../../pdd-kit-build.json" ]; then',
    sh`  r="$tools/rust/"${verusChannel}`.text,
    '  [ -f "$r/pdd-kit-build.json" ] && [ -x "$r/bin/cargo$exe" ] && [ -x "$v/cargo-verus$exe" ] || { echo "The Verus or Rust archive is incomplete. Run pdd-kit tool verus install." >&2; exit 125; }',
    sh`  export RUSTUP_HOME="$r/rustup" RUSTUP_TOOLCHAIN=${verusToolchain} RUSTUP_AUTO_INSTALL=0`.text,
    '  export PATH="$v:$r/bin:$PATH" VERUS_Z3_PATH="$v/z3$exe"',
    '  cargo() { "$v/cargo-verus$exe" "$@"; }',
    'fi',
    'o="$(mktemp)"',
    "trap 'rm -f \"$o\"' EXIT",
    's=0; cargo verus verify --fwd-verus-args-to roots --tests > "$o" 2>&1 || s=$?',
    'cat "$o"',
    'if [ "$s" -ne 0 ] && [ "$s" -lt 126 ] && ! grep -Eq "verification results:: [0-9]+ verified, [1-9][0-9]* error" "$o"; then exit 125; fi',
    'exit "$s"',
  ].join("\n")],
};

/**
 * The refuted tests the Rust of the crate at `crate` names, each item with its file's absolute path, read by the trust
 * account's own reader (refutedItems), and what kept them from being read: a spelling the reader doesn't read, a
 * folder it can't list, a `.rs` entry that is no regular file, a file it can't read, and a link named `.rs` or to a
 * folder, which it doesn't follow. Build output and version control (target, .git, node_modules, .lake) aren't read.
 * None when the folder holds no Cargo.toml: it is no crate, so cargo checks nothing there and its files are never read.
 */
function crateRefutes(crate: string): { items: RefutedPlace[]; problems: string[] } {
  const items: RefutedPlace[] = [];
  const problems: string[] = [];
  if (!existsSync(join(crate, "Cargo.toml"))) return { items, problems };
  const shown = (path: string) => pathFrom(crate, path) || ".";
  const unread = (path: string, why: string) => problems.push(`UNREAD     ${printedPath(shown(path))}: ${why}, so the refuted tests in it can't be read and the check doesn't run`);
  const walk = (dir: string) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      unread(dir, `the folder can't be listed (${error instanceof Error ? error.message : String(error)})`);
      return;
    }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      const kind: EntryKind = entry.isDirectory() ? "folder" : entry.isFile() ? "file" : entry.isSymbolicLink() ? "link" : "other";
      const step = entryStep(entry.name, kind);
      if (step === "walk") walk(path);
      else if (step === "read") {
        let text: string;
        try {
          text = readFileSync(path, "utf8");
        } catch (error) {
          unread(path, `the file can't be read (${error instanceof Error ? error.message : String(error)})`);
          continue;
        }
        const read = refutedItems(text);
        for (const line of read.unsupported) problems.push(`REFUTE FORM ${printedPath(shown(path))} ${line}`);
        for (const item of read.items) items.push({ ...item, file: path });
      } else if (step === "statLink") {
        let folder = false;
        try { folder = statSync(path).isDirectory(); } catch { folder = false; }
        if (linkStep(entry.name, folder) === "refuseLink") unread(path, "it is a link, which the check doesn't follow: put the file or folder itself in the crate");
      } else if (step === "refuseOther") unread(path, "it is no regular file");
    }
  };
  walk(crate);
  return { items, problems };
}

/** The exit status of the refuted-test step's verdict: as a check's, 125 for one that can't judge what it was given, and none when it was stopped. */
const exitOf = (verdict: StepVerdict): number | null => ({ pass: 0, fail: 1, unjudged: 125, interrupted: null } as const)[verdict];

/**
 * The step of Verus's check that pdd-kit runs after its line, in the unit's crate: each refuted test the crate's Rust
 * names, enabled alone in each test target until Verus rejects it there (refuteRuns, as the trust account runs them,
 * judged from cargo's and Verus's own JSON). The plain line verified every other test first. Each refuted test Verus
 * rejects passes; one it verifies exits 1, as the contract allows the answer the test rules out, which is how a spec
 * mutant that weakens a contract until a refuted answer follows is killed; one whose failure can't be told to be the
 * test's own exits 125, as a check does that can't test what it was given; a run a signal ended, or one that couldn't
 * run, ends the step as it ended. A spelling the checks don't read, or a source they can't read, fails it before
 * anything runs. With no refuted test, it passes at once.
 */
/**
 * The refuted-test check's account: each refuted test of `items`, in the crate at `folder`, enabled alone in each test
 * target as Verus's trust account runs it (refuteRuns), each an obligation of its file that only Verus's rejection inside
 * the test, in runs read whole, is evidence of. Its lines, and what they came to: refuted only when the check's ledger
 * is justified, whose lines then say why it isn't.
 */
async function refutedTests(folder: string, entry: CargoPackage, items: readonly RefutedPlace[], run: RunCommand, workspace: string): Promise<Awaited<ReturnType<typeof refuteRuns>>> {
  const ledger = new TrustLedger();
  const refuted = await refuteRuns(ledger, folder, entry, items, run, workspace, path => pathFrom(folder, path));
  const verdict = ledger.verdict();
  if (verdict.justified) return refuted;
  return { lines: [...refuted.lines, ...verdict.lines], problems: refuted.problems, outcome: refuted.outcome === "refuted" ? "unattributed" : refuted.outcome };
}

function verusCheckStep(unit: Pick<Unit, "files">, project?: string): CheckStep {
  const crate = commandCrate(unit, project);
  return {
    describe: "each refuted test (#[cfg(pdd_refute = \"<name>\")]) enabled alone, which Verus must reject inside the test",
    run: async (root, env, signal, onLeftRunning) => {
      const folder = resolve(root, crate);
      const { items, problems } = crateRefutes(folder);
      const unusable = [...problems, ...[...new Set(items.map(item => item.name))].sort().map(refuteNameProblem).filter(problem => problem !== undefined)];
      if (unusable.length) return { exitCode: exitOf(stepVerdict(unusable.length, items.length, false, false, "interrupted")), output: `${unusable.join("\n")}\n` };
      if (!items.length) return { exitCode: exitOf(stepVerdict(0, 0, false, false, "interrupted")), output: "" };
      const run: RunCommand = async (argv, options) => {
        const result = await runProcess(argv, { cwd: options.cwd, signal, env: { ...env, ...options.env }, onLeftRunning });
        return {
          exit_code: result.exit_code, stdout: result.stdout, stderr: result.stderr, timed_out: result.timed_out, ...result.error === undefined ? {} : { error: result.error },
          // Output a process the command started still held open when reading stopped is cut short too.
          ...result.stdout_truncated || result.stdout_open ? { stdout_truncated: true as const } : {}, ...result.stderr_truncated || result.stderr_open ? { stderr_truncated: true as const } : {},
        };
      };
      const packages = await cargoPackages(folder, run, false);
      if (packages.error !== undefined) return { exitCode: exitOf(stepVerdict(0, items.length, false, false, "interrupted")), output: `${packages.error}\n` };
      const entry = packages.packages.find(candidate => candidate.manifest_path !== undefined && resolve(candidate.manifest_path) === resolve(folder, "Cargo.toml"));
      if (entry === undefined) return { exitCode: exitOf(stepVerdict(0, items.length, true, false, "interrupted")), output: `cargo metadata names no package at ${crate}, so its refuted tests can't be run\n` };
      const refuted = await refutedTests(folder, entry, items, run, packages.workspaceRoot ?? folder);
      const output = [...refuted.lines, ...refuted.problems].map(line => `${line}\n`).join("");
      return { exitCode: exitOf(stepVerdict(0, items.length, true, true, refuted.outcome)), output };
    },
  };
}

/**
 * The plan's gate, run in the unit's crate: `pdd-kit tool verus trust` verifies the crate and checks its whole account every
 * time, running Verus and cargo only through the account's own environment (see account.ts), so no program of the project
 * runs for it: every assumption in the files the unit owns (`files`, relative to the crate) carries its
 * `// TRUSTED: <why>` comment and no TRUSTED comment sits on nothing; the crate expands to the same items for the build and
 * the verifier; no build script looks for the verifier; outside specs sit in the spec module; the proof-oriented tests
 * verify and each refuted one fails. A crate of the earlier layout, with a trusted.txt beside it, is compared with that list
 * instead of the comments, and every other check still runs. Under CI (the CI variable set to anything but empty, 0 or
 * false) it also fails unless the committed trust gate is the one this pdd-kit writes and serves Verus, since the CI step
 * decides with it.
 */
export function verusProveFor(files: readonly string[] = []): Command {
  // The crate's spec module is named in each form the crate has when prove runs, its file, or its folder when that holds a
  // .rs file the account reads, found as its rustSources finds them (a link to a folder is never walked), or both: the
  // account refuses a name that holds no source it read, and a build may add the module after the line was printed.
  const scope = files.length ? [
    systemProgramLine,
    `files=${shellQuote(files.join(","))}`,
    `for m in ${specModulePaths.map(shellQuote).join(" ")}; do`,
    // The account walks the crate from its root and never through a link to a folder, so a form under one is none.
    '  p="${m%/}"; [ ! -L "${p%/*}" ] || continue',
    '  if [ "${m%/}" = "$m" ]; then [ -f "$m" ] || continue',
    '  else',
    '    [ -d "$m" ] && [ ! -L "${m%/}" ] || continue',
    // The system's own find (system.ts's `system_run`), never one PATH names first; a folder it can't list stops prove, which would
    // otherwise check the spec module's comments nowhere.
    `    rs="$(system_run find "\${m%/}" \\( -name .git -o -name target -o -name node_modules -o -name .lake \\) -prune -o -name '*.rs' ! -type d -print)" || { echo "find can't list $m, the crate's spec module, so prove stops rather than skip its TRUSTED comments" >&2; exit 1; }`,
    '    [ -n "$rs" ] || continue',
    "  fi",
    '  files="$files,$m"',
    "done",
  ] : [];
  return { argv: ["sh", "-c", [
    "set -eu",
    "top=\"$(git rev-parse --show-toplevel 2>/dev/null || pwd)\"",
    ...scope,
    trustLine(files.length > 0),
    `case "\${CI:-}" in "" | 0 | false) ;; *) pdd-kit tool verus trust-gate --check --dir "$top/${trustGateFolder}" ;; esac`,
  ].join("\n")] };
}

/** The gate for the whole crate, every file of it, as CI runs it. */
export const verusProve: Command = verusProveFor();

/**
 * The same check as {@link verusProve}, as CI runs it from the project root, for every crate whose Cargo.toml has a
 * `[package.metadata.verus]` table: the project's committed .github/pdd-kit/trust-gate.mjs verus, which runs the code
 * of `pdd-kit tool verus trust` with Node.js, cargo and Verus alone, verifies the crate and checks its whole account,
 * against the crate's trusted.txt for a crate of the earlier layout. It finds the Verus the install step put in
 * pdd-kit's tools folder itself, and runs no program of the checkout. It fails closed, before checking any crate: on a
 * tracked Rust file with Verus code (`verus!` or `vstd::`) whose crate, the nearest folder above it with a tracked
 * Cargo.toml, isn't set up, since CI would otherwise pass having checked none of it, and when git can't list the files.
 */
export const verusCiProve: Command = { argv: ["sh", "-c", [
  "set -eu",
  "top=\"$(pwd)\"",
  // git's lists, NUL-separated so no name is quoted, go through a file: the step stops when git can't list them.
  "list=\"$(mktemp)\"",
  "trap 'rm -f \"$list\"' EXIT",
  // A name with a newline in it would read as two names, so the step stops on one rather than misread it.
  "tracked() {",
  "  git ls-files -z -- \"$@\" > \"$list\" || { printf 'git couldn'\\''t list the files it tracks, so this step checked nothing: run it in the repository'\\''s checkout\\n' >&2; exit 1; }",
  "  tr -d '\\n' < \"$list\" | cmp -s - \"$list\" || { printf 'git tracks a file whose name holds a newline, which this step can'\\''t read as one name, so it stops: rename it\\n' >&2; exit 1; }",
  "  tr '\\000' '\\n' < \"$list\"",
  "}",
  "manifests=\"$(tracked 'Cargo.toml' '*/Cargo.toml')\"",
  "sources=\"$(tracked '*.rs')\"",
  // A tracked file it can't read fails the step: grep's 2 is never taken for a file without the table or the code.
  "unread() { printf '%s is tracked by git, but this step can'\\''t read it, so it fails rather than pass it unchecked\\n' \"$1\" >&2; exit 1; }",
  // The crates set up for Verus: the folder of each Cargo.toml with the table.
  "crates=''",
  "while IFS= read -r manifest; do",
  "  [ -n \"$manifest\" ] || continue",
  "  if grep -q -e '^\\[package\\.metadata\\.verus\\]' -- \"$manifest\"; then :; else found=$?; [ \"$found\" = 1 ] && continue; unread \"$manifest\"; fi",
  "  crates=\"$crates$(dirname -- \"$manifest\")",
  "\"",
  "done <<EOF",
  "$manifests",
  "EOF",
  // Before any crate is checked, which takes minutes, every file with Verus code must belong to one of them: its crate is
  // the nearest folder above it with a tracked Cargo.toml, so a crate nested in a set-up one is its own.
  "unchecked=''",
  "while IFS= read -r file; do",
  "  [ -n \"$file\" ] || continue",
  "  if grep -Eq -e 'verus!|vstd::' -- \"$file\"; then :; else found=$?; [ \"$found\" = 1 ] && continue; unread \"$file\"; fi",
  "  dir=\"$(dirname -- \"$file\")\"",
  "  owner=''",
  "  while :; do",
  "    if [ \"$dir\" = . ]; then manifest=Cargo.toml; else manifest=\"$dir/Cargo.toml\"; fi",
  "    if printf '%s\\n' \"$manifests\" | grep -qxF -e \"$manifest\"; then owner=\"$dir\"; break; fi",
  "    [ \"$dir\" != . ] || break",
  "    dir=\"$(dirname -- \"$dir\")\"",
  "  done",
  "  [ -n \"$owner\" ] && printf '%s\\n' \"$crates\" | grep -qxF -e \"$owner\" || unchecked=\"$unchecked  $file",
  "\"",
  "done <<EOF",
  "$sources",
  "EOF",
  `[ -z "$unchecked" ] || { printf 'Verus code that no crate with [package.metadata.verus] holds, so this step would check nothing of it:\\n%sAdd [package.metadata.verus] with verify = true to its crate'\\''s Cargo.toml, as PDD Kit'\\''s Verus scaffold sets a crate up, and commit it. Then run the same check in your checkout, from the repository'\\''s top: node ${trustGateFolder}/${trustGateFile} verus --crate <the crate'\\''s folder>\\n' "$unchecked" >&2; exit 1; }`,
  "while IFS= read -r crate; do",
  "  [ -n \"$crate\" ] || continue",
  "  echo \"== $crate\"",
  // The subshell sits left of ||, where set -e is off, so a crate it can't enter stops it explicitly: it says so and
  // exits 3, and any failure of the gate leaves it as 1, so 3 is the cd's alone. ./ keeps a folder whose name starts
  // with a dash a folder, never an option of cd.
  "  (",
  "    cd \"./$crate\" || { printf '%s'\\''s folder couldn'\\''t be entered, so its trust gate didn'\\''t run.\\n' \"$crate\" >&2; exit 3; }",
  `    if [ -s trusted.txt ]; then node "$top/${trustGateFolder}/${trustGateFile}" verus --crate . --expect trusted.txt; else node "$top/${trustGateFolder}/${trustGateFile}" verus --crate .; fi || exit 1`,
  // A crate whose gate failed names the same check as it runs in a checkout, from the repository's top, ready to paste;
  // one it couldn't enter (3) has said so already.
  "  ) || {",
  "    [ \"$?\" != 3 ] || exit 1",
  // A crate whose folder starts with a dash is named ./-folder, so the gate never reads it as an option.
  "    case \"$crate\" in -*) shown=\"./$crate\" ;; *) shown=\"$crate\" ;; esac",
  "    word=\"'$(printf '%s' \"$shown\" | sed \"s/'/'\\\\\\\\''/g\")'\"",
  `    if [ -s "$crate/trusted.txt" ]; then local_check="node ${trustGateFolder}/${trustGateFile} verus --crate $word --expect $(printf '%s' "$word" | sed "s/'$/\\/trusted.txt'/")"; else local_check="node ${trustGateFolder}/${trustGateFile} verus --crate $word"; fi`,
  "    printf '%s failed its trust gate. Run the same check in your checkout, from the repository'\\''s top: %s\\n' \"$crate\" \"$local_check\" >&2",
  "    exit 1",
  "  }",
  "done <<EOF",
  "$crates",
  "EOF",
].join("\n")] };

/**
 * Ready when the pinned Verus release is in pdd-kit's tools folder, where the install step puts it and the trust account
 * finds it, and a crate is set up for it; none set up yet is not ready, since scaffold comes first. It runs no program of
 * the release or the project: it reads the release's files and its version.json, with the system's own git and grep
 * (system.ts's `system_program`; on Windows, the git of the Git for Windows whose sh runs it). The verifying is prove's, which the trust
 * account does through its own environment.
 */
const verusReady: Command = { argv: ["sh", "-c", [
  "set -eu",
  systemProgramLine,
  `v="${verusToolsBundle(verusRelease.version)}"`,
  `{ [ -f "$v/verus" ] && [ -x "$v/verus" ]; } || { echo "Verus ${verusRelease.version} isn't in pdd-kit's tools folder ($v): install it with the Verus install step that pdd-kit tool verus knowledge prints" >&2; exit 1; }`,
  `system_run grep -q '"commit": *"${verusRelease.commit}"' "$v/version.json" || { echo "$v isn't the Verus ${verusRelease.version} pdd-kit pins (its version.json names another commit than ${verusRelease.commit}): install it again with the Verus install step" >&2; exit 1; }`,
  'if [ -f "$v/../../pdd-kit-build.json" ]; then',
  sh`  r="\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/rust/"${verusChannel}`.text,
  sh`  t="$r/rustup/toolchains/"${verusToolchain}`.text,
  '  case "$(system_run uname -s)" in MINGW* | MSYS* | CYGWIN*) exe=.exe ;; *) exe= ;; esac',
  '  [ -x "$v/z3$exe" ] && [ -f "$r/pdd-kit-build.json" ] && [ -x "$r/bin/rustup$exe" ] && [ -x "$t/bin/rustc$exe" ] && [ -f "$t/lib/rustlib/src/rust/library/core/src/lib.rs" ] || { echo "The Verus or Rust archive is incomplete. Run pdd-kit tool verus install." >&2; exit 1; }',
  'fi',
  // Git for Windows' default PATH, which system_program searches, holds no git: its own git is in the folder of the system it
  // runs as (UCRT64 on x64, CLANGARM64 on ARM64, MINGW64 or MINGW32 before), and its launcher in its cmd folder.
  'case "$(system_run uname -s)" in MINGW* | MSYS*) git=; for program in /ucrt64/bin/git /clangarm64/bin/git /mingw64/bin/git /mingw32/bin/git /cmd/git; do if [ -x "$program" ]; then git="$program"; break; fi; done ;; *) git="$(system_program git)" || git= ;; esac',
  `[ -n "$git" ] || { echo "there is no git in the system's folders, so no crate set up for Verus could be listed" >&2; exit 1; }`,
  "found=0",
  "for manifest in $(\"$git\" ls-files 'Cargo.toml' '*/Cargo.toml' 2>/dev/null); do",
  "  system_run grep -q '^\\[package\\.metadata\\.verus\\]' \"$manifest\" || continue",
  "  found=1",
  "done",
  "[ \"$found\" = 1 ] || { echo \"no crate sets [package.metadata.verus] yet: run pdd-kit tool verus scaffold --crate <dir>\" >&2; exit 1; }",
].join("\n")] };

/**
 * rustup, for the Rust that Verus runs on, installed first of the Verus steps: on a machine the Verus release has no
 * bundle for, such as a Linux whose C library is musl, it stops before it downloads anything, rather than install
 * rustup and Rust for a Verus that can't be installed. The machines it stops on come from the release's pin alone.
 */
const rustup: Command = rustupInstall("rustup", "none", [systemProgramLine, systemLine, buildGuardLine(`Verus ${verusRelease.version}`, verusPlatforms(verusRelease))]);
/**
 * The Rust channel the installed Verus runs on, installed with rustup (and made the default only where there is none),
 * with its rust-src, from which the trust account reads the traits rustc uses on its own: an install, so it keeps a
 * bound. Nothing in the crate names it, so the crate's own build keeps its toolchain. It runs the rustup on PATH, else the
 * one {@link rustup} just installed, which `--no-modify-path` leaves off PATH. `cargo verus` needs rustup's cargo on PATH
 * too, and a rustup a package manager installed may come without it: Homebrew links only rustup onto PATH and keeps its
 * cargo beside the file the link names. So when no cargo is on PATH, the folder of the rustup it ran, or of the file a link
 * there names, that holds a cargo (cargo.exe under Git for Windows) goes on a CI job's PATH (GITHUB_PATH), as Windows
 * names it on Windows, or is named to add; with none, it stops. The
 * folder is read as the system names it, with every link resolved, as the checks for its cargo read it, and whole, a
 * line break at its end too. It goes on only as one PATH entry: absolute, with no control
 * character, which would end the line GITHUB_PATH reads it from, and no colon, which would split it in PATH.
 */
const rustChannel: Command = { argv: ["sh", "-c", [
  `r="$(command -v rustup || echo "\${CARGO_HOME:-$HOME/.cargo}/bin/rustup")" && "$r" toolchain install ${verusChannel} && "$r" component add rust-src --toolchain ${verusChannel} && { "$r" default >/dev/null 2>&1 || "$r" default ${verusChannel}; } || exit 1`,
  "command -v cargo >/dev/null 2>&1 && exit 0",
  systemProgramLine,
  'f="$r"; while [ -L "$f" ]; do l="$(system_run readlink "$f")"; case "$l" in /*) f="$l" ;; *) f="${f%/*}/$l" ;; esac; done',
  // Under Git for Windows, rustup's cargo is cargo.exe.
  'case "$(system_run uname -s)" in MINGW* | MSYS*) exe=.exe ;; *) exe= ;; esac',
  'bin=; for folder in "${r%/*}" "${f%/*}"; do if [ -f "$folder/cargo$exe" ] && [ -x "$folder/cargo$exe" ]; then bin="$(CDPATH= cd -P -- "$folder" && pwd -P && echo x)" && bin="${bin%?x}"; break; fi; done',
  `[ -n "$bin" ] || { echo "cargo isn't on PATH, and the rustup at $r has none beside it, so cargo verus can't run: install Rust with rustup, then run this again" >&2; exit 1; }`,
  `case "$bin" in *[[:cntrl:]]* | *:* | [!/]*) echo "cargo isn't on PATH, and the folder of the cargo beside the rustup at $r can't be one PATH entry: it isn't absolute, or its name holds a control character or a colon, so it wasn't put on PATH" >&2; exit 1 ;; esac`,
  // A GitHub Actions runner on Windows reads GITHUB_PATH as Windows names folders: the folder goes there as cygpath -w
  // gives it, every byte kept, and is checked again as Windows reads PATH, where a semicolon parts its entries.
  `if [ -n "$exe" ]; then bin="$(system_run cygpath -w "$bin" && echo x)" && bin="\${bin%?x}" || { echo "cygpath can't name $bin as Windows does, so it wasn't put on PATH" >&2; exit 1; }; case "$bin" in *[[:cntrl:]]* | *";"*) echo "cargo isn't on PATH, and the folder of the cargo beside the rustup at $r, $bin as Windows names it, holds a control character or a semicolon, so it wasn't put on PATH" >&2; exit 1 ;; [A-Za-z]:\\\\* | \\\\\\\\*) ;; *) echo "cargo isn't on PATH, and cygpath names the folder of the cargo beside the rustup at $r $bin, which isn't an absolute Windows folder, so it wasn't put on PATH" >&2; exit 1 ;; esac; fi`,
  `if [ -n "\${GITHUB_PATH:-}" ]; then printf '%s\\n' "$bin" >> "$GITHUB_PATH"; else echo "cargo isn't on PATH: add $bin, where the cargo of the rustup at $r is, to PATH" >&2; fi`,
].join("\n")], timeoutMs: 30 * 60_000, lock: { tool: "rust", version: verusChannel } };

const pins: readonly ToolPin[] = [
  { tool: "verus", version: verusRelease.version, source: "https://github.com/verus-lang/verus/releases" },
  { tool: "vstd", version: verusRelease.commit, source: "https://github.com/verus-lang/verus.git" },
  { tool: "rust", version: verusChannel, source: "the channel the Verus release names, which cargo verus runs on by itself" },
];

/**
 * The files a unit's gate checks the TRUSTED comments of, relative to its crate: the unit's Rust files, and the crate's
 * spec module, where a build may add the spec of an outside type only it uses, which `verusProveFor` names in each form the
 * crate has when prove runs. The parent's whole-crate check left every spec there with its comment, so a sibling's never
 * fails this gate; without the spec module here, a spec a build added with no comment would pass every plan's gate (the
 * fan-out model's planted L3 bug).
 */
const unitFiles = (unit: Pick<Unit, "files">, project = process.cwd()) => {
  const folder = commandCrate(unit, project);
  // Each file from the crate, with the project's folder spelled as the file is placed in it: as named, or with links
  // resolved when only that puts it inside (see inProject).
  return [...new Set(rustFiles([...unit.files]).map(file => {
    const placed = inProject(project, file) ?? { top: resolve(project), path: resolve(project, file) };
    return relative(resolve(placed.top, folder), placed.path).split(sep).join("/");
  }))];
};

export const verusBootstrap = [
  { name: "Install rustup, where the runner has none, from its pinned rustup-init, checked against pdd-kit's SHA-256", run: rustup },
  { name: "Install the Rust channel the Verus release names, with rustup", run: rustChannel, cacheKey: [verusChannel] },
  { name: "Install the pinned Verus release bundle, its SHA-256 checked first, into pdd-kit's tools folder, ${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/verus/<version>, outside the checkout, where the trust gate finds and trusts it", run: verusBundle, cacheKey: [verusRelease.version] },
];

const install = verifierInstallCommand("verus");

/** Verus: the real Rust, verified in place in the user's own crate. It has no model, so it has no translator. */
export const verus = {
  id: "verus",
  title: "Verus, verifying the Rust in place",
  languages: ["rust"],
  supports: (unit, signal, cwd?: string) => verusSupports(unit, cwd ?? process.cwd(), signal),
  ensureTool: async (cwd, signal) => { await pinnedVerus(cwd, signal); },
  setup: { pins, layout: verusLayout, install: [install], ready: verusReady },
  translators: [],
  commands: { check: (unit, project?) => inCrate(verusCheck, unit, project), checkStep: (unit, project?) => verusCheckStep(unit, project), prove: (unit, project?) => inCrate(verusProveFor(unitFiles(unit, project)), unit, project) },
  ci: {
    install: [{ name: "Install the pinned Verus and Rust archives", run: install, cacheKey: [verusRelease.version, verusChannel] }],
    files: [{
      path: `${trustGateFolder}/${trustGateFile}`,
      write: { argv: ["pdd-kit", "tool", "verus", "trust-gate"] },
      describe: "the trust gate every in-place backend's CI step runs, serving Verus: `node .github/pdd-kit/trust-gate.mjs verus` checks a crate's trust account as `pdd-kit tool verus trust` checks it, with Node.js 18 or later, cargo and Verus: it exits 1 unless every assumption carries its `// TRUSTED: <why>` comment and no TRUSTED comment sits on nothing, the crate expands to the same items for the build and for the verifier, no build script looks for the verifier, outside specs sit in the spec module, and the proof-oriented tests verify and each refuted one fails; it stops when the Verus on PATH isn't the release it was written for. It lives under .github/, never in a crate, and carries the code of only the backends the project uses. Write it again whenever pdd-kit or the Verus release CI installs changes",
    }],
    steps: [{ name: `For every crate with [package.metadata.verus], verify it and run the committed ${trustGateFolder}/${trustGateFile} verus with Node.js, which passes only when the crate's whole trust account holds`, run: verusCiProve }],
  },
  skills: ["verus"],
  tools: { ...verusTools, install: verifierInstall("verus", async (_, signal) => { await installVerus(signal); }), ...specQualityTools("in-place", pins), source: sourceTool("verus", verusSources) },
  terms: verusTerms,
} satisfies ProofBackend;
