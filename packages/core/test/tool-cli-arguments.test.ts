import { setVariables, temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, realpath, rm, symlink, truncate, writeFile } from "node:fs/promises";
import { basename, delimiter, isAbsolute, join } from "node:path";
import { test, type TestContext } from "node:test";

import { palcsPin, palcsSdkPin, sdkInstalledMark } from "../src/backends/pulse-csharp/setup.ts";
import { databaseLimit } from "../src/backends/pulse-c/build.ts";
import { registry } from "../src/backends/registry.ts";
import { shArgv, shProgram } from "../src/backends/sh.ts";
import type { BackendTool } from "../src/backends/types.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { programAt, spawnProgramSync } from "../src/program-launch.ts";
import { needsNativeAddon } from "./support/native-addon.ts";
import { writeStandIn } from "./support/stand-in.ts";
import { packageId, verusLog, verusRunOutput } from "./support/verus-run.ts";

// On Windows a folder can't go while a handle on it is open, and one a check that just ended held, or a scanner opened,
// can outlast it by a moment, as mutate's own removal of a tree allows for: the removal is tried again for a while.
async function folder(t: TestContext): Promise<string> {
  const path = temporary("pdd-kit-tool-args-");
  t.after(() => rm(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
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
    [["lemmascript", "report"], /^Name the TypeScript files of one unit: pdd-kit tool lemmascript report /],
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
  assert.deepEqual((await readdir(dir)).sort(), ["PddKitAudit.lean", "lemmascript-lock.json", "trust-gate.mjs"]);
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

test("tla tlc refuses TLC's own -config, which would read another configuration than the --config it judges and records", async () => {
  for (const args of [["Spec.tla", "-config", "Other.cfg"], ["Spec.tla", "--config", "Spec.cfg", "-config", "Other.cfg"], ["Spec.tla", "-config=Other.cfg"]]) {
    const result = await tool("tla", "tlc", ...args);
    assert.equal(result.code, 2, args.join(" "));
    assert.match(result.err, /^Name the configuration with --config, not TLC's own -config: pdd-kit tool tla tlc reads and records the configuration --config names\./, args.join(" "));
  }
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
// planning, which verifies the SPOTs too, and its prove command for the code after the proof.
test("mutate without --check runs the backend's own check for a spec, and its prove command for code, as knowledge names them, and --check replaces either", async t => {
  for (const [backend, file] of Object.entries(units)) {
    const dir = await folder(t);
    const project = join(dir, "project");
    await mkdir(join(project, file, ".."), { recursive: true });
    await writeFile(join(project, file), "x = = 1 {\n");
    // pulse-csharp first reads the unit's project, whose one file is the unit's, with dotnet.
    if (backend === "pulse-csharp") await writeFile(join(project, "src", "App.csproj"), "<Project Sdk=\"Microsoft.NET.Sdk\" />\n");
    const dotnet = backend === "pulse-csharp" ? await standInDotnet(dir, palcsSdkPin.version, [join(project, file)]) : undefined;
    const run = (kind: string, ...check: string[]) => (dotnet === undefined ? <T>(go: () => Promise<T>) => go() : <T>(go: () => Promise<T>) => withPath(dotnet, go))(
      () => tool(backend, "mutate", "--kind", kind, ...check, "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), file));
    const spec = await run("spec");
    assert.equal(spec.code, 1, `${backend}: ${spec.out}${spec.err}`);
    assert.ok(spec.err.includes(`fails on the unmutated files`), `${backend}: ${spec.err}`);
    assert.ok(spec.err.includes(`\n$ ${await knowledgeCheck(backend, file)}\n`), `${backend} runs its knowledge's check: ${spec.err}`);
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

// TLC copies each standard module it reads into java.io.tmpdir and deletes it when it exits, so runs that share one can
// read a module another is rewriting or deleting and fail to parse it (exit 150, which mutate counts unviable).
test("the TLA+ check gives each TLC run a java.io.tmpdir of its own, even with checks running side by side", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  const unitFolder = join(project, "models", "tla", "Lock");
  await mkdir(unitFolder, { recursive: true });
  for (const [name, text] of [["Lock.tla", "---- MODULE Lock ----\n====\n"], ["MCA.tla", "---- MODULE MCA ----\n====\n"], ["MCA.cfg", "\n"], ["MCB.tla", "---- MODULE MCB ----\n====\n"], ["MCB.cfg", "\n"]]) await writeFile(join(unitFolder, name!), text!);
  const tools = join(dir, "tools");
  await mkdir(join(tools, "tla2tools", "1.7.4"), { recursive: true });
  await writeFile(join(tools, "tla2tools", "1.7.4", "tla2tools.jar"), "");
  // A java that logs the java.io.tmpdir it was given, and passes only when that folder is there and empty, as TLC finds it
  // when no other run is writing its modules there.
  const bin = join(dir, "bin");
  await mkdir(bin);
  const log = join(dir, "tmpdirs.log");
  await writeFile(join(bin, "java"), [
    "#!/bin/sh",
    'd=""; for a; do case "$a" in -Djava.io.tmpdir=*) d="${a#-Djava.io.tmpdir=}";; esac; done',
    `echo "$d" >> ${JSON.stringify(log)}`,
    '[ -n "$d" ] && [ -d "$d" ] && [ -z "$(ls -A "$d")" ] || exit 150',
    'echo x > "$d/Naturals.tla"',
    "echo 'Model checking completed. No error has been found.'",
    "",
  ].join("\n"), { mode: 0o755 });
  // macOS's mktemp, given -d and no template, makes its folder in the user's own temporary folder and ignores TMPDIR.
  const userTemp = join(dir, "user-temp");
  await mkdir(userTemp);
  await writeFile(join(bin, "mktemp"), ["#!/bin/sh", `if [ "$*" = -d ]; then exec /usr/bin/mktemp -d ${JSON.stringify(`${userTemp}/tmp.XXXXXXXXXX`)}; fi`, 'exec /usr/bin/mktemp "$@"', ""].join("\n"), { mode: 0o755 });
  const { code, out } = await tool("tla", "knowledge", "models/tla/Lock/Lock.tla");
  assert.equal(code, 0, out);
  const start = out.indexOf("check `") + "check `".length;
  const line = out.slice(start, out.indexOf("`; prove `", start));
  const env = { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`, PDD_KIT_TOOLS_HOME: tools };
  const statuses = await Promise.all([1, 2].map(() => new Promise<number | null>(done => spawn("sh", ["-c", line], { cwd: project, env, stdio: "ignore" }).on("close", done))));
  assert.deepEqual(statuses, [0, 0]);
  const folders = (await readFile(log, "utf8")).trim().split("\n");
  assert.equal(folders.length, 4, "two checks, each running TLC on two configurations");
  assert.equal(new Set(folders).size, 4, `each run's folder is its own: ${folders.join(", ")}`);
  // A relative TMPDIR still gives TLC, which runs in the configuration's folder, a folder it finds there, whatever
  // CDPATH says (a cd that searched it would print the folder it entered, and the check would take that for the path).
  await mkdir(join(project, "scratch"));
  await rm(log);
  const run = (tmp: string) => spawnSync("sh", ["-c", line], { cwd: project, encoding: "utf8", env: { ...env, TMPDIR: tmp, CDPATH: "." } });
  assert.equal(run("scratch").status, 0);
  assert.deepEqual(await readdir(join(project, "scratch")), [], "and the scratch folder is gone after");
  // The check's shell names TLC's folder by its physical path, as that shell spells it (Git for Windows' sh writes /d/a/…
  // where Node writes D:\a\…), and removes it after: the scratch folder is named the same way, by the same shell.
  const scratch = spawnSync("sh", ["-c", "CDPATH= cd -P -- scratch && pwd -P"], { cwd: project, encoding: "utf8" }).stdout.trim();
  assert.ok(scratch !== "", "the scratch folder's physical path");
  assert.ok((await readFile(log, "utf8")).trim().split("\n").every(folder => folder.startsWith(`${scratch}/`)));
  // With no scratch folder to be had, TLC never runs.
  await rm(log);
  const stopped = run(join(dir, "absent"));
  assert.equal(stopped.status, 1, stopped.stderr);
  assert.match(stopped.stderr, /No scratch folder could be made for TLC, so it didn't run\./);
  assert.equal(existsSync(log), false, "java never started");
});

// TLC exits 150 or 151 when it can't read the spec or the configuration (a parse or semantic error): it checked no
// property, so the check exits 125, which mutate counts as unviable. A violation, in any configuration, still fails it.
test("the TLA+ check exits 125 when TLC can't read a configuration's spec and none fails a property, and 1 when one does", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  const unitFolder = join(project, "models", "tla", "Lock");
  await mkdir(unitFolder, { recursive: true });
  for (const [name, text] of [["Lock.tla", "---- MODULE Lock ----\n====\n"], ["MCA.tla", "---- MODULE MCA ----\n====\n"], ["MCA.cfg", "\n"], ["MCB.tla", "---- MODULE MCB ----\n====\n"], ["MCB.cfg", "\n"]]) await writeFile(join(unitFolder, name!), text!);
  const tools = join(dir, "tools");
  await mkdir(join(tools, "tla2tools", "1.7.4"), { recursive: true });
  await writeFile(join(tools, "tla2tools", "1.7.4", "tla2tools.jar"), "");
  // A java that answers as TLC would for each configuration, with the exit status its file of that name in the folder says.
  const bin = join(dir, "bin");
  await mkdir(bin);
  await writeFile(join(bin, "java"), "#!/bin/sh\nfor a; do case \"$a\" in *.cfg) c=\"${a%.cfg}\";; esac; done\ns=$(cat \"$c.exit\" 2>/dev/null || echo 0)\n[ \"$s\" = 0 ] && echo 'Model checking completed. No error has been found.'\nexit \"$s\"\n", { mode: 0o755 });
  const { code, out } = await tool("tla", "knowledge", "models/tla/Lock/Lock.tla");
  assert.equal(code, 0, out);
  const start = out.indexOf("check `") + "check `".length;
  const line = out.slice(start, out.indexOf("`; prove `", start));
  const check = async (exits: Record<string, number>) => {
    for (const config of ["MCA", "MCB"]) await writeFile(join(unitFolder, `${config}.exit`), `${exits[config] ?? 0}\n`);
    return spawnSync("sh", ["-c", line], { cwd: project, encoding: "utf8", env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`, PDD_KIT_TOOLS_HOME: tools } }).status;
  };
  assert.equal(await check({}), 0);
  assert.equal(await check({ MCA: 150 }), 125, "TLC couldn't parse the spec for one configuration and the other passed");
  assert.equal(await check({ MCA: 151, MCB: 150 }), 125, "nor read a configuration");
  assert.equal(await check({ MCA: 12 }), 1, "a safety violation");
  assert.equal(await check({ MCA: 150, MCB: 12 }), 1, "a violation in any configuration is a failure, whatever another couldn't read");
  assert.equal(await check({ MCB: 255 }), 1, "an evaluation error is TLC's verdict on the states it reached");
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
  assert.ok(own.err.includes("\n$ cd ./backend && sh -c '"), own.err);
  assert.ok(own.err.includes("\ns=0; cargo verus verify --fwd-verus-args-to roots --tests > \"$o\" 2>&1 || s=$?\n"), own.err);
  // cargo refuses the crate before Verus verifies anything, so the check exits 125: it can't test what it was given.
  assert.ok(own.err.includes("the check fails on the unmutated files (exit 125)"), own.err);
});

// A refuted test is compiled out of the plain check, so a spec mutant that weakens the contract until the answer the test
// rules out follows passed it. The check runs each refuted test alone, so such a mutant is killed.
test("mutate's own Verus check kills a spec mutant that lets a refuted test verify", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "Cargo.toml"), "[package]\nname = \"counter\"\n");
  await writeFile(join(project, "src", "lib.rs"), [
    "use vstd::prelude::*;",
    "verus! {",
    "pub fn inc(x: u64) -> (r: u64)",
    "    requires",
    "        x < 100,",
    "    ensures",
    "        r == x + 1,",
    "{",
    "    x + 1",
    "}",
    "",
    "/// pdd_refute: one never comes back as three.",
    "#[cfg(pdd_refute = \"inc_one_is_three\")]",
    "#[test]",
    "fn inc_one_is_three() { assert(inc(1) == 3); }",
    "} // verus!",
    "",
  ].join("\n"));
  // A cargo that says the crate's metadata where it runs, verifies the crate, and rejects the refuted test, at its
  // assertion and in its own JSON as the pinned cargo and Verus write it, only while the ensures reads r == x + 1.
  const bin = join(dir, "bin");
  await mkdir(bin);
  await writeFile(join(dir, "rejected.out"), verusRunOutput({ crate: "counter", errors: [{ file: "src/lib.rs", line: 15, column: 26, endColumn: 45 }] }));
  await writeFile(join(dir, "verified.out"), verusRunOutput({ crate: "counter", functions: ["counter::inc", "counter::inc_one_is_three"] }));
  await writeFile(join(dir, "crate.vir"), verusLog([{ path: "counter::inc", file: "src/lib.rs", line: 3 }, { path: "counter::inc_one_is_three", file: "src/lib.rs", line: 15 }]));
  const cargo = [
    "#!/bin/sh",
    // The folder as cargo names it: on Windows, where Git's sh names it /c/…, the Windows way, which pwd -W gives.
    `if [ "$1" = metadata ]; then d="$(pwd -W 2>/dev/null || printf '%s\\n' "$PWD")"; printf '{"packages":[{"id":"${packageId("counter")}","name":"counter","manifest_path":"%s/Cargo.toml","targets":[{"kind":["lib"],"name":"counter"}]}],"workspace_root":"%s"}\\n' "$d" "$d"; exit 0; fi`,
    // Verus writes its VIR log in --log-dir.
    `logs=""; last=""; for a; do [ "$last" = --log-dir ] && logs="$a"; last="$a"; done; [ -z "$logs" ] || cp ${JSON.stringify(join(dir, "crate.vir"))} "$logs/crate.vir"`,
    `case " $* " in *pdd_refute=*) if grep -qF "r == x + 1," src/lib.rs; then cat ${JSON.stringify(join(dir, "rejected.out"))}; exit 1; else cat ${JSON.stringify(join(dir, "verified.out"))}; exit 0; fi;; esac`,
    'echo "verification results:: 1 verified, 0 errors"',
    "",
  ].join("\n");
  writeStandIn(join(bin, "cargo"), cargo);
  const out = join(dir, "out.json");
  const ran = await withPath(bin, () => tool("verus", "mutate", "--kind", "spec", "--root", project, "--work", join(dir, "work"), "--out", out, "src/lib.rs"));
  assert.equal(ran.code, 0, ran.err);
  const { check, mutants } = JSON.parse(await readFile(out, "utf8")) as { check: string; mutants: { line: number; after: string; outcome: string }[] };
  assert.match(check, /\n# then, in pdd-kit: each refuted test \(#\[cfg\(pdd_refute = "<name>"\)\]\) enabled alone, which Verus must reject inside the test$/, "the report names the step its check ran");
  const ensures = mutants.filter(mutant => mutant.line === 7);
  assert.ok(ensures.length > 0, JSON.stringify(mutants));
  assert.deepEqual(ensures.filter(({ outcome }) => outcome !== "killed"), [], "each mutant of the ensures lets the refuted test verify, so it is killed");
  assert.ok(mutants.some(mutant => mutant.line === 5 && mutant.outcome === "survived"), "the requires, which this cargo never reads, survives");
  // The step runs within what is left of the mutant's time: a refuted run that outlasts it is a mutant that timed out,
  // never a mutate that couldn't run.
  writeStandIn(join(bin, "cargo"), cargo.replace(`else cat ${JSON.stringify(join(dir, "verified.out"))}; exit 0;`, "else sleep 30; exit 0;"));
  const slow = await withPath(bin, () => tool("verus", "mutate", "--kind", "spec", "--root", project, "--work", join(dir, "work-slow"), "--out", out, "--timeout", "2", "src/lib.rs"));
  assert.equal(slow.code, 0, slow.err);
  const timed = (JSON.parse(await readFile(out, "utf8")) as { mutants: { line: number; outcome: string }[] }).mutants.filter(mutant => mutant.line === 7);
  assert.ok(timed.length > 0 && timed.every(({ outcome }) => outcome === "timeout"), JSON.stringify(timed));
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
  await writeFile(join(dir, "included"), `[core]\n\tfsmonitor = ${JSON.stringify(hook)}\n`);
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
  await writeFile(join(pal, "target", "debug", "pal"), `#!/bin/sh\no=""; for a; do [ "\${p:-}" = --outdir ] && o="$a"; p="$a"; done\n[ -n "$o" ] || exit 0\nmkdir -p "$o"\ncase " $* " in *" -I /"*"/include --include /"*"/include/pal_specs.h "*) echo '{}';; *) echo '{"error": "no include/pal_specs.h"}';; esac > "$o/diagnostics.json"\n`, { mode: 0o755 });
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "src", "include");
  git(project, "commit", "-q", "-m", "init");
  const run = () => tool("pulse-c", "mutate", "--kind", "spec", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "src/ring.c");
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
  // A relative link that stays inside the snapshot leads out of a tree copied from it. Windows makes it a link for a file,
  // since its target isn't there when it is made, and can't open that link to a folder, which a check's sh follows all
  // the same: there mutate can't tell where it leads, and refuses it as such.
  await symlink(join("..", "snapshot", "src"), join(project, "crate"));
  await assert.rejects(run("grep -qF 'x + 1' crate/lib.rs"), process.platform === "win32" ? /crate is a link mutate can't follow to its end in the project's copy/ : /crate is a link out of the project's copy/);
});

// A link whose end can't be read, as a loop's can't, may lead anywhere, so it is refused as one that leads out.
test("mutate refuses the backend's own check when the copy holds a link it can't follow to its end", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  await symlink("loop-b", join(project, "loop-a"));
  await symlink("loop-a", join(project, "loop-b"));
  await assert.rejects(mutateWith({ line: "grep -qF 'x + 1' src/lib.rs" }, "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "src/lib.rs"),
    /loop-[ab] is a link mutate can't follow to its end in the project's copy/);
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

/**
 * A folder holding a `dotnet` that answers `--version` with `sdk`, in any folder, and `msbuild` with the Compile items
 * `compile` of a project that references pal-csharp's annotations, writing the folder it ran in to `msbuild-folder`
 * beside it.
 */
async function standInDotnet(dir: string, sdk: string, compile: readonly string[]): Promise<string> {
  const bin = join(dir, "dotnet-bin");
  await mkdir(bin, { recursive: true });
  const items = JSON.stringify({ Items: { Compile: compile.map(file => ({ FullPath: file })), PackageReference: [{ Identity: "Pal.Annotations" }] } });
  // Git for Windows' sh names the folder the Windows way with pwd -W; elsewhere pwd has no -W.
  writeStandIn(join(bin, "dotnet"), `#!/bin/sh\ncase "$1" in --version) echo ${JSON.stringify(sdk)};; msbuild) { pwd -W 2>/dev/null || pwd -P; } > '${join(dir, "msbuild-folder")}'; printf '%s\\n' '${items}';; *) exit 1;; esac\n`);
  return bin;
}

// palcs compiles only the files it's given: a unit's sources are its project's Compile items, and its SPOTs are translated
// beside them, never a test of the runner's own. A weakened Ensures verifies against the code, and only the SPOT kills it.
test("pulse-csharp's own check covers the unit's project and its SPOTs, never another test, so a SPOT kills a weakened contract", { skip: process.platform === "win32" && "palcs runs only on the pinned SDK in pdd-kit's tools folder, which pdd-kit installs on no Windows machine, as pal-csharp has no Windows build" }, async t => {
  const dir = await folder(t);
  // The pinned SDK where pdd-setup installs it, the only dotnet palcs runs on: it runs the palcs.dll it is given as a script.
  const tools = join(dir, "tools");
  const sdk = join(tools, palcsSdkPin.tool, palcsSdkPin.version);
  await mkdir(sdk, { recursive: true });
  writeStandIn(join(sdk, "dotnet"), `#!/bin/sh\ncase "$1" in --list-sdks) echo "${palcsSdkPin.version} [${sdk}/sdk]";; --version) echo ${palcsSdkPin.version};; *) dll="$1"; shift; exec sh "$dll" "$@";; esac\n`);
  await writeFile(join(sdk, sdkInstalledMark), "");
  setVariables(t, { PDD_KIT_TOOLS_HOME: tools });
  const project = join(dir, "project");
  for (const folder of ["src", "Counter.Tests"]) await mkdir(join(project, folder), { recursive: true });
  await writeFile(join(project, "src", "App.csproj"), "<Project Sdk=\"Microsoft.NET.Sdk\" />\n");
  await writeFile(join(project, "src", "Counter.cs"), "static class Counter {\n  [Requires(\"x < 100\")]\n  [Ensures(\"Result == x + 1\")]\n  public static int Inc(int x) => Step.One(x);\n}\n");
  await writeFile(join(project, "src", "Step.cs"), "static class Step {\n  public static int One(int x) => x + 1;\n}\n");
  await writeFile(join(project, "Counter.Tests", "CounterTests.cs"), "using Xunit;\npublic class CounterTests { [Fact] public void Inc() => Assert.Equal(2, Counter.Inc(1)); }\n");
  await writeFile(join(project, "Counter.Tests", "CounterSpots.cs"), "public class CounterSpots { public static void pdd_spot_inc() => Pal.Assert(Counter.Inc(1) == 2); }\n");
  // pal-csharp where pdd-setup vendors it: a palcs that compiles Counter.cs only beside Step.cs, refuses an xunit file and
  // an Ensures it can't read (x - 1), and writes a module that F* fails unless Inc keeps its Requires, and its Ensures
  // through the SPOT.
  const vendored = join(project, ".pdd-kit", "vendor", "pal-csharp");
  await mkdir(join(vendored, ".git"), { recursive: true });
  await writeFile(join(vendored, ".git", "HEAD"), `${palcsPin.version}\n`);
  setVariables(t, { PDD_KIT_PALCS_HOME: vendored });
  const palcs = join(vendored, "src", "Pal.Tool", "bin", "Debug", "net10.0");
  await mkdir(palcs, { recursive: true });
  await writeFile(join(palcs, "palcs"), "#!/bin/sh\necho \"palcs's own launcher ran\" >&2\nexit 99\n", { mode: 0o755 });
  await writeFile(join(palcs, "palcs.dll"), [
    "#!/bin/sh",
    'mkdir -p "$2" && echo \'{}\' > "$2/diagnostics.json"',
    'case " $* " in *" src/Step.cs "*) ;; *) echo "error CS0103: The name \'Step\' does not exist"; exit 1;; esac',
    'case " $* " in *CounterTests.cs*) echo "error CS0246: The type or namespace name \'Xunit\' could not be found"; exit 1;; esac',
    'case " $* " in *alias/*) echo "error CS0101: The namespace already contains a definition for \'Counter\'"; exit 1;; esac',
    "if grep -qF 'Result == x - 1' src/Counter.cs; then echo \"error PAL0001: can't translate the Ensures\"; exit 1; fi",
    "v=verified; grep -qF 'x < 100' src/Counter.cs || v=fails",
    'case " $* " in *Spots.cs*) grep -qF \'Result == x + 1\' src/Counter.cs || v=fails;; esac',
    'echo "$v" > "$2/Counter.fst"',
    "",
  ].join("\n"), { mode: 0o755 });
  await mkdir(join(vendored, "tools", "fstar", "bin"), { recursive: true });
  await writeFile(join(vendored, "tools", "fstar", "bin", "fstar.exe"), '#!/bin/sh\nfor f; do :; done\ngrep -qx verified "$f"\n', { mode: 0o755 });
  const out = join(dir, "out.json");
  // A mutated file named again as an --input under another name, through a link of the project's own, is one file.
  await symlink("src", join(project, "alias"));
  const run = (bin: string) => withPath(bin, () => tool("pulse-csharp", "mutate", "--kind", "spec", "--root", project, "--work", join(dir, "work"), "--out", out,
    "--input", "Counter.Tests/CounterSpots.cs", "--input", "Counter.Tests/CounterTests.cs", "--input", "alias/Counter.cs", "src/Counter.cs"));
  const passed = await run(await standInDotnet(join(dir, "good"), palcsSdkPin.version, [join(project, "src", "Counter.cs"), join(project, "src", "Step.cs")]));
  assert.equal(passed.code, 0, passed.err);
  // MSBuild reads the project in its own folder, where the project's global.json picks the SDK its build uses, and mutate
  // names that SDK.
  assert.equal(await realpath((await readFile(join(dir, "good", "msbuild-folder"), "utf8")).trim()), await realpath(join(project, "src")));
  assert.match(passed.out, new RegExp(`\\nSources: the Compile items of src/App\\.csproj, evaluated in its folder by \\.NET SDK ${palcsSdkPin.version.replaceAll(".", "\\.")}, the SDK dotnet selects in that folder\\.\\n`));
  const report = JSON.parse(await readFile(out, "utf8")) as { check: string; mutants: { after: string; outcome: string }[] };
  assert.ok(report.check.includes("palcs -o \"$w/out\" src/Counter.cs src/Step.cs Counter.Tests/CounterSpots.cs "), report.check);
  assert.ok(report.mutants.some(({ after }) => after.includes("Ensures")), "the Ensures has mutants");
  const unread = [["[Ensures(\"Result == x - 1\")]", "unviable"]];
  assert.deepEqual(report.mutants.filter(({ outcome }) => outcome !== "killed").map(({ after, outcome }) => [after.trim(), outcome]), unread, "each the check judged, the Ensures' included, is killed; the one palcs can't read is unviable");
  // No 10.0 SDK, or no Compile item: it stops before anything is copied. With no SDK in the tools folder, the SDK
  // checked is PATH's dotnet's.
  setVariables(t, { PDD_KIT_TOOLS_HOME: join(dir, "no-tools") });
  for (const [name, sdks, compile, says] of [["old", "8.0.100", [join(project, "src", "Counter.cs")], new RegExp(`\\.NET SDK ${palcsSdkPin.version.replaceAll(".", "\\.")} exactly`)], ["empty", palcsSdkPin.version, [], /with no Compile item outside obj and bin/]] as const) {
    await rm(join(dir, "work"), { recursive: true, force: true });
    const refused = await run(await standInDotnet(join(dir, name), sdks, compile));
    assert.equal(refused.code, 1, refused.out);
    assert.match(refused.err, says);
    assert.equal(existsSync(join(dir, "work")), false, "nothing is copied");
  }
  setVariables(t, { PDD_KIT_TOOLS_HOME: tools });
  // A SPOT the unit's project compiles is translated with it, as the CI step translates that project, with no --input.
  await writeFile(join(project, "src", "InlineSpots.cs"), "public class InlineSpots { public static void pdd_spot_inc() => Pal.Assert(Counter.Inc(1) == 2); }\n");
  await rm(join(dir, "work"), { recursive: true, force: true });
  const inline = await withPath(await standInDotnet(join(dir, "inline"), palcsSdkPin.version, [join(project, "src", "Counter.cs"), join(project, "src", "Step.cs"), join(project, "src", "InlineSpots.cs")]),
    () => tool("pulse-csharp", "mutate", "--kind", "spec", "--root", project, "--work", join(dir, "work"), "--out", out, "src/Counter.cs"));
  assert.equal(inline.code, 0, inline.err);
  const inlined = JSON.parse(await readFile(out, "utf8")) as { check: string; mutants: { after: string; outcome: string }[] };
  assert.ok(inlined.check.includes("palcs -o \"$w/out\" src/Counter.cs src/Step.cs src/InlineSpots.cs "), inlined.check);
  assert.deepEqual(inlined.mutants.filter(({ outcome }) => outcome !== "killed").map(({ after, outcome }) => [after.trim(), outcome]), unread, "the project's own SPOT kills the Ensures' mutants it reads");
  // A code run's prove leaves the SPOTs out: a SPOT pins a contract, never the code, and one of a test project would be
  // compiled where the project's own build never compiles it.
  await rm(join(dir, "work"), { recursive: true, force: true });
  const good = await standInDotnet(join(dir, "good"), palcsSdkPin.version, [join(project, "src", "Counter.cs"), join(project, "src", "Step.cs")]);
  const code = await withPath(good, () => tool("pulse-csharp", "mutate", "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", out, "--input", "Counter.Tests/CounterSpots.cs", "src/Counter.cs"));
  const proved = code.err.split("\n").find(line => line.includes("palcs -o \"$w/out\""));
  assert.ok(proved !== undefined && proved.includes(" src/Counter.cs src/Step.cs") && !code.err.includes("CounterSpots"), `${code.out}${code.err}`);
  // A SPOT the project compiles stays among its Compile items, in a code run too, though --input names it as well.
  await rm(join(dir, "work"), { recursive: true, force: true });
  const compiled = await standInDotnet(join(dir, "compiled"), palcsSdkPin.version, [join(project, "src", "Counter.cs"), join(project, "src", "Step.cs"), join(project, "src", "InlineSpots.cs")]);
  const inlineCode = await withPath(compiled, () => tool("pulse-csharp", "mutate", "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", out, "--input", "src/InlineSpots.cs", "src/Counter.cs"));
  const inlineProved = inlineCode.err.split("\n").find(line => line.includes("palcs -o \"$w/out\""));
  assert.ok(inlineProved !== undefined && inlineProved.includes(" src/Counter.cs src/Step.cs src/InlineSpots.cs"), `${inlineCode.out}${inlineCode.err}`);
  // And a spec run, the SPOT named through the project's own link to its folder (alias → src): one file, translated once.
  await rm(join(dir, "work"), { recursive: true, force: true });
  const aliased = await withPath(compiled, () => tool("pulse-csharp", "mutate", "--kind", "spec", "--root", project, "--work", join(dir, "work"), "--out", out, "--input", "alias/InlineSpots.cs", "src/Counter.cs"));
  assert.equal(aliased.code, 0, `${aliased.out}${aliased.err}`);
  const aliasedReport = JSON.parse(await readFile(out, "utf8")) as { check: string };
  assert.ok(aliasedReport.check.includes(" src/Counter.cs src/Step.cs src/InlineSpots.cs ") && !aliasedReport.check.includes("alias/InlineSpots.cs"), aliasedReport.check);
  // dotnet never reads a project file that leads out of the project.
  await mkdir(join(dir, "elsewhere"));
  await writeFile(join(dir, "elsewhere", "App.csproj"), "<Project Sdk=\"Microsoft.NET.Sdk\" />\n");
  await rm(join(project, "src", "App.csproj"));
  await symlink(join(dir, "elsewhere", "App.csproj"), join(project, "src", "App.csproj"));
  const linked = await run(good);
  assert.equal(linked.code, 1, linked.out);
  assert.match(linked.err, /src\/App\.csproj leads out of the project/);
});

// pulse-c's check keeps each list of files one name a line, as git gives it with -z, so each file reaches PAL as one
// argument: a name with a space, one git would quote, and one that starts with - (as ./-…, never an option).
test("pulse-c's own check passes each source and SPOT to PAL as one argument, whatever its name", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  for (const folder of ["src", "tests"]) await mkdir(join(project, folder), { recursive: true });
  await writeFile(join(project, "src", "ring.h"), "#include \"pal.h\"\nint inc(int x) _ensures(return == x + 1);\n");
  await writeFile(join(project, "src", "my ring.c"), "#include \"ring.h\"\nint twice(int x) _ensures(return == x + x) { return x + x; }\n");
  await writeFile(join(project, "tests", "café spots.c"), "#include \"../src/ring.h\"\n// pdd_spot\nvoid spot(void) { assert(inc(1) == 2); }\n");
  await writeFile(join(project, "-spots.c"), "#include \"src/ring.h\"\n// pdd_spot\nvoid spot2(void) { assert(inc(2) == 3); }\n");
  // A quoted include's name ends at its quote, so a > in it is part of the name. Windows allows no > in a file's name.
  const greater = process.platform !== "win32";
  if (greater) {
    await writeFile(join(project, "src", "odd>ring.h"), "#include \"pal.h\"\nint dec(int x) _ensures(return == x - 1);\n");
    await writeFile(join(project, "tests", "gt_spots.c"), "#include \"../src/odd>ring.h\"\n// pdd_spot\nvoid spot3(void) { assert(dec(2) == 1); }\n");
  }
  const log = join(dir, "pal.log");
  const pal = join(project, ".pdd-kit", "vendor", "pal", "target", "debug");
  await mkdir(pal, { recursive: true });
  await writeFile(join(pal, "pal"), `#!/bin/sh\no=""; for a; do [ "\${p:-}" = --outdir ] && o="$a"; p="$a"; done\n[ -z "$o" ] || { mkdir -p "$o"; echo '{}' > "$o/diagnostics.json"; }\nfor a; do printf '[%s]' "$a"; done >> '${log}'\necho >> '${log}'\n`, { mode: 0o755 });
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "--", "src", "tests", "-spots.c");
  git(project, "commit", "-q", "-m", "init");
  const ran = await tool("pulse-c", "mutate", "--kind", "spec", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "src/my ring.c");
  assert.equal(ran.code, 0, ran.err);
  const runs = (await readFile(log, "utf8")).split("\n");
  assert.ok(runs.some(run => run.endsWith("[src/my ring.c]")), "the source, one argument");
  assert.ok(runs.some(run => run.endsWith("[tests/café spots.c]")), "the SPOT git would quote, as it is named");
  assert.ok(runs.some(run => run.endsWith("[./-spots.c]")), "the SPOT whose name starts with -, never an option");
  assert.ok(!greater || runs.some(run => run.endsWith("[tests/gt_spots.c]")), "the SPOT that includes a header with > in its name");
  assert.ok(!runs.some(run => run.includes("[src/my]") || run.includes("\\")), "no name in parts, nor git's quoting");
  // A code run's prove leaves out the --input SPOTs, and still verifies the SPOTs it finds itself, as the CI step does.
  await writeFile(log, "");
  await tool("pulse-c", "mutate", "--kind", "code", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "src/my ring.c");
  assert.ok((await readFile(log, "utf8")).split("\n").some(run => run.endsWith("[tests/café spots.c]")), "the tracked SPOT, in a code run too");
});

// PAL translates a SPOT alone with the library's header, as the CI step does, and never a test's main: a weakened
// _ensures verifies against the code, and only the SPOT kills it. A header names no C, so its check finds the C that
// includes it.
/**
 * A stand-in for the clang PAL is built with, where pdd-setup vendors PAL under `project`: with -H it prints on stderr
 * each quoted header the file includes, looked for beside it, then in each -I folder, as `. <path>`.
 */
/**
 * A folder holding a stand-in `fstar.exe`, the one pulse-c's check runs on each module PAL wrote: it proves a module
 * whose text is `verified` and fails any other, as F* fails a contract the code or a SPOT breaks.
 */
async function standInFStar(dir: string): Promise<string> {
  const bin = join(dir, "fstar-bin");
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, "fstar.exe"), '#!/bin/sh\nfor f; do :; done\ngrep -qx verified "$f"\n', { mode: 0o755 });
  return bin;
}

async function standInPalClang(project: string): Promise<void> {
  const bin = join(project, ".pdd-kit", "vendor", "pal", "target", "llvm-23-bin");
  await mkdir(bin, { recursive: true });
  writeStandIn(join(bin, "clang"), [
    "#!/bin/sh",
    // The driver's -### is clang's own, which tells the file a command compiles from an option's operand.
    'case " $* " in *" -### "*) exec clang "$@";; esac',
    'f=""; dirs=""',
    'while [ $# -gt 0 ]; do case "$1" in (-I) dirs="$dirs $2"; shift;; (--include) shift;; (-*) ;; (*) f="$1";; esac; shift; done',
    'for n in $(sed -n \'s/^#include "\\(.*\\)"/\\1/p\' "$f"); do for dir in "${f%/*}" $dirs; do [ -e "$dir/$n" ] && { echo ". $dir/$n" >&2; break; }; done; done',
    "",
  ].join("\n"));
}

test("pulse-c's own check verifies the SPOTs alone, never a test's main, so a SPOT kills a weakened contract, a header's too", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  for (const folder of ["src", "tests", "include"]) await mkdir(join(project, folder), { recursive: true });
  await writeFile(join(project, "include", "ring.h"), "#include \"pal.h\"\nint inc(int x) _requires(x < 100) _ensures(return == x + 1);\n");
  await writeFile(join(project, "src", "ring.c"), "#include \"ring.h\"\nint inc(int x) { return x - 1 + 2; }\n");
  await writeFile(join(project, "tests", "ring_test.c"), "#include <assert.h>\n#include \"ring.h\"\nint main(void) { assert(inc(1) == 2); return 0; }\n");
  await writeFile(join(project, "tests", "ring_spots.c"), "#include \"ring.h\"\n// pdd_spot: one comes back as two\nvoid spot_inc_one(void) { assert(inc(1) == 2); }\n");
  // PAL where pdd-setup vendors it: a pal that refuses a test's main and a SPOT beside the sources, and writes a module
  // that F* proves only while ring.c keeps its code, and the SPOT only while the header keeps its _ensures.
  const pal = join(project, ".pdd-kit", "vendor", "pal", "target", "debug");
  await mkdir(pal, { recursive: true });
  await writeFile(join(pal, "pal"), [
    "#!/bin/sh",
    'o=""; for a; do [ "${p:-}" = --outdir ] && o="$a"; p="$a"; done',
    '[ -n "$o" ] || exit 0',
    'mkdir -p "$o"; echo \'{}\' > "$o/diagnostics.json"',
    'case " $* " in *ring_test.c*) echo \'{"main": "a call to inc, which a specification cannot make"}\' > "$o/diagnostics.json"; exit 0;; esac',
    'case " $* " in *alias/*) echo \'{"inc": "defined twice"}\' > "$o/diagnostics.json"; exit 0;; esac',
    'case " $* " in *ring_spots.c*" src/ring.c"*|*" src/ring.c"*ring_spots.c*) echo \'{"spot": "translated beside the sources"}\' > "$o/diagnostics.json"; exit 0;; esac',
    "v=verified",
    'case " $* " in *" src/ring.c "*) grep -qF \'return x - 1 + 2;\' src/ring.c || v=fails;; esac',
    'case " $* " in *ring_spots.c*) grep -qF \'int inc(int x) _requires(x < 100) _ensures(return == x + 1);\' include/ring.h || v=fails;; esac',
    'echo "$v" > "$o/Ring.fst"',
    "",
  ].join("\n"), { mode: 0o755 });
  await standInPalClang(project);
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "include", "src", "tests");
  git(project, "commit", "-q", "-m", "init");
  const out = join(dir, "out.json");
  const fstar = await standInFStar(dir);
  const run = (...args: string[]) => withPath(fstar, () => tool("pulse-c", "mutate", "--root", project, "--work", join(dir, "work"), "--out", out, ...args));
  // A mutated file named again as an --input under another name, through a link of the project's own, is one file.
  await symlink("src", join(project, "alias"));
  for (const args of [["--input", "tests/ring_spots.c", "--input", "tests/ring_test.c", "src/ring.c"], ["--input", "src/ring.c", "include/ring.h"], ["--input", "alias/ring.c", "src/ring.c"]]) {
    const ran = await run("--kind", "spec", ...args);
    assert.equal(ran.code, 0, `${args.join(" ")}: ${ran.err}`);
    const report = JSON.parse(await readFile(out, "utf8")) as { mutants: { after: string; outcome: string }[] };
    assert.ok(report.mutants.length > 0, args.join(" "));
    assert.deepEqual(report.mutants.filter(({ outcome }) => outcome !== "killed"), [], `${args.join(" ")}: the SPOT kills each`);
  }
});

// PAL refusing to translate a mutant (it exits 0 and writes its errors in diagnostics.json) is no contract checked: the
// check exits 125 for it, and mutate counts it unviable, never killed.
test("pulse-c's own check exits 125 when PAL refuses to translate a mutant, so mutate counts it unviable, and a failing check still kills", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  for (const folder of ["src", "tests", "include"]) await mkdir(join(project, folder), { recursive: true });
  await writeFile(join(project, "include", "ring.h"), "#include \"pal.h\"\nint inc(int x) _requires(x < 100) _ensures(return == x + 1);\n");
  await writeFile(join(project, "src", "ring.c"), "#include \"ring.h\"\nint inc(int x) { return x + 1; }\n");
  await writeFile(join(project, "tests", "ring_spots.c"), "#include \"ring.h\"\n// pdd_spot: one comes back as two\nvoid spot_inc_one(void) { assert(inc(1) == 2); }\n");
  // PAL can't read the header once its + is a -: it says so in diagnostics.json, as the pinned PAL does for an error, and
  // exits 0. For any other change to the header, it writes a module that F* fails.
  const pal = join(project, ".pdd-kit", "vendor", "pal", "target", "debug");
  await mkdir(pal, { recursive: true });
  await writeFile(join(pal, "pal"), [
    "#!/bin/sh",
    'o=""; for a; do [ "${p:-}" = --outdir ] && o="$a"; p="$a"; done',
    '[ -n "$o" ] || exit 0',
    'mkdir -p "$o"; echo \'{}\' > "$o/diagnostics.json"',
    'if grep -qF \'return == x - 1\' include/ring.h; then echo \'{"include/ring.h": [{"severity": 1, "message": "unreadable"}]}\' > "$o/diagnostics.json"; exit 0; fi',
    // And PAL panics (exit 101) once the requires reads x <= 100: a crash on the files, which judges no contract either.
    'if grep -qF \'_requires(x <= 100)\' include/ring.h; then echo "thread \'main\' panicked" >&2; exit 101; fi',
    "v=verified; grep -qF 'int inc(int x) _requires(x < 100) _ensures(return == x + 1);' include/ring.h || v=fails",
    'echo "$v" > "$o/Ring.fst"',
    "",
  ].join("\n"), { mode: 0o755 });
  await standInPalClang(project);
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "include", "src", "tests");
  git(project, "commit", "-q", "-m", "init");
  const out = join(dir, "out.json");
  const ran = await withPath(await standInFStar(dir), () => tool("pulse-c", "mutate", "--kind", "spec", "--root", project, "--work", join(dir, "work"), "--out", out, "--input", "tests/ring_spots.c", "--input", "src/ring.c", "include/ring.h"));
  assert.equal(ran.code, 0, ran.err);
  const report = JSON.parse(await readFile(out, "utf8")) as { unviable: number; mutants: { after: string; outcome: string }[] };
  assert.deepEqual(report.mutants.filter(({ outcome }) => outcome !== "killed").map(({ after, outcome }) => [after.trim(), outcome]), [
    ["int inc(int x) _requires(x <= 100) _ensures(return == x + 1);", "unviable"],
    ["int inc(int x) _requires(x < 100) _ensures(return == x - 1);", "unviable"],
  ]);
  assert.equal(report.unviable, 2);
  assert.ok(report.mutants.filter(({ outcome }) => outcome === "killed").length >= 3, "the mutants PAL translates are judged by F*, and killed");
});

// A C file that includes a header the unit names, by another name that is the same file (include/ring.h → ring_impl.h),
// is one of its sources: the SPOT alone reads the header, and a mutant that strengthens its contract then survives.
test("pulse-c's own check takes as a source a C file that includes the unit's header through a link to it", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  for (const folder of ["src", "tests", "include"]) await mkdir(join(project, folder), { recursive: true });
  await writeFile(join(project, "include", "ring_impl.h"), "#include \"pal.h\"\nint inc(int x) _requires(x < 100) _ensures(return > x && return <= x + 1);\n");
  await symlink("ring_impl.h", join(project, "include", "ring.h"));
  await writeFile(join(project, "src", "ring.c"), "#include \"ring.h\"\nint inc(int x) { return x + 1; }\n");
  await writeFile(join(project, "tests", "ring_spots.c"), "#include \"ring.h\"\n// pdd_spot: incrementing 3 gives 4.\nvoid spot_inc_three(void) { assert(inc(3) == 4); }\n");
  const log = join(dir, "pal.log");
  const pal = join(project, ".pdd-kit", "vendor", "pal", "target", "debug");
  await mkdir(pal, { recursive: true });
  await writeFile(join(pal, "pal"), `#!/bin/sh\no=""; for a; do [ "\${p:-}" = --outdir ] && o="$a"; p="$a"; done\n[ -z "$o" ] || { mkdir -p "$o"; echo '{}' > "$o/diagnostics.json"; }\nfor a; do printf '[%s]' "$a"; done >> '${log}'\necho >> '${log}'\n`, { mode: 0o755 });
  await standInPalClang(project);
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "src", "tests", "include");
  git(project, "commit", "-q", "-m", "init");
  const ran = await tool("pulse-c", "mutate", "--kind", "spec", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), "--input", "tests/ring_spots.c", "include/ring_impl.h");
  assert.equal(ran.code, 0, ran.err);
  const runs = (await readFile(log, "utf8")).split("\n");
  assert.ok(runs.some(run => run.endsWith("[src/ring.c]") && !run.includes("ring_spots")), "src/ring.c is translated as the header's source");
});

/**
 * Runs a backend's argv, an sh script, as pdd-kit runs a backend's own command line: in the sh `shProgram` selects,
 * through the door every program starts by, which on Windows gives Git for Windows' sh the script whole (`launchArgs`).
 */
function launched(argv: readonly string[], cwd: string, env: NodeJS.ProcessEnv) {
  return spawnProgramSync(programAt(shProgram(process.platform, env)!), argv.slice(1), { cwd, encoding: "utf8", env });
}

// PAL compiles each file with the flags of the nearest compilation database above it, as clang's autoDetectFromSource
// finds one, in the folder its command runs in: the header check's preprocessor does too, so a header found only through
// a database's -I is one PAL reads.
test("pulse-c's own check reads a header found only through a compilation database's -I, as PAL does", async t => {
  // The project by its real path, which a database's command names its files by, as PAL's absolute input is.
  const dir = await realpath(await folder(t));
  const project = join(dir, "project");
  for (const folder of ["src", "gen"]) await mkdir(join(project, folder), { recursive: true });
  // The header the build makes, which git doesn't track, so only the database's -I gen finds it.
  await writeFile(join(project, "gen", "ring.h"), "#include \"pal.h\"\nint inc(int x) _ensures(return == x + 1);\n");
  await writeFile(join(project, "src", "ring.c"), "#include \"ring.h\"\nint inc(int x) { return x + 1; }\n");
  const pal = join(project, ".pdd-kit", "vendor", "pal", "target", "debug");
  await mkdir(pal, { recursive: true });
  await writeFile(join(pal, "pal"), "#!/bin/sh\no=\"\"; for a; do [ \"${p:-}\" = --outdir ] && o=\"$a\"; p=\"$a\"; done\n[ -z \"$o\" ] || { mkdir -p \"$o\"; echo '{}' > \"$o/diagnostics.json\"; }\n", { mode: 0o755 });
  await standInPalClang(project);
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "src");
  git(project, "commit", "-q", "-m", "init");
  const check = (registry.find(backend => backend.id === "pulse-c")!.commands.check({ name: "Ring", language: "c", source: "src/ring.c::inc", files: ["src/ring.c", "gen/ring.h"] })).argv;
  const run = () => launched(check, project, { ...process.env, PDD_KIT_PAL_HOME: "" });
  const without = run();
  assert.notEqual(without.status, 0, "with no database, nothing finds gen/ring.h");
  // Its command runs in build/, as a build folder's database has it, so its -I and its file are from there.
  await mkdir(join(project, "build"));
  await writeFile(join(project, "compile_commands.json"), JSON.stringify([{ directory: join(project, "build"), file: join(project, "src", "ring.c"), arguments: ["cc", "-I", "../gen", "-c", join(project, "src", "ring.c"), "-o", "ring.o"] }]));
  const withDatabase = run();
  assert.equal(withDatabase.status, 0, `${withDatabase.stdout}${withDatabase.stderr}`);
  // A file whose name starts with -, which the check passes as ./-ring2.c, is the database's ../-ring2.c all the same.
  await writeFile(join(project, "-ring2.c"), "#include \"ring.h\"\nint inc2(int x) { return x + 2; }\n");
  await writeFile(join(project, "compile_commands.json"), JSON.stringify([join(project, "src", "ring.c"), join(project, "-ring2.c")].map(file => ({ directory: join(project, "build"), file, arguments: ["cc", "-I", "../gen", "-c", file] }))));
  const dashed = registry.find(backend => backend.id === "pulse-c")!.commands.check({ name: "Ring", language: "c", source: "-ring2.c::inc2", files: ["-ring2.c", "gen/ring.h"] }).argv;
  const dashedRun = launched(dashed, project, { ...process.env, PDD_KIT_PAL_HOME: "" });
  assert.equal(dashedRun.status, 0, `${dashedRun.stdout}${dashedRun.stderr}`);
  // A database with no single command for the file is one PAL refuses, and so does the check.
  await writeFile(join(project, "compile_commands.json"), JSON.stringify([{ directory: project, file: "src/other.c", arguments: ["cc", "-c", "src/other.c"] }]));
  const unmatched = run();
  assert.notEqual(unmatched.status, 0);
  assert.match(unmatched.stderr, /has no entry for .*src[\\/]ring\.c, so PAL has no single command for it/);
  // PAL makes its input absolute as Rust's std::path::absolute does, with no `.` part and no repeated slash, so a database
  // that names the file by its absolute path is the one PAL reads for each such spelling of it, and so is the check.
  await writeFile(join(project, "compile_commands.json"), JSON.stringify([{ directory: join(project, "build"), file: join(project, "src", "ring.c"), arguments: ["cc", "-I", "../gen", "-c", join(project, "src", "ring.c")] }]));
  // On Windows also by its drive path, with \ for each separator, as the check's shell reads one with cygpath.
  for (const spelled of ["src/./ring.c", "././src/ring.c", "src//ring.c", `${project}/src/./ring.c`, ...process.platform === "win32" ? [`${project}\\src\\.\\ring.c`] : []]) {
    const argv = registry.find(backend => backend.id === "pulse-c")!.commands.check({ name: "Ring", language: "c", source: `${spelled}::inc`, files: [spelled, "gen/ring.h"] }).argv;
    const ran = launched(argv, project, { ...process.env, PDD_KIT_PAL_HOME: "" });
    assert.equal(ran.status, 0, `${spelled}: ${ran.stdout}${ran.stderr}`);
  }
  // A command that names the file from its own folder, as ../src/ring.c, is one clang compiles under that name, and PAL
  // keeps nothing of a file clang names any other way than as the absolute path PAL is given: the check stops, as the
  // trust account does, though the database's entry is the file's.
  await writeFile(join(project, "compile_commands.json"), JSON.stringify([{ directory: join(project, "build"), file: "../src/ring.c", arguments: ["cc", "-I", "../gen", "-c", "../src/ring.c"] }]));
  const relative = run();
  assert.notEqual(relative.status, 0, "a command that names the file relatively stops the check");
  // The reader finds no word that spells the file as PAL's input, before any clang runs on the command.
  assert.match(relative.stderr, /command for \S*src[\\/]ring\.c can't be read as PAL reads it: its words never spell \S*src[\\/]ring\.c as the absolute path PAL is given/);
  assert.match(relative.stderr, /PAL translates none of src\/ring\.c with the command its compilation database gives/);
  // Only clang's driver tells the file a command compiles from an option's operand that names the same file: a command
  // whose -include names ring.c and that compiles other.c stops the check, and so does one that names ring.c twice.
  await writeFile(join(project, "src", "other.c"), "int other(void) { return 0; }\n");
  await writeFile(join(project, "compile_commands.json"), JSON.stringify([{ directory: join(project, "build"), file: join(project, "src", "ring.c"), arguments: ["cc", "-I", "../gen", "-include", join(project, "src", "ring.c"), "-c", join(project, "src", "other.c")] }]));
  const operand = run();
  assert.notEqual(operand.status, 0, "an -include that names the file is never the file it compiles");
  assert.match(operand.stderr, /compiles \S*src[\\/]other\.c, and PAL translates none of a file/);
  await writeFile(join(project, "compile_commands.json"), JSON.stringify([{ directory: join(project, "build"), file: join(project, "src", "ring.c"), arguments: ["cc", "-I", "../gen", "-include", join(project, "src", "ring.c"), "-c", join(project, "src", "ring.c")] }]));
  const twice = run();
  assert.notEqual(twice.status, 0, "a file named by an option's operand too can't be taken out of the command alone");
  assert.match(twice.stderr, /spell \S*src[\\/]ring\.c 2 times, so the file it compiles can't be told from an option's operand/);
  // A command that reads words from an argument file stops the check before any clang runs on it: a clang that would
  // run leaves its mark beside itself.
  const clangLog = join(project, ".pdd-kit", "vendor", "pal", "target", "llvm-23-bin", "clang.log");
  writeStandIn(join(project, ".pdd-kit", "vendor", "pal", "target", "llvm-23-bin", "clang"), "#!/bin/sh\necho ran >> \"$0.log\"\nexit 1\n");
  await writeFile(join(project, "build", "flags.rsp"), "-I ../gen\n");
  await writeFile(join(project, "compile_commands.json"), JSON.stringify([{ directory: join(project, "build"), file: join(project, "src", "ring.c"), arguments: ["cc", "@flags.rsp", "-c", join(project, "src", "ring.c")] }]));
  const indirect = run();
  assert.notEqual(indirect.status, 0, "an argument file stops the check");
  assert.match(indirect.stderr, /can't be read as PAL reads it: it reads words from the argument file @flags\.rsp/);
  assert.equal(existsSync(clangLog), false, "no clang runs on a command the check refuses");
  // compile_flags.txt alike: an argument file there stops the header check before any clang runs.
  await rm(join(project, "compile_commands.json"));
  await writeFile(join(project, "flags.rsp"), "-I gen\n");
  await writeFile(join(project, "compile_flags.txt"), "@flags.rsp\n");
  const flagsFile = run();
  assert.notEqual(flagsFile.status, 0, "an argument file in compile_flags.txt stops the check");
  assert.match(flagsFile.stderr, /can't be read as PAL reads it: it reads words from the argument file @flags\.rsp/);
  assert.equal(existsSync(clangLog), false, "no clang runs on a compile_flags.txt the check refuses");
  // And so with no header to probe: the check reads the database of every source before PAL runs.
  const headerless = registry.find(backend => backend.id === "pulse-c")!.commands.check({ name: "Ring", language: "c", source: "src/ring.c::inc", files: ["src/ring.c"] }).argv;
  const noHeader = launched(headerless, project, { ...process.env, PDD_KIT_PAL_HOME: "" });
  assert.notEqual(noHeader.status, 0, "an argument file in compile_flags.txt stops a check with no header to probe");
  assert.match(noHeader.stderr, /can't be read as PAL reads it: it reads words from the argument file @flags\.rsp/);
  assert.equal(existsSync(clangLog), false, "no clang runs on it");
});

// The check reads each compilation database once, into a copy of its own, and its header probe takes the command it
// checked from that copy. PAL reads the project's database itself, so the check stops unless that file is still the very
// one it read, by its bytes and its identity, right before and right after each PAL run.
test("pulse-c's check reads a compilation database once, and stops when the project's file is rewritten between its reading and PAL's run or during it", { skip: process.platform === "win32" && "the stand-in node and PAL are scripts with a #! line" }, async t => {
  // The project by its real path, which a database's command names its files by, as PAL's absolute input is.
  const dir = await realpath(await folder(t));
  const project = join(dir, "project");
  for (const sub of ["src", "gen", "build"]) await mkdir(join(project, sub), { recursive: true });
  await writeFile(join(project, "gen", "ring.h"), "#include \"pal.h\"\nint inc(int x) _ensures(return == x + 1);\n");
  await writeFile(join(project, "src", "ring.c"), "#include \"ring.h\"\nint inc(int x) { return x + 1; }\n");
  const database = join(project, "compile_commands.json");
  const command = (flags: string[]) => JSON.stringify([{ directory: join(project, "build"), file: join(project, "src", "ring.c"), arguments: ["cc", ...flags, "-c", join(project, "src", "ring.c")] }]);
  // The checked database finds gen/ring.h through its -I; the rewritten one finds nothing.
  const checked = join(dir, "checked.json");
  const rewritten = join(dir, "rewritten.json");
  await writeFile(checked, command(["-I", "../gen"]));
  await writeFile(rewritten, command([]));
  const palLog = join(dir, "pal.log");
  const bin = join(project, ".pdd-kit", "vendor", "pal", "target", "debug");
  await mkdir(bin, { recursive: true });
  // A PAL that writes {} and logs each run, after running `during`, which can rewrite the database as PAL reads it.
  const standInPal = (during: string) => writeFile(join(bin, "pal"), `#!/bin/sh\necho ran >> '${palLog}'\n${during}\no=""; for a; do [ "\${p:-}" = --outdir ] && o="$a"; p="$a"; done\n[ -z "$o" ] || { mkdir -p "$o"; echo '{}' > "$o/diagnostics.json"; }\n`, { mode: 0o755 });
  await standInPalClang(project);
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "src");
  git(project, "commit", "-q", "-m", "init");
  const check = registry.find(backend => backend.id === "pulse-c")!.commands.check({ name: "Ring", language: "c", source: "src/ring.c::inc", files: ["src/ring.c", "gen/ring.h"] }).argv;
  const run = (path = process.env.PATH ?? "") => spawnSync(check[0]!, check.slice(1), { cwd: project, encoding: "utf8", env: { ...process.env, PATH: path, PDD_KIT_PAL_HOME: "" } });
  const fresh = async (during = "") => {
    await writeFile(database, await readFile(checked, "utf8"));
    await rm(palLog, { force: true });
    await standInPal(during);
  };
  const runs = async () => existsSync(palLog) ? (await readFile(palLog, "utf8")).trim().split("\n").length : 0;

  await fresh();
  const unchanged = run();
  assert.equal(unchanged.status, 0, `${unchanged.stdout}${unchanged.stderr}`);

  // Rewritten right after the check first reads it: a node first on PATH that runs the real one, then, once, puts the
  // rewritten database in place. The header probe still probes the command the check read, and PAL never runs.
  await fresh();
  const nodes = join(dir, "nodes");
  await mkdir(nodes);
  const once = join(dir, "rewritten-once");
  writeStandIn(join(nodes, "node"), `#!/bin/sh\n'${process.execPath}' "$@"; s=$?\n[ -e '${once}' ] || { : > '${once}'; cp '${rewritten}' '${database}'; }\nexit $s\n`);
  const between = run(`${nodes}${delimiter}${process.env.PATH ?? ""}`);
  assert.notEqual(between.status, 0, "a database rewritten after the check read it stops the check");
  assert.match(between.stderr, /compile_commands\.json isn't the file pulse-c's check read: its bytes differ/, between.stderr);
  assert.doesNotMatch(between.stderr, /PAL's preprocessor fails|is read by no C file/, "the header probe took the command the check read, not the rewritten one");
  assert.equal(await runs(), 0, "PAL never runs on a database other than the one the check read");

  // Rewritten while PAL runs: PAL read a file the check never read, so the check stops after it.
  await fresh(`cp '${rewritten}' '${database}'`);
  const during = run();
  assert.notEqual(during.status, 0, "a database rewritten while PAL runs stops the check");
  assert.match(during.stderr, /compile_commands\.json isn't the file pulse-c's check read: its bytes differ/, during.stderr);
  assert.equal(await runs(), 1);

  // Replaced by another file of the same bytes while PAL runs: what PAL read is still another file than the check's.
  await fresh(`cp '${database}' '${database}.new' && mv '${database}.new' '${database}'`);
  const replaced = run();
  assert.notEqual(replaced.status, 0, "a database replaced while PAL runs stops the check, whatever its bytes");
  assert.match(replaced.stderr, /compile_commands\.json isn't the file pulse-c's check read: it is another file/, replaced.stderr);
});

// PAL reads the database clang's autoDetectFromSource finds, the nearest one above the file, so the check also stops when
// that choice would change: a database appearing where the check found none, or a nearer one shadowing the one it read.
test("pulse-c's check stops when the database PAL would read for a file isn't the one it read: one that appears where it found none, or a nearer one", { skip: process.platform === "win32" && "the stand-in node and PAL are scripts with a #! line" }, async t => {
  const dir = await realpath(await folder(t));
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "ring.h"), "#include \"pal.h\"\nint inc(int x) _ensures(return == x + 1);\n");
  await writeFile(join(project, "src", "ring.c"), "#include \"ring.h\"\nint inc(int x) { return x + 1; }\n");
  const entry = join(dir, "entry.json");
  await writeFile(entry, JSON.stringify([{ directory: project, file: join(project, "src", "ring.c"), arguments: ["cc", "-c", join(project, "src", "ring.c")] }]));
  const palLog = join(dir, "pal.log");
  const bin = join(project, ".pdd-kit", "vendor", "pal", "target", "debug");
  await mkdir(bin, { recursive: true });
  const standInPal = (during: string) => writeFile(join(bin, "pal"), `#!/bin/sh\necho ran >> '${palLog}'\n${during}\no=""; for a; do [ "\${p:-}" = --outdir ] && o="$a"; p="$a"; done\n[ -z "$o" ] || { mkdir -p "$o"; echo '{}' > "$o/diagnostics.json"; }\n`, { mode: 0o755 });
  await standInPalClang(project);
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "src");
  git(project, "commit", "-q", "-m", "init");
  const check = registry.find(backend => backend.id === "pulse-c")!.commands.check({ name: "Ring", language: "c", source: "src/ring.c::inc", files: ["src/ring.c", "src/ring.h"] }).argv;
  const run = (path = process.env.PATH ?? "") => spawnSync(check[0]!, check.slice(1), { cwd: project, encoding: "utf8", env: { ...process.env, PATH: path, PDD_KIT_PAL_HOME: "" } });
  const runs = async () => existsSync(palLog) ? (await readFile(palLog, "utf8")).trim().split("\n").length : 0;

  // No database while the check looks, and one PAL finds as it runs.
  await standInPal(`cp '${entry}' '${join(project, "compile_commands.json")}'`);
  const appeared = run();
  assert.notEqual(appeared.status, 0, "a database that appears while PAL runs stops the check");
  assert.match(appeared.stderr, /PAL would read \S*compile_commands\.json for \S*src\/ring\.c, where pulse-c's check read none/, appeared.stderr);
  assert.equal(await runs(), 1);

  // The project's database, unchanged, and a nearer one beside the file put in place right after the check first reads
  // the project's: PAL would read the nearer one, so the check stops before PAL runs.
  await writeFile(join(project, "compile_commands.json"), await readFile(entry, "utf8"));
  await rm(palLog);
  await standInPal("");
  const nodes = join(dir, "nodes");
  await mkdir(nodes);
  const once = join(dir, "shadowed-once");
  writeStandIn(join(nodes, "node"), `#!/bin/sh\n'${process.execPath}' "$@"; s=$?\n[ -e '${once}' ] || { : > '${once}'; cp '${entry}' '${join(project, "src", "compile_commands.json")}'; }\nexit $s\n`);
  const shadowed = run(`${nodes}${delimiter}${process.env.PATH ?? ""}`);
  assert.notEqual(shadowed.status, 0, "a nearer database that shadows the one the check read stops the check");
  assert.match(shadowed.stderr, /PAL would read \S*src\/compile_commands\.json for \S*src\/ring\.c, where pulse-c's check read \S*project\/compile_commands\.json/, shadowed.stderr);
  assert.equal(await runs(), 0, "PAL never runs on a database other than the one the check read");
});

// The check reads a compilation database only as a regular file of at most databaseLimit bytes, opened without waiting
// on a writer: a FIFO at its name, or a file larger than that, stops the check at once, and nothing reads it whole.
test("pulse-c's check refuses a compilation database that isn't a regular file or holds more than it reads, and never waits on one", { skip: process.platform === "win32" && "a FIFO is POSIX's" }, async t => {
  const dir = await realpath(await folder(t));
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "ring.h"), "#include \"pal.h\"\nint inc(int x) _ensures(return == x + 1);\n");
  await writeFile(join(project, "src", "ring.c"), "#include \"ring.h\"\nint inc(int x) { return x + 1; }\n");
  const bin = join(project, ".pdd-kit", "vendor", "pal", "target", "debug");
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, "pal"), "#!/bin/sh\no=\"\"; for a; do [ \"${p:-}\" = --outdir ] && o=\"$a\"; p=\"$a\"; done\n[ -z \"$o\" ] || { mkdir -p \"$o\"; echo '{}' > \"$o/diagnostics.json\"; }\n", { mode: 0o755 });
  await standInPalClang(project);
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "src");
  git(project, "commit", "-q", "-m", "init");
  const check = registry.find(backend => backend.id === "pulse-c")!.commands.check({ name: "Ring", language: "c", source: "src/ring.c::inc", files: ["src/ring.c", "src/ring.h"] }).argv;
  const database = join(project, "compile_commands.json");
  const run = () => spawnSync(check[0]!, check.slice(1), { cwd: project, encoding: "utf8", env: { ...process.env, PDD_KIT_PAL_HOME: "" }, timeout: 60_000 });

  assert.equal(spawnSync("mkfifo", [database]).status, 0);
  const fifo = run();
  assert.equal(fifo.signal, null, "the check never waits on a FIFO at a database's name");
  assert.notEqual(fifo.status, 0);
  assert.match(fifo.stderr, /compile_commands\.json isn't a regular file, so it can't be read as a compilation database/, fifo.stderr);

  // A folder at a database's name is no database either.
  await rm(database);
  await mkdir(database);
  const folderNamed = run();
  assert.notEqual(folderNamed.status, 0);
  assert.match(folderNamed.stderr, /compile_commands\.json isn't a regular file, so it can't be read as a compilation database/, folderNamed.stderr);

  // A file one byte larger than the check reads, which holds no data on disk.
  await rm(database, { recursive: true });
  await writeFile(database, "");
  await truncate(database, databaseLimit + 1);
  const large = run();
  assert.notEqual(large.status, 0);
  assert.match(large.stderr, new RegExp(`compile_commands\\.json holds ${databaseLimit + 1} bytes, more than the ${databaseLimit} a compilation database may hold`), large.stderr);
});

// PAL inserts its -I folders before a database's flags and its spec headers after them (cpp/impl.cpp's parse_file), so
// a database's own -include comes first; and it runs clang in the database's folder, where a clang-23 in that folder
// must never stand in for the one PATH's absolute folders hold.
const cc = spawnSync("cc", ["--version"]).status === 0 ? false : "no cc to preprocess with";
test("pulse-c's header check puts a database's -include before PAL's spec header, and runs clang and Node.js by their absolute paths, as PAL does", { skip: cc }, async t => {
  const dir = await realpath(await folder(t));
  const project = join(dir, "project");
  for (const folder of ["src", "gen", "build"]) await mkdir(join(project, folder), { recursive: true });
  await writeFile(join(project, "gen", "ring.h"), "int inc(int x);\n");
  await writeFile(join(project, "src", "ring.c"), "#include \"ring.h\"\nint inc(int x) { return x + 1; }\n");
  await writeFile(join(project, "src", "pal_specs.h"), "#ifndef PREFIX_FIRST\n#error the database's -include comes first\n#endif\n");
  await writeFile(join(project, "build", "prefix.h"), "#define PREFIX_FIRST 1\n");
  const planted = writeStandIn(join(project, "build", "clang-23"), "#!/bin/sh\necho 'the clang-23 of the folder the command runs in' >&2\nexit 3\n");
  // And a node in the project, which PATH's leading . would find, never reads the database.
  writeStandIn(join(project, "node"), "#!/bin/sh\necho 'the node of the project' >&2\nexit 3\n");
  // It writes a dependency file beside its object, which PAL's ClangTool never does, and neither does the check.
  await writeFile(join(project, "compile_commands.json"), JSON.stringify([{ directory: join(project, "build"), file: join(project, "src", "ring.c"), arguments: ["cc", "-include", "prefix.h", "-I", "../gen", "-MD", "-MT", "ring.o", "-MF", "ring.o.d", "-c", join(project, "src", "ring.c"), "-o", "ring.o"] }]));
  const pal = join(project, ".pdd-kit", "vendor", "pal", "target", "debug");
  await mkdir(pal, { recursive: true });
  await writeFile(join(pal, "pal"), "#!/bin/sh\no=\"\"; for a; do [ \"${p:-}\" = --outdir ] && o=\"$a\"; p=\"$a\"; done\n[ -z \"$o\" ] || { mkdir -p \"$o\"; echo '{}' > \"$o/diagnostics.json\"; }\n", { mode: 0o755 });
  // No clang beside PAL: clang-23 from PATH, where . comes first.
  const bin = join(dir, "bin");
  await mkdir(bin);
  writeStandIn(join(bin, "clang-23"), "#!/bin/sh\ncase \" $* \" in *\" -### \"*) exec clang \"$@\";; esac\nexec cc \"$@\"\n");
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "src");
  git(project, "commit", "-q", "-m", "init");
  const check = registry.find(backend => backend.id === "pulse-c")!.commands.check({ name: "Ring", language: "c", source: "src/ring.c::inc", files: ["src/ring.c", "gen/ring.h"] }).argv;
  const ran = launched(check, project, { ...process.env, PDD_KIT_PAL_HOME: "", PATH: `.${delimiter}${bin}${delimiter}${process.env.PATH}` });
  assert.equal(ran.status, 0, `${ran.stdout}${ran.stderr}`);
  assert.deepEqual((await readdir(join(project, "build"))).sort(), [...planted.map(path => basename(path)), "prefix.h"].sort(), "no dependency file in the build's folder");
});

