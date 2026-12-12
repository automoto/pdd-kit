import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test } from "node:test";

import { temporary } from "../../core/test/support/hermetic.ts";
import { runSetup, runUninstall } from "../src/index.ts";
import { pddKitFolder } from "../src/machine.ts";
import { runProgram } from "../src/programs.ts";

// Setup on Windows runs .cmd agents through cmd.exe and edits the user's PATH in the registry on uninstall, so these
// tests run only on throwaway CI machines.
const skip = process.platform !== "win32" || !process.env.CI ? "setup's Windows paths, on Windows CI only" : false;

const scratch = realpathSync.native(temporary("pdd-kit-setup-windows-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

/** Each fake agent is a .cmd file that runs this script: it records its arguments and folder, and keeps state. */
const fakeScript = `
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [name, ...args] = process.argv.slice(2);
const call = [name, ...args].join(" ");
appendFileSync(join(process.env.STATE, "calls.log"), JSON.stringify({ name, args, cwd: process.cwd(), path: process.env.PATH }) + "\\n");
const state = file => join(process.env.STATE, file);
const read = file => (existsSync(state(file)) ? readFileSync(state(file), "utf8") : "");
if (call === "claude plugin marketplace list --json") console.log(read("claude.json") || "[]");
if (call.startsWith("claude plugin marketplace add ")) writeFileSync(state("claude.json"), JSON.stringify([{ name: "pdd-kit", source: "directory", path: args[3] }]));
if (call === "claude plugin marketplace remove pdd-kit") rmSync(state("claude.json"), { force: true });
if (call === "codex plugin marketplace list") console.log(read("codex") ? "MARKETPLACE  ROOT\\n" + read("codex") : "No plugin marketplaces in scope.");
if (call.startsWith("codex plugin marketplace add ")) writeFileSync(state("codex"), "pdd-kit      " + args[3] + "\\n");
if (call === "codex mcp list --json") console.log(read("codex-servers.json") || "[]");
if (call.startsWith("codex mcp add pdd-kit -- ")) writeFileSync(state("codex-servers.json"), JSON.stringify([{ name: "pdd-kit", transport: { type: "stdio", command: args[4], args: args.slice(5) } }]));
if (call === "codex mcp remove pdd-kit") rmSync(state("codex-servers.json"), { force: true });
`;

const app = pddKitFolder;

function world() {
  const root = join(scratch, `world ${Math.random().toString(36).slice(2, 8)}`);
  const home = join(root, "home dir");
  const localAppData = join(home, "AppData", "Local");
  const bin = join(root, "bin");
  const state = join(root, "state");
  for (const folder of [home, localAppData, bin, state, join(localAppData, "pdd-kit", "bin")]) mkdirSync(folder, { recursive: true });
  const command = join(localAppData, "pdd-kit", "bin", "pdd-kit.cmd");
  writeFileSync(command, "@echo off\r\n@REM Installed by PDD Kit's installer.\r\n");
  const fake = join(root, "fake.mjs");
  writeFileSync(fake, fakeScript);
  for (const name of ["claude", "codex", "amp"]) writeFileSync(join(bin, `${name}.cmd`), `@node "${fake}" ${name} %*\r\n`);
  const system = join(process.env.SystemRoot ?? "C:\\Windows", "System32");
  const env: NodeJS.ProcessEnv = {
    SystemRoot: process.env.SystemRoot ?? "C:\\Windows",
    PATHEXT: process.env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD",
    USERPROFILE: home,
    LOCALAPPDATA: localAppData,
    Path: [bin, dirname(process.execPath), system].join(";"),
    STATE: state,
  };
  const calls = () =>
    existsSync(join(state, "calls.log"))
      ? readFileSync(join(state, "calls.log"), "utf8").trim().split(/\r?\n/).map(line => JSON.parse(line) as { name: string; args: string[]; cwd: string; path: string })
      : [];
  const out = { text: "" };
  const io = { out: (text: string) => (out.text += text), err: (text: string) => (out.text += text) };
  return { root, home, command, env, calls, out, setup: (...args: string[]) => runSetup(args, io, env, "win32"), uninstall: (...args: string[]) => runUninstall(args, io, env, "win32") };
}

test("runs .cmd agents through cmd.exe with every argument intact, also paths with spaces", { skip }, async () => {
  const w = world();
  assert.equal(await w.setup("--agents", "claude,codex"), 0, w.out.text);
  const added = w.calls().find(call => call.name === "codex" && call.args[0] === "mcp" && call.args[1] === "add");
  assert.deepEqual(added?.args, ["mcp", "add", "pdd-kit", "--", w.command, "mcp"]);
  assert.deepEqual(w.calls().find(call => call.name === "claude" && call.args[2] === "add")?.args, ["plugin", "marketplace", "add", app]);
  assert.match(w.out.text, /^Codex +installed +codex mcp list$/m);
});

test("a .cmd file in a folder with cmd's special characters gets its arguments as they are, also through %*", { skip }, () => {
  // An npm-installed agent is a .cmd file that hands its arguments to node with %*, so cmd reads them twice.
  const folder = join(scratch, "agents & tools (x86), v=1; 100%");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "args.mjs"), "console.log(JSON.stringify(process.argv.slice(2)));\n");
  writeFileSync(join(folder, "args.cmd"), '@node "%~dp0args.mjs" %*\r\n');
  const args = ["a&b", "c d", "x^y", "100%", "(x)", "", "tail\\", "a|b<c>d", join(folder, "file")];
  const env = { SystemRoot: process.env.SystemRoot ?? "C:\\Windows", Path: dirname(process.execPath) };
  const ran = runProgram(join(folder, "args.cmd"), args, { env, platform: "win32" });
  assert.equal(ran.status, 0, ran.stderr);
  assert.deepEqual(JSON.parse(ran.stdout), args);
});

