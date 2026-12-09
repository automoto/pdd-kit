import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

import { sh } from "../src/shell-lines.ts";

/**
 * Values a caller can pass that a shell would read as something else unquoted: quotes, `$`, a backtick, a backslash,
 * a newline, glob characters, a leading `-`, `=` (a command lookup in zsh), `~`, braces, operators, non-ASCII text
 * with the Turkish dotted and dotless i, and the empty value.
 */
const values = ["", " ", "a b", "'", "it's", "\"", "$x", "${x}", "$(echo x)", "`echo x`", "\\", "a\\nb", "\n", "a\nb", "\t", "*", "?", "[a]", "-x", "--x", "=Z", "=", "~", "~root", "{a,b}", "!", "#c", ";", "&", "|", "<", ">", "(", ")", "\u00e9", "\u0130", "\u0131", "\u{1F600}", "%s", "-n"];

const posix = process.platform === "win32" ? "the lines run in a POSIX shell" : false;
/** The shells here, each with the arguments that keep its startup files out. zsh runs in its own mode, not as sh. */
const shells = [["/bin/sh"], ["/usr/bin/dash"], ["/bin/bash", "--norc", "--noprofile"], ["/bin/bash", "--norc", "--noprofile", "--posix"], ["/bin/zsh", "-f"], ["/usr/bin/busybox", "sh"]]
  .filter(([program, ...rest]) => spawnSync(program!, [...rest, "-c", "exit 0"]).status === 0);

/** The words `shell` passes to a program for `line`, read back with printf from the positional parameters. */
function argv(shell: string[], line: string): string[] {
  const script = `${line}\nfor a do printf '%s\\000' "$a"; done\n`;
  const result = spawnSync(shell[0]!, [...shell.slice(1), "-s"], { input: script, env: { PATH: "/usr/bin:/bin", LC_ALL: "C" }, encoding: "utf8" });
  assert.equal(result.status, 0, `${shell.join(" ")}: ${result.error ?? result.stderr}`);
  return result.stdout.split("\0").slice(0, -1);
}

test("each shell passes every value sh interpolates as exactly one word with its exact text, zsh included", { skip: posix }, () => {
  assert.ok(shells.length > 0);
  if (process.platform === "darwin") assert.ok(shells.some(([program]) => program === "/bin/zsh"), "macOS has zsh, so its = and ~ readings are checked");
  for (const shell of shells) {
    for (const value of values) assert.deepEqual(argv(shell, `${sh`set -- ${value}`}`), [value], `${shell.join(" ")} ${JSON.stringify(value)}`);
    assert.deepEqual(argv(shell, `${sh`set -- ${values}`}`), values, `${shell.join(" ")}, one word per array item`);
  }
});

test("each shell reads a value back exactly in each place sh accepts it: an assignment, a subshell, and a command substitution inside double quotes", { skip: posix }, () => {
  for (const shell of shells) {
    for (const value of values) {
      const line = sh`x=${value}; y="$(set -- ${value}; printf '%s.' "$1")"; ( set -- ${value}; printf '%s\\000%s\\000%s\\000' "$x" "\${y%.}" "$1" )`;
      assert.deepEqual(argv(shell, `${line}`), [value, value, value], `${shell.join(" ")} ${JSON.stringify(value)}`);
    }
  }
});

