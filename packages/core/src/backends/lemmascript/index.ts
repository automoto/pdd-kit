import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import { pathFrom } from "../../workflows/lib/repository-paths.ts";
import { lakeBuildWithoutSorry } from "../lean-kit/build.ts";
import { elanInstallLines, leanToolchainInstallLines, pinnedLeanLines, pinnedLeanPackageLines } from "../lean-kit/elan.ts";
import { elanPin, leanToolchainPin } from "../lean-kit/pins.ts";
import { legacyRoot, unitSource } from "../layout.ts";
import { absolutePathLines } from "../path-program.ts";
import { posixSh } from "../sh.ts";
import { sh } from "../../shell-lines.ts";
import type { CheckStep, Command, ProjectLayout, ProofBackend, ToolPin, Translator, Unit } from "../types.ts";
import { lscInstallLines, lscPin, pinnedLsc, pinnedLscLines } from "./lsc.ts";
import { faithfulClauseProblemsIn } from "./faithful.ts";
import { lemmascriptSupports } from "./support.ts";
import { lemmascriptTerms } from "./terms.ts";
import { lemmascriptTools } from "./tools.ts";
import { refuteSpots, type Run } from "./trust.ts";
import { sourcePath, unitFiles } from "./unit.ts";
import { specQualityTools } from "../spec-quality-tools.ts";
import { auditProgramFile, trustGateFile, trustGateFolder } from "../trust-kit/file.ts";
import { sourceTool } from "../source.ts";
import { lemmascriptSources, lemmascriptToolSource, velvetSource } from "./sources.ts";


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

/**
 * An awk program that prints a LemmaScript lakefile with one Lean library, its core `LemmaScript`: it drops every other
 * `lean_lib` declaration, with the attribute lines right above it, and keeps every other line as it is, a `\r` before its
 * newline included. LemmaScript's `Examples` library names its modules after its examples (`clamp.def`, `swap.def` and
 * the like), and Lake takes an imported module from every package of the workspace that names it, so a unit of the
 * same name could never be built beside it.
 */
const keepCoreLibrary = [
  "{ name = $2; sub(/\\r$/, \"\", name) }",
  "$1 ~ /^@\\[/ { held = held $0 \"\\n\"; next }",
  "$1 == \"lean_lib\" { if (name == \"LemmaScript\") { printf \"%s\", held; held = \"\"; dropping = 0; print } else { held = \"\"; dropping = 1 }; next }",
  "dropping && /^[^ \\t\\r]/ { dropping = 0 }",
  "dropping { next }",
  "{ printf \"%s\", held; held = \"\"; print }",
].join("\n");

/**
 * An awk program that writes a text with each CRLF pair as LF and every other byte as it is, a lone \r included. Its
 * input is the text with one byte more, `x`, so its last line never ends with a newline and is written as it is.
 */
const crlfAsLf = 'NR > 1 { sub(/\\r$/, "", previous); printf "%s\\n", previous } { previous = $0 } END { printf "%s", previous }';

/** An awk program that writes `crlfAsLf`'s output back with each LF as a CRLF pair, its last line, which ends with `x`, without it. */
const lfAsCrlf = 'NR > 1 { printf "%s\\r\\n", previous } { previous = $0 } END { sub(/x$/, "", previous); printf "%s", previous }';

/** An awk program that exits 0 only when its input declares exactly one Lean library, `LemmaScript`. */
const onlyCoreLibrary = '$1 == "lean_lib" { n++; name = $2; sub(/\\r$/, "", name); if (name != "LemmaScript") other = 1 } END { exit !(n == 1 && !other) }';