test("never runs a program that the folder setup runs in holds, even one an agent's .cmd starts by its bare name", { skip }, async () => {
  // An npm-installed agent's .cmd runs node by its name, and cmd.exe looks for a name in the folder it runs in first.
  const w = world();
  const project = join(w.root, "project");
  mkdirSync(project);
  const planted = join(w.root, "planted.txt");
  for (const name of ["node.cmd", "node.bat"]) writeFileSync(join(project, name), `@echo ${name}>> "${planted}"\r\n`);
  const cwd = process.cwd();
  process.chdir(project);
  let status: number;
  try {
    status = await w.setup("--agents", "claude");
  } finally {
    process.chdir(cwd);
  }
  assert.equal(existsSync(planted), false, `the folder's own program ran: ${existsSync(planted) ? readFileSync(planted, "utf8") : ""}`);
  assert.equal(status, 0, w.out.text);
  assert.ok(w.calls().some(call => call.name === "claude" && call.args.join(" ") === `plugin marketplace add ${app}`), JSON.stringify(w.calls()));
});

test("never takes an agent from the folder setup runs in or a relative Path entry, and starts each agent with only Path's absolute folders", { skip }, async () => {
  const w = world();
  const project = join(w.root, "project");
  mkdirSync(join(project, "tools"), { recursive: true });
  const planted = join(w.root, "planted.txt");
  for (const folder of [project, join(project, "tools")]) writeFileSync(join(folder, "codex.cmd"), `@echo ${folder}>> "${planted}"\r\n`);
  const absolute = w.env.Path!;
  w.env.Path = ["tools", ".", "", absolute].join(";");
  const cwd = process.cwd();
  process.chdir(project);
  try {
    assert.equal(await w.setup("--agents", "codex"), 0, w.out.text);
  } finally {
    process.chdir(cwd);
  }
  assert.equal(existsSync(planted), false, existsSync(planted) ? readFileSync(planted, "utf8") : "");
  const listed = w.calls().find(call => call.name === "codex");
  assert.ok(listed, JSON.stringify(w.calls()));
  assert.equal(listed.path, absolute, "the agent's Path keeps only the absolute folders, in order");
});

