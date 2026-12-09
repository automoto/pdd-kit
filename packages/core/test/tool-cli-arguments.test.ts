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
    [[...without("--check").slice(0, -1), "--cwd", "sub", "a.rs"], "--cwd needs --check: without --check, mutate runs the backend's own check from the project root."],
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

// A plain build or test run never reads the contracts, so a mutant of a contract passes it and survives: without --check,
// mutate checks each mutant with the backend's own check command, the one its knowledge names for the file.
test("mutate without --check runs the backend's own check for the files, as knowledge names it, and --check replaces it", async t => {
  for (const [backend, file] of Object.entries(units)) {
    const dir = await folder(t);
    const project = join(dir, "project");
    await mkdir(join(project, file, ".."), { recursive: true });
    await writeFile(join(project, file), "x = = 1 {\n");
    const run = (...check: string[]) => tool(backend, "mutate", "--kind", "spec", ...check, "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), file);
    const own = await run();
    assert.equal(own.code, 1, `${backend}: ${own.out}${own.err}`);
    assert.ok(own.err.includes(`fails on the unmutated files`), `${backend}: ${own.err}`);
    assert.ok(own.err.includes(`\n$ ${await knowledgeCheck(backend, file)}\n`), `${backend} runs its knowledge's check: ${own.err}`);
    const given = await run("--check", "exit 7");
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

/** The mutate tool, run as `pdd-kit tool` runs it, with the backend's own check that `check` gives. */
const mutateWith = (check: { line: string; cwd?: string }, ...args: string[]) =>
  (registry.find(backend => backend.id === "verus")!.tools.mutate as BackendTool).run(args, new AbortController().signal, { check: () => check });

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