/**
 * Shell lines that put LemmaScript at `lemmascript.commit` in `${vendor}/LemmaScript`, cloned from its `repository`, with
 * only its core library (see `keepCoreLibrary`), and Velvet at `velvet.commit` beside it when `velvet` is given, and never lose a change of a
 * person's or run a git filter:
 * - Git's repository variables are unset, and every git command runs with no system configuration and an empty global
 *   one, and names the checkout's own `.git` and work tree. So neither the caller's variables, a `core.worktree` in a
 *   checkout's configuration nor a repository around it takes git anywhere else.
 * - They stop, writing nothing, when `.pdd-kit`, `vendor`, a checkout, its `.git` or the lakefile is a link, or when a
 *   checkout's `.git` isn't a folder of its own or shares another repository's metadata or objects (`commondir`,
 *   `objects/info/alternates`).
 * - A checkout that isn't there is cloned without a work tree. Before git touches any work tree, a checkout whose
 *   configuration defines a filter (`filter.*`, its includes and worktree configuration included) stops the step, so no
 *   attribute can make git run one.
 * - In a LemmaScript checkout that was there, they stop, naming the files, when any tracked file but the lakefile
 *   differs from the checked-out commit, when one carries git's assume-unchanged or skip-worktree flag, when the
 *   lakefile has a staged change, and whenever git can't read the checkout. The lakefile on disk may differ from the
 *   commit's only as these lines leave it: they read the commit's as a blob and compare each CRLF pair as LF, so a lone
 *   `\r` is a change, write it back themselves, and stop on any other change. A checkout is never reset.
 * - They check out `commit` when it isn't already, then write the trimmed lakefile in a folder of their own that
 *   `mktemp -d` makes beside it, so no write goes through a path that was there before, and move it into place only
 *   when `lean_lib LemmaScript` is its one library; otherwise they stop, leaving the lakefile as it was. Lake reads a
 *   changed lakefile again by its content.
 */