test("links Amp's plugin folder with a junction, and uninstall removes the junction, not the folder", { skip }, async () => {
  const w = world();
  assert.equal(await w.setup("--agents", "amp"), 0, w.out.text);
  const link = join(w.home, ".config", "amp", "plugins", "pdd-kit");
  assert.ok(lstatSync(link).isSymbolicLink());
  assert.equal(await w.uninstall("--yes"), 0, w.out.text);
  assert.ok(!existsSync(link));
  assert.ok(existsSync(join(app, "apps", "amp-plugin")));
});

test("--purge keeps a ~/.pdd-kit/tools that is a junction, even to an empty folder, and names it", { skip }, async () => {
  const w = world();
  const data = join(w.home, ".pdd-kit");
  mkdirSync(data, { recursive: true });
  const links = [join(data, "tools")];
  for (const [index, link] of links.entries()) {
    const target = join(w.root, `empty ${index}`);
    mkdirSync(target);
    symlinkSync(target, link, "junction");
  }
  assert.equal(await w.uninstall("--purge", "--yes"), 0, w.out.text);
  for (const link of links) {
    assert.ok(lstatSync(link).isSymbolicLink(), link);
    assert.match(w.out.text, new RegExp(`^  ${link.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"));
  }
});

test("uninstall takes the command's folder off the user's PATH only when the installer put it there", { skip }, async () => {
  const read = () =>
    spawnSync("powershell.exe", ["-NoProfile", "-Command", "$k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment'); if ($k -and $null -ne $k.GetValue('Path')) { [Console]::Out.Write($k.GetValueKind('Path').ToString() + '|' + $k.GetValue('Path', '', 'DoNotExpandEnvironmentNames')) }"], { encoding: "utf8" }).stdout;
  const write = (kindAndText: string) => {
    const [kind, ...text] = kindAndText.split("|");
    spawnSync("powershell.exe", ["-NoProfile", "-Command", "$k = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment'); if ($env:PATH_KIND) { $k.SetValue('Path', $env:PATH_TEXT, $env:PATH_KIND) } else { $k.DeleteValue('Path', $false) }"], {
      env: { ...process.env, PATH_KIND: kind ?? "", PATH_TEXT: text.join("|") },
    });
  };
  const original = read();
  try {
    const w = world();
    const bin = dirname(w.command);
    write(`ExpandString|${bin};%USERPROFILE%\\keep-me`);
    assert.equal(await w.uninstall("--yes"), 0, w.out.text);
    assert.equal(read(), `ExpandString|${bin};%USERPROFILE%\\keep-me`);

    const added = world();
    const addedBin = dirname(added.command);
    writeFileSync(join(addedBin, "..", "added-to-path"), "");
    writeFileSync(join(addedBin, "notes.txt"), "mine\n");
    write(`ExpandString|${addedBin};%USERPROFILE%\\keep-me`);
    assert.equal(await added.uninstall("--yes"), 0, added.out.text);
    assert.equal(read(), "ExpandString|%USERPROFILE%\\keep-me");
    assert.ok(!existsSync(added.command));
    assert.equal(readFileSync(join(addedBin, "notes.txt"), "utf8"), "mine\n");
  } finally {
    write(original);
  }
});

test("Claude Code's status line runs a bare path from ~ with forward slashes, which PowerShell parses as one command and its arguments", { skip }, async () => {
  const w = world();
  assert.equal(await w.setup("--agents", "claude", "--status-line", "yes"), 0, w.out.text);
  const settings = JSON.parse(readFileSync(join(w.home, ".claude", "settings.json"), "utf8")) as { statusLine: { command: string } };
  assert.equal(settings.statusLine.command, "~/AppData/Local/pdd-kit/bin/pdd-kit.cmd tool progress status-line claude");
  const parsed = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-Command", "$e = $null; $ast = [System.Management.Automation.Language.Parser]::ParseInput($env:LINE, [ref]$null, [ref]$e); [Console]::Out.Write(\"$($e.Count)|$($ast.EndBlock.Statements[0].PipelineElements[0].CommandElements.Count)\")"],
    { env: { ...process.env, LINE: settings.statusLine.command }, encoding: "utf8" },
  );
  assert.equal(parsed.stdout, "0|5", parsed.stderr);
});
