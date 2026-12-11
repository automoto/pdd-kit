import { shellQuote } from "../../workflows/lib/processes.ts";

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
