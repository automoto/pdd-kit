import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { pldbServer } from "@githubnext/pdd-kit-core";

import { temporary } from "../packages/core/test/support/hermetic.ts";
import { pluginsWithMcpLauncher, pluginsWithMcpStartScripts, pluginsWithProgressHook, pluginsWithSkillCopies } from "../scripts/sync-skill-copies.ts";

type Json = Record<string, any>;

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const readJson = (path: string): Json => JSON.parse(readFileSync(join(repoRoot, path), "utf8"));
const rootVersion = readJson("package.json").version as string;

const pluginSchema = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const mcpSchema = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json";
const pluginFields = new Set(["$schema", "name", "version", "description", "author", "homepage", "repository", "license", "keywords", "extensions"]);
const stdioFields = new Set(["type", "command", "args", "env", "cwd"]);
const httpFields = new Set(["type", "url", "headers"]);


/** Checks a manifest against the Agent Plugins 1.0.0 plugin schema, which Codex and Kiro both load. */
function assertAgentPluginManifest(path: string): Json {
  const manifest = readJson(path);
  assert.equal(manifest.$schema, pluginSchema, `${path} declares the Agent Plugins schema`);
  assert.deepEqual(Object.keys(manifest).filter(key => !pluginFields.has(key)), [], `${path} has only Agent Plugins fields`);
  assert.equal(manifest.name, "pdd-kit");
  assert.equal(manifest.version, rootVersion, `${path} version matches package.json`);
  assert.equal(typeof manifest.description, "string");
  return manifest;
}

/** Checks an mcp.json against the Agent Plugins 1.0.0 MCP schema and returns its servers. */
function agentPluginServers(path: string): Json {
  const config = readJson(path);
  assert.equal(config.$schema, mcpSchema, `${path} declares the Agent Plugins MCP schema`);
  assert.deepEqual(Object.keys(config).sort(), ["$schema", "mcpServers"]);
  for (const [name, server] of Object.entries(config.mcpServers as Json)) {
    const fields = server.type === "stdio" ? stdioFields : server.type === "streamable-http" ? httpFields : undefined;
    assert.ok(fields, `${path}: ${name} has type stdio or streamable-http`);
    assert.deepEqual(Object.keys(server).filter(key => !fields.has(key)), [], `${path}: ${name} has only ${server.type} fields`);
  }
  return config.mcpServers;
}

test("Codex: the repository marketplace offers pdd-kit from apps/codex/.plugin-root", () => {
  const market = readJson(".agents/plugins/marketplace.json");
  assert.equal(market.name, "pdd-kit");
  assert.equal(market.plugins.length, 1);
  const [entry] = market.plugins;
  assert.equal(entry.name, "pdd-kit");
  assert.deepEqual(entry.source, { source: "local", path: "./apps/codex/.plugin-root" });
  assert.equal(entry.policy.installation, "AVAILABLE");
  assert.equal(typeof entry.policy.authentication, "string");
  assert.equal(typeof entry.category, "string");
  const dir = resolve(repoRoot, entry.source.path);
  assert.equal(relative(repoRoot, dir).split(sep).join("/"), "apps/codex/.plugin-root");
  assert.ok(existsSync(join(dir, "plugin.json")));
});

test("Codex: the plugin is an Agent Plugins package with pldb and leaves pdd-kit mcp to codex mcp add", () => {
  const manifest = assertAgentPluginManifest("apps/codex/.plugin-root/plugin.json");
  assert.equal(manifest.extensions["com.openai"].interface.displayName, "PDD Kit");
  // Codex starts a plugin's stdio server in the plugin's cache folder, where ast_grep's relative paths name nothing,
  // so the README adds pdd-kit with `codex mcp add`, which starts it in the session's folder.
  assert.deepEqual(agentPluginServers("apps/codex/.plugin-root/mcp.json"), { pldb: { type: "streamable-http", url: pldbServer.url } });
  // The guide names the installed pdd-kit by its absolute path: a bare `pdd-kit` would resolve against the project's
  // relative PATH entries in the folder Codex starts the server in, and the installed command takes Node.js only from an
  // absolute PATH folder.
  assert.match(readFileSync(join(repoRoot, "apps/codex/README.md"), "utf8"), /codex mcp add pdd-kit -- "\$HOME\/\.local\/bin\/pdd-kit" mcp/);
});

