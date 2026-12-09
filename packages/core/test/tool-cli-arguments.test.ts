import "./support/setup.ts";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runTool } from "../src/backends/tool-cli.ts";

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
    [without("--check"), "--check is required."],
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

test("verus scaffold's refusals exit non-zero, each before anything is written: a usage mistake 2, with the help pointer on stderr", async t => {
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