export function lemmascriptCheckoutLines(vendor: string, lemmascript: { repository: string; commit: string }, velvet?: { repository: string; branch: string; commit: string }): string[] {
  const commit = lemmascript.commit;
  const checkout = `${vendor}/LemmaScript`;
  const velvetCheckout = `${vendor}/velvet`;
  const lakefile = `${checkout}/lakefile.lean`;
  const q = shellQuote;
  const stop = (why: string) => `{ printf '%s\\n' ${q(why)} >&2; exit 1; }`;
  const unreadable = stop(`git couldn't read the state of ${checkout}, so nothing was checked out: check it with git -C ${checkout} status, or remove it so setup clones it again.`);
  const G = `git -c submodule.recurse=false -C ${q(checkout)} --git-dir=.git --work-tree=.`;
  return [
    // Git takes its repository and configuration from these variables before -C, so none set by the caller counts.
    `repository_variables="$(git rev-parse --local-env-vars)" || ${stop("git couldn't list its repository variables, so nothing was written.")}`,
    'for name in $repository_variables; do unset "$name"; done',
    `for path in .pdd-kit ${q(vendor)} ${q(checkout)} ${q(`${checkout}/.git`)} ${q(lakefile)} ${q(velvetCheckout)} ${q(`${velvetCheckout}/.git`)}; do [ ! -L "$path" ] || ${stop("A link stands where PDD Kit keeps LemmaScript's and Velvet's checkouts, so nothing was written: make .pdd-kit/vendor and the checkouts in it folders of the project.")}; done`,
    `for metadata in ${q(`${checkout}/.git`)} ${q(`${velvetCheckout}/.git`)}; do [ ! -e "$metadata" ] || { [ -d "$metadata" ] && [ ! -e "$metadata/commondir" ] && [ ! -e "$metadata/objects/info/alternates" ]; } || ${stop("A checkout under .pdd-kit/vendor keeps its git metadata somewhere else, or shares it, so nothing was written: remove it so setup clones it again.")}; done`,
    `mkdir -p ${q(vendor)}`,
    // No system configuration and an empty global one, for every git command from here on.
    "lakefile_work=",
    `git_configuration="$(mktemp -d)" || ${stop("No temporary folder could be made, so nothing was checked out.")}`,
    `trap 'rm -rf "$git_configuration"; [ -z "$lakefile_work" ] || rm -rf "$lakefile_work"' EXIT`,
    ': > "$git_configuration/config"',
    'GIT_CONFIG_NOSYSTEM=1',
    'GIT_CONFIG_GLOBAL="$git_configuration/config"',
    "export GIT_CONFIG_NOSYSTEM GIT_CONFIG_GLOBAL",
    // A checkout whose configuration defines a filter stops the step before git reads or writes its work tree.
    "no_filters() {",
    `  if defined="$(git -c submodule.recurse=false -C "$1" --git-dir=.git --work-tree=. config --includes --get-regexp '^filter\\.')"; then printf '%s\\n' "$1 defines git filters, which PDD Kit never runs, so nothing was checked out:" "$defined" "Remove them, or remove $1 so setup clones it again." >&2; exit 1`,
    `  elif [ "$?" != 1 ]; then printf '%s\\n' "git couldn't read the configuration of $1, so nothing was checked out: remove it so setup clones it again." >&2; exit 1; fi`,
    "}",
    // A gitlink would make git read a submodule's own configuration, which no_filters never saw, so one stops the step.
    "no_gitlinks() {",
    `  entries="$(git -c submodule.recurse=false -C "$1" --git-dir=.git --work-tree=. ls-files -s)" && tree="$(git -c submodule.recurse=false -C "$1" --git-dir=.git --work-tree=. ls-tree -r "$2")" || { printf '%s\\n' "git couldn't read the state of $1, so nothing was checked out: remove it so setup clones it again." >&2; exit 1; }`,
    `  if printf '%s\\n%s\\n' "$entries" "$tree" | grep -q '^160000 '; then printf '%s\\n' "$1 holds a submodule, which no pinned checkout does, so nothing was checked out: remove it so setup clones it again." >&2; exit 1; fi`,
    "}",
    "lemmascript_cloned=",
    `[ -d ${q(`${checkout}/.git`)} ] || { git -c submodule.recurse=false clone --quiet --no-checkout ${q(lemmascript.repository)} ${q(checkout)}; lemmascript_cloned=1; }`,
    `no_filters ${q(checkout)}`,
    `no_gitlinks ${q(checkout)} ${commit}`,
    `lakefile_work="$(mktemp -d ${q(`${checkout}/.pdd-kit-lakefile.XXXXXX`)})"`,
    'if [ -n "$lemmascript_cloned" ]; then',
    `  ${G} checkout --quiet ${commit}`,
    "else",
    // Git's assume-unchanged and skip-worktree flags hide a file's change from git diff, so a flagged file stops the step.
    `  listing="$(${G} ls-files -v)" || ${unreadable}`,
    `  flagged="$(printf '%s\\n' "$listing" | grep -v '^H ' | grep -v '^$' || :)"`,
    `  [ -z "$flagged" ] || { printf '%s\\n' ${q(`These files of ${checkout} carry git's assume-unchanged or skip-worktree flag, which hides a change from git, so nothing was checked out:`)} "$flagged" ${q(`Clear the flag with git -C ${checkout} update-index --no-assume-unchanged --no-skip-worktree -- <file>, or remove ${checkout} so setup clones it again.`)} >&2; exit 1; }`,
    `  tracked="$(${G} diff --ignore-submodules=all --name-only HEAD -- ':(exclude)lakefile.lean')" || ${unreadable}`,
    `  [ -z "$tracked" ] || { printf '%s\\n' ${q(`These tracked files of ${checkout} differ from the commit it has checked out, so nothing was checked out:`)} "$tracked" ${q(`Undo those changes with git -C ${checkout} checkout -- <file>, or remove ${checkout} so setup clones it again.`)} >&2; exit 1; }`,
    `  ${G} diff --ignore-submodules=all --cached --quiet -- lakefile.lean || ${stop(`${lakefile} has staged changes, which PDD Kit never makes, so nothing was checked out: undo them, or remove the checkout so setup clones it again.`)}`,
    // The lakefile on disk, compared with the checked-out commit's and with what these lines leave of it, each a CRLF
    // pair read as LF and nothing else, so a lone \r is a change. Git reads the commit's as a blob.
    `  ${G} cat-file blob HEAD:lakefile.lean > "$lakefile_work/upstream" || ${unreadable}`,
    `  awk ${q(keepCoreLibrary)} "$lakefile_work/upstream" > "$lakefile_work/trimmed" || ${unreadable}`,
    `  { cat ${q(lakefile)} && printf x; } > "$lakefile_work/current" || ${unreadable}`,
    `  for text in upstream trimmed; do { cat "$lakefile_work/$text" && printf x; } > "$lakefile_work/$text.x" || ${unreadable}; done`,
    `  for text in current upstream.x trimmed.x; do awk ${q(crlfAsLf)} "$lakefile_work/$text" > "$lakefile_work/$text.lf" || ${unreadable}; done`,
    `  if cmp -s "$lakefile_work/current.lf" "$lakefile_work/upstream.x.lf"; then :`,
    `  elif cmp -s "$lakefile_work/current.lf" "$lakefile_work/trimmed.x.lf"; then`,
    // The commit's lakefile back, in the line ends the lakefile had, so git finds it as it checked it out.
    `    if cmp -s "$lakefile_work/current" "$lakefile_work/current.lf"; then cp "$lakefile_work/upstream" "$lakefile_work/restored"; else awk ${q(lfAsCrlf)} "$lakefile_work/upstream.x.lf" > "$lakefile_work/restored"; fi`,
    `    mv "$lakefile_work/restored" ${q(lakefile)}`,
    `  else ${stop(`${lakefile} holds changes PDD Kit didn't make, so nothing was checked out: undo them, or remove the checkout so setup clones it again.`)}`,
    "  fi",
    `  head="$(${G} rev-parse --verify 'HEAD^{commit}')" || ${unreadable}`,
    `  [ "$head" = ${commit} ] || ${G} checkout --quiet ${commit}`,
    "fi",
    `awk ${q(keepCoreLibrary)} ${q(lakefile)} > "$lakefile_work/lakefile.lean"`,
    `awk ${q(onlyCoreLibrary)} "$lakefile_work/lakefile.lean" || ${stop(`LemmaScript's lakefile at ${commit} doesn't declare its core library alone once its other libraries are left out, so a unit could share a module name with them: the lakefile was left as it was. Check ${lakefile} against that commit.`)}`,
    `mv "$lakefile_work/lakefile.lean" ${q(lakefile)}`,
    'rm -rf "$lakefile_work"',
    "lakefile_work=",
    ...velvet === undefined ? [] : [
      `[ -d ${q(`${velvetCheckout}/.git`)} ] || git -c submodule.recurse=false clone --quiet --no-checkout --branch ${q(velvet.branch)} ${q(velvet.repository)} ${q(velvetCheckout)}`,
      `no_filters ${q(velvetCheckout)}`,
      `no_gitlinks ${q(velvetCheckout)} ${velvet.commit}`,
      `git -c submodule.recurse=false -C ${q(velvetCheckout)} --git-dir=.git --work-tree=. checkout --quiet ${velvet.commit}`,
    ],
    'rm -rf "$git_configuration"',
    "unset GIT_CONFIG_NOSYSTEM GIT_CONFIG_GLOBAL",
    "trap - EXIT",
  ];
}