function assertVerificationRouting(instructions: string) {
  assert.match(instructions, /names [^.]*backend, model or [^.]*step[^.]*skill directly/i);
  assert.match(instructions, /other requests to verify[^.]*`pdd-kit-manual`/i);
}

test("Kiro: the power is an Agent Plugins package with both MCP servers and keywords that activate it", () => {
  const manifest = assertAgentPluginManifest("apps/kiro-cli/.plugin-root/plugin.json");
  for (const keyword of ["prove", "verify", "spec", "verus", "lemmascript", "tla"]) assert.ok(manifest.keywords.includes(keyword), `keywords include ${keyword}`);
  assert.deepEqual(agentPluginServers("apps/kiro-cli/.plugin-root/mcp.json"), {
    // The power's own start script, never a bare `node`: Kiro resolves `./` against the power's folder, and the start
    // script takes Node.js only from an absolute PATH folder.
    "pdd-kit": { type: "stdio", command: "./scripts/pdd-kit-mcp" },
    pldb: { type: "streamable-http", url: pldbServer.url },
  });
  const instructions = readFileSync(join(repoRoot, "apps/kiro-cli/.plugin-root/dev.kiro/INSTRUCTIONS.md"), "utf8");
  assertVerificationRouting(instructions);
  assert.match(instructions, /absolute paths/);
});

test("Gemini CLI: the extension names its context file and both MCP servers", () => {
  const extension = readJson("apps/gemini/.plugin-root/gemini-extension.json");
  assert.deepEqual(Object.keys(extension).sort(), ["contextFileName", "description", "mcpServers", "name", "version"]);
  assert.equal(extension.name, "pdd-kit");
  assert.equal(extension.version, rootVersion, "gemini-extension.json version matches package.json");
  assert.ok(existsSync(join(repoRoot, "apps/gemini/.plugin-root", extension.contextFileName)), `${extension.contextFileName} exists`);
  assertVerificationRouting(readFileSync(join(repoRoot, "apps/gemini/.plugin-root", extension.contextFileName), "utf8"));
  assert.deepEqual(extension.mcpServers, {
    // The extension's own start script, never a bare `node`: Gemini CLI starts the server in the project folder, where
    // the command search on Windows looks first, so a bare `node` could run a program the project ships.
    "pdd-kit": { command: "${extensionPath}${/}scripts${/}pdd-kit-mcp" },
    pldb: { type: "http", url: pldbServer.url },
  });
});

test("Codex, Gemini CLI and Kiro: each folder carries committed skill copies, and the folders that start pdd-kit mcp carry the launcher", () => {
  // Codex and Kiro install by copying the plugin folder, and Gemini CLI loads the extension folder as it is, so each
  // needs the skills and the launcher inside it; tests/plugins.test.ts checks the copies match their sources.
  for (const dir of ["apps/codex/.plugin-root", "apps/gemini/.plugin-root", "apps/kiro-cli/.plugin-root"]) {
    assert.ok(pluginsWithSkillCopies.includes(dir), `${dir} gets skill copies from scripts/sync-skill-copies.ts`);
  }
  for (const dir of ["apps/gemini/.plugin-root", "apps/kiro-cli/.plugin-root"]) {
    assert.ok(pluginsWithMcpLauncher.includes(dir), `${dir} gets the MCP launcher`);
    assert.ok(pluginsWithMcpStartScripts.includes(dir), `${dir} gets the start scripts`);
    for (const file of ["pdd-kit-mcp", "pdd-kit-mcp.cmd", "pdd-kit-mcp.mjs"]) assert.ok(existsSync(join(repoRoot, dir, "scripts", file)), `${dir} has scripts/${file}`);
  }
  assert.ok(!pluginsWithMcpLauncher.includes("apps/codex/.plugin-root"), "the Codex plugin starts no pdd-kit server");
});

