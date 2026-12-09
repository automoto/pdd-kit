import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";

import { registry } from "../src/backends/registry.ts";
import { shArgv } from "../src/backends/sh.ts";
import type { BackendTool } from "../src/backends/types.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

async function folder(t: TestContext): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "pdd-kit-tool-args-"));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

async function tool(...words: string[]): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const [backend, name, ...args] = words;
  const code = await runTool(backend, name, args, { out: text => void out.push(text), err: text => void err.push(text) });
  return { code, out: out.join(""), err: err.join("") };
}

test("a misspelled --check makes trust-gate refuse the call instead of writing the trust gate", async t => {
  const dir = await folder(t);
  const result = await tool("verus", "trust-gate", "--dir", dir, "--chek");
  assert.equal(result.code, 2);
  assert.equal(result.err, "pdd-kit tool verus trust-gate has no option --chek. Its options are --dir <folder>, --check. Run pdd-kit tool verus trust-gate --help for what each does.\n");
  assert.deepEqual(await readdir(dir), []);
});

test("a flag given a value makes trust-gate refuse the call instead of writing the trust gate", async t => {
  const dir = await folder(t);
  const result = await tool("lemmascript", "trust-gate", "--dir", dir, "--check=yes");
  assert.equal(result.code, 2);
  assert.equal(result.err, "pdd-kit tool lemmascript trust-gate --check takes no value: pass --check alone. Run pdd-kit tool lemmascript trust-gate --help for its options.\n");
  assert.deepEqual(await readdir(dir), []);
});

test("an option missing its value is a usage error", async () => {
  const result = await tool("verus", "report", "--crate");
  assert.equal(result.code, 2);
  assert.equal(result.err, "pdd-kit tool verus report --crate needs a value. Run pdd-kit tool verus report --help for its options.\n");
});

test("knowledge refuses options it doesn't have", async () => {
  const result = await tool("verus", "knowledge", "--json");
  assert.equal(result.code, 2);
  assert.match(result.err, /^pdd-kit tool verus knowledge has no option --json\. It takes no options\./);
});