const lscInstall: Command = { argv: [posixSh, "-c", ["set -eu", ...absolutePathLines, ...lscInstallLines].join("\n")], lock: { tool: "lemmascript", version: lscPin.version } };
const elan: Command = { argv: [posixSh, "-c", elanInstallLines().join("\n")], lock: { tool: "elan", version: elanPin.version } };
const toolchain: Command = { argv: [posixSh, "-c", leanToolchainInstallLines().join("\n")], lock: { tool: "lean", version: leanToolchainPin.version } };
const checkouts: Command = {
  lock: { tool: "lemmascript-checkouts", version: lscPin.version },
  argv: [posixSh, "-c", [
    "set -eu",
    ...absolutePathLines,
    ...lemmascriptCheckoutLines(vendor, { repository: lemmascriptToolSource.repository, commit: lscPin.commit }, { repository: velvetSource.repository, branch: "lemma2", commit: lscPin.velvetCommit }),
  ].join("\n")],
};
/** A function lsc translates, which the ready check writes when the project has no smoke file. */
const smoke = "//@ ensures \\result === x + 1\nexport function smoke(x: number): number {\n  return x + 1;\n}\n";

/**
 * The script the steps run under Node to list what git tracks, one path a line, each whole: with `defs`, every committed
 * `.def.lean`; with `sources <folder>`, the folder's own `.ts`, `.mts` and `.cts` files (the folder matched literally,
 * after any leading `./`, which git's own paths don't have). A file of the repository's root among the sources, and any
 * path starting with `-`, comes as `./<path>`, so no path reads as an option; a name's own leading U+FEFF is kept. It
 * reads `git ls-files -z` record by record and exits 2, listing nothing, when git fails, when a record has no NUL, or when
 * a path it lists isn't UTF-8 or holds a line break, since the steps read one path a line.
 */