test("Gemini CLI: commands/pdd-status.toml gives /pdd-status, which asks the model for pdd-kit's output with the words typed after it, and no skill shares the name", () => {
  const command = readFileSync(join(repoRoot, "apps/gemini/.plugin-root/commands/pdd-status.toml"), "utf8");
  // Gemini CLI 0.73.0 reads only `description` and `prompt` from a command file, and names it after the file.
  const fields = /^description = "([^"\n]+)"\nprompt = """\n([^]*)"""\n$/.exec(command);
  assert.ok(fields, "the file holds a description and a multi-line prompt, and nothing else");
  assert.equal(fields[1], "Show where PDD Kit's verification run stands");
  assert.match(fields[2]!, /"\{\{args\}\}"/);
  // !{...} would run the command before the model, behind a confirmation the extension can't lift.
  assert.equal(fields[2]!.includes("!{"), false);
  // Gemini CLI names an extension's skills pdd-kit:<name>, so a pdd-status skill would sit beside the command.
  assert.equal(existsSync(join(repoRoot, "apps/gemini/.plugin-root/skills/pdd-status")), false);
});

test("Gemini CLI: the extension's one hook shows verification progress after each tool call, under a name the person can turn off", () => {
  assert.deepEqual(readJson("apps/gemini/.plugin-root/hooks/hooks.json"), {
    hooks: {
      AfterTool: [
        {
          matcher: ".*",
          hooks: [
            {
              name: "pdd-kit-progress",
              type: "command",
              // Gemini CLI runs this one string with bash -c on macOS and Linux and with PowerShell on Windows. It fills
              // in ${extensionPath} without escaping it, so the path reaches the shell only as data, through env, and
              // the command names no path. "${env:0}" reads the variable env in bash and the variable 0 in PowerShell.
              // `.` runs the .cmd file in both: bash reads the file's first line as its own, and cmd.exe skips that
              // line as a label.
              command: '. "${env:0}" gemini',
              env: {
                env: "${extensionPath}${/}scripts${/}progress-hook.cmd",
                "0": "${extensionPath}${/}scripts${/}progress-hook.cmd",
              },
              timeout: 10000,
              description: "Shows PDD Kit's verification progress when its step changes",
            },
          ],
        },
      ],
    },
  });
  assert.ok(pluginsWithProgressHook.includes("apps/gemini/.plugin-root"), "the extension gets the progress hook's scripts from scripts/sync-skill-copies.ts");
});

const posix = process.platform !== "win32";
const scratch = (prefix: string) => realpathSync(temporary(`pdd-kit-${prefix}-`));
const hookInput = JSON.stringify({ session_id: "s-1", cwd: "/somewhere", hook_event_name: "AfterTool", tool_name: "run_shell_command" });

/** An installed pdd-kit whose entry script prints, as Gemini's hook JSON, the words it got, its folder and its stdin, and writes noise to stderr. */
function writeHookPrinter(dir: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, posix ? "pdd-kit" : "pdd-kit.cmd"), "");
  writeFileSync(
    join(dir, "pdd-kit.mjs"),
    `import { readFileSync } from "node:fs";\nconst input = readFileSync(0, "utf8");\nprocess.stderr.write("noise\\n");\nprocess.stdout.write(JSON.stringify({ systemMessage: [process.argv.slice(2).join(" "), process.cwd(), input].join("|") }));\n`,
  );
}

/**
 * What Gemini CLI 0.73.0's extension loader does to each string in hooks.json (hydrateString in
 * packages/cli/src/config/extensions/variables.ts): it puts each value it knows in place of `${name}`, unescaped.
 */
function hydrate(value: unknown, context: Record<string, string>): unknown {
  if (typeof value === "string") return value.replace(/\$\{(.*?)\}/g, (match, key: string) => context[key] ?? match);
  if (Array.isArray(value)) return value.map(item => hydrate(item, context));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, hydrate(item, context)]));
  return value;
}

/** A folder name that runs a command wherever a shell reads it as code: a quote, $(...), backticks and spaces. Windows forbids `"` and `/` in names. */
const hostileName = posix ? `pdd kit " $(touch PWNED) \`touch PWNED\` 'q'` : "pdd kit $(New-Item PWNED) `New-Item PWNED` 'q'";

/**
 * The hook as Gemini CLI loads it for an extension in a folder with a hostile name: the command, which Gemini leaves as
 * it is, and the variables it adds to the shell's environment.
 */
function geminiHook(): { command: string; env: Record<string, string> } {
  const extension = join(scratch("extension"), hostileName);
  cpSync(join(repoRoot, "apps/gemini/.plugin-root/scripts"), join(extension, "scripts"), { recursive: true });
  const [hook] = readJson("apps/gemini/.plugin-root/hooks/hooks.json").hooks.AfterTool[0].hooks;
  const loaded = hydrate(hook, { extensionPath: extension, workspacePath: scratch("workspace"), "/": sep, pathSeparator: sep }) as Json;
  assert.equal(loaded.command, hook.command, "Gemini CLI puts nothing into the command");
  assert.equal(loaded.env["0"], join(extension, "scripts", "progress-hook.cmd"));
  return { command: hook.command, env: loaded.env };
}

/** Runs the hook as Gemini CLI's hook runner does: the shell, the project as its folder, the event on stdin, and the hook's env last. */
function runHook(shell: string[], hook: { command: string; env: Record<string, string> }, env: Record<string, string>, project: string) {
  return spawnSync(shell[0]!, [...shell.slice(1), hook.command], {
    cwd: project,
    input: hookInput,
    encoding: "utf8",
    env: { ...env, GEMINI_PROJECT_DIR: project, CLAUDE_PROJECT_DIR: project, ...hook.env },
    timeout: 60_000,
  });
}

const bash = ["/bin/bash", "--norc", "--noprofile", "-c"];

function plantNode(dir: string, record: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "node"), `#!/bin/sh\necho planted >> "${record}"\n`);
  chmodSync(join(dir, "node"), 0o755);
}

test("Gemini CLI's hook, run with bash -c as Gemini runs it, prints only pdd-kit's JSON and exits 0, with a Node from an absolute PATH folder, and runs nothing that the extension's folder name holds", { skip: posix ? false : "Gemini CLI runs hooks with bash on macOS and Linux" }, () => {
  const hook = geminiHook();
  const home = scratch("install");
  writeHookPrinter(join(home, "bin"));
  const project = scratch("project with spaces");
  const record = join(home, "planted.txt");
  plantNode(project, record);
  plantNode(join(project, "bin"), record);
  const result = runHook(bash, hook, { HOME: scratch("home"), PATH: [".", "", "bin", join(home, "bin"), dirname(process.execPath)].join(delimiter) }, project);
  const expected = JSON.stringify({ systemMessage: ["tool progress hook gemini", project, hookInput].join("|") });
  assert.deepEqual([result.status, result.stdout, result.stderr], [0, expected, ""]);
  assert.equal(existsSync(record), false, "a node from the project ran");
  assert.equal(existsSync(join(project, "PWNED")), false, "the folder name ran as a command");
});

test("Gemini CLI's hook prints nothing and exits 0 without Node or pdd-kit in an absolute PATH folder, so the hook never turns into a message or a denied tool call", { skip: posix ? false : "Gemini CLI runs hooks with bash on macOS and Linux" }, () => {
  const hook = geminiHook();
  const project = scratch("project");
  for (const path of [[".", "bin"], [dirname(process.execPath)]]) {
    const result = runHook(bash, hook, { HOME: scratch("home"), PATH: path.join(delimiter) }, project);
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, "", ""], path.join(delimiter));
  }
});

test("Gemini CLI's hook, run with PowerShell as Gemini runs it on Windows, prints only pdd-kit's JSON and exits 0, and runs nothing that the extension's folder name holds", { skip: posix ? "Gemini CLI runs hooks with PowerShell on Windows" : false }, () => {
  const hook = geminiHook();
  hook.command = `${hook.command}; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }`;
  const home = scratch("install");
  writeHookPrinter(join(home, "bin"));
  const project = scratch("project with spaces");
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "PATH")) as Record<string, string>;
  const powershell = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const result = runHook([powershell, "-NoProfile", "-NonInteractive", "-Command"], hook, { ...env, PATH: [join(home, "bin"), dirname(process.execPath), process.env.PATH ?? ""].join(delimiter) }, project);
  const expected = JSON.stringify({ systemMessage: ["tool progress hook gemini", project, hookInput].join("|") });
  assert.deepEqual([result.status, result.stdout.trim(), result.stderr], [0, expected, ""]);
  assert.equal(existsSync(join(project, "PWNED")), false, "the folder name ran as a command");
});