test("a tool missing the files or modules it needs exits 2 and says how to see its help", async () => {
  const cases: [string[], RegExp][] = [
    [["lemmascript", "report"], /^Name one TypeScript file: pdd-kit tool lemmascript report /],
    [["pulse-c", "report"], /^Name the C files to check: pdd-kit tool pulse-c report /],
    [["pulse-c", "survey"], /^Name the C files to survey: pdd-kit tool pulse-c survey /],
    [["pulse-csharp", "report"], /^Name the C# files to check: pdd-kit tool pulse-csharp report /],
    [["pulse-csharp", "il"], /^Name the C# files to build: pdd-kit tool pulse-csharp il /],
    [["tla", "tlc"], /^Name the spec: pdd-kit tool tla tlc /],
    [["tla", "cfg"], /^Name the model: pdd-kit tool tla cfg /],
    [["verus", "mutate", "--check", "true"], /^--kind spec, model or code is required\.\n/],
    [["verus", "differential", "harness"], /^--out is required\.\n/],
  ];
  for (const [words, message] of cases) {
    const result = await tool(...words);
    assert.equal(result.code, 2, words.join(" "));
    assert.equal(result.out, "", words.join(" "));
    assert.match(result.err, message, words.join(" "));
    assert.match(result.err, new RegExp(`\\nRun pdd-kit tool ${words[0]} ${words[1]} --help for its options and an example\\.\\n$`), words.join(" "));
  }
});

test("tla tlc and tla apalache hand options pdd-kit doesn't know to the checker instead of refusing them", async () => {
  const result = await tool("tla", "tlc", "-deadlock", "-workers", "4");
  assert.equal(result.code, 2);
  assert.match(result.err, /^Name the spec: pdd-kit tool tla tlc /);
});

test("a trust gate given files it can't check names the backend's own command, not the CI script's", async () => {
  const result = await tool("pulse-c", "trust", "--whole");
  assert.equal(result.code, 2);
  assert.match(result.err, /^pdd-kit tool pulse-c trust needs a --run <out> and the \.c files of that run\. Usage: pdd-kit tool pulse-c trust --run <out> <file\.c>… \[options\]/);
  assert.doesNotMatch(result.err, /trust-gate lemmascript|usage: |trust-gate\.mjs/);
});

test("tla cfg exits 1 when the model can't be read", async t => {
  const dir = await folder(t);
  const model = join(dir, "model.json");
  await writeFile(model, "{ not json");
  const result = await tool("tla", "cfg", model);
  assert.equal(result.code, 1);
  assert.match(result.err, /^tla cfg couldn't run: .*model\.json isn't a JSON model:/);
});

test("plan check names an option it doesn't have instead of printing its whole help", async () => {
  const result = await tool("plan", "check", "--json", "plan.md");
  assert.equal(result.code, 2);
  assert.equal(result.err, "pdd-kit tool plan check has no option --json. Its options are --repo <dir>. Run pdd-kit tool plan check --help for what each does.\n");
});

test("an option's --name=value is read as the tool reads --name value, so trust-gate --dir=FOLDER writes there", async t => {
  const dir = join(await folder(t), "chosen");
  const result = await tool("lemmascript", "trust-gate", `--dir=${dir}`);
  assert.equal(result.code, 0, result.err);
  assert.deepEqual((await readdir(dir)).sort(), ["PddKitAudit.lean", "trust-gate.mjs"]);
});

test("an option followed by another option is missing its value, so --dir never takes --chek as a folder", async t => {
  const dir = await folder(t);
  const result = await tool("lemmascript", "trust-gate", "--dir", "--chek");
  assert.equal(result.code, 2);
  assert.equal(result.err, "pdd-kit tool lemmascript trust-gate --dir needs a value. Run pdd-kit tool lemmascript trust-gate --help for its options.\n");
  assert.deepEqual(await readdir(dir), []);
});

test("a tool that passes nothing on refuses --", async () => {
  const result = await tool("verus", "trust-gate", "--", "--chek");
  assert.equal(result.code, 2);
  assert.match(result.err, /^pdd-kit tool verus trust-gate has no option --\. /);
});

test("tla tlc still checks its own --config while it passes TLC's options on", async () => {
  const result = await tool("tla", "tlc", "Spec.tla", "-workers", "4", "--config");
  assert.equal(result.code, 2);
  assert.equal(result.err, "pdd-kit tool tla tlc --config needs a value. Run pdd-kit tool tla tlc --help for its options.\n");
});

test("spec-quality's usage errors go to stderr with the --help hint, like every other tool's", async () => {
  const result = await tool("verus", "spec-quality", "--report", "report.json");
  assert.equal(result.code, 2);
  assert.equal(result.out, "");
  assert.match(result.err, /^--unit is required\.\nUsage: pdd-kit tool <backend> spec-quality /);
  assert.match(result.err, /\nRun pdd-kit tool verus spec-quality --help for its options and an example\.\n$/);
});

test("a backend named alone lists its tools", async () => {
  const result = await tool("tla");
  assert.equal(result.code, 0);
  assert.match(result.out, /^Lists the diagnostic and gate tools for the tla proof backend\./);
});

test("-- is never read as an option's value", async t => {
  const dir = await folder(t);
  const result = await tool("lemmascript", "trust-gate", "--dir", "--");
  assert.equal(result.code, 2);
  assert.match(result.err, /^pdd-kit tool lemmascript trust-gate --dir needs a value\./);
  assert.deepEqual(await readdir(dir), []);
});

test("plan check and backend end a missing-argument message with the --help command, like every other tool", async () => {
  const plans = await tool("plan", "check");
  assert.equal(plans.code, 2);
  assert.equal(plans.err, "Name the plans to check: pdd-kit tool plan check [--repo <dir>] <plan.md>…\nRun pdd-kit tool plan check --help for its options and an example.\n");
  const misnamed = await tool("plan", "chek");
  assert.equal(misnamed.code, 2);
  assert.match(misnamed.err, /^pdd-kit tool plan has no command "chek": its one command is check\.\n/);
  const backend = await tool("backend");
  assert.equal(backend.code, 2);
  assert.match(backend.err, /^Name at least one file of the unit\.\nUsage: pdd-kit tool backend [^\n]+\nRun pdd-kit tool backend --help for its options and an example\.\n$/);
});

test("an option spelled with a letter outside ASCII is refused as an option, never taken for a path or a value; a lone - and a negative number aren't options", async t => {
  const dir = await folder(t);
  for (const word of ["--çheck", "-é", "--Ünknown"]) {
    const result = await tool("verus", "trust-gate", "--dir", dir, word);
    assert.equal(result.code, 2, word);
    assert.ok(result.err.startsWith(`pdd-kit tool verus trust-gate has no option ${word}.`), `${word}: ${result.err}`);
    assert.deepEqual(await readdir(dir), [], `${word}: nothing written`);
  }
  const asValue = await tool("verus", "trust-gate", "--dir", "--çheck");
  assert.equal(asValue.code, 2);
  assert.match(asValue.err, /^pdd-kit tool verus trust-gate --dir needs a value\./);
  const plan = await tool("plan", "check", "-");
  assert.doesNotMatch(plan.err, /has no option -\b/, "a lone - is an argument");
});

test("a tool or a backend named like an Object property is refused as unknown, and plan answers only check: alone it prints its usage", async () => {
  for (const name of ["constructor", "toString", "hasOwnProperty"]) {
    const result = await tool("verus", name);
    assert.equal(result.code, 2, name);
    assert.ok(result.err.startsWith(`verus has no tool "${name}". Its tools are `), `${name}: ${result.err}`);
  }
  const bare = await tool("plan");
  assert.equal(bare.code, 0, bare.err);
  assert.match(bare.out, /^Checks that each plan matches create-plan-artifact's shape/);
  const other = await tool("plan", "nope", "--bogus");
  assert.equal(other.code, 2);
  assert.ok(other.err.startsWith('pdd-kit tool plan has no command "nope": its one command is check.\n'), other.err);
});

test("mutate names the one required piece a call leaves out, each on its own, before it touches anything", async t => {
  const dir = await folder(t);
  const all = ["--kind", "spec", "--check", "true", "--work", join(dir, "work"), "--out", join(dir, "out.json"), "a.rs"];
  const without = (option: string) => {
    const at = all.indexOf(option);
    return [...all.slice(0, at), ...all.slice(at + 2)];
  };
  for (const [args, says] of [
    [without("--kind"), "--kind spec, model or code is required."],
    [[...without("--check").slice(0, -1), "--cwd", "sub", "a.rs"], "--cwd needs --check: without --check, mutate runs the backend's own command from the project root."],
    [without("--work"), "--work is required."],
    [without("--out"), "--out is required."],
    [all.slice(0, -1), "name the files to mutate."],
  ] as const) {
    const result = await tool("verus", "mutate", ...args);
    assert.equal(result.code, 2, says);
    assert.ok(result.err.startsWith(`${says}\nUsage: pdd-kit tool <backend> mutate `), `${says}: ${result.err}`);
  }
  assert.deepEqual(await readdir(dir), [], "nothing written");
});

/** Each backend's unit to mutate: a file in the backend's language that its pinned tool refuses, so the check fails at once. */
const units: Record<string, string> = {
  verus: "src/lib.rs",
  lemmascript: "src/limit-range.ts",
  "pulse-c": "src/ring.c",
  "pulse-csharp": "src/Ledger.cs",
  tla: "models/tla/Handshake/HandshakeSpec.tla",
};

/** The check command `pdd-kit tool <backend> knowledge <file>` names for a unit in `file`. */
async function knowledgeCheck(backend: string, file: string): Promise<string> {
  const { code, out } = await tool(backend, "knowledge", file);
  assert.equal(code, 0, out);
  const start = out.indexOf(`Runner commands for ${file}: check \``) + `Runner commands for ${file}: check \``.length;
  return out.slice(start, out.indexOf("`; prove `", start));
}

/** The prove command `pdd-kit tool <backend> knowledge <file>` names for a unit in `file`. */
async function knowledgeProve(backend: string, file: string): Promise<string> {
  const { out } = await tool(backend, "knowledge", file);
  const start = out.indexOf("`; prove `", out.indexOf(`Runner commands for ${file}: check \``)) + "`; prove `".length;
  return out.slice(start, out.slice(start).search(/`(?:; extract `|\.\n)/) + start);
}

// A plain build or test run never reads the contracts, so a mutant of a contract passes it and survives: without --check,
// mutate checks each mutant with the backend's own command, the one its knowledge names for the file: its check while
// planning, which verifies the SPOTs too, and its prove command for the code after the proof. pulse-c's and
// pulse-csharp's check doesn't verify the SPOTs, so a spec run there needs --check.
test("mutate without --check runs the backend's own check for a spec, and its prove command for code, as knowledge names them, and --check replaces either", async t => {
  for (const [backend, file] of Object.entries(units)) {
    const dir = await folder(t);
    const project = join(dir, "project");
    await mkdir(join(project, file, ".."), { recursive: true });
    await writeFile(join(project, file), "x = = 1 {\n");
    const run = (kind: string, ...check: string[]) => tool(backend, "mutate", "--kind", kind, ...check, "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), file);
    const spec = await run("spec");
    if (backend === "pulse-c" || backend === "pulse-csharp") {
      assert.equal(spec.code, 2, `${backend}: ${spec.out}${spec.err}`);
      assert.ok(spec.err.includes("--kind spec needs --check here: this backend's own check doesn't verify the unit's SPOTs yet"), `${backend}: ${spec.err}`);
    } else {
      assert.equal(spec.code, 1, `${backend}: ${spec.out}${spec.err}`);
      assert.ok(spec.err.includes(`fails on the unmutated files`), `${backend}: ${spec.err}`);
      assert.ok(spec.err.includes(`\n$ ${await knowledgeCheck(backend, file)}\n`), `${backend} runs its knowledge's check: ${spec.err}`);
    }
    const code = await run("code");
    assert.equal(code.code, 1, `${backend}: ${code.out}${code.err}`);
    assert.ok(code.err.includes(`\n$ ${await knowledgeProve(backend, file)}\n`), `${backend} runs its knowledge's prove command: ${code.err}`);
    const given = await run("spec", "--check", "exit 7");
    assert.equal(given.code, 1, `${backend}: ${given.err}`);
    assert.ok(given.err.includes("(exit 7)") && given.err.includes("\n$ exit 7\n"), `${backend} runs the --check it was given: ${given.err}`);
  }
});

// The check's paths come from the project, so a folder's name is read as it is: a space, a semicolon or a `$(…)` in it
// splits nothing and runs nothing.
test("the TLA+ check of a mutated spec module runs its own folder's configurations, whatever its folder is named", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  const unitFolder = join(project, "models", "tla", "a;id b");
  await mkdir(unitFolder, { recursive: true });
  for (const [name, text] of [["Spec.tla", "---- MODULE Spec ----\n====\n"], ["MC.tla", "---- MODULE MC ----\n====\n"], ["MC.cfg", "\n"]]) await writeFile(join(unitFolder, name!), text!);
  // A tla2tools.jar where pdd-kit installs it, and a java that says what TLC would and records that it ran.
  const tools = join(dir, "tools");
  await mkdir(join(tools, "tla2tools", "1.7.4"), { recursive: true });
  await writeFile(join(tools, "tla2tools", "1.7.4", "tla2tools.jar"), "");
  const bin = join(dir, "bin");
  await mkdir(bin);
  await writeFile(join(bin, "java"), "#!/bin/sh\necho 'Model checking completed. No error has been found.'\n", { mode: 0o755 });
  await writeFile(join(bin, "id"), `#!/bin/sh\ntouch ${JSON.stringify(join(dir, "id-ran"))}\n`, { mode: 0o755 });
  const { code, out } = await tool("tla", "knowledge", "models/tla/a;id b/Spec.tla");
  assert.equal(code, 0, out);
  const start = out.indexOf("check `") + "check `".length;
  const line = out.slice(start, out.indexOf("`; prove `", start));
  const ran = spawnSync("sh", ["-c", line], { cwd: project, encoding: "utf8", env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`, PDD_KIT_TOOLS_HOME: tools } });
  assert.equal(ran.status, 0, `${ran.stdout}${ran.stderr}`);
  assert.match(ran.stdout, /^== TLC on models\/tla\/a;id b\/MC\.tla with models\/tla\/a;id b\/MC\.cfg$/m);
  assert.equal(existsSync(join(dir, "id-ran")), false, "nothing in the folder's name ran");
  // The same spec module named Windows' way, with backslashes, has the same check.
  const windows = await tool("tla", "knowledge", "models\\tla\\a;id b\\Spec.tla");
  assert.equal(windows.code, 0, windows.out);
  assert.ok(windows.out.includes(`check \`${line}\`; prove`), windows.out);
});

// A crate nested in the project is found from --root, wherever mutate runs from.
test("mutate's own Verus check runs in the unit's crate under --root, run from another folder", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "backend", "src"), { recursive: true });
  await writeFile(join(project, "backend", "Cargo.toml"), "[package]\nname = \"backend\"\n");
  await writeFile(join(project, "backend", "src", "lib.rs"), "x = = 1 {\n");
  assert.notEqual(process.cwd(), project);
  const own = await tool("verus", "mutate", "--kind", "spec", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "backend/src/lib.rs");
  assert.equal(own.code, 1, own.err);
  assert.ok(own.err.includes("\n$ cd ./backend && cargo verus verify --fwd-verus-args-to roots --tests\n"), own.err);
});