const listTracked = String.raw`const cp = require("node:child_process"); const mode = process.argv[1]; let dir = process.argv[2] === undefined ? "." : process.argv[2]; while (dir.startsWith("./")) dir = dir.slice(2); if (dir === "") dir = "."; const sources = mode === "sources"; const r = cp.spawnSync("git", sources ? ["ls-files", "-z", "--", ":(literal)" + dir] : ["ls-files", "-z"], { maxBuffer: 1 << 30 }); if (r.error || r.status !== 0) { process.stderr.write("git ls-files failed in " + dir + "\n"); process.exit(2); } const out = r.stdout; const prefix = sources && dir !== "." ? dir + "/" : ""; const loose = new TextDecoder("utf-8", { ignoreBOM: true }); const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }); const found = []; for (let at = 0; at < out.length;) { const end = out.indexOf(0, at); if (end < 0) { process.stderr.write("git ls-files ended a name without a NUL\n"); process.exit(2); } const raw = out.subarray(at, end); at = end + 1; const seen = loose.decode(raw); const rest = seen.startsWith(prefix) ? seen.slice(prefix.length) : undefined; if (rest === undefined || (sources ? rest.includes("/") || !/[.](ts|mts|cts)$/.test(rest) : !rest.endsWith(".def.lean"))) continue; let name; try { name = utf8.decode(raw); } catch { process.stderr.write("a path git tracks is not UTF-8, so the step cannot name it\n"); process.exit(2); } if (/[\r\n]/.test(name)) { process.stderr.write("a path git tracks has a line break in it, which the step cannot keep whole\n"); process.exit(2); } found.push(name.startsWith("-") || (sources && dir === ".") ? "./" + name : name); } process.stdout.write(found.map(name => name + "\n").join(""));`;

/**
 * Shell functions that name a unit's Lean files as lsc does, the twin of `leanBase` (lean-modules.ts):
 * `lean_base <file>` prints `<folder>/<name>`, where name is the first `//@ lean-module <name>` anywhere in the file's
 * text, or else the file's name without a final `.ts` (so `x.mts` keeps its extension, as lsc names it), and fails
 * when it can't read the file, which may hold a directive;
 * `lean_unit <x.def.lean>` prints the one `.ts`, `.mts` or `.cts` file git tracks in its folder (a dot-prefixed one
 * included) whose `lean_base` is `x`, and fails, naming the `.def.lean`, when none is, and naming both when two are, so
 * no committed unit is left out of a step that pairs them. Each reads a path
 * that starts with `-` as `./<path>`, so no command takes it for an option. It lists them with
 * `listTracked`, so each path stays whole and the folder matches literally, and fails when that list can't be read whole.
 * `lean_defs` lists every committed `.def.lean` the same way.
 */
export const leanBaseFunctions = [
  "lean_base() {",
  `  case "$1" in -*) set -- "./$1" ;; esac`,
  // -a: a file grep would call binary (a NUL, a byte the locale can't read) is still read as text, as lsc reads it. A
  // file grep can't read (its status 2) may hold a directive, so it fails, never read as one with none (status 1).
  `  lean_name="$(grep -a -o -e '//@ lean-module [A-Za-z0-9_.-][A-Za-z0-9_.-]*' -- "$1" 2>/dev/null)" || [ "$?" -eq 1 ] || { printf '%s\\n' "$1 can't be read, so the name lsc gives its Lean files is unknown" >&2; return 1; }`,
  `  lean_name="$(printf '%s\\n' "$lean_name" | head -n 1)"`,
  `  if [ -n "$lean_name" ]; then printf '%s/%s\\n' "$(dirname "$1")" "\${lean_name#//@ lean-module }"; else printf '%s\\n' "\${1%.ts}"; fi`,
  "}",
  "lean_unit() {",
  `  case "$1" in -*) set -- "./$1" ;; esac`,
  '  lean_want="$(basename "$1" .def.lean)"',
  sh`  lean_list="$(node -e ${listTracked} sources "$(dirname "$1")")" || { printf '%s\\n' "the sources beside $1 can not be listed whole, so which one it is named for is unknown" >&2; return 1; }`.text,
  `  printf '%s\\n' "$lean_list" | {`,
  "    lean_found=",
  "    while IFS= read -r lean_ts; do",
  '      [ -n "$lean_ts" ] && [ -f "$lean_ts" ] || continue',
  '      lean_b="$(lean_base "$lean_ts")" || exit 1',
  `      [ "\${lean_b##*/}" = "$lean_want" ] || continue`,
  `      [ -z "$lean_found" ] || { printf '%s\\n' "$1 is named for both $lean_found and $lean_ts: give one of them a //@ lean-module of its own" >&2; exit 1; }`,
  '      lean_found="$lean_ts"',
  "    done",
  `    [ -n "$lean_found" ] || { printf '%s\\n' "$1: no TypeScript file git tracks beside it is named for it (by its //@ lean-module name, else by its file name without .ts), so its unit can't be checked: commit its source, or remove it" >&2; exit 1; }`,
  `    printf '%s\\n' "$lean_found"`,
  "  }",
  "}",
  "lean_defs() {",
  sh`  node -e ${listTracked} defs || { printf '%s\\n' "the committed .def.lean files can not be listed whole, so which units there are is unknown" >&2; return 1; }`.text,
  "}",
  // The steps split a list of paths only at line breaks, with globbing off, so each path stays whole.
  'lean_ifs="$IFS"',
  "lean_nl='",
  "'",
];