// PAL's ClangTool reads a database as clang does: compile_flags.txt's lines trimmed, a command's flags before its --, and
// the driver mode its program's name gives. The header check's preprocessor, a real clang here, must read it alike.
const clangPath = ["clang-23", "clang"].flatMap(name => (process.env.PATH ?? "").split(delimiter).filter(dir => isAbsolute(dir)).map(dir => join(dir, name))).find(path => existsSync(path));
test("pulse-c's header check reads a compilation database as PAL's clang does: compile_flags.txt's lines trimmed, every flag before a command's --, and the driver mode of the command's program", { skip: clangPath === undefined && "no clang to preprocess with" }, async t => {
  const dir = await realpath(await folder(t));
  const project = join(dir, "project");
  for (const folder of ["src", "gen", "cxx", "build"]) await mkdir(join(project, folder), { recursive: true });
  // As C, ring.c reads gen/ring.h through the database's -I; as C++, only cxx/ring.h.
  await writeFile(join(project, "gen", "ring.h"), "int inc(int x);\n");
  await writeFile(join(project, "cxx", "ring.h"), "int inc(int x);\n");
  await writeFile(join(project, "src", "ring.c"), "#ifdef __cplusplus\n#include \"../cxx/ring.h\"\n#else\n#include \"ring.h\"\n#endif\nint inc(int x) { return x + 1; }\n");
  const pal = join(project, ".pdd-kit", "vendor", "pal", "target");
  await mkdir(join(pal, "debug"), { recursive: true });
  await writeFile(join(pal, "debug", "pal"), "#!/bin/sh\no=\"\"; for a; do [ \"${p:-}\" = --outdir ] && o=\"$a\"; p=\"$a\"; done\n[ -z \"$o\" ] || { mkdir -p \"$o\"; echo '{}' > \"$o/diagnostics.json\"; }\n", { mode: 0o755 });
  await mkdir(join(pal, "llvm-23-bin"));
  await symlink(clangPath!, join(pal, "llvm-23-bin", "clang"));
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "src");
  git(project, "commit", "-q", "-m", "init");
  const run = (header: string) => {
    const check = registry.find(backend => backend.id === "pulse-c")!.commands.check({ name: "Ring", language: "c", source: "src/ring.c::inc", files: ["src/ring.c", header] }).argv;
    return launched(check, project, { ...process.env, PDD_KIT_PAL_HOME: "" });
  };
  const ring = join(project, "src", "ring.c");
  // compile_flags.txt: a flag a line, the whitespace around it trimmed and a blank line left out.
  await writeFile(join(project, "compile_flags.txt"), "  -I \t\n\n gen\t\n");
  const trimmed = run("gen/ring.h");
  assert.equal(trimmed.status, 0, `compile_flags.txt: ${trimmed.stdout}${trimmed.stderr}`);
  await rm(join(project, "compile_flags.txt"));
  // A command with -- before its source: the preprocessor's own flags go before the --, never after it as files.
  await writeFile(join(project, "compile_commands.json"), JSON.stringify([{ directory: join(project, "build"), file: ring, arguments: ["cc", "-I", "../gen", "-c", "--", ring] }]));
  const marked = run("gen/ring.h");
  assert.equal(marked.status, 0, `--: ${marked.stdout}${marked.stderr}`);
  // A command whose program is a clang++ compiles the .c file as C++, which reads cxx/ring.h: the check runs PAL's clang
  // so, never the program the database names, which doesn't exist here.
  await writeFile(join(project, "compile_commands.json"), JSON.stringify([{ directory: join(project, "build"), file: ring, arguments: [join(dir, "no-such", "clang++-20"), "-I", "../gen", "-c", ring] }]));
  const cxx = run("cxx/ring.h");
  assert.equal(cxx.status, 0, `clang++: ${cxx.stdout}${cxx.stderr}`);
  const notC = run("gen/ring.h");
  assert.notEqual(notC.status, 0, "as C++, ring.c never reads gen/ring.h");
  assert.match(notC.stderr, /is read by no C file/);
  // A clang-cl command's options aren't GCC's, so the check says it can't probe it instead of guessing.
  await writeFile(join(project, "compile_commands.json"), JSON.stringify([{ directory: join(project, "build"), file: ring, arguments: ["clang-cl", "/I../gen", "/c", ring] }]));
  const cl = run("gen/ring.h");
  assert.notEqual(cl.status, 0);
  assert.match(cl.stderr, /runs it in clang's --driver-mode=cl, where pulse-c's check can't run PAL's preprocessor with its own options/);
});