/** The mutate tool, run as `pdd-kit tool` runs it, with the backend's own command, check or prove, that `check` gives. */
const mutateWith = (check: { line: string; cwd?: string } | ((files: readonly string[]) => { line: string; cwd?: string }), ...args: string[]) =>
  (registry.find(backend => backend.id === "verus")!.tools.mutate as BackendTool).run(args, new AbortController().signal, { command: (_, files) => typeof check === "function" ? check(files) : check });

// The backend's check enters its folder in the copy mutate changed; a folder outside the copy would check the project as
// it is, and every mutant would pass.
test("mutate refuses the backend's own check when its folder leaves the project's copy, by .., an absolute path or a link, or isn't there", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  await mkdir(join(dir, "elsewhere"));
  await symlink(join(dir, "elsewhere"), join(project, "linked"));
  for (const cwd of ["../elsewhere", join(dir, "elsewhere"), "linked", "missing"]) {
    await assert.rejects(mutateWith({ line: `cd ./${cwd} && true`, cwd }, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "src/lib.rs"),
      /isn't a folder inside the project's copy, so it would check files mutate never changed/, cwd);
  }
});

// A relative link is copied as it is, so it can stay inside the snapshot and still lead out of a tree copied from it:
// here `crate` leads to the snapshot's src from a tree, never to the tree's own.
test("mutate refuses the backend's own check when its folder leads out of the tree it runs in, though not out of the snapshot", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  await symlink(join("..", "snapshot", "src"), join(project, "crate"));
  await assert.rejects(mutateWith({ line: "cd ./crate && grep -qF 'x + 1' lib.rs", cwd: "crate" }, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "src/lib.rs"),
    /crate, which isn't a folder inside the project's copy/);
});

test("mutate runs the backend's own check in its folder of the copy, so each mutant is what the check reads", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  const out = join(dir, "out.json");
  await mutateWith({ line: "cd ./src && grep -qF 'x + 1' lib.rs", cwd: "src" }, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", out, "src/lib.rs");
  const { mutants } = JSON.parse(await readFile(out, "utf8")) as { mutants: { outcome: string }[] };
  assert.ok(mutants.length > 0);
  assert.deepEqual(mutants.filter(({ outcome }) => outcome !== "killed"), [], "a check of the unchanged project would pass every mutant");
});

// A check for several files is the check of the unit they make up, which can read only some of them: Verus's runs in the
// first file's crate, and LemmaScript's leaves out a test file. So each file's mutants are checked by its own check.
test("mutate without --check checks each file's mutants with the check for that file alone", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  for (const crate of ["a", "b"]) {
    await mkdir(join(project, crate, "src"), { recursive: true });
    await writeFile(join(project, crate, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  }
  const out = join(dir, "out.json");
  // A unit's check that reads its first file only.
  await mutateWith(files => ({ line: `grep -qF 'x + 1' ${files[0]}` }), "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", out, "a/src/lib.rs", "b/src/lib.rs");
  const report = JSON.parse(await readFile(out, "utf8")) as { check: string; mutants: { file: string; outcome: string }[] };
  assert.deepEqual([...new Set(report.mutants.map(({ file }) => file))].sort(), ["a/src/lib.rs", "b/src/lib.rs"]);
  assert.deepEqual(report.mutants.filter(({ outcome }) => outcome !== "killed"), [], "b's mutants are read by a check too");
  assert.equal(report.check, "grep -qF 'x + 1' a/src/lib.rs\ngrep -qF 'x + 1' b/src/lib.rs");
});

/** git for a project of the test's own: no person's global or system config, so no signing or hook of theirs runs. */
function git(cwd: string, ...args: string[]): string {
  const run = spawnSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.test", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.test" } });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout;
}