test("a value that starts with - is refused where it starts a word, unless a -- word came before it in the same command; sh.path writes ./ before it, and sh.arg passes a flag on", () => {
  assert.throws(() => sh`rm ${"-rf"}`, /starts with "-"/);
  assert.throws(() => sh`grep x ${["a", "-v"]}`, /starts with "-"/);
  assert.throws(() => sh`tool --out=${["a", "-b"]}`, /starts with "-"/, "only the first item is joined to --out=");
  assert.throws(() => sh`echo a--b ${"-x"}`, /starts with "-"/, "-- inside a word ends no options");
  assert.throws(() => sh`rm -- a; ls ${"-l"}`, /starts with "-"/, "a -- ends the options of its own command only");
  assert.throws(() => sh`echo ''${"-x"}`, /starts with "-"/, "an empty quoted word so far still starts the argument");
  assert.throws(() => sh`check > -- ${"-x"}`, /starts with "-"/, "a -- that is a redirection's operand is a file name, not the end of options");
  assert.throws(() => sh`check 2>-- ${"-x"}`, /starts with "-"/);
  for (const build of [() => sh`echo $x${"-y"}`, () => sh`echo a$x${"-y"}`, () => sh`echo "$x"${"-y"}`, () => sh`echo \${x}${"-y"}`, () => sh`echo $(printf a)${"-y"}`, () => sh`echo \`printf a\`${"-y"}`, () => sh`echo *${"-y"}`, () => sh`echo ~${"-y"}`]) {
    assert.throws(build, /starts with "-"/, `an expansion or a glob can be empty or split the word: ${build.toString()}`);
  }
  assert.equal(sh`echo $x/${"-y"}`.text, "echo $x/'-y'", "a literal character after the expansion keeps the value inside the word");
  assert.equal(sh`ls 2>&1 -- ${"-l"}`.text, "ls 2>&1 -- '-l'");
  assert.equal(sh`rm -- ${"-rf"}`.text, "rm -- '-rf'");
  assert.equal(sh`rm -- a ${"-rf"}`.text, "rm -- a '-rf'");
  assert.equal(sh`ls -- 2>&1 ${"-l"}`.text, "ls -- 2>&1 '-l'", "a >& redirection doesn't end the command");
  assert.equal(sh`set -- ${["a", "-b"]}`.text, "set -- 'a' '-b'");
  assert.equal(sh`tool --out=${"-o"}`.text, "tool --out='-o'");
  assert.equal(sh`cp ./${"-x"} y`.text, "cp ./'-x' y");
  assert.equal(sh`rm ${sh.path("-rf")} ${sh.path("/a b")}`.text, "rm './-rf' '/a b'");
  assert.equal(sh`cc ${sh.arg("-O2")}`.text, "cc '-O2'");
});

test("a value goes only where the shell reads a word: never inside quotes, a comment, backticks, an arithmetic or parameter expansion, or a here-document", () => {
  for (const build of [
    () => sh`echo '${"x"}'`,
    () => sh`echo "${"x"}"`,
    () => sh`echo "a $(echo "${"x"}")"`,
    () => sh`echo ok # ${"x"}`,
    () => sh`echo \`cat ${"x"}\``,
    () => sh`echo $(( ${"1"} + 1 ))`,
    () => sh`echo \${y:-${"x"}}`,
    () => sh`echo ${sh.raw("'")}${"x"}`,
  ]) assert.throws(build, /only where the shell reads a word|must close every/, build.toString());
  assert.throws(() => sh`cat <<EOF`, /here-documents/);
  assert.throws(() => sh`cat <${sh.raw("<EOF")}`, /here-documents/, "an operator split across two pieces is read as one");
  assert.throws(() => sh`echo $\\
${"a\\nb"}`, /line continuations/, "the shell would join $ and the quote into bash's $'…'");
  assert.throws(() => sh`cat <\\
<EOF`, /line continuations/, "the shell would join < and < into a here-document");
  assert.throws(() => sh`echo "a\\
b"`, /line continuations/);
  assert.equal(sh`echo 'a\\
b' # c\\
`.text, "echo 'a\\\nb' # c\\\n", "inside single quotes or a comment a backslash before a newline is only text");
  assert.throws(() => sh`echo $${"x"}`, /right after a lone \$/, "bash reads $'…' as an escaped string");
  assert.throws(() => sh`echo ${sh.raw("$")}${sh.path("x")}`, /right after a lone \$/);
  assert.throws(() => sh`a${sh`-- ${"-x"}`}`, /starts with "-"/, "a word built earlier is checked again where it lands: a-- ends no options");
  assert.throws(() => sh`echo "${sh`${"x"}`}"`, /only where the shell reads a word/, "and inside quotes it isn't a word");
  for (const open of [() => sh`echo 'a`, () => sh`echo "$(x`, () => sh`echo \${x`, () => sh`echo \``, () => sh`echo \\`]) {
    assert.throws(open, /must close every/, open.toString());
  }
  assert.equal(sh`echo "it's" '#' \\# x#y ${"a b"}`.text, "echo \"it's\" '#' \\# x#y 'a b'", "a quoted, escaped or mid-word # starts no comment");
  assert.equal(sh`echo "$(printf '%s' ${"a b"})"`.text, "echo \"$(printf '%s' 'a b')\"", "a command substitution reads words again, even inside double quotes");
});
test("text sh, sh.raw or sh.path built goes into another sh template as it is, never quoted twice", () => {
  const inner = sh`cd ${"a b"}`;
  assert.equal(sh`(${inner} && make) ${sh.raw("2>/dev/null")}`.text, "(cd 'a b' && make) 2>/dev/null");
  assert.equal(sh`for f in ${[sh.path("x.ts"), "y z"]}; do :; done`.text, "for f in 'x.ts' 'y z'; do :; done");
  assert.equal(String(sh`echo ${"it's"}`), "echo 'it'\\''s'");
});