// A header no file the check translates reads would pass the check unread, as a SPOT of other code verified: a spec
// header no C file sits beside, which nothing includes, is the case.
test("pulse-c's own check stops for a header of the unit that no file it translates reads, whatever SPOT it verifies", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  for (const folder of ["src", "tests", "include", "other"]) await mkdir(join(project, folder), { recursive: true });
  await writeFile(join(project, "include", "ring.h"), "#include \"pal.h\"\nint inc(int x) _ensures(return == x + 1);\n");
  await writeFile(join(project, "src", "ring.c"), "#include \"ring.h\"\nint inc(int x) { return x + 1; }\n");
  await writeFile(join(project, "tests", "ring_spots.c"), "#include \"ring.h\"\n// pdd_spot\nvoid spot(void) { assert(inc(1) == 2); }\n");
  for (const folder of ["src", "other"]) await writeFile(join(project, folder, "pal_specs.h"), "int ext(int x) _ensures(return > x);\n");
  const pal = join(project, ".pdd-kit", "vendor", "pal", "target", "debug");
  await mkdir(pal, { recursive: true });
  await writeFile(join(pal, "pal"), "#!/bin/sh\no=\"\"; for a; do [ \"${p:-}\" = --outdir ] && o=\"$a\"; p=\"$a\"; done\n[ -z \"$o\" ] || { mkdir -p \"$o\"; echo '{}' > \"$o/diagnostics.json\"; }\n", { mode: 0o755 });
  await standInPalClang(project);
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "src", "tests", "include", "other");
  git(project, "commit", "-q", "-m", "init");
  const run = (...args: string[]) => tool("pulse-c", "mutate", "--kind", "spec", "--root", project, "--work", join(dir, "work"), "--out", join(dir, "out.json"), ...args);
  // A header PAL reads only under a linked name (public.h → api.h) is the header itself.
  await writeFile(join(project, "include", "api.h"), "#include \"pal.h\"\nint twice(int x) _ensures(return == x + x);\n");
  await symlink("api.h", join(project, "include", "public.h"));
  await writeFile(join(project, "src", "linked.c"), "#include \"public.h\"\nint twice(int x) { return x + x; }\n");
  git(project, "add", "src/linked.c", "include/api.h", "include/public.h");
  git(project, "commit", "-q", "-m", "a linked header");
  const linkedHeader = await run("--input", "src/linked.c", "include/api.h");
  assert.equal(linkedHeader.code, 0, linkedHeader.err);
  await rm(join(dir, "work"), { recursive: true, force: true });
  const unread = await run("other/pal_specs.h");
  assert.equal(unread.code, 1, unread.out);
  assert.match(unread.err, /other\/pal_specs\.h is read by no C file pulse-c's check translates/);
  await rm(join(dir, "work"), { recursive: true, force: true });
  const beside = await run("--input", "src/ring.c", "src/pal_specs.h");
  assert.equal(beside.code, 0, beside.err);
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
    assert.deepEqual(report.files.map(({ path }) => path), ["src/lib.rs"], file);
    assert.deepEqual(report.inputs.map(({ path }) => path), ["src/spots.rs"], input);
  }
  // One file named both ways in one run is one file, and so is one --input.
  const once = (await readFile(out, "utf8").then(text => JSON.parse(text) as { mutants: unknown[] })).mutants.length;
  await mutateWith({ line: "grep -qF 'x + 1' src/lib.rs" }, "--kind", "code", "--root", linked, "--work", join(dir, "work"), "--out", out,
    "--input", join(linked, "src", "spots.rs"), "--input", join(project, "src", "spots.rs"), "--input", "src/../src/spots.rs", join(linked, "src", "lib.rs"), join(project, "src", "lib.rs"), "src/lib.rs");
  const both = JSON.parse(await readFile(out, "utf8")) as { files: { path: string }[]; inputs: { path: string }[]; mutants: unknown[] };
  assert.deepEqual([both.files.map(({ path }) => path), both.inputs.map(({ path }) => path), both.mutants.length], [["src/lib.rs"], ["src/spots.rs"], once]);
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
  assert.deepEqual((JSON.parse(await readFile(out, "utf8")) as { inputs: { path: string }[] }).inputs.map(({ path }) => path), ["src/helper.rs"]);
  // Through the link, a path that leaves the project, by .. or by a link of the project's own to a folder outside it.
  await mkdir(join(dir, "elsewhere"));
  await writeFile(join(dir, "elsewhere", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  await symlink(join(dir, "elsewhere"), join(project, "escape"));
  for (const [file, refused] of [[join(linked, "..", "elsewhere", "lib.rs"), /is outside the project/], [join(linked, "escape", "lib.rs"), /reached through a symbolic link to a folder/]] as const) {
    await assert.rejects(mutateWith({ line: "true" }, "--kind", "code", "--root", linked, "--work", join(dir, "work"), "--out", out, file), refused, file);
  }
});

