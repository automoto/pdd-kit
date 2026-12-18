import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { addMarketplace, agents, type MarketplaceAgent, removeMarketplace } from "../src/agents.ts";
import { runSetup } from "../src/index.ts";
import { AgentProgram, machineFor, type SetupState } from "../src/machine.ts";
import { trustedEnv } from "../src/programs.ts";
import { listedStatusLine, offerStatusLine, restoreStatusLine, type StatusLineAgent } from "../src/status-line.ts";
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
  // OpenCode 1.x's terminal UI loads plugins only from the list in tui.json.
  assert.deepEqual(JSON.parse(readFileSync(join(w.home, ".config", "opencode", "tui.json"), "utf8")), {
    $schema: "https://opencode.ai/tui.json",
    plugin: [pathToFileURL(apps("opencode-plugin")).href],
  });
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
  for (const file of ["opencode.json", "tui.json"]) {
    const opencode = JSON.parse(readFileSync(join(w.home, ".config", "opencode", file), "utf8")) as { plugin: string[] };
    assert.equal(opencode.plugin.length, 1, file);
  }
});

test("the installer ends with how to start the agents it configured and the first prompt", { skip }, async () => {
  const w = world(["atomic", "claude"]);
  w.env.PDD_KIT_INSTALL = "1";
  const { status, out } = await w.setup();
  assert.equal(status, 0, out);
  const summary = [
    "PDD Kit 0.0.0 installed for Atomic and Claude Code.",
    "",
    "In your project folder, start a new Atomic session or restart Claude Code.",
    "Then ask your agent: “Verify my codebase.”",
    "",
  ].join("\n");
  if (out.includes("ast_grep is unavailable:")) assert.ok(out.endsWith(summary), out);
  else assert.equal(out, summary);
  assert.doesNotMatch(out, /not found|plugin install|native module loads|uninstall/);
  assert.ok(w.calls().some(line => line.startsWith("claude plugin install")));
});

test("the installer suggests setup when no agent is available and names only explicit misses", { skip }, async () => {
  const w = world([]);
  w.env.PDD_KIT_INSTALL = "1";
  const automatic = await w.setup();
  assert.equal(automatic.status, 0);
  assert.match(automatic.out, /Install a supported coding agent, then run pdd-kit setup\.\n$/);
  assert.doesNotMatch(automatic.out, /not found|Verify my codebase/);
  const named = await w.setup("--agents", "codex");
  assert.match(named.out, /Codex: not found: no codex/);
  assert.doesNotMatch(named.out, /Claude Code|installed for|Verify my codebase/);
});

test("a failed agent keeps its diagnostics and stays out of the installer success list", { skip }, async () => {
  const w = world(["atomic", "pi"]);
  w.env.PDD_KIT_INSTALL = "1";
  writeFileSync(join(w.bin, "pi"), "#!/bin/sh\necho 'cannot register extension' >&2\nexit 1\n");
  const partial = await w.setup();
  assert.equal(partial.status, 1);
  assert.match(partial.out, /cannot register extension/);
  assert.match(partial.out, /Pi setup failed: pi install failed/);
  assert.match(partial.out, /installed for Atomic\.\n/);
  const failed = await w.setup("--agents", "pi");
  assert.equal(failed.status, 1);
  assert.match(failed.out, /Fix the errors above, then run pdd-kit setup/);
  assert.doesNotMatch(failed.out, /installed for|Verify my codebase/);
});

test("installer diagnostics stay on stderr and Amp has one short start instruction", { skip }, async () => {
  const w = world(["atomic", "amp", "pi"]);
  w.env.PDD_KIT_INSTALL = "1";
  writeFileSync(join(w.bin, "pi"), "#!/bin/sh\necho 'extension refused' >&2\nexit 1\n");
  let out = "";
  let err = "";
  const status = await runSetup([], { out: text => (out += text), err: text => (err += text) }, w.env, "linux");
  assert.equal(status, 1);
  assert.match(err, /^extension refused\nPi setup failed: pi install failed\n/);
  assert.doesNotMatch(out, /refused|failed|Pi|ast_grep|reload configuration/);
  assert.match(out, /In your project folder, start a new Atomic session or restart Amp\.\n/);
});

test("installer previews remain previews and verbose diagnostics precede the final prompt", { skip }, async () => {
  const w = world(["atomic"]);
  w.env.PDD_KIT_INSTALL = "1";
  const preview = await w.setup("--dry-run");
  assert.match(preview.out, /would run: atomic install/);
  assert.doesNotMatch(preview.out, /installed for|Verify my codebase/);
  assert.deepEqual(w.calls(), []);
  w.env.PDD_KIT_INSTALL = "verbose";
  const verbose = await w.setup();
  assert.match(verbose.out, /Setting up PDD Kit for Atomic/);
  assert.match(verbose.out, /Claude Code +not found/);
  assert.match(verbose.out, /Then ask your agent: “Verify my codebase\.”\n$/);
});

