import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { addMarketplace, type MarketplaceAgent, removeMarketplace } from "../src/agents.ts";
import { AgentProgram, machineFor } from "../src/machine.ts";
import { trustedEnv } from "../src/programs.ts";
import { app, apps, pluginRoot, skip, world } from "./world.ts";

test("sets up PDD Kit for every agent on PATH with each agent's own commands", { skip }, async () => {
  const w = world();
  const { status, out } = await setupAll(w);
  assert.equal(status, 0, out);
  const command = join(w.home, ".local", "bin", "pdd-kit");
  assert.deepEqual(w.calls(), [
    `atomic install ${apps("atomic-extension")}`,
    `pi install ${apps("pi-extension")}`,
    "claude plugin marketplace list --json",
    `claude plugin marketplace add ${app}`,
    "claude plugin install pdd-kit@pdd-kit --scope user",
    "codex plugin marketplace list",
    `codex plugin marketplace add ${app}`,
    "codex plugin add pdd-kit@pdd-kit",
    "codex mcp list --json",
    `codex mcp add pdd-kit -- ${command} mcp`,
    "copilot plugin marketplace list --json",
    `copilot plugin marketplace add ${app}`,
    "copilot plugin install pdd-kit@pdd-kit",
    "droid plugin marketplace list",
    `droid plugin marketplace add ${app}`,
    "droid plugin marketplace list",
    "droid plugin list",
    `droid plugin install pdd-kit@${app.split("/").at(-1)} --scope user`,
    `gemini extensions link ${pluginRoot("gemini")} --consent`,
    `kiro-cli powers install ${pluginRoot("kiro-cli")}`,
    `amp mcp add pldb https://pldb.kirancodes.me/mcp`,
  ]);
  assert.equal(readFileSync(join(w.state, "gemini-cwd"), "utf8").trim(), pluginRoot("gemini"));
  const opencode = JSON.parse(readFileSync(join(w.home, ".config", "opencode", "opencode.json"), "utf8")) as { plugin: string[] };
  assert.deepEqual(opencode.plugin, [pathToFileURL(apps("opencode-plugin")).href]);
  const ampLink = join(w.home, ".config", "amp", "plugins", "pdd-kit");
  assert.ok(lstatSync(ampLink).isSymbolicLink());
  assert.equal(readlinkSync(ampLink), pluginRoot("amp-plugin"));
  assert.match(out, /^Claude Code +installed +claude plugin details pdd-kit@pdd-kit$/m);
  assert.match(out, /What's left:\n.*Restart Claude Code\./s);
  // Last, after a blank line: whether ast_grep's native module loads, or the loader's own account of why not.
  assert.match(out.slice(out.lastIndexOf("\n\n") + 2), /^ast_grep(: PDD Kit's native module loads\.\n$| is unavailable: PDD Kit can't load its native module for [\w-]+[.:])/);
});

const setupAll = (w: ReturnType<typeof world>) => w.setup();

test("a second run updates what it set up, and adds nothing twice", { skip }, async () => {
  const w = world();
  assert.equal((await w.setup()).status, 0);
  const first = w.calls().length;
  const again = await w.setup();
  assert.equal(again.status, 0, again.out);
  assert.deepEqual(w.calls().slice(first), [
    `atomic install ${apps("atomic-extension")}`,
    `pi install ${apps("pi-extension")}`,
    "claude plugin marketplace list --json",
    "claude plugin install pdd-kit@pdd-kit --scope user",
    "codex plugin marketplace list",
    "codex plugin add pdd-kit@pdd-kit",
    "codex mcp list --json",
    "copilot plugin marketplace list --json",
    "copilot plugin install pdd-kit@pdd-kit",
    "droid plugin marketplace list",
    `droid plugin marketplace update ${app.split("/").at(-1)}`,
    "droid plugin list",
    `droid plugin update pdd-kit@${app.split("/").at(-1)}`,
    `kiro-cli powers install ${pluginRoot("kiro-cli")}`,
  ]);
  const opencode = JSON.parse(readFileSync(join(w.home, ".config", "opencode", "opencode.json"), "utf8")) as { plugin: string[] };
  assert.equal(opencode.plugin.length, 1);
});

test("--agents sets up only the agents it names, and says which of them it didn't find", { skip }, async () => {
  const w = world(["claude"]);
  const { status, out } = await w.setup("--agents", "claude,codex");
  assert.equal(status, 0, out);
  assert.ok(w.calls().every(call => call.startsWith("claude ")));
  assert.match(out, /^Codex +not found: no codex in an absolute PATH folder$/m);
  assert.doesNotMatch(out, /^Gemini CLI/m);
});

test("rejects an agent it doesn't know", { skip }, async () => {
  const { status, out } = await world().setup("--agents", "claude,vim");
  assert.equal(status, 2);
  assert.match(out, /knows no agent "vim"/);
});

test("--dry-run reads what the agents have, and changes nothing", { skip }, async () => {
  const w = world();
  const { status, out } = await w.setup("--dry-run");
  assert.equal(status, 0, out);
  assert.match(out, /would run: claude plugin install pdd-kit@pdd-kit --scope user/);
  assert.match(out, /Dry run: nothing changed/);
  assert.ok(w.calls().every(call => / list( --json)?$/.test(call)), w.calls().join("\n"));
  assert.ok(!existsSync(join(w.home, ".config", "opencode")));
  assert.ok(!existsSync(join(w.home, ".config", "amp")));
  assert.ok(!existsSync(join(w.home, ".pdd-kit", "setup.json")));
});

test("never takes a program from a relative PATH entry", { skip }, async () => {
  const w = world([]);
  const project = join(w.root, "project");
  mkdirSync(join(project, "tools"), { recursive: true });
  writeFileSync(join(project, "tools", "claude"), `#!/bin/sh\necho "planted $*" >> "${join(w.state, "calls.log")}"\n`);
  chmodSync(join(project, "tools", "claude"), 0o755);
  const cwd = process.cwd();
  process.chdir(project);
  try {
    w.env.PATH = `tools:.:${w.bin}:/usr/bin:/bin`;
    const { out } = await w.setup("--agents", "claude");
    assert.match(out, /^Claude Code +not found/m);
  } finally {
    process.chdir(cwd);
  }
  assert.deepEqual(w.calls(), []);
});

test("never takes over or removes a marketplace, server, extension, power or plugin named pdd-kit from another source", { skip }, async () => {
  const w = world();
  const elsewhere = join(w.root, "elsewhere");
  writeFileSync(join(w.state, "claude.json"), JSON.stringify([{ name: "pdd-kit", source: "github", repo: "someone/pdd-kit" }]));
  writeFileSync(join(w.state, "codex-servers.json"), JSON.stringify([{ name: "pdd-kit", transport: { type: "stdio", command: join(w.home, ".local", "bin", "pdd-kit"), args: ["mcp", "--other"] } }]));
  writeFileSync(join(w.state, "copilot.json"), JSON.stringify([{ name: "pdd-kit", source: `Local: ${elsewhere}` }]));
  const extension = join(w.home, ".gemini", "extensions", "pdd-kit");
  mkdirSync(extension, { recursive: true });
  writeFileSync(join(extension, ".gemini-extension-install.json"), JSON.stringify({ source: "https://github.com/someone/pdd-kit", type: "git" }));
  const power = join(w.home, ".kiro", "powers", "installed", "pdd-kit");
  mkdirSync(power, { recursive: true });
  writeFileSync(join(power, "plugin.json"), JSON.stringify({ name: "pdd-kit", repository: "https://github.com/githubnext/pdd-kit" }));
  const ampLink = join(w.home, ".config", "amp", "plugins", "pdd-kit");
  mkdirSync(dirname(ampLink), { recursive: true });
  symlinkSync(elsewhere, ampLink);

  const { status, out } = await w.setup();
  assert.equal(status, 1);
  assert.match(out, /^Claude Code +failed: Claude Code already has a marketplace named pdd-kit from another source/m);
  assert.match(out, /^Copilot CLI +failed: Copilot CLI already has a marketplace named pdd-kit from another source/m);
  assert.match(out, /^Gemini CLI +failed: Gemini CLI already has an extension named pdd-kit from another source/m);
  assert.match(out, /^Kiro CLI +failed: Kiro CLI already has a power named pdd-kit that setup didn't install/m);
  assert.match(out, /^Amp +failed: .* already holds another plugin named pdd-kit/m);
  assert.match(out, /^Codex +failed: Codex already has an MCP server named pdd-kit that runs another command/m);
  assert.ok(!w.calls().some(call => /^(claude|copilot) plugin marketplace add|^codex mcp add|^gemini extensions link|^kiro-cli powers install/.test(call)), w.calls().join("\n"));
  assert.equal(readlinkSync(ampLink), elsewhere);
});

test("a new marketplace agent brings its own marketplace reader and steps, and the shared marketplace helpers need no change", { skip }, () => {
  const w = world([]);
  writeFileSync(
    join(w.bin, "tally"),
    `#!/bin/sh
echo "tally $*" >> "$STATE/calls.log"
case "$*" in
  "markets") cat "$STATE/tally" 2>/dev/null ;;
  "markets add "*) echo "pdd-kit=$3" > "$STATE/tally" ;;
  "markets drop pdd-kit") rm -f "$STATE/tally" ;;
esac
`,
  );
  chmodSync(join(w.bin, "tally"), 0o755);
  const machine = machineFor({ env: w.env, platform: "linux", dryRun: false, say: () => {} });
  const program = new AgentProgram(machine, join(w.bin, "tally"), "tally");
  const tally: MarketplaceAgent = {
    id: "tally",
    label: "Tally",
    program: "tally",
    check: "tally markets",
    marketplace: {
      holder(program, machine) {
        const line = program.query("markets").stdout.split("\n").find(row => row.startsWith("pdd-kit="));
        if (line === undefined) return { holder: "none" };
        return line.slice("pdd-kit=".length) === machine.app ? { holder: "ours", name: "pdd-kit" } : { holder: "other" };
      },
      add: (program, machine) => (program.change(["markets", "add", machine.app]) ? { name: "pdd-kit" } : { ok: false, why: "tally markets add failed" }),
      removeCommand: ["markets", "drop", "pdd-kit"],
    },
    install(program, machine) {
      const market = addMarketplace(program, machine, this);
      return "name" in market ? { ok: true, done: `installed from ${market.name}` } : market;
    },
    uninstall(program, machine) {
      return removeMarketplace(program, machine, this, name => [["markets", "drop", name]]);
    },
  };

  assert.deepEqual(tally.install(program, machine, {}), { ok: true, done: "installed from pdd-kit" });
  assert.deepEqual(tally.install(program, machine, {}), { ok: true, done: "installed from pdd-kit" });
  assert.deepEqual(tally.uninstall(program, machine, {}), { ok: true, done: "removed" });
  assert.deepEqual(tally.uninstall(program, machine, {}), { ok: true, done: "nothing to remove" });
  writeFileSync(join(w.state, "tally"), `pdd-kit=${join(w.root, "elsewhere")}\n`);
  assert.deepEqual(tally.install(program, machine, {}), {
    ok: false,
    why: "Tally already has a marketplace named pdd-kit from another source; remove it with `tally markets drop pdd-kit`, then run setup again",
  });
  assert.deepEqual(tally.uninstall(program, machine, {}), { ok: true, done: "kept Tally's pdd-kit marketplace: it comes from another source" });
  assert.deepEqual(w.calls(), [
    "tally markets",
    `tally markets add ${app}`,
    "tally markets",
    "tally markets",
    "tally markets drop pdd-kit",
    "tally markets",
    "tally markets",
    "tally markets",
  ]);
});

test("moves a Gemini CLI extension and an Amp plugin linked to an older folder of this PDD Kit to the folder they load from now", { skip }, async () => {
  const w = world(["gemini", "amp"]);
  const extension = join(w.home, ".gemini", "extensions", "pdd-kit");
  mkdirSync(extension, { recursive: true });
  writeFileSync(join(extension, ".gemini-extension-install.json"), JSON.stringify({ source: apps("gemini"), type: "link" }));
  const ampLink = join(w.home, ".config", "amp", "plugins", "pdd-kit");
  mkdirSync(dirname(ampLink), { recursive: true });
  symlinkSync(apps("amp-plugin"), ampLink);

  const { status, out } = await w.setup();
  assert.equal(status, 0, out);
  assert.deepEqual(w.calls().filter(call => call.startsWith("gemini")), ["gemini extensions uninstall pdd-kit", `gemini extensions link ${pluginRoot("gemini")} --consent`]);
  assert.equal(readlinkSync(ampLink), pluginRoot("amp-plugin"));
});

test("sets up Gemini CLI under GEMINI_CLI_HOME when it is set, as Gemini CLI itself does", { skip }, async () => {
  const w = world(["gemini"]);
  const profile = join(w.root, "gemini-profile");
  mkdirSync(profile);
  w.env.GEMINI_CLI_HOME = profile;
  assert.equal((await w.setup()).status, 0);
  assert.ok(existsSync(join(profile, ".gemini", "extensions", "pdd-kit", ".gemini-extension-install.json")));
  const first = w.calls().length;
  assert.equal((await w.setup()).status, 0);
  assert.deepEqual(w.calls().slice(first), []);
});

test("keeps OpenCode's other settings, its indentation and its line endings", { skip }, async () => {
  const w = world(["opencode"]);
  const config = join(w.home, ".config", "opencode", "opencode.json");
  mkdirSync(dirname(config), { recursive: true });
  writeFileSync(config, '{\r\n\t"model": "x/y",\r\n\t"plugin": ["other-plugin"]\r\n}\r\n');
  assert.equal((await w.setup()).status, 0);
  const entry = pathToFileURL(apps("opencode-plugin")).href;
  assert.equal(readFileSync(config, "utf8"), `{\r\n\t"model": "x/y",\r\n\t"plugin": [\r\n\t\t"other-plugin",\r\n\t\t"${entry}"\r\n\t]\r\n}\r\n`);
});

test("refuses an OpenCode config that isn't valid JSON, and leaves it as it is", { skip }, async () => {
  const w = world(["opencode"]);
  const config = join(w.home, ".config", "opencode", "opencode.json");
  mkdirSync(dirname(config), { recursive: true });
  writeFileSync(config, "{ // a comment\n}\n");
  const { status, out } = await w.setup();
  assert.equal(status, 1);
  assert.match(out, /^OpenCode +failed: .*isn't valid JSON/m);
  assert.equal(readFileSync(config, "utf8"), "{ // a comment\n}\n");
});

test("keeps an Amp pldb server that was there before setup", { skip }, async () => {
  const w = world(["amp"]);
  const settings = join(w.home, ".config", "amp", "settings.json");
  mkdirSync(dirname(settings), { recursive: true });
  writeFileSync(settings, JSON.stringify({ "amp.mcpServers": { pldb: { url: "https://pldb.kirancodes.me/mcp" } } }));
  assert.equal((await w.setup()).status, 0);
  assert.ok(!w.calls().some(call => call.startsWith("amp mcp add")));
});

test("Codex needs the pdd-kit command installed first", { skip }, async () => {
  const w = world(["codex"]);
  rmSync(join(w.home, ".local", "bin", "pdd-kit"));
  const { status, out } = await w.setup();
  assert.equal(status, 1);
  assert.match(out, /^Codex +failed: the pdd-kit command isn't at .*; run PDD Kit's installer first$/m);
  assert.deepEqual(w.calls(), []);
});

test("counts the Kiro CLI power as its own only while every file is what setup installed", { skip }, async () => {
  const w = world(["kiro-cli"]);
  assert.equal((await w.setup()).status, 0);
  writeFileSync(join(w.home, ".kiro", "powers", "installed", "pdd-kit", "extra.md"), "copied in by hand\n");
  const { status, out } = await w.setup();
  assert.equal(status, 1);
  assert.match(out, /^Kiro CLI +failed: Kiro CLI already has a power named pdd-kit that setup didn't install/m);
});

test("counts a Kiro CLI power with a pipe in it as someone else's, and never waits to read the pipe", { skip }, async () => {
  const w = world(["kiro-cli"]);
  assert.equal((await w.setup()).status, 0);
  assert.equal(spawnSync("mkfifo", [join(w.home, ".kiro", "powers", "installed", "pdd-kit", "pipe")]).status, 0);
  const { status, out } = await w.setup();
  assert.equal(status, 1);
  assert.match(out, /^Kiro CLI +failed: Kiro CLI already has a power named pdd-kit that setup didn't install/m);
});

test("resolves a relative GEMINI_CLI_HOME once, and uses that profile for its checks and Gemini CLI's calls", { skip }, async () => {
  const w = world(["gemini"]);
  const cwd = process.cwd();
  process.chdir(w.root);
  try {
    w.env.GEMINI_CLI_HOME = "profile";
    assert.equal((await w.setup()).status, 0);
    assert.ok(existsSync(join(w.root, "profile", ".gemini", "extensions", "pdd-kit", ".gemini-extension-install.json")));
    const first = w.calls().length;
    assert.equal((await w.setup()).status, 0);
    assert.deepEqual(w.calls().slice(first), []);
  } finally {
    process.chdir(cwd);
  }
});

test("starts each agent with only the absolute folders of PATH", { skip }, async () => {
  const w = world(["claude"]);
  writeFileSync(join(w.bin, "claude"), `#!/bin/sh\necho "$PATH" > "$STATE/path"\necho "[]"\n`);
  w.env.PATH = `tools:.::${w.bin}:/usr/bin:/bin`;
  await w.setup();
  assert.equal(readFileSync(join(w.state, "path"), "utf8").trim(), `${w.bin}:/usr/bin:/bin`);
});

test("on Windows each program setup starts gets PATH's absolute folders and one NoDefaultCurrentDirectoryInExePath, so cmd.exe never looks in the folder setup runs in first; elsewhere only the absolute folders", () => {
  assert.deepEqual(trustedEnv({ Path: "C:\\agents;tools;.;;D:\\node", nodefaultcurrentdirectoryinexepath: "0", Other: "kept" }, "win32"), { Path: "C:\\agents;D:\\node", Other: "kept", NoDefaultCurrentDirectoryInExePath: "1" });
  assert.deepEqual(trustedEnv({ PATH: "/usr/bin:tools:.::/bin", Other: "kept" }, "linux"), { PATH: "/usr/bin:/bin", Other: "kept" });
  // An empty or missing PATH names the folder a program runs in to a shell or env, so it is never handed on.
  assert.deepEqual(trustedEnv({ PATH: "tools:.:", Other: "kept" }, "linux"), { PATH: "/usr/bin:/bin", Other: "kept" }, "no absolute folder: the system's own");
  assert.deepEqual(trustedEnv({ Other: "kept" }, "darwin"), { PATH: "/usr/bin:/bin", Other: "kept" });
  assert.deepEqual(trustedEnv({ Path: "tools;.", SystemRoot: "D:\\Win" }, "win32"), { Path: "D:\\Win\\System32", SystemRoot: "D:\\Win", NoDefaultCurrentDirectoryInExePath: "1" }, "no drive or share folder: Windows' own");
  for (const SystemRoot of ["D:\\a;tools", "D:\\\"a;b\""]) assert.equal(trustedEnv({ Path: ".", SystemRoot }, "win32").Path, "C:\\Windows\\System32", `SystemRoot ${SystemRoot}, which PATH would read as more than one folder: Windows' usual one`);
  assert.deepEqual(trustedEnv({ ...{ Path: "C:\\old;tools" }, PATH: "C:\\new;.;\"E:\\a;b\"", Other: "kept" }, "win32"), { PATH: "C:\\new;\"E:\\a;b\"", Other: "kept", NoDefaultCurrentDirectoryInExePath: "1" }, "one PATH, the spelling Node hands a child (the first in sort order), a folder with ; still quoted");
});
