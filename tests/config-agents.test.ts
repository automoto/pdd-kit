import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { pldbServer } from "@githubnext/pdd-kit-core";

import { pluginsWithMcpLauncher, pluginsWithMcpStartScripts, pluginsWithSkillCopies } from "../scripts/sync-skill-copies.ts";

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
  assert.match(instructions, /pdd-kit-manual/);
  assert.match(instructions, /absolute paths/);
});

test("Gemini CLI: the extension names its context file and both MCP servers", () => {
  const extension = readJson("apps/gemini/.plugin-root/gemini-extension.json");
  assert.deepEqual(Object.keys(extension).sort(), ["contextFileName", "description", "mcpServers", "name", "version"]);
  assert.equal(extension.name, "pdd-kit");
  assert.equal(extension.version, rootVersion, "gemini-extension.json version matches package.json");
  assert.ok(existsSync(join(repoRoot, "apps/gemini/.plugin-root", extension.contextFileName)), `${extension.contextFileName} exists`);
  assert.match(readFileSync(join(repoRoot, "apps/gemini/.plugin-root", extension.contextFileName), "utf8"), /pdd-kit-manual/);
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