test("--agents sets up only the agents it names, and says which of them it didn't find", { skip }, async () => {
  const w = world(["claude"]);
  const { status, out } = await w.setup("--agents", "claude,codex");
  assert.equal(status, 0, out);
  assert.ok(w.calls().every(call => call.startsWith("claude ")));
  assert.match(out, /^Codex +not found: no codex in an absolute PATH folder$/m);
  assert.doesNotMatch(out, /^Gemini CLI/m);
  const record = () => JSON.parse(readFileSync(join(w.home, ".pdd-kit", "setup.json"), "utf8")) as { agents?: string[] };
  assert.deepEqual(record().agents, ["claude", "codex"], "pdd-kit update sets up these again");
  assert.equal((await w.setup()).status, 0);
  assert.equal(record().agents, undefined, "a run without --agents sets up every agent it finds");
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

test("names the URL to add to an OpenCode tui.jsonc, and leaves it as it is", { skip }, async () => {
  const w = world(["opencode"]);
  const tui = join(w.home, ".config", "opencode", "tui.jsonc");
  mkdirSync(dirname(tui), { recursive: true });
  writeFileSync(tui, "{ // mine\n}\n");
  const { status, out } = await w.setup();
  assert.equal(status, 0, out);
  assert.ok(out.includes(`OpenCode's terminal settings are in ${tui}, which setup doesn't edit; add ${pathToFileURL(apps("opencode-plugin")).href} to its plugin list`), out);
  assert.equal(readFileSync(tui, "utf8"), "{ // mine\n}\n");
  assert.ok(!existsSync(join(w.home, ".config", "opencode", "tui.json")));
});

/** Each status line agent's settings file in world `w`, as the agent itself names it by default. */
const statusLineSettings = (w: ReturnType<typeof world>) => ({
  claude: join(w.home, ".claude", "settings.json"),
  copilot: join(w.home, ".copilot", "settings.json"),
  droid: join(w.home, ".factory", "settings.json"),
});

const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;

test("--status-line yes adds PDD Kit's status line to Claude Code, Copilot CLI and Droid, and changes no other setting", { skip }, async () => {
  const w = world(["claude", "copilot", "droid"]);
  const files = statusLineSettings(w);
  mkdirSync(dirname(files.claude), { recursive: true });
  writeFileSync(files.claude, '{\n\t"model": "opus"\n}\n');
  const { status, out } = await w.setup("--status-line", "yes");
  assert.equal(status, 0, out);
  const command = `'${join(w.home, ".local", "bin", "pdd-kit")}'`;
  assert.equal(
    readFileSync(files.claude, "utf8"),
    `{\n\t"model": "opus",\n\t"statusLine": {\n\t\t"type": "command",\n\t\t"command": "${command} tool progress status-line claude",\n\t\t"padding": 0,\n\t\t"refreshInterval": 5\n\t}\n}\n`,
  );
  assert.deepEqual(readJson(files.copilot), { statusLine: { type: "command", command: `${command} tool progress status-line copilot`, refreshInterval: 5 } });
  assert.deepEqual(readJson(files.droid), { statusLine: { type: "command", command: `${command} tool progress status-line droid`, padding: 0 } });
  assert.match(out, /^Claude Code +installed; status line added /m);
  assert.ok(!existsSync(join(w.home, ".pdd-kit", "statusline")), "no status line was there to keep");
});

test("names the status line's settings file with CLAUDE_CONFIG_DIR and COPILOT_HOME when they are set, as the agents do", { skip }, async () => {
  const w = world(["claude", "copilot"]);
  w.env.CLAUDE_CONFIG_DIR = join(w.root, "claude-config");
  w.env.COPILOT_HOME = join(w.root, "copilot-home");
  assert.equal((await w.setup("--status-line", "yes")).status, 0);
  assert.equal((readJson(join(w.root, "claude-config", "settings.json")).statusLine as { type: string }).type, "command");
  assert.equal((readJson(join(w.root, "copilot-home", "settings.json")).statusLine as { type: string }).type, "command");
});

test("quotes the pdd-kit command for the agent's shell, also a path with a space or a quote", { skip }, async () => {
  const w = world(["droid"]);
  const home = join(w.root, "it's home");
  mkdirSync(join(home, ".local", "bin"), { recursive: true });
  w.env.HOME = home;
  assert.equal((await w.setup("--status-line", "yes")).status, 0);
  const { command } = readJson(join(home, ".factory", "settings.json")).statusLine as { command: string };
  assert.equal(command, `'${join(w.root, "it'\\''s home", ".local", "bin", "pdd-kit")}' tool progress status-line droid`);
  // sh reads the quoted path back as the one file.
  const words = spawnSync("sh", ["-c", `printf '%s\\n' ${command}`], { encoding: "utf8" }).stdout.split("\n");
  assert.equal(words[0], join(home, ".local", "bin", "pdd-kit"));
});

test("asks in a terminal: a yes adds the status line, and a no writes nothing and is remembered, until --status-line yes", { skip }, async () => {
  const yes = world(["claude"]);
  const agreed = await yes.setupAnswering(["y"]);
  assert.equal(agreed.status, 0, agreed.out);
  assert.deepEqual(agreed.questions, [`  Show PDD Kit's verification progress in Claude Code's status line? Setup sets statusLine in ${statusLineSettings(yes).claude}. [y/N] `]);
  assert.match(agreed.out, /^Claude Code +installed; status line added /m);
  assert.ok(existsSync(statusLineSettings(yes).claude));

  const no = world(["claude"]);
  const declined = await no.setupAnswering(["n"]);
  assert.equal(declined.status, 0, declined.out);
  assert.equal(declined.questions.length, 1);
  assert.match(declined.out, /^Claude Code +installed; no status line, as you chose /m);
  assert.ok(!existsSync(statusLineSettings(no).claude));
  const again = await no.setupAnswering(["y"]);
  assert.deepEqual(again.questions, [], "a no is remembered");
  assert.ok(!existsSync(statusLineSettings(no).claude));
  assert.equal((await no.setup("--status-line", "yes")).status, 0);
  assert.equal((readJson(statusLineSettings(no).claude).statusLine as { type: string }).type, "command");
});

test("a saved command that appears while setup asks is neither replaced nor reused", { skip }, async () => {
  for (const before of ['{"statusLine":{"command":"echo mine"}}', "{}"]) {
    const w = world(["claude"]);
    const settings = statusLineSettings(w).claude;
    const saved = join(w.home, ".pdd-kit", "statusline", "claude.json");
    mkdirSync(dirname(settings), { recursive: true });
    writeFileSync(settings, before);
    const { status, out } = await w.setupAnswering([() => {
      mkdirSync(dirname(saved), { recursive: true });
      writeFileSync(saved, '{"command":"echo other"}\n');
      return "yes";
    }]);
    assert.equal(status, 0, out);
    assert.equal(readFileSync(saved, "utf8"), '{"command":"echo other"}\n');
    assert.equal(readFileSync(settings, "utf8"), before);
    assert.ok(!readJson(join(w.home, ".pdd-kit", "setup.json")).statusLine);
    assert.match(out, /won't reuse or replace the saved command/);
  }
});

test("neither answer replaces the restore record another Claude profile acquired while setup asked", { skip }, async () => {
  for (const answer of ["yes", "no"]) {
    const w = world(["claude"]);
    const other = join(w.home, "other");
    const record = join(w.home, ".pdd-kit", "setup.json");
    let acquired: string | undefined;
    const { status, out } = await w.setupAnswering([async () => {
      w.env.CLAUDE_CONFIG_DIR = other;
      const nested = await w.setup("--status-line", "yes");
      delete w.env.CLAUDE_CONFIG_DIR;
      assert.equal(nested.status, 0, nested.out);
      acquired = readFileSync(record, "utf8");
      return answer;
    }]);
    assert.equal(status, 0, out);
    assert.equal(readFileSync(record, "utf8"), acquired);
    assert.ok(!existsSync(statusLineSettings(w).claude));
    assert.match(out, /kept your status line/);
    assert.equal((await w.uninstall(["--yes"])).status, 0);
    assert.ok(!existsSync(join(other, "settings.json")));
  }
});

test("consent does not follow a redirected settings link, even with identical files or two empty folders", { skip }, async () => {
  for (const folder of [false, true]) {
    const w = world(["claude"]);
    const settings = statusLineSettings(w).claude;
    const link = folder ? dirname(settings) : settings;
    const targets = [join(w.home, "one"), join(w.home, "two")] as const;
    if (!folder) mkdirSync(dirname(settings));
    for (const target of targets) {
      if (folder) mkdirSync(target);
      else writeFileSync(target, "{}\n");
    }
    symlinkSync(targets[0], link);
    const { status, out } = await w.setupAnswering([() => {
      rmSync(link);
      symlinkSync(targets[1], link);
      return "y";
    }]);
    assert.equal(status, 0, out);
    assert.equal(readlinkSync(link), targets[1]);
    for (const target of targets) {
      if (folder) assert.deepEqual(readdirSync(target), []);
      else assert.equal(readFileSync(target, "utf8"), "{}\n");
    }
    assert.match(out, /changed while setup asked/);
  }
});

test("a yes applies to the statusLine offered, not to a personal command added while setup asks", { skip }, async () => {
  const w = world(["claude"]);
  const settings = statusLineSettings(w).claude;
  mkdirSync(dirname(settings), { recursive: true });
  writeFileSync(settings, "{}\n");
  const changed = '{"statusLine":{"command":"echo later"}}\n';
  const { status, out } = await w.setupAnswering([() => {
    writeFileSync(settings, changed);
    return "y";
  }]);
  assert.equal(status, 0, out);
  assert.equal(readFileSync(settings, "utf8"), changed);
  assert.ok(!existsSync(join(w.home, ".pdd-kit", "statusline", "claude.json")));
  assert.ok(!readJson(join(w.home, ".pdd-kit", "setup.json")).statusLine);
  assert.match(out, /changed while setup asked/);
});

test("a first yes preserves unrelated settings written in the same linked profile while setup asks", { skip }, async () => {
  const w = world(["claude"]);
  const settings = statusLineSettings(w).claude;
  const profile = join(w.home, "profile");
  mkdirSync(profile);
  symlinkSync(profile, dirname(settings));
  const { status, out } = await w.setupAnswering([() => {
    writeFileSync(settings, '{"model":"opus"}\n');
    return "yes";
  }]);
  assert.equal(status, 0, out);
  assert.match(out, /status line added/);
  assert.equal(readJson(settings).model, "opus");
  assert.equal((await w.uninstall(["--yes"])).status, 0);
  assert.deepEqual(readJson(settings), { model: "opus" });
});

test("with no terminal to ask in and no --status-line, writes nothing and says how to add it", { skip }, async () => {
  const w = world(["claude", "copilot", "droid"]);
  const { status, out } = await w.setup();
  assert.equal(status, 0, out);
  for (const file of Object.values(statusLineSettings(w))) assert.ok(!existsSync(file), file);
  assert.match(out, /^Claude Code +installed +claude plugin details pdd-kit@pdd-kit$/m);
  assert.match(out, /To show verification progress in the status line of Claude Code, Copilot CLI and Droid, run pdd-kit setup in a terminal, or pdd-kit setup --status-line yes\./);
  assert.ok(!existsSync(join(w.home, ".pdd-kit", "setup.json")) || !("statusLine" in readJson(join(w.home, ".pdd-kit", "setup.json"))));
});

test("--status-line no writes nothing and asks nothing", { skip }, async () => {
  const w = world(["claude"]);
  const { status, out, questions } = await w.setupAnswering(["y"], "--status-line", "no");
  assert.equal(status, 0, out);
  assert.deepEqual(questions, []);
  assert.ok(!existsSync(statusLineSettings(w).claude));
});

test("rejects a --status-line other than yes or no", { skip }, async () => {
  const { status, out } = await world(["claude"]).setup("--status-line", "maybe");
  assert.equal(status, 2);
  assert.match(out, /--status-line takes yes or no, not "maybe"/);
});

test("--dry-run prints the status line edit, never the command of the status line it keeps, and writes nothing", { skip }, async () => {
  const w = world(["claude"]);
  const settings = statusLineSettings(w).claude;
  mkdirSync(dirname(settings), { recursive: true });
  const mine = JSON.stringify({ statusLine: { type: "command", command: "mine.sh --token s3cret" } });
  writeFileSync(settings, mine);
  const { status, out } = await w.setup("--dry-run", "--status-line", "yes");
  assert.equal(status, 0, out);
  const command = `'${join(w.home, ".local", "bin", "pdd-kit")}' tool progress status-line claude`;
  assert.ok(out.includes(`  would save your status line's command in ${join(w.home, ".pdd-kit", "statusline", "claude.json")}, for PDD Kit's status line to run first\n`), out);
  assert.ok(out.includes(`  would set statusLine in ${settings} to {"type":"command","command":"${command}","padding":0,"refreshInterval":5}\n`), out);
  assert.ok(!out.includes("s3cret"), out);
  assert.equal(readFileSync(settings, "utf8"), mine);
  assert.ok(!existsSync(join(w.home, ".pdd-kit")));
});

test("never prints the command of the status line it keeps, and keeps that command and its own record readable only by you, also over a record that wasn't", { skip }, async () => {
  const w = world(["claude", "droid"]);
  const files = statusLineSettings(w);
  mkdirSync(dirname(files.claude), { recursive: true });
  writeFileSync(files.claude, JSON.stringify({ statusLine: { type: "command", command: "mine.sh --token s3cret" } }));
  mkdirSync(dirname(files.droid), { recursive: true });
  writeFileSync(files.droid, "{}\n", { mode: 0o640 });
  chmodSync(files.droid, 0o640);
  const record = join(w.home, ".pdd-kit", "setup.json");
  mkdirSync(dirname(record), { recursive: true });
  writeFileSync(record, "{}\n", { mode: 0o644 });
  chmodSync(record, 0o644);
  const { status, out } = await w.setup("--status-line", "yes");
  assert.equal(status, 0, out);
  assert.ok(!out.includes("s3cret"), out);
  assert.ok(out.includes(`  saving your status line's command in ${join(w.home, ".pdd-kit", "statusline", "claude.json")}, for PDD Kit's status line to run first\n`), out);
  const mode = (path: string) => lstatSync(path).mode & 0o777;
  assert.equal(mode(join(w.home, ".pdd-kit", "statusline", "claude.json")), 0o600);
  assert.equal(mode(join(w.home, ".pdd-kit", "statusline")), 0o700);
  assert.equal(mode(record), 0o600, "setup's record holds the command too");
  assert.equal(mode(files.droid), 0o640, "a settings file keeps its own mode");
  assert.equal(mode(files.claude), 0o666 & ~process.umask(), "and so does the one that was there");
  assert.deepEqual(readdirSync(dirname(files.claude)).filter(name => name.endsWith(".tmp")), [], "no staged file is left");
});

test("keeps the status line an agent had: PDD Kit's runs its command first, with its padding and as often", { skip }, async () => {
  const w = world(["claude", "copilot", "droid"]);
  const files = statusLineSettings(w);
  const before = {
    claude: { statusLine: { type: "command", command: "~/bin/mine.sh", padding: 2, refreshInterval: 3 } },
    copilot: { theme: "dark", statusLine: { type: "command", command: "echo 'hi'", padding: 1 } },
    droid: { statusLine: { command: "date", maxRows: 2 } },
  };
  for (const [agent, settings] of Object.entries(before)) {
    mkdirSync(dirname(files[agent as keyof typeof files]), { recursive: true });
    writeFileSync(files[agent as keyof typeof files], `${JSON.stringify(settings, null, 2)}\n`);
  }
  const { status, out } = await w.setup("--status-line", "yes");
  assert.equal(status, 0, out);
  const command = (agent: string) => `'${join(w.home, ".local", "bin", "pdd-kit")}' tool progress status-line ${agent}`;
  assert.deepEqual(readJson(files.claude), { statusLine: { type: "command", command: command("claude"), padding: 2, refreshInterval: 3 } });
  assert.deepEqual(readJson(files.copilot), { theme: "dark", statusLine: { type: "command", command: command("copilot"), padding: 1, refreshInterval: 5 } });
  assert.deepEqual(readJson(files.droid), { statusLine: { command: command("droid"), maxRows: 3, type: "command", padding: 0 } });
  const kept = join(w.home, ".pdd-kit", "statusline");
  assert.equal(readFileSync(join(kept, "claude.json"), "utf8"), '{"command":"~/bin/mine.sh"}\n');
  assert.equal(readFileSync(join(kept, "copilot.json"), "utf8"), '{"command":"echo \'hi\'"}\n');
  assert.equal(readFileSync(join(kept, "droid.json"), "utf8"), '{"command":"date"}\n');

  const written = Object.values(files).map(file => readFileSync(file, "utf8"));
  const again = await w.setupAnswering(["y"]);
  assert.equal(again.status, 0, again.out);
  assert.deepEqual(again.questions, []);
  assert.deepEqual(Object.values(files).map(file => readFileSync(file, "utf8")), written);
  assert.equal(readFileSync(join(kept, "claude.json"), "utf8"), '{"command":"~/bin/mine.sh"}\n');
  assert.match(again.out, /^Droid +updated; status line already set /m);
});

test("refuses a settings file that isn't a JSON object, or a status line that isn't a command, and writes nothing", { skip }, async () => {
  const w = world(["claude", "copilot", "droid"]);
  const files = statusLineSettings(w);
  const before = { claude: "[]\n", copilot: '{ "statusLine": { "type": "static", "text": "mine" } }\n', droid: "{ // comment\n}\n" };
  for (const [agent, text] of Object.entries(before)) {
    mkdirSync(dirname(files[agent as keyof typeof files]), { recursive: true });
    writeFileSync(files[agent as keyof typeof files], text);
  }
  const { status, out } = await w.setup("--status-line", "yes");
  assert.equal(status, 1);
  assert.ok(out.includes(`Claude Code  failed: installed, but the status line wasn't added: ${files.claude} doesn't hold a JSON object`), out);
  assert.ok(out.includes(`Copilot CLI  failed: installed, but the status line wasn't added: the statusLine in ${files.copilot} isn't a command`), out);
  assert.ok(out.includes(`Droid        failed: installed, but the status line wasn't added: ${files.droid} isn't valid JSON`), out);
  for (const [agent, text] of Object.entries(before)) assert.equal(readFileSync(files[agent as keyof typeof files], "utf8"), text, agent);
  assert.ok(!existsSync(join(w.home, ".pdd-kit", "statusline")));
});

test("edits the file a linked settings file names, and keeps the link", { skip }, async () => {
  const w = world(["claude"]);
  const dotfiles = join(w.root, "dotfiles", "claude-settings.json");
  mkdirSync(dirname(dotfiles), { recursive: true });
  writeFileSync(dotfiles, "{}\n");
  const settings = statusLineSettings(w).claude;
  mkdirSync(dirname(settings), { recursive: true });
  symlinkSync(dotfiles, settings);
  assert.equal((await w.setup("--status-line", "yes")).status, 0);
  assert.equal(readlinkSync(settings), dotfiles);
  assert.equal((readJson(dotfiles).statusLine as { type: string }).type, "command");
});

test("on Windows, Claude Code's command is a bare path from ~ with forward slashes, which Git Bash and PowerShell both read; without one, setup keeps things as they are", async () => {
  const w = world([]);
  const config = join(w.root, "claude-config");
  const machine = (command: string) => ({
    ...machineFor({ env: { CLAUDE_CONFIG_DIR: config }, platform: "win32", dryRun: false, say: () => {} }),
    home: "C:\\Users\\Ann Lee",
    command,
    dataHome: join(w.root, "data"),
  });
  const claude = agents.find(entry => entry.id === "claude") as StatusLineAgent;
  assert.deepEqual(await offerStatusLine(claude, machine("C:\\Users\\Ann Lee\\AppData\\Local\\pdd-kit\\bin\\pdd-kit.cmd"), {}, "yes", undefined), { ok: true, done: "status line added" });
  assert.equal((readJson(join(config, "settings.json")).statusLine as { command: string }).command, "~/AppData/Local/pdd-kit/bin/pdd-kit.cmd tool progress status-line claude");
  writeFileSync(join(config, "settings.json"), JSON.stringify({ statusLine: { type: "command", command: "mine.cmd" } }));
  assert.deepEqual(await offerStatusLine(claude, machine("C:\\Users\\Ann Lee\\AppData\\Local\\pdd-kit\\bin\\pdd-kit.cmd"), {}, "yes", undefined), {
    ok: true,
    notice: true,
    done: "kept your status line: PDD Kit can't run it beside its own on Windows",
  });

  rmSync(config, { recursive: true });
  assert.deepEqual(await offerStatusLine(claude, machine("D:\\Ann's tools\\pdd-kit\\bin\\pdd-kit.cmd"), {}, "yes", undefined), {
    ok: true,
    notice: true,
    done: "kept things as they are: PDD Kit can't write a command for Claude Code here that both Git Bash and PowerShell read",
  });
  assert.ok(!existsSync(config));
  assert.deepEqual(await offerStatusLine(claude, machine("D:\\tools\\pdd-kit\\bin\\pdd-kit.cmd"), {}, "yes", undefined), { ok: true, done: "status line added" });
  assert.equal((readJson(join(config, "settings.json")).statusLine as { command: string }).command, "D:/tools/pdd-kit/bin/pdd-kit.cmd tool progress status-line claude");
});

test("on Windows, keeps a status line the agent had as it is, since PDD Kit can't run it beside its own there, and quotes the command for each agent's shell", async () => {
  const w = world([]);
  const home = join(w.root, "windows home");
  const env = { USERPROFILE: home, LOCALAPPDATA: join(home, "AppData", "Local") };
  const machine = machineFor({ env, platform: "win32", dryRun: false, say: () => {} });
  const agent = (id: string) => agents.find(entry => entry.id === id) as StatusLineAgent;
  const droid = join(home, ".factory", "settings.json");
  mkdirSync(dirname(droid), { recursive: true });
  const mine = `${JSON.stringify({ statusLine: { type: "command", command: "mine.cmd" } })}\n`;
  writeFileSync(droid, mine);
  assert.deepEqual(await offerStatusLine(agent("droid"), machine, {}, "yes", undefined), { ok: true, notice: true, done: "kept your status line: PDD Kit can't run it beside its own on Windows" });
  assert.equal(readFileSync(droid, "utf8"), mine);
  assert.ok(!existsSync(join(home, ".pdd-kit")));
  rmSync(droid);

  // Copilot CLI runs the command with cmd.exe on Windows, and Droid with sh.
  const command = join(home, "AppData", "Local", "pdd-kit", "bin", "pdd-kit.cmd");
  const state = {};
  assert.deepEqual(await offerStatusLine(agent("copilot"), machine, state, "yes", undefined), { ok: true, done: "status line added" });
  assert.equal((readJson(join(home, ".copilot", "settings.json")).statusLine as { command: string }).command, `"${command}" tool progress status-line copilot`);
  assert.deepEqual(await offerStatusLine(agent("droid"), machine, state, "yes", undefined), { ok: true, done: "status line added" });
  assert.equal((readJson(join(home, ".factory", "settings.json")).statusLine as { command: string }).command, `'${command}' tool progress status-line droid`);
});

test("fails OpenCode's row and writes nothing when its tui.json or opencode.json is there but can't be read", { skip }, async () => {
  for (const name of ["tui.json", "opencode.json"]) {
    const w = world(["opencode"]);
    const folder = join(w.home, ".config", "opencode");
    mkdirSync(join(folder, name), { recursive: true });
    const { status, out } = await w.setup();
    assert.equal(status, 1, out);
    assert.ok(out.includes(`OpenCode     failed: couldn't read ${join(folder, name)}: `), out);
    assert.deepEqual(readdirSync(folder), [name], "no other file is written");
  }
});

test("refuses a settings file that is a link whose target is gone, and leaves the link as it is", { skip }, async () => {
  const w = world(["claude", "opencode"]);
  const settings = statusLineSettings(w).claude;
  const gone = join(w.root, "dotfiles", "claude-settings.json");
  mkdirSync(dirname(settings), { recursive: true });
  symlinkSync(gone, settings);
  const tui = join(w.home, ".config", "opencode", "tui.json");
  const goneTui = join(w.root, "dotfiles", "tui.json");
  mkdirSync(dirname(tui), { recursive: true });
  symlinkSync(goneTui, tui);
  const { status, out } = await w.setup("--status-line", "yes");
  assert.equal(status, 1, out);
  assert.ok(out.includes(`Claude Code  failed: installed, but the status line wasn't added: ${settings} is a link to ${gone}, which isn't there; fix or remove the link, then run setup again`), out);
  assert.ok(out.includes(`OpenCode     failed: ${tui} is a link to ${goneTui}, which isn't there; fix or remove the link, then run setup again`), out);
  const links: [string, string][] = [[settings, gone], [tui, goneTui]];
  for (const [link, target] of links) {
    assert.ok(lstatSync(link).isSymbolicLink(), `${link} is still a link`);
    assert.equal(readlinkSync(link), target);
    assert.ok(!existsSync(target), "nothing was written through it either");
  }
});

test("on Windows, writes no status line for Copilot CLI when the pdd-kit path holds a %, which cmd.exe expands even inside quotes", async () => {
  const w = world([]);
  const home = join(w.root, "home");
  const machine = { ...machineFor({ env: { USERPROFILE: home }, platform: "win32", dryRun: false, say: () => {} }), command: "C:\\Users\\ann%USERNAME%\\AppData\\Local\\pdd-kit\\bin\\pdd-kit.cmd" };
  const copilot = agents.find(entry => entry.id === "copilot") as StatusLineAgent;
  assert.deepEqual(await offerStatusLine(copilot, machine, {}, "yes", undefined), {
    ok: true,
    notice: true,
    done: "kept things as they are: the pdd-kit command's path holds a %, which cmd.exe reads as a variable even inside quotes",
  });
  assert.ok(!existsSync(join(home, ".copilot")), "nothing is written");
});

test("a later setup from another pdd-kit path renews setup's own status line and keeps what the person had, so uninstall still puts it back", { skip }, async () => {
  const w = world([]);
  const config = join(w.root, "claude-config");
  const settings = join(config, "settings.json");
  const lines: string[] = [];
  const machine = (command: string, dryRun = false) => ({
    ...machineFor({ env: { CLAUDE_CONFIG_DIR: config }, platform: "linux", dryRun, say: line => lines.push(line) }),
    home: join(w.root, "home"),
    command,
    dataHome: join(w.root, "data"),
  });
  const claude = agents.find(entry => entry.id === "claude") as StatusLineAgent;
  const saved = join(w.root, "data", "statusline", "claude.json");

  mkdirSync(config, { recursive: true });
  const theirs = `${JSON.stringify({ model: "opus", statusLine: { type: "command", command: "echo old-line", padding: 2 } }, null, 2)}\n`;
  writeFileSync(settings, theirs);
  const state: SetupState = {};
  assert.deepEqual(await offerStatusLine(claude, machine("/first/pdd-kit"), state, "yes", undefined), { ok: true, done: "status line added" });
  const first = structuredClone(state.statusLine!.claude);
  const savedBytes = readFileSync(saved, "utf8");

  // Another install, as from another HOME or LOCALAPPDATA, with no terminal to ask in: the installer's own run.
  assert.deepEqual(await offerStatusLine(claude, machine("/second/pdd-kit", true), state, undefined, undefined), { ok: true, done: "status line would be updated" });
  assert.equal(readFileSync(settings, "utf8").includes("/second/"), false, "a dry run writes nothing");
  assert.deepEqual(await offerStatusLine(claude, machine("/second/pdd-kit"), state, undefined, undefined), { ok: true, done: "status line updated for this pdd-kit" });
  assert.deepEqual(readJson(settings).statusLine, { type: "command", command: "'/second/pdd-kit' tool progress status-line claude", padding: 2, refreshInterval: 5 });
  const renewed = state.statusLine!.claude as Record<string, unknown>;
  const kept = first as Record<string, unknown>;
  for (const key of ["settings", "created", "before", "original"]) assert.deepEqual(renewed[key], kept[key], `${key} carries over`);
  assert.notDeepEqual(renewed.wrote, kept.wrote);
  assert.equal(readFileSync(saved, "utf8"), savedBytes, "the saved command stays as it is");
  assert.ok(!lines.some(line => line.includes("old-line")), "the command it keeps is never printed");

  const listed = listedStatusLine(claude, state)!;
  assert.deepEqual(restoreStatusLine(claude, machine("/second/pdd-kit"), state, listed.binding), { ok: true, done: "put back the status line setting as it was" });
  assert.equal(readFileSync(settings, "utf8"), theirs, "uninstall puts back what the person had, not PDD Kit's earlier setting");
  assert.ok(!existsSync(saved));
});

async function freshStatusLine() {
  const { home } = world([]);
  const first = machineFor({ env: { HOME: home }, platform: "linux", dryRun: false, say() {} });
  const claude = agents.find(entry => entry.id === "claude") as StatusLineAgent;
  const state: SetupState = {};
  const settings = claude.statusLine.settings(first);
  assert.equal(existsSync(settings), false);
  assert.equal((await offerStatusLine(claude, first, state, "yes", undefined)).ok, true);
  return { claude, settings, state, second: { ...first, command: join(home, "other", "pdd-kit") } };
}

test("uninstall keeps settings added to a setup-created file before renewal", { skip }, async () => {
  const { claude, settings, state, second } = await freshStatusLine();
  writeFileSync(settings, JSON.stringify({ ...readJson(settings), theme: "night" }));
  assert.deepEqual(await offerStatusLine(claude, second, state, undefined, undefined), { ok: true, done: "status line updated for this pdd-kit" });
  const listed = listedStatusLine(claude, state)!;
  assert.equal(restoreStatusLine(claude, second, state, listed.binding)?.ok, true);
  assert.deepEqual(readJson(settings), { theme: "night" });
});

test("renewal leaves the line and its record unchanged when an unowned saved command appears", { skip }, async () => {
  const { claude, settings, state, second } = await freshStatusLine();
  const saved = join(second.dataHome, "statusline", "claude.json");
  mkdirSync(dirname(saved), { recursive: true });
  writeFileSync(saved, JSON.stringify({ command: "echo other" }));
  const before = readFileSync(settings, "utf8");
  const record = structuredClone(state);
  assert.equal((await offerStatusLine(claude, second, state, "yes", undefined)).ok, true);
  assert.equal(readFileSync(settings, "utf8"), before);
  assert.deepEqual(state, record);
  assert.deepEqual(readJson(saved), { command: "echo other" });
});

test("renews nothing when the command setup saved changed since, and keeps the setting as it is", { skip }, async () => {
  const w = world([]);
  const config = join(w.root, "claude-config");
  const settings = join(config, "settings.json");
  const machine = (command: string) => ({
    ...machineFor({ env: { CLAUDE_CONFIG_DIR: config }, platform: "linux", dryRun: false, say: () => {} }),
    home: join(w.root, "home"),
    command,
    dataHome: join(w.root, "data"),
  });
  const claude = agents.find(entry => entry.id === "claude") as StatusLineAgent;
  mkdirSync(config, { recursive: true });
  writeFileSync(settings, JSON.stringify({ statusLine: { type: "command", command: "echo old-line" } }));
  const state: SetupState = {};
  assert.deepEqual(await offerStatusLine(claude, machine("/first/pdd-kit"), state, "yes", undefined), { ok: true, done: "status line added" });
  const saved = join(w.root, "data", "statusline", "claude.json");
  writeFileSync(saved, JSON.stringify({ command: "echo something-else" }));
  const before = readFileSync(settings, "utf8");
  assert.deepEqual(await offerStatusLine(claude, machine("/second/pdd-kit"), state, "yes", undefined), {
    ok: true,
    notice: true,
    done: `kept your status line: the saved command in ${saved} changed since setup wrote it`,
  });
  assert.equal(readFileSync(settings, "utf8"), before);
});