/** What a check could change in the project's repository: its index's bytes, HEAD and every ref. */
const repositoryState = async (project: string) => ({ index: await readFile(join(project, ".git", "index")), head: await readFile(join(project, ".git", "HEAD"), "utf8"), refs: git(project, "for-each-ref") });

// pulse-c's check finds the folders of the headers a unit includes with git ls-files, which in a copy without the
// project's git lists nothing.
test("mutate's own check reads the project's git in each tree, its files from --root, and never writes the project's repository", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  const root = join(project, "sub");
  await mkdir(join(root, "src"), { recursive: true });
  await mkdir(join(root, "include", "ring"), { recursive: true });
  await writeFile(join(root, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  await writeFile(join(root, "include", "ring", "ring.h"), "int f(int x);\n");
  git(project, "init", "-q", "-b", "main");
  git(project, "add", ".");
  git(project, "commit", "-q", "-m", "init");
  const before = await repositoryState(project);
  const out = join(dir, "out.json");
  const killedAll = async () => {
    const { mutants } = JSON.parse(await readFile(out, "utf8")) as { mutants: { outcome: string }[] };
    assert.ok(mutants.length > 0);
    assert.deepEqual(mutants.filter(({ outcome }) => outcome !== "killed"), [], "each mutant is read in its own tree");
  };
  // A check that refreshes and writes the index, then reads the tracked files where it runs.
  const writesIndex = "git status --porcelain >/dev/null; git update-index -q --refresh; git ls-files";
  await mutateWith({ line: `${writesIndex} | grep -qx include/ring/ring.h && grep -qF 'x + 1' src/lib.rs` }, "--kind", "code", "--root", root, "--work", join(dir, "work"), "--out", out, "src/lib.rs");
  await killedAll();
  assert.deepEqual(await repositoryState(project), before, "the project's index, HEAD and refs are as they were");
  // Run from a git hook, whose GIT_DIR and GIT_INDEX_FILE name the project's repository.
  const saved = { GIT_DIR: process.env.GIT_DIR, GIT_INDEX_FILE: process.env.GIT_INDEX_FILE };
  process.env.GIT_DIR = join(project, ".git");
  process.env.GIT_INDEX_FILE = join(project, ".git", "index");
  try {
    await mutateWith({ line: `${writesIndex} | grep -qx sub/include/ring/ring.h && grep -qF 'x + 1' sub/src/lib.rs` }, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", out, "sub/src/lib.rs");
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
  await killedAll();
  assert.deepEqual(await repositoryState(project), before, "the project's index, HEAD and refs are as they were");
});

// pdd-kit run from another repository's git hook inherits that repository's GIT_DIR, which must not choose the git a copy gets.
test("mutate gives each copy the git of the project at --root, whatever repository the environment's GIT_DIR names", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  const other = join(dir, "other");
  for (const [at, file] of [[project, "lib.rs"], [other, "other.rs"]] as const) {
    await mkdir(join(at, "src"), { recursive: true });
    await writeFile(join(at, "src", file), "pub fn f(x: u32) -> u32 { x + 1 }\n");
    git(at, "init", "-q", "-b", "main");
    git(at, "add", ".");
    git(at, "commit", "-q", "-m", "init");
  }
  const out = join(dir, "out.json");
  const saved = { GIT_DIR: process.env.GIT_DIR, GIT_INDEX_FILE: process.env.GIT_INDEX_FILE, GIT_WORK_TREE: process.env.GIT_WORK_TREE };
  Object.assign(process.env, { GIT_DIR: join(other, ".git"), GIT_INDEX_FILE: join(other, ".git", "index"), GIT_WORK_TREE: other });
  try {
    await mutateWith({ line: "git ls-files | grep -qx src/lib.rs && grep -qF 'x + 1' src/lib.rs" }, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", out, "src/lib.rs");
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
  const { mutants } = JSON.parse(await readFile(out, "utf8")) as { mutants: { outcome: string }[] };
  assert.ok(mutants.length > 0);
  assert.deepEqual(mutants.filter(({ outcome }) => outcome !== "killed"), []);
});

// A copy's git reads files as the project's does, but its config is mutate's own: no command the project's config or a
// file it includes names (an fsmonitor hook, a hooks folder) ever runs there.
test("no command the project's git config names runs in a copy's git", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  git(project, "init", "-q", "-b", "main");
  git(project, "add", ".");
  git(project, "commit", "-q", "-m", "init");
  const ran = join(dir, "ran");
  const hook = join(dir, "hook");
  await writeFile(hook, `#!/bin/sh\ntouch ${JSON.stringify(ran)}\nexit 1\n`, { mode: 0o755 });
  const hooks = join(dir, "hooks");
  await mkdir(hooks);
  await writeFile(join(hooks, "post-index-change"), `#!/bin/sh\ntouch ${JSON.stringify(ran)}\n`, { mode: 0o755 });
  await writeFile(join(dir, "included"), `[core]\n\tfsmonitor = ${hook}\n`);
  git(project, "config", "include.path", join(dir, "included"));
  git(project, "config", "core.hooksPath", hooks);
  await mutateWith({ line: "git status --porcelain >/dev/null; git update-index -q --refresh; grep -qF 'x + 1' src/lib.rs" }, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "src/lib.rs");
  assert.equal(existsSync(ran), false, "neither the included fsmonitor nor the hooks folder ran");
});

test("pulse-c's own command in mutate's copies finds a header and its pal_specs.h in another tracked folder, and checks the library's pal.h", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await mkdir(join(project, "include", "ring"), { recursive: true });
  await writeFile(join(project, "src", "ring.c"), "#include \"ring/ring.h\"\nint inc(int x) { return x + 1; }\n");
  await writeFile(join(project, "include", "ring", "ring.h"), "int inc(int x);\n");
  await writeFile(join(project, "include", "pal_specs.h"), "\n");
  // PAL where pdd-setup vendors it: its test/pal.h, and a pal that accepts a unit only with that folder's pal_specs.h.
  const pal = join(project, ".pdd-kit", "vendor", "pal");
  await mkdir(join(pal, "test"), { recursive: true });
  await mkdir(join(pal, "target", "debug"), { recursive: true });
  await writeFile(join(pal, "test", "pal.h"), "/* pinned */\n");
  await writeFile(join(pal, "target", "debug", "pal"), `#!/bin/sh\no=""; for a; do [ "\${p:-}" = --outdir ] && o="$a"; p="$a"; done\n[ -n "$o" ] || exit 0\nmkdir -p "$o"\ncase " $* " in *" -I include --include include/pal_specs.h "*) echo '{}';; *) echo '{"error": "no include/pal_specs.h"}';; esac > "$o/diagnostics.json"\n`, { mode: 0o755 });
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "src", "include");
  git(project, "commit", "-q", "-m", "init");
  const bin = await standInPddKit(dir);
  const run = () => withPath(bin, () => tool("pulse-c", "mutate", "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "src/ring.c"));
  const passed = await run();
  assert.equal(passed.code, 0, passed.err);
  // A library pal.h that isn't the pinned PAL's own fails the check in the copies, as it does in the project.
  await writeFile(join(project, "include", "pal.h"), "/* edited */\n");
  git(project, "add", "include/pal.h");
  const refused = await run();
  assert.equal(refused.code, 1, refused.out);
  assert.ok(refused.err.includes("include/pal.h is not the pinned PAL's own test/pal.h"), refused.err);
});

// A link in the copy that leads out of it takes a check through it to files mutate never changed, whether the check
// starts in its folder or a script's own cd enters it, as Lean's enters its package and TLC its configuration's folder.
test("mutate refuses the backend's own check when the copy holds a link out of it, except into the dependency folders mutate links in", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  const lib = "pub fn f(x: u32) -> u32 { x + 1 }\n";
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "lib.rs"), lib);
  // node_modules, which mutate links into its copies, and a workspace package's link into it, as pnpm makes one.
  await mkdir(join(project, "node_modules", "dep"), { recursive: true });
  await writeFile(join(project, "node_modules", "dep", "index.js"), "\n");
  await mkdir(join(project, "packages", "app", "node_modules"), { recursive: true });
  await symlink(join("..", "..", "..", "node_modules", "dep"), join(project, "packages", "app", "node_modules", "dep"));
  const outside = join(dir, "outside");
  await mkdir(outside);
  await writeFile(join(outside, "lib.rs"), lib);
  const run = (line: string) => mutateWith({ line }, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "src/lib.rs");
  await run("test -f packages/app/node_modules/dep/index.js && grep -qF 'x + 1' src/lib.rs");
  await mkdir(join(project, "models"));
  await symlink(outside, join(project, "models", "lean"));
  await assert.rejects(run("cd models/lean && grep -qF 'x + 1' lib.rs"), /models\/lean is a link out of the project's copy/);
  await rm(join(project, "models"), { recursive: true });
  // A dependency folder of the project's own, which mutate doesn't link in.
  await rm(join(project, "packages", "app", "node_modules"), { recursive: true });
  await symlink(outside, join(project, "packages", "app", "node_modules"));
  await assert.rejects(run("grep -qF 'x + 1' src/lib.rs"), /packages\/app\/node_modules is a link out of the project's copy/);
  await rm(join(project, "packages"), { recursive: true });
  // A relative link that stays inside the snapshot leads out of a tree copied from it.
  await symlink(join("..", "snapshot", "src"), join(project, "crate"));
  await assert.rejects(run("grep -qF 'x + 1' crate/lib.rs"), /crate is a link out of the project's copy/);
});

// A check can leave in the tree, or in the Rust build folder mutate keeps, what the next one reads: so each distinct check
// of the baseline runs in a tree of its own, as each mutant's does, and each keeps a build folder no other check uses.
test("each distinct check runs in a fresh tree, and with a Rust build folder of its own, never one another check has run in", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(project);
  for (const file of ["a.rs", "b.rs"]) await writeFile(join(project, file), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  // a's check leaves a file behind, in its tree or in the Rust build folder it keeps, and b's passes only where it finds one.
  for (const made of ["made", "\"$CARGO_TARGET_DIR/made\""]) {
    const check = (files: readonly string[]) => ({ line: files[0] === "a.rs" ? `touch ${made} && grep -qF 'x + 1' a.rs` : `test -f ${made} && grep -qF 'x + 1' b.rs` });
    await assert.rejects(mutateWith(check, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "a.rs", "b.rs"),
      (error: Error) => error.message.includes("fails on the unmutated files (exit 1)") && error.message.includes(`\n$ test -f ${made} && grep -qF 'x + 1' b.rs\n`), made);
  }
});

/** Runs `run` with `bin` first on PATH, as a stand-in for programs the backend's command runs by name, such as pdd-kit. */
async function withPath<T>(bin: string, run: () => Promise<T>): Promise<T> {
  const saved = process.env.PATH;
  process.env.PATH = `${bin}${delimiter}${saved ?? ""}`;
  try {
    return await run();
  } finally {
    process.env.PATH = saved;
  }
}

/** A folder holding a `pdd-kit` that does nothing, for the trust steps a prove command runs after the translator. */
async function standInPddKit(dir: string): Promise<string> {
  const bin = join(dir, "bin");
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, "pdd-kit"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  return bin;
}

// palcs compiles only the files it's given, so a C# file that calls into another of its unit fails alone; and a test or a
// SPOT is never one of the unit's sources: an xunit test doesn't compile for palcs.
test("pulse-csharp's own command covers the unit's C# sources, the mutated ones and the --input ones, never a test or a SPOT", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  for (const folder of ["src", "tests", "Counter.Tests"]) await mkdir(join(project, folder), { recursive: true });
  await writeFile(join(project, "src", "Counter.cs"), "static class Counter {\n  [Requires(\"x < 100\")]\n  [Ensures(\"Result == x + 1\")]\n  public static int Inc(int x) => Step.One(x - 1) + 1;\n}\n");
  await writeFile(join(project, "src", "Step.cs"), "static class Step {\n  [Ensures(\"Result == x + 1\")]\n  public static int One(int x) => x + 1;\n}\n");
  await writeFile(join(project, "tests", "CounterTests.cs"), "using Xunit;\npublic class CounterTests { [Fact] public void Inc() => Assert.Equal(2, Counter.Inc(1)); }\n");
  await writeFile(join(project, "Counter.Tests", "CounterSpots.cs"), "using Xunit;\npublic class CounterSpots { [Fact] public void pdd_spot_inc() => Assert.Equal(2, Counter.Inc(1)); }\n");
  // pal-csharp where pdd-setup vendors it: a palcs that compiles Counter.cs only beside Step.cs, refuses an xunit file,
  // and proves Inc as it was written.
  const palcs = join(project, ".pdd-kit", "vendor", "pal-csharp", "src", "Pal.Tool", "bin", "Debug", "net10.0");
  await mkdir(palcs, { recursive: true });
  await writeFile(join(palcs, "palcs"), [
    "#!/bin/sh",
    'mkdir -p "$2" && echo \'{}\' > "$2/diagnostics.json"',
    'case " $* " in *" src/Step.cs "*) ;; *) echo "error CS0103: The name \'Step\' does not exist"; exit 1;; esac',
    'case " $* " in *Tests/*) echo "error CS0246: The type or namespace name \'Xunit\' could not be found"; exit 1;; esac',
    "grep -qF 'Step.One(x - 1) + 1' src/Counter.cs",
    "",
  ].join("\n"), { mode: 0o755 });
  const out = join(dir, "out.json");
  const run = await withPath(await standInPddKit(dir), () => tool("pulse-csharp", "mutate", "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", out,
    "--input", "src/Step.cs", "--input", "tests/CounterTests.cs", "--input", "Counter.Tests/CounterSpots.cs", "src/Counter.cs"));
  assert.equal(run.code, 0, run.err);
  const report = JSON.parse(await readFile(out, "utf8")) as { check: string; mutants: { file: string; outcome: string }[] };
  assert.ok(report.check.includes("/palcs\" -o \"$w/out\" --print-ir src/Counter.cs src/Step.cs >"), `the prove command, over the unit's two sources: ${report.check}`);
  assert.ok(report.mutants.length > 0);
  assert.deepEqual(report.mutants.filter(({ file, outcome }) => file !== "src/Counter.cs" || outcome !== "killed"), [], "only Counter.cs is mutated, and each of its code's mutants is killed");
});

// PAL translates a SPOT with the library's header, apart from its sources, and a test's main calls the code as no
// specification can: neither is one of the unit's sources. A header holds the contracts, which only the SPOTs pin.
test("pulse-c's own command sends PAL only the unit's C sources, and a spec run of a header needs --check", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  for (const folder of ["src", "tests", "include"]) await mkdir(join(project, folder), { recursive: true });
  await writeFile(join(project, "src", "ring.c"), "#include \"pal.h\"\nint inc(int x) _requires(x < 100) _ensures(return == x + 1) { return x - 1 + 2; }\n");
  await writeFile(join(project, "tests", "ring_test.c"), "#include <assert.h>\nint inc(int x);\nint main(void) { assert(inc(1) == 2); return 0; }\n");
  await writeFile(join(project, "src", "ring_spots.c"), "#include \"pal.h\"\nint inc(int x);\nvoid pdd_spot_inc(void) { assert(inc(1) == 2); }\nint main(void) { pdd_spot_inc(); return 0; }\n");
  await writeFile(join(project, "include", "ring.h"), "int inc(int x) _requires(x < 100) _ensures(return == x + 1);\n");
  // PAL where pdd-setup vendors it: a pal that refuses a test's main, and accepts ring.c as it was written.
  const pal = join(project, ".pdd-kit", "vendor", "pal", "target", "debug");
  await mkdir(pal, { recursive: true });
  await writeFile(join(pal, "pal"), [
    "#!/bin/sh",
    'o=""; for a; do [ "${p:-}" = --outdir ] && o="$a"; p="$a"; done',
    '[ -z "$o" ] || mkdir -p "$o"',
    'case " $* " in *ring_test.c*|*ring_spots.c*) [ -z "$o" ] || echo \'{"main": "a call to inc, which a specification cannot make"}\' > "$o/diagnostics.json"; exit 0;; esac',
    '[ -z "$o" ] || echo \'{}\' > "$o/diagnostics.json"',
    "grep -qF 'int inc(int x) _requires(x < 100) _ensures(return == x + 1) { return x - 1 + 2; }' src/ring.c",
    "",
  ].join("\n"), { mode: 0o755 });
  const out = join(dir, "out.json");
  const run = (...args: string[]) => withPath(standInBin, () => tool("pulse-c", "mutate", "--root", project, "--work", join(dir, "work"), "--out", out, ...args));
  const standInBin = await standInPddKit(dir);
  const code = await run("--kind", "code", "--input", "tests/ring_test.c", "--input", "src/ring_spots.c", "src/ring.c");
  assert.equal(code.code, 0, code.err);
  const { mutants } = JSON.parse(await readFile(out, "utf8")) as { mutants: { outcome: string }[] };
  assert.ok(mutants.length > 0);
  assert.deepEqual(mutants.filter(({ outcome }) => outcome !== "killed"), []);
  const header = await run("--kind", "spec", "--input", "src/ring.c", "include/ring.h");
  assert.equal(header.code, 2, header.out);
  assert.ok(header.err.includes("--kind spec needs --check here: this backend's own check doesn't verify the unit's SPOTs yet"), header.err);
});

// mutate links each dependency folder into its copy, and the folder it makes the link in must be the copy's own: a link
// on the way would take it elsewhere, and a relative link reads differently in the copy than in the project.
test("mutate links a dependency folder into its copy only through folders of the copy, never through a link", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  // In the project, verified leads to ../outside, which has a Lean model's packages; in the snapshot, to --work's.
  await mkdir(join(dir, "outside", "lean", ".lake", "packages"), { recursive: true });
  await symlink(join("..", "outside"), join(project, "verified"));
  await mkdir(join(dir, "work", "outside"), { recursive: true });
  await mutateWith({ line: "grep -qF 'x + 1' src/lib.rs" }, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "src/lib.rs").catch(() => undefined);
  assert.deepEqual(await readdir(join(dir, "work", "outside")), [], "nothing is made through the snapshot's link");
});