// A --work is used again by later runs, whose checks can differ: a check's Rust build folder is its own by what the check
// A backend's prove command calls pdd-kit by name, for its trust account: in mutate's copies that is the pdd-kit running
// mutate, whatever the person's PATH holds, and mutate's own PATH stays as it was.
test("mutate's own command runs the pdd-kit that runs mutate, with none on PATH or another one first on it", async t => {
  const dir = await folder(t);
  const project = join(dir, "project");
  await mkdir(join(project, "src"), { recursive: true });
  await writeFile(join(project, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x + 1 }\n");
  const decoy = join(dir, "decoy");
  await mkdir(decoy);
  await writeFile(join(decoy, "pdd-kit"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  const out = join(dir, "out.json");
  const run = (work: string) => mutateWith({ line: "pdd-kit --version >/dev/null && grep -qF 'x + 1' src/lib.rs" }, "--kind", "code", "--root", project, "--work", work, "--out", out, "src/lib.rs");
  const saved = process.env.PATH;
  for (const path of ["/usr/bin:/bin", `${decoy}:/usr/bin:/bin`]) {
    process.env.PATH = path;
    try {
      await run(join(dir, "work"));
      assert.equal(process.env.PATH, path, "mutate's own PATH is as it was");
    } finally {
      process.env.PATH = saved;
    }
    const { mutants } = JSON.parse(await readFile(out, "utf8")) as { mutants: { outcome: string }[] };
    assert.ok(mutants.length > 0);
    assert.deepEqual(mutants.filter(({ outcome }) => outcome !== "killed"), [], path);
  }
  if (process.platform !== "win32") {
    // sh reads PATH alone, so a Path of another case, listed before it, is no PATH: the folder goes first on PATH itself.
    delete process.env.PATH;
    process.env.Path = "/usr/bin:/bin";
    process.env.PATH = `${decoy}:/usr/bin:/bin`;
    try {
      await run(join(dir, "work"));
    } finally {
      delete process.env.Path;
      process.env.PATH = saved;
    }
    const { mutants } = JSON.parse(await readFile(out, "utf8")) as { mutants: { outcome: string }[] };
    assert.deepEqual(mutants.filter(({ outcome }) => outcome !== "killed"), [], "with a Path before PATH");
    // A folder whose path holds PATH's separator would be read as two folders.
    await assert.rejects(run(join(dir, "work:two")), /holds :, PATH's separator, so it can't go on PATH/);
  }
  // The folder that holds it is made again each run, and refused when it is a link.
  const linked = join(dir, "work-linked");
  await mkdir(linked);
  await symlink(decoy, join(linked, "bin"));
  await assert.rejects(run(linked), /bin, which mutate made in --work, isn't a folder of its own/);
  assert.deepEqual(await readdir(decoy), ["pdd-kit"], "nothing is written through the link");
});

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