/**
 * Shell lines that add to `$mods` a Lake module target, `+«<name>.<part>»`, for each Lean file lsc and the prover keep
 * beside the TypeScript file `$f`: the generated types and def, and the hand-written spec and proof, named as lsc names
 * them (see `lean_base`). lsc's module names are the file names, flat, so the package finds them wherever the
 * TypeScript lives.
 */
const addModules = [
  'b="$(lean_base "$f")"',
  // One target a line: a module whose name holds a space stays one target (see `buildTargets`).
  'for part in types def spec proof; do [ ! -e "$b.$part.lean" ] || mods="$mods$lean_nl+«$(basename "$b").${part}»"; done',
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

/** Shell lines that make `$mods`, one target a line, the positional parameters, so lake is given each target whole. */
const buildTargets = 'IFS="$lean_nl"; set -f; set -- $mods; IFS="$lean_ifs"; set +f';

/** The pinned lake's `lake build` of `$mods` in the Lake package `$pkg`, failing on `declaration uses sorry` when `strict`. */
const buildModules = (strict: boolean) => {
  const build = '"$LAKE" build "$@"';
  return ['cd "$pkg"', ...pinnedLeanPackageLines(), buildTargets, ...(strict ? lakeBuildWithoutSorry(build).split("\n") : [build])];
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
    ...pinnedLscLines,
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
 * (see `lake_package`). lsc failing to generate a file (its own failure, 1 to 125) ends the run with exit status 125, as
 * a check does that can't test what it was given: no contract was checked. So does a file whose path holds a line break,
 * before anything runs, since its module's Lake target can't be kept whole. Strict also fails on `declaration uses
 * sorry`: lsc and a plain build exit 0 with one in the proof, and `lake build --wfail` fails on a warning a dependency
 * such as LemmaScript itself logs, so the build's output is read instead. Then strict runs the trust gate over the same
 * files (`pdd-kit tool lemmascript trust`, see trust.ts), and under CI (the CI variable set to anything but empty, 0 or
 * false) fails unless the committed trust gate is the one this pdd-kit writes, since the CI step decides with it.
 */
function generateAndBuild(unit: Pick<Unit, "source" | "files">, strict: boolean): Command {
  const files = unitFiles(unit);
  const eachFile = `for f in ${files.map(shellQuote).join(" ")}; do`;
  return {
    argv: [posixSh, "-c", [
      "set -eu",
      ...absolutePathLines,
      ...pinnedLscLines,
      ...pinnedLeanLines(),
      'here="$(pwd)"',
      ...lakePackageFunction,
      ...leanBaseFunctions,
      `pkg="$(lake_package ${shellQuote(files[0] ?? ".")})"`,
      'mods=""',
      "set --",
      'lean_cr="$(printf \'\\r\')"',
      // A line break in a file's name would split its module's Lake target, and its test file's, in two: no contract is
      // checked for the unit, so every file is checked before lsc generates anything.
      eachFile,
      '  case "$f" in *"$lean_nl"* | *"$lean_cr"*) printf \'%s\\n\' "$f: its path holds a line break, which can\'t be kept whole in the Lake target of its module, so nothing was generated or built: rename it" >&2; exit 125 ;; esac',
      "done",
      eachFile,
      '  t="${f%.*}.test.ts"',
      '  for g in "$f" "$t"; do',
      '    [ "$g" = "$f" ] || { [ -e "$g" ] && grep -q pdd_spot "$g"; } || continue',
      // lsc refusing a file is no contract checked: 125, as a check that can't test what it was given exits (1 to 125 only:
      // 126 and 127 are an lsc that can't run, and a signal is no answer).
      '    s=0; lsc gen --backend=lean "$g" || s=$?',
      '    if [ "$s" -ne 0 ]; then if [ "$s" -lt 126 ]; then exit 125; fi; exit "$s"; fi',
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
 * The step of LemmaScript's check that pdd-kit runs after its line: the clause check, then the refuted SPOTs
 * (refutedSpotsStep). The clause check reads the `//@` clauses of each unit file, the files a spec mutant changes, as
 * CI's clause check reads them (faithfulClauseProblemsIn: the pinned lsc's typed IR, run in the file's folder), and the
 * faithful subset must admit every read. Lean reads an element read past an array's end as the type's default, so a
 * spec mutant that loosens the bound before a read can still prove and pass the line; the clause check refuses it, and
 * the step exits 1, as a check that judged the mutant does, before any refuted SPOT runs. A file whose clauses can't be
 * read exits 125, as a check that can't test what it was given does. A run the signal stops ends the step with it.
 */
function checkStep(unit: Pick<Unit, "source" | "files">): CheckStep {
  const files = unitFiles(unit);
  const spots = refutedSpotsStep(unit);
  return {
    describe: `the //@ clauses of each unit file, read with the pinned lsc as CI's clause check reads them, which the faithful subset must admit; then ${spots.describe}`,
    run: async (root, env, signal, onLeftRunning) => {
      const lines: string[] = [];
      let refused = false;
      let unread = false;
      for (const file of [...new Set(files.map(file => resolve(root, file)))]) {
        const problems = await faithfulClauseProblemsIn(file, dirname(file), undefined, signal);
        signal.throwIfAborted();
        const shown = pathFrom(root, file);
        for (const problem of problems) {
          if (problem.unread) unread = true;
          else refused = true;
          lines.push(problem.unread ? `PROBLEM    ${shown}  ${problem.detail}` : `UNFAITHFUL ${shown}${problem.line === undefined ? "" : `:${problem.line}`}  ${problem.detail}`);
        }
      }
      const output = lines.map(line => `${line}\n`).join("");
      if (refused || unread) return { exitCode: refused ? 1 : 125, output };
      const checked = await spots.run(root, env, signal, onLeftRunning);
      return { exitCode: checked.exitCode, output: `${output}${checked.output}` };
    },
  };
}

/**
 * The step of LemmaScript's check that pdd-kit runs after its line, in the project at `root`: each refuted SPOT of the
 * test files the line built (each unit file, and the `.test.ts` beside it), with its `//@ skip` off, which Lean must not
 * prove, checked as the trust account checks it (refuteSpots). Every refuted SPOT Lean doesn't prove passes; one it
 * proves exits 1, as the contract allows the answer the SPOT rules out, which is how a spec mutant that weakens a
 * contract until a refuted answer follows is killed; one that can't be checked exits 125, as a check does that can't
 * test what it was given. A run the signal stops ends the step with it. With no refuted SPOT, it passes at once.
 */
function refutedSpotsStep(unit: Pick<Unit, "source" | "files">): CheckStep {
  const files = unitFiles(unit);
  return {
    describe: "each refuted SPOT (// pdd_refute:) with its //@ skip off, which Lean must not prove",
    run: async (root, env, signal, onLeftRunning) => {
      const run: Run = async (argv, cwd, runEnv) => {
        try {
          const result = await runProcess(argv, { cwd, signal, env: runEnv ?? env, onLeftRunning });
          return { code: result.exit_code, stdout: result.stdout, stderr: `${result.stderr}${result.error ?? ""}` };
        } catch (error) {
          if (signal.aborted) throw error;
          return { code: null, stdout: "", stderr: error instanceof Error ? error.message : String(error) };
        }
      };
      // The files the check line built: each unit file, and the .test.ts beside it when that holds a SPOT (pdd_spot), as
      // the line admits one.
      const listed = files.map(file => resolve(root, file));
      const beside = listed.map(file => file.replace(/\.[^./\\]*$/, ".test.ts")).filter(file => {
        if (listed.includes(file)) return false;
        try {
          return readFileSync(file, "utf8").includes("pdd_spot");
        } catch {
          return false;
        }
      });
      const tests = [...new Set([...listed.filter(file => existsSync(file)), ...beside])];
      const checked = await refuteSpots({ files: tests, root, run, env });
      return { exitCode: { refuted: 0, verified: 1, unattributed: 125 }[checked.outcome], output: checked.lines.map(line => `${line}\n`).join("") };
    },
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
    ...pinnedLscLines,
    ...leanBaseFunctions,
    'lean_all="$(lean_defs)"',
    'IFS="$lean_nl"; set -f',
    'for generated in $lean_all; do',
    '  IFS="$lean_ifs"; set +f',
    '  source="$(lean_unit "$generated")"',
    '  lsc gen --backend=lean "$source"',
    "done",
    'IFS="$lean_ifs"; set +f',
    "git diff --exit-code -- '*.types.lean' '*.def.lean'",
  ].join("\n")],
};
const buildStrict: Command = {
  argv: [posixSh, "-c", [
    "set -eu",
    ...absolutePathLines,
    ...pinnedLeanLines(),
    ...lakePackageFunction,
    ...leanBaseFunctions,
    "top=\"$(pwd)\"",
    "status=0",
    // Each unit's TypeScript file, found here, in this shell, so a .def.lean no file or two files are named for stops the
    // step, and kept whole as a positional parameter.
    'lean_all="$(lean_defs)"',
    "set --",
    'IFS="$lean_nl"; set -f',
    'for g in $lean_all; do IFS="$lean_ifs"; set +f; f="$(lean_unit "$g")"; set -- "$@" "$f"; done',
    'IFS="$lean_ifs"; set +f',
    'lean_pkgs="$(for f in "$@"; do lake_package "$f"; done | sort -u)"',
    'IFS="$lean_nl"; set -f',
    "for pkg in $lean_pkgs; do",
    '  IFS="$lean_ifs"; set +f',
    '  mods=""',
    '  for f in "$@"; do',
    '    [ "$(lake_package "$f")" = "$pkg" ] || continue',
    ...addModules.map(line => `    ${line}`),
    "  done",
    '  echo "== $pkg"',
    `  ( ${["cd \"$pkg\"", ...pinnedLeanPackageLines(), buildTargets, ...lakeBuildWithoutSorry('"$LAKE" build "$@"').split("\n")].join("\n")}
  ) || status=1`,
    '  cd "$top"',
    "done",
    'IFS="$lean_ifs"; set +f',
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
    ...leanBaseFunctions,
    'lean_all="$(lean_defs)"',
    "set --",
    'IFS="$lean_nl"; set -f',
    'for g in $lean_all; do IFS="$lean_ifs"; set +f; f="$(lean_unit "$g")"; set -- "$@" "$f"; done',
    'IFS="$lean_ifs"; set +f',
    `for f in "$@"; do (${['cd "$(lake_package "$f")"', ...pinnedLeanPackageLines()].join("\n")}\n); done`,
    `[ "$#" = 0 ] || node ${trustGateFolder}/${trustGateFile} lemmascript --audit ${trustGateFolder}/${auditProgramFile} "$@"`,
  ].join("\n")],
};

const pins: readonly ToolPin[] = [
  { tool: "lemmascript", version: lscPin.version, source: "https://www.npmjs.com/package/lemmascript" },
  { tool: "LemmaScript", version: lscPin.commit, source: `https://github.com/midspiral/LemmaScript (tag ${lscPin.tag})` },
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
  ensureTool: (_cwd, signal) => pinnedLsc(signal),
  setup: { pins, layout: lemmascriptLayout, install: [lscInstall, elan, toolchain, checkouts], ready },
  translators: [lsc],
  commands: { check: unit => generateAndBuild(unit, false), checkStep: unit => checkStep(unit), prove: unit => generateAndBuild(unit, true) },
  ci: {
    install: [
      { name: "Install the pinned lemmascript npm package into pdd-kit's tools folder", run: lscInstall, cacheKey: [lscPin.version] },
      { name: "Install the pinned elan, checking its release archive's SHA-256 before it runs", run: elan, cacheKey: [elanPin.version] },
      { name: "Install the Lean toolchain the package pins where elan finds it, checking its release archive's SHA-256 before it is unpacked", run: toolchain, cacheKey: [lscPin.lean] },
      { name: "Check out LemmaScript's tag and Velvet's lemma2 commit under .pdd-kit/vendor", run: checkouts, cacheKey: [lscPin.commit, lscPin.velvetCommit] },
    ],
    files: [
      {
        path: `${trustGateFolder}/${trustGateFile}`,
        write: { argv: ["pdd-kit", "tool", "lemmascript", "trust-gate"] },
        describe: "the trust gate `pdd-kit tool lemmascript trust` runs, as one script that runs with Node.js 18 or later, lsc and lake: it exits 1 unless every function lsc extracts has a theorem stating its generated contract, no `//@ skip` but a refuted SPOT's, no refuted SPOT that Lean proves with its `//@ skip` off, and no `//@ verify` that leaves a function out, Lean's audit finds no sorry, native_decide, `@[extern]`, `@[implemented_by]` or axiom but the ones lsc writes for an extern, and each extern carries its own `// TRUSTED: <why>` comment, with no TRUSTED comment elsewhere. Write it again whenever pdd-kit changes",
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