// A dependency folder that holds the project or --work holds what mutate changes and copies too.
test("mutate refuses the backend's own check when a dependency folder it links in holds the project", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  await symlink("..", join(project, "node_modules"));
  await assert.rejects(mutateWith({ line: "grep -qF 'x + 1' node_modules/project/src/lib.rs" }, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "src/lib.rs"),
    /node_modules is a link out of the project's copy/);
});

// mutate copies the folder --root names and writes each mutant into a copy: a --root that is a link must be copied as the
// folder it leads to, never as a link back to the project, which would take every mutant into the project itself.
test("mutate follows a --root or a --work that is a link before it copies or writes anything", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  const lib = "pub fn f(x: u32) -> u32 { x + 1 }\n";
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "lib.rs"), lib);
  await symlink(project, join(dir, "linked"));
  const out = join(dir, "out.json");
  await mutateWith({ line: "grep -qF 'x + 1' src/lib.rs" }, "--kind", "code", "--root", join(dir, "linked"), "--work", join(dir, "work"), "--out", out, "src/lib.rs");
  assert.equal(await readFile(join(project, "src", "lib.rs"), "utf8"), lib, "no mutant is written to the project");
  const { mutants } = JSON.parse(await readFile(out, "utf8")) as { mutants: { outcome: string }[] };
  assert.ok(mutants.length > 0);
  assert.deepEqual(mutants.filter(({ outcome }) => outcome !== "killed"), [], "each mutant is read in a copy");
  // A --work reached through a link into the project is inside the project.
  await assert.rejects(mutateWith({ line: "true" }, "--kind", "code", "--root", project, "--work", join(dir, "linked", "work"), "--out", out, "src/lib.rs"),
    /--work \S+ is inside the project/);
});

// A build folder's name holds what its check is: the backend's own line, or a given command and the folder it runs in, never
// one text that could be either.
test("the backend's own check and a given --check never share a Rust build folder, whatever their text", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await mkdir(join(project, "sub"));
  await writeFile(join(project, "sub", "keep"), "");
  await writeFile(join(project, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  const work = join(dir, "work");
  const args = ["--kind", "code", "--jobs", "1", "--root", project, "--work", work, "--out", join(dir, "out.json")];
  await mutateWith({ line: "sub\ntrue" }, ...args, "src/lib.rs");
  await mutateWith({ line: "unused" }, ...args, "--check", "true", "--cwd", "sub", "src/lib.rs");
  assert.equal((await readdir(work)).filter(name => name.startsWith("cargo-")).length, 2);
});

// mutate keeps its cache, and each check's Rust build folder, in --work from run to run: one left there as a link would take
// what mutate writes somewhere else.
test("mutate refuses a --work whose cache or Rust build folder, kept from run to run, is a link", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  const outside = join(dir, "outside");
  await mkdir(outside);
  const run = (work: string) => mutateWith({ line: "mkdir -p \"$CARGO_TARGET_DIR/built\" && grep -qF 'x + 1' src/lib.rs" }, "--kind", "code", "--jobs", "1", "--root", project, "--work", work, "--out", join(dir, "out.json"), "src/lib.rs");
  const cache = join(dir, "work-cache");
  await mkdir(cache);
  await symlink(outside, join(cache, "cache"));
  await assert.rejects(run(cache), /cache, which mutate made in --work, isn't a folder of its own/);
  // The build folder an earlier run of this check made, made a link since.
  const work = join(dir, "work");
  await run(work);
  const builds = (await readdir(work)).filter(name => name.startsWith("cargo-"));
  assert.equal(builds.length, 1, builds.join(", "));
  await rm(join(work, builds[0]!), { recursive: true });
  await symlink(outside, join(work, builds[0]!));
  await assert.rejects(run(work), new RegExp(`${builds[0]}, which mutate made in --work, isn't a folder of its own`));
  assert.deepEqual(await readdir(outside), [], "nothing is written through either link");
});

// A file named through the link --root names is the project's file, as one named through the project's own folder is.
test("mutate takes a file or an --input named through a --root that is a link, or through the folder it leads to", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  await writeFile(join(project, "src", "spots.rs"), "// pdd_spot\n");
  const linked = join(dir, "project-link");
  await symlink(project, linked);
  const out = join(dir, "out.json");
  for (const [file, input] of [[join(linked, "src", "lib.rs"), join(linked, "src", "spots.rs")], [join(project, "src", "lib.rs"), join(project, "src", "spots.rs")], ["src/lib.rs", "src/spots.rs"]]) {
    await mutateWith({ line: "grep -qF 'x + 1' src/lib.rs" }, "--kind", "code", "--root", linked, "--work", join(dir, "work"), "--out", out, "--input", input!, file!);
    const report = JSON.parse(await readFile(out, "utf8")) as { files: { path: string }[]; inputs: { path: string }[] };
    assert.deepEqual(report.files.map(({ path }) => path), [join("src", "lib.rs")], file);
    assert.deepEqual(report.inputs.map(({ path }) => path), [join("src", "spots.rs")], input);
  }
  // One file named both ways in one run is one file, and so is one --input.
  const once = (await readFile(out, "utf8").then(text => JSON.parse(text) as { mutants: unknown[] })).mutants.length;
  await mutateWith({ line: "grep -qF 'x + 1' src/lib.rs" }, "--kind", "code", "--root", linked, "--work", join(dir, "work"), "--out", out,
    "--input", join(linked, "src", "spots.rs"), "--input", join(project, "src", "spots.rs"), "--input", "src/../src/spots.rs", join(linked, "src", "lib.rs"), join(project, "src", "lib.rs"), "src/lib.rs");
  const both = JSON.parse(await readFile(out, "utf8")) as { files: { path: string }[]; inputs: { path: string }[]; mutants: unknown[] };
  assert.deepEqual([both.files.map(({ path }) => path), both.inputs.map(({ path }) => path), both.mutants.length], [[join("src", "lib.rs")], [join("src", "spots.rs")], once]);
  // Every name a mutated file is given by is held to the rules on its own, though another name of it is taken: one through
  // a link of the project's own to a folder is refused.
  await symlink("src", join(project, "alias"));
  await assert.rejects(mutateWith({ line: "true" }, "--kind", "code", "--root", linked, "--work", join(dir, "work"), "--out", out, "src/lib.rs", join(project, "alias", "lib.rs")),
    /reached through a symbolic link to a folder/);
  // An --input named first from outside the project, then inside it, is recorded and read as the project's own file.
  await writeFile(join(project, "src", "helper.rs"), "pub fn g() {}\n");
  await symlink(project, join(dir, "other-link"));
  const together = (registry.find(backend => backend.id === "verus")!.tools.mutate as BackendTool).run(
    ["--kind", "code", "--root", linked, "--work", join(dir, "work"), "--out", out, "--input", join(dir, "other-link", "src", "helper.rs"), "--input", "src/helper.rs", "src/lib.rs"],
    new AbortController().signal, { command: (_, files) => ({ line: `test ${JSON.stringify(files.join(" "))} = "src/lib.rs src/helper.rs" && grep -qF 'x + 1' src/lib.rs` }), together: true });
  await together;
  assert.deepEqual((JSON.parse(await readFile(out, "utf8")) as { inputs: { path: string }[] }).inputs.map(({ path }) => path), [join("src", "helper.rs")]);
  // Through the link, a path that leaves the project, by .. or by a link of the project's own to a folder outside it.
  await mkdir(join(dir, "elsewhere"));
  await writeFile(join(dir, "elsewhere", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  await symlink(join(dir, "elsewhere"), join(project, "escape"));
  for (const [file, refused] of [[join(linked, "..", "elsewhere", "lib.rs"), /is outside the project/], [join(linked, "escape", "lib.rs"), /reached through a symbolic link to a folder/]] as const) {
    await assert.rejects(mutateWith({ line: "true" }, "--kind", "code", "--root", linked, "--work", join(dir, "work"), "--out", out, file), refused, file);
  }
});

// A --work is used again by later runs, whose checks can differ: a check's Rust build folder is its own by what the check
// is, never by where it stands among a run's checks.
test("a check never gets the Rust build folder another check used in an earlier run in the same --work", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(project);
  for (const file of ["a.rs", "b.rs"]) await writeFile(join(project, file), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  const run = (line: string, file: string) => mutateWith({ line }, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), file);
  await run("touch \"$CARGO_TARGET_DIR/made\" && grep -qF 'x + 1' a.rs", "a.rs");
  await assert.rejects(run("test -f \"$CARGO_TARGET_DIR/made\" && grep -qF 'x + 1' b.rs", "b.rs"), /fails on the unmutated files/);
});

// sh's cd looks for a relative folder in CDPATH's folders before the one it's in, and one of them could be another checkout.
test("mutate's own check ignores CDPATH, so a script's cd enters the folder of its own copy", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  const other = join(dir, "other");
  for (const at of [project, other]) {
    await mkdir(join(at, "src"), { recursive: true });
    await writeFile(join(at, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  }
  const out = join(dir, "out.json");
  const saved = process.env.CDPATH;
  process.env.CDPATH = other;
  try {
    await mutateWith({ line: "cd src >/dev/null && grep -qF 'x + 1' lib.rs" }, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", out, "src/lib.rs");
  } finally {
    if (saved === undefined) delete process.env.CDPATH;
    else process.env.CDPATH = saved;
  }
  const { mutants } = JSON.parse(await readFile(out, "utf8")) as { mutants: { outcome: string }[] };
  assert.ok(mutants.length > 0);
  assert.deepEqual(mutants.filter(({ outcome }) => outcome !== "killed"), [], "another checkout's src passes every mutant");
});

// The backend's own check is an sh script on every system, so Windows runs it in Git for Windows' sh, never in cmd.
test("on Windows the backend's own check runs in Git for Windows' sh.exe, found from the git on PATH or Git's folders, and nowhere else", () => {
  const line = "cd ./backend && cargo verus verify";
  const git = "C:\\Program Files\\Git";
  const has = (...paths: string[]) => (path: string) => paths.includes(path);
  assert.deepEqual(shArgv(line, "win32", { Path: `C:\\Windows\\System32;${git}\\cmd` }, has(`${git}\\cmd\\git.exe`, `${git}\\bin\\sh.exe`)), [`${git}\\bin\\sh.exe`, "-c", line]);
  assert.deepEqual(shArgv(line, "win32", { Path: `D:\\tools\\Git\\mingw64\\bin` }, has("D:\\tools\\Git\\mingw64\\bin\\git.exe", "D:\\tools\\Git\\usr\\bin\\sh.exe")), ["D:\\tools\\Git\\usr\\bin\\sh.exe", "-c", line]);
  assert.deepEqual(shArgv(line, "win32", { Path: "C:\\Windows\\System32", ProgramFiles: "C:\\Program Files" }, has(`${git}\\bin\\sh.exe`)), [`${git}\\bin\\sh.exe`, "-c", line]);
  assert.equal(shArgv(line, "win32", { Path: "C:\\Windows\\System32", ComSpec: "C:\\Windows\\System32\\cmd.exe" }, has("C:\\Windows\\System32\\cmd.exe")), undefined, "no sh: never cmd");
  // A quoted PATH entry, as Windows writes one, a `;` inside it included.
  assert.deepEqual(shArgv(line, "win32", { Path: `"D:\\a;b\\Git\\cmd";C:\\Windows` }, has("D:\\a;b\\Git\\cmd\\git.exe", "D:\\a;b\\Git\\bin\\sh.exe")), ["D:\\a;b\\Git\\bin\\sh.exe", "-c", line]);
  // Only a path that names its drive or share: a relative Git folder on PATH, or a relative Program Files, finds nothing.
  assert.equal(shArgv(line, "win32", { Path: "Git\\cmd", ProgramFiles: "Programs" }, has("Git\\cmd\\git.exe", "Git\\bin\\sh.exe", "Programs\\Git\\bin\\sh.exe")), undefined);
  assert.deepEqual(shArgv(line, "win32", { Path: "\\\\server\\tools\\Git\\cmd" }, has("\\\\server\\tools\\Git\\cmd\\git.exe", "\\\\server\\tools\\Git\\bin\\sh.exe")), ["\\\\server\\tools\\Git\\bin\\sh.exe", "-c", line]);
  assert.deepEqual(shArgv(line, "linux", { PATH: ".:/usr/bin" }), ["/bin/sh", "-c", line], "the sh every POSIX system has, by its path, never one a PATH lookup finds");
});

test("differential and spec-quality refuse what they can't run: no harness, no --out, a stray argument; a harness without its manifest exits 1 naming the file", async t => {
  const dir = await folder(t);
  for (const [args, says] of [
    [["differential", "--out", join(dir, "o.json")], "Name the harness.\nUsage: pdd-kit tool <backend> differential "],
    [["differential", "h"], "--out is required.\nUsage: pdd-kit tool <backend> differential "],
    [["spec-quality", "--unit", "u", "--report", "r.json", "stray"], "Unexpected stray: the gate takes only its options.\nUsage: pdd-kit tool <backend> spec-quality "],
  ] as const) {
    const result = await tool("verus", ...args);
    assert.equal(result.code, 2, `${args.join(" ")}: ${result.out}${result.err}`);
    assert.ok(result.err.startsWith(says), `${args.join(" ")}: ${result.err}`);
  }
  for (const [harness, manifest] of [[join(dir, "h"), join(dir, "h", "manifest.json")], [join(dir, "h.json"), join(dir, "h.json")]] as const) {
    const result = await tool("verus", "differential", harness, "--out", join(dir, "o.json"));
    assert.equal(result.code, 1, result.err);
    assert.equal(result.err, `verus differential couldn't run: ${manifest} can't be read.\n`);
  }
  assert.deepEqual(await readdir(dir), [], "nothing written");
});

test("tla tlc with a spec goes on to run TLC, so without Java or the tools it says it couldn't run, exit 1, never the usage mistake of naming no spec", async t => {
  const dir = await folder(t);
  await writeFile(join(dir, "S.tla"), "---- MODULE S ----\n====\n");
  const saved = { offline: process.env.ATOMIC_OFFLINE, tools: process.env.PDD_KIT_TOOLS_HOME };
  process.env.ATOMIC_OFFLINE = "1";
  process.env.PDD_KIT_TOOLS_HOME = join(dir, "tools");
  t.after(() => {
    for (const [name, value] of [["ATOMIC_OFFLINE", saved.offline], ["PDD_KIT_TOOLS_HOME", saved.tools]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  const named = await tool("tla", "tlc", join(dir, "S.tla"));
  assert.equal(named.code, 1, named.err);
  assert.ok(named.err.startsWith("tla tlc couldn't run: "), named.err);
  const unnamed = await tool("tla", "tlc");
  assert.equal(unnamed.code, 2);
  assert.ok(unnamed.err.startsWith("Name the spec: pdd-kit tool tla tlc <Spec.tla>"), unnamed.err);
});

test("verus scaffold's refusals exit non-zero, each before anything is written: a usage mistake 2, with the help pointer on stderr", { skip: needsNativeAddon }, async t => {
  const dir = await folder(t);
  await mkdir(join(dir, "workspace"));
  await writeFile(join(dir, "workspace", "Cargo.toml"), "[workspace]\nmembers = [\"a\"]\n");
  for (const [args, says] of [
    [["--crate", join(dir, "nothere")], `${join(dir, "nothere", "Cargo.toml")} doesn't exist: scaffold sets up an existing crate in place.`],
    [["--crate", join(dir, "fresh"), "--name", "9bad"], `"9bad" isn't a Cargo package name, so nothing was written: name it with --name.`],
    [["--crate", join(dir, "workspace")], `${join(dir, "workspace", "Cargo.toml")} is a workspace's manifest: name one of its member crates with --crate, so nothing was written.`],
  ] as const) {
    const result = await tool("verus", "scaffold", ...args);
    assert.equal(result.code, 2, `${args.join(" ")}: ${result.out}${result.err}`);
    assert.equal(result.out, "", args.join(" "));
    assert.ok(result.err.startsWith(says), `${args.join(" ")}: ${result.err}`);
    assert.match(result.err, /\nRun pdd-kit tool verus scaffold --help for its options and an example\.\n$/);
  }
  assert.deepEqual((await readdir(dir)).sort(), ["workspace"], "nothing written");
});
