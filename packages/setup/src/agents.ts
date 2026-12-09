import { lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { AgentProgram, type Machine, type SetupState, sha256 } from "./machine.ts";
import { present, readRegularFile, realPath } from "./programs.ts";

/** How one agent's step ended: done, with what changed, or failed, with why. */
export type Outcome = { ok: true; done: string } | { ok: false; why: string };

const done = (what: string): Outcome => ({ ok: true, done: what });
const failed = (why: string): Outcome => ({ ok: false, why });

/** What setup does for one coding agent. */
export interface Agent {
  /** The name --agents takes. */
  readonly id: string;
  readonly label: string;
  /** The agent's command, found on PATH to tell the agent is installed. */
  readonly program: string;
  /** The platforms setup covers the agent on; every platform when unset. */
  readonly platforms?: readonly NodeJS.Platform[];
  /** A command that shows PDD Kit in the agent. */
  readonly check: string;
  /** What the person still does after setup, if anything. */
  readonly afterwards?: string;
  install(program: AgentProgram, machine: Machine, state: SetupState): Outcome;
  uninstall(program: AgentProgram, machine: Machine, state: SetupState): Outcome;
}

const samePath = (a: string, b: string, platform: NodeJS.Platform) =>
  platform === "win32" ? realPath(a).toLowerCase() === realPath(b).toLowerCase() : realPath(a) === realPath(b);

/** Whether `link` is a link (a junction on Windows) to `target`, read from the link itself, so a gone target still counts. */
function linksTo(link: string, target: string, platform: NodeJS.Platform): boolean {
  if (!lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink()) return false;
  const pointsAt = resolve(dirname(link), readlinkSync(link).replace(/^\\\\\?\\/, ""));
  return platform === "win32" ? pointsAt.toLowerCase() === resolve(target).toLowerCase() : pointsAt === resolve(target);
}

/** Who holds a name in an agent: this PDD Kit, another source, nobody, or setup can't tell. */
type Holder = "ours" | "other" | "none" | "unknown";

const integration = (machine: Machine, name: string) => join(machine.app, "apps", name);

/** The folder an agent loads as the plugin: apps/<name>/.plugin-root when the integration keeps it there, else apps/<name>. */
const pluginRoot = (machine: Machine, name: string) => {
  const hidden = join(integration(machine, name), ".plugin-root");
  return present(hidden) ? hidden : integration(machine, name);
};

/**
 * Who holds the marketplace named pdd-kit in Claude Code, Codex or Copilot CLI. Adding a marketplace this PDD Kit
 * doesn't hold would fail (Codex, Copilot CLI) or silently point the name at this PDD Kit (Claude Code).
 */
function marketplaceHolder(program: AgentProgram, machine: Machine, agent: "claude" | "codex" | "copilot"): Holder {
  const listing = agent === "codex" ? program.query("plugin", "marketplace", "list") : program.query("plugin", "marketplace", "list", "--json");
  let found = false;
  let root: string | undefined;
  if (agent === "codex") {
    const row = listing.stdout.split(/\r?\n/).map(line => line.trim()).find(line => line.split(/\s+/)[0] === "pdd-kit");
    found = row !== undefined;
    root = row?.slice("pdd-kit".length).trim();
  } else {
    let markets: unknown;
    try {
      markets = JSON.parse(listing.stdout);
    } catch {
      return "unknown";
    }
    if (!Array.isArray(markets)) return "unknown";
    const market = markets.find(entry => (entry as { name?: unknown }).name === "pdd-kit") as Record<string, unknown> | undefined;
    found = market !== undefined;
    if (agent === "copilot") root = /^Local: (.+)$/.exec(String(market?.source))?.[1];
    if (agent === "claude" && market?.source === "directory" && typeof market.path === "string") root = market.path;
  }
  if (!found) return "none";
  return root !== undefined && samePath(root, machine.app, machine.platform) ? "ours" : "other";
}

function addMarketplace(program: AgentProgram, machine: Machine, agent: "claude" | "codex" | "copilot", label: string): Outcome | undefined {
  switch (marketplaceHolder(program, machine, agent)) {
    case "ours":
      return undefined;
    case "none":
      return program.change(["plugin", "marketplace", "add", machine.app]) ? undefined : failed(`${agent} plugin marketplace add failed`);
    case "other":
      return failed(`${label} already has a marketplace named pdd-kit from another source; remove it with \`${agent} plugin marketplace remove pdd-kit\`, then run setup again`);
    case "unknown":
      return failed(`couldn't read ${label}'s marketplaces`);
  }
}

/**
 * Runs every removal step, even after one fails: most agents fail a removal that finds nothing left to remove, and that
 * must not leave the next step undone.
 */
function removeAll(program: AgentProgram, steps: string[][]): Outcome {
  let clean = true;
  for (const step of steps) clean = program.change(step) && clean;
  return done(clean ? "removed" : "removed what was there; the output above names the step that found nothing");
}

function removeMarketplace(program: AgentProgram, machine: Machine, agent: "claude" | "codex" | "copilot", label: string, steps: string[][]): Outcome {
  switch (marketplaceHolder(program, machine, agent)) {
    case "ours":
      return removeAll(program, steps);
    case "other":
      return done(`kept ${label}'s pdd-kit marketplace: it comes from another source`);
    case "unknown":
      return failed(`couldn't read ${label}'s marketplaces`);
    case "none":
      return done("nothing to remove");
  }
}

/** Atomic and Pi load a package from a folder, so PDD Kit's package is the one at this PDD Kit's folder. */
function folderPackage(name: "atomic" | "pi", folder: string): Pick<Agent, "install" | "uninstall"> {
  return {
    install: (program, machine) =>
      program.change(["install", integration(machine, folder)]) ? done("installed") : failed(`${name} install failed`),
    uninstall: (program, machine) =>
      program.change(["remove", integration(machine, folder)], { nothingThere: /No matching package found/ }) ? done("removed") : failed(`${name} remove failed`),
  };
}

/**
 * Who holds Codex's MCP server named pdd-kit. `codex mcp add` replaces a server of the same name without asking, so
 * setup adds one only when there is none, and counts one as its own only when it runs exactly `<command> mcp`.
 */
function codexServerHolder(program: AgentProgram, machine: Machine): Holder {
  let servers: unknown;
  try {
    servers = JSON.parse(program.query("mcp", "list", "--json").stdout);
  } catch {
    return "unknown";
  }
  if (!Array.isArray(servers)) return "unknown";
  const server = servers.find(entry => (entry as { name?: unknown }).name === "pdd-kit") as { transport?: Record<string, unknown> } | undefined;
  if (server === undefined) return "none";
  const transport = server.transport ?? {};
  const env = transport.env;
  const own =
    typeof transport.command === "string" &&
    samePath(transport.command, machine.command, machine.platform) &&
    JSON.stringify(transport.args) === JSON.stringify(["mcp"]) &&
    (env === undefined || env === null || (typeof env === "object" && Object.keys(env).length === 0)) &&
    (transport.cwd === undefined || transport.cwd === null);
  return own ? "ours" : "other";
}

/** Where Gemini CLI keeps its extensions: under GEMINI_CLI_HOME when that is set, as Gemini CLI itself does. */
const geminiExtension = (machine: Machine) => join(machine.env.GEMINI_CLI_HOME || machine.home, ".gemini", "extensions", "pdd-kit");

/**
 * Who holds Gemini CLI's pdd-kit extension: setup's own is the one linked to this PDD Kit's extension folder, and
 * "moved" is setup's own linked to apps/gemini, where the extension was before it moved into .plugin-root.
 */
function geminiHolder(machine: Machine): Holder | "moved" {
  const folder = geminiExtension(machine);
  if (!present(folder)) return "none";
  try {
    const record = JSON.parse(readFileSync(join(folder, ".gemini-extension-install.json"), "utf8")) as { source?: unknown; type?: unknown };
    if (record.type !== "link" || typeof record.source !== "string") return "other";
    if (samePath(record.source, pluginRoot(machine, "gemini"), machine.platform)) return "ours";
    return samePath(record.source, integration(machine, "gemini"), machine.platform) ? "moved" : "other";
  } catch {
    return "unknown";
  }
}

const kiroPower = (machine: Machine) => join(machine.home, ".kiro", "powers", "installed", "pdd-kit");

/**
 * A fingerprint of everything in `folder`: each file's path and bytes, and each link's path and target, in a fixed
 * order, so changing, adding or removing any file changes it.
 */
function folderFingerprint(folder: string): string {
  const entries: string[] = [];
  const walk = (dir: string, prefix: string) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      const shown = `${prefix}${name}`;
      const stat = lstatSync(path);
      if (stat.isSymbolicLink()) entries.push(`link ${shown} ${readlinkSync(path)}`);
      else if (stat.isDirectory()) walk(path, `${shown}/`);
      else {
        const bytes = readRegularFile(path);
        if (bytes === undefined) throw new Error(`${path} isn't a regular file of its own`);
        entries.push(`file ${shown} ${sha256(bytes)}`);
      }
    }
  };
  walk(folder, "");
  return sha256(entries.join("\n"));
}

/**
 * Who holds Kiro CLI's pdd-kit power. Kiro CLI copies a power and keeps no record of where it came from, and anyone can
 * copy any files there, so setup's own power is the one whose every file is exactly what setup's last install left.
 */
function kiroHolder(machine: Machine, state: SetupState): Holder {
  const folder = kiroPower(machine);
  if (!present(folder)) return "none";
  try {
    return state.kiroPower === folderFingerprint(folder) ? "ours" : "other";
  } catch {
    return "other";
  }
}

/** A JSON file's text with its own indentation, line endings and final newline, so an edit changes only what it must. */
function jsonLike(original: string, value: unknown): string {
  const indent = /^[ \t]+(?=")/m.exec(original)?.[0] ?? "  ";
  const newline = original.includes("\r\n") ? "\r\n" : "\n";
  const text = JSON.stringify(value, null, indent).replace(/\n/g, newline);
  return original === "" || /\r?\n$/.test(original) ? `${text}${newline}` : text;
}

function writeAtomically(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const staged = `${path}.${process.pid}.tmp`;
  writeFileSync(staged, text);
  renameSync(staged, path);
}

/** OpenCode loads a plugin from a folder named by a file URL in the plugin list of its global config. */
function openCodeConfig(machine: Machine): { path: string; text: string; config: Record<string, unknown> } | Outcome {
  const folder = join(machine.configHome, "opencode");
  const path = join(folder, "opencode.json");
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch {
    if (present(join(folder, "opencode.jsonc"))) {
      return failed(`OpenCode's settings are in ${join(folder, "opencode.jsonc")}, which setup doesn't edit; add ${pathToFileURL(integration(machine, "opencode-plugin")).href} to its plugin list`);
    }
    return { path, text: "", config: { $schema: "https://opencode.ai/config.json" } };
  }
  try {
    const config = JSON.parse(text) as unknown;
    if (typeof config !== "object" || config === null || Array.isArray(config)) return failed(`${path} doesn't hold a JSON object`);
    const plugins = (config as Record<string, unknown>).plugin;
    if (plugins !== undefined && !Array.isArray(plugins)) return failed(`the plugin entry in ${path} isn't a list`);
    return { path, text, config: config as Record<string, unknown> };
  } catch {
    return failed(`${path} isn't valid JSON; fix it, then run setup again`);
  }
}

const ampLink = (machine: Machine) => join(machine.configHome, "amp", "plugins", "pdd-kit");
const ampSettings = (machine: Machine) => join(machine.configHome, "amp", "settings.json");
const pldbUrl = "https://pldb.kirancodes.me/mcp";

/** Amp's pldb server as its settings hold it, or undefined when it has none. */
function ampPldb(machine: Machine): { url?: unknown } | undefined {
  try {
    const servers = (JSON.parse(readFileSync(ampSettings(machine), "utf8")) as Record<string, Record<string, { url?: unknown }> | undefined>)["amp.mcpServers"];
    return servers?.pldb;
  } catch {
    return undefined;
  }
}

/** Every agent setup knows, in the order it sets them up. */
export const agents: readonly Agent[] = [
  {
    id: "atomic",
    label: "Atomic",
    program: "atomic",
    check: "atomic list",
    afterwards: "Start a new Atomic session.",
    ...folderPackage("atomic", "atomic-extension"),
  },
  {
    id: "pi",
    label: "Pi",
    program: "pi",
    check: "pi list",
    afterwards: "Start a new Pi session.",
    ...folderPackage("pi", "pi-extension"),
  },
  {
    id: "claude",
    label: "Claude Code",
    program: "claude",
    check: "claude plugin details pdd-kit@pdd-kit",
    afterwards: "Restart Claude Code.",
    install(program, machine) {
      const stopped = addMarketplace(program, machine, "claude", this.label);
      if (stopped) return stopped;
      return program.change(["plugin", "install", "pdd-kit@pdd-kit", "--scope", "user"]) ? done("installed") : failed("claude plugin install failed");
    },
    uninstall(program, machine) {
      return removeMarketplace(program, machine, "claude", this.label, [
        ["plugin", "uninstall", "pdd-kit@pdd-kit", "--scope", "user"],
        ["plugin", "marketplace", "remove", "pdd-kit"],
      ]);
    },
  },
  {
    id: "codex",
    label: "Codex",
    program: "codex",
    check: "codex mcp list",
    afterwards: "Restart Codex.",
    install(program, machine) {
      if (!present(machine.command)) return failed(`the pdd-kit command isn't at ${machine.command}; run PDD Kit's installer first`);
      const stopped = addMarketplace(program, machine, "codex", this.label);
      if (stopped) return stopped;
      if (!program.change(["plugin", "add", "pdd-kit@pdd-kit"])) return failed("codex plugin add failed");
      // Codex starts a plugin's MCP servers in the plugin's cache folder, so the pdd-kit server, which searches the
      // session's folder, is one of Codex's own. It names the command by its absolute path.
      switch (codexServerHolder(program, machine)) {
        case "ours":
          return done("installed");
        case "none":
          return program.change(["mcp", "add", "pdd-kit", "--", machine.command, "mcp"]) ? done("installed") : failed("codex mcp add failed");
        case "other":
          return failed("Codex already has an MCP server named pdd-kit that runs another command; remove it with `codex mcp remove pdd-kit`, then run setup again");
        case "unknown":
          return failed("couldn't read Codex's MCP servers");
      }
    },
    uninstall(program, machine) {
      const plugin = removeMarketplace(program, machine, "codex", this.label, [
        ["plugin", "remove", "pdd-kit@pdd-kit"],
        ["plugin", "marketplace", "remove", "pdd-kit"],
      ]);
      const holder = codexServerHolder(program, machine);
      if (holder === "unknown") return failed("couldn't read Codex's MCP servers");
      if (holder === "ours" && !program.change(["mcp", "remove", "pdd-kit"])) return failed("codex mcp remove failed");
      if (holder === "other") machine.say("  Kept Codex's pdd-kit MCP server: it runs another command.");
      return plugin;
    },
  },
  {
    id: "copilot",
    label: "Copilot CLI",
    program: "copilot",
    check: "copilot plugin list",
    afterwards: "Restart Copilot CLI.",
    install(program, machine) {
      const stopped = addMarketplace(program, machine, "copilot", this.label);
      if (stopped) return stopped;
      return program.change(["plugin", "install", "pdd-kit@pdd-kit"]) ? done("installed") : failed("copilot plugin install failed");
    },
    uninstall(program, machine) {
      return removeMarketplace(program, machine, "copilot", this.label, [
        ["plugin", "uninstall", "pdd-kit"],
        ["plugin", "marketplace", "remove", "pdd-kit", "--force"],
      ]);
    },
  },
  {
    id: "droid",
    label: "Droid",
    program: "droid",
    check: "droid plugin list",
    afterwards: "Restart Droid.",
    install(program, machine) {
      // Droid names a local marketplace after its folder and copies the plugin from the folder's last commit, so setup
      // finds the marketplace by its source and updates the copy on a later run.
      let name = droidMarketplace(program, machine);
      if (name === undefined) {
        if (!program.change(["plugin", "marketplace", "add", machine.app])) return failed("droid plugin marketplace add failed");
        name = droidMarketplace(program, machine) ?? (machine.app.split(/[\\/]/).filter(Boolean).at(-1) as string);
      } else if (!program.change(["plugin", "marketplace", "update", name])) {
        return failed("droid plugin marketplace update failed");
      }
      const installed = program.query("plugin", "list").stdout.includes(`pdd-kit@${name}`);
      const step = installed ? ["plugin", "update", `pdd-kit@${name}`] : ["plugin", "install", `pdd-kit@${name}`, "--scope", "user"];
      return program.change(step) ? done(installed ? "updated" : "installed") : failed(`droid ${step.slice(0, 2).join(" ")} failed`);
    },
    uninstall(program, machine) {
      const name = droidMarketplace(program, machine);
      if (name === undefined) return done("nothing to remove");
      return removeAll(program, [
        ["plugin", "uninstall", `pdd-kit@${name}`, "--scope", "user"],
        ["plugin", "marketplace", "remove", name],
      ]);
    },
  },
  {
    id: "gemini",
    label: "Gemini CLI",
    program: "gemini",
    check: "gemini extensions list",
    afterwards: "Restart Gemini CLI.",
    install(program, machine) {
      const source = pluginRoot(machine, "gemini");
      // A linked extension follows the folder, so a later run has nothing to do. Gemini CLI trusts the folder it runs
      // in, so it links from the extension's own folder.
      const link = () => (program.change(["extensions", "link", source, "--consent"], { cwd: source }) ? done("installed") : failed("gemini extensions link failed"));
      switch (geminiHolder(machine)) {
        case "ours":
          return done("already linked");
        case "none":
          return link();
        case "moved":
          // Gemini CLI links a name only once, so the link to where the extension was goes first.
          return program.change(["extensions", "uninstall", "pdd-kit"]) ? link() : failed("gemini extensions uninstall failed");
        case "other":
          return failed("Gemini CLI already has an extension named pdd-kit from another source; remove it with `gemini extensions uninstall pdd-kit`, then run setup again");
        case "unknown":
          return failed(`couldn't read the install record in ${geminiExtension(machine)}`);
      }
    },
    uninstall(program, machine) {
      switch (geminiHolder(machine)) {
        case "ours":
        case "moved":
          return program.change(["extensions", "uninstall", "pdd-kit"]) ? done("removed") : failed("gemini extensions uninstall failed");
        case "none":
          return done("nothing to remove");
        default:
          return done("kept Gemini CLI's pdd-kit extension: it comes from another source");
      }
    },
  },
  {
    id: "kiro",
    label: "Kiro CLI",
    program: "kiro-cli",
    platforms: ["linux", "darwin"],
    check: "ls ~/.kiro/powers/installed/pdd-kit",
    afterwards: "Start a new Kiro CLI chat.",
    install(program, machine, state) {
      if (kiroHolder(machine, state) === "other") {
        return failed("Kiro CLI already has a power named pdd-kit that setup didn't install; remove it with `kiro-cli powers uninstall pdd-kit`, then run setup again");
      }
      // Kiro CLI copies a power, so every run installs it again, which updates the copy.
      if (!program.change(["powers", "install", pluginRoot(machine, "kiro-cli")])) return failed("kiro-cli powers install failed");
      if (!machine.dryRun) state.kiroPower = folderFingerprint(kiroPower(machine));
      return done("installed");
    },
    uninstall(program, machine, state) {
      switch (kiroHolder(machine, state)) {
        case "ours":
          if (!program.change(["powers", "uninstall", "pdd-kit"])) return failed("kiro-cli powers uninstall failed");
          if (!machine.dryRun) delete state.kiroPower;
          return done("removed");
        case "none":
          return done("nothing to remove");
        default:
          return done("kept Kiro CLI's pdd-kit power: setup didn't install it");
      }
    },
  },
  {
    id: "opencode",
    label: "OpenCode",
    program: "opencode",
    check: "the plugin list in ~/.config/opencode/opencode.json",
    afterwards: "Restart OpenCode.",
    install(_program, machine) {
      const config = openCodeConfig(machine);
      if ("ok" in config) return config;
      const entry = pathToFileURL(integration(machine, "opencode-plugin")).href;
      const plugins = (config.config.plugin as unknown[] | undefined) ?? [];
      if (plugins.includes(entry)) return done("already in the plugin list");
      machine.say(`  ${machine.dryRun ? "would add" : "adding"} ${entry} to the plugin list in ${config.path}`);
      if (!machine.dryRun) writeAtomically(config.path, jsonLike(config.text, { ...config.config, plugin: [...plugins, entry] }));
      return done("installed");
    },
    uninstall(_program, machine) {
      const config = openCodeConfig(machine);
      if ("ok" in config) return config;
      const entry = pathToFileURL(integration(machine, "opencode-plugin")).href;
      const plugins = (config.config.plugin as unknown[] | undefined) ?? [];
      if (!plugins.includes(entry)) return done("nothing to remove");
      machine.say(`  ${machine.dryRun ? "would remove" : "removing"} ${entry} from the plugin list in ${config.path}`);
      if (!machine.dryRun) writeAtomically(config.path, jsonLike(config.text, { ...config.config, plugin: plugins.filter(plugin => plugin !== entry) }));
      return done("removed");
    },
  },
  {
    id: "amp",
    label: "Amp",
    program: "amp",
    check: "amp plugins list",
    afterwards: "In Amp, run thread: reload configuration, or restart Amp.",
    install(program, machine, state) {
      const link = ampLink(machine);
      const target = pluginRoot(machine, "amp-plugin");
      const before = integration(machine, "amp-plugin");
      if (present(link) && !linksTo(link, target, machine.platform)) {
        if (!linksTo(link, before, machine.platform)) return failed(`${link} already holds another plugin named pdd-kit; move it away, then run setup again`);
        // Setup's own link to apps/amp-plugin, where the plugin was before it moved into .plugin-root.
        machine.say(`  ${machine.dryRun ? "would remove" : "removing"} the link ${link} to ${before}`);
        if (!machine.dryRun) (machine.platform === "win32" ? rmdirSync : unlinkSync)(link);
      }
      if (!linksTo(link, target, machine.platform)) {
        machine.say(`  ${machine.dryRun ? "would link" : "linking"} ${link} to ${target}`);
        if (!machine.dryRun) {
          mkdirSync(dirname(link), { recursive: true });
          symlinkSync(target, link, machine.platform === "win32" ? "junction" : "dir");
        }
      }
      // A plugin can't add an MCP server, so pldb goes into Amp's settings; setup leaves a pldb that was there already.
      if (ampPldb(machine) === undefined) {
        if (!program.change(["mcp", "add", "pldb", pldbUrl])) return failed("amp mcp add failed");
        if (!machine.dryRun) state.ampPldb = true;
      }
      return done("installed");
    },
    uninstall(program, machine, state) {
      const link = ampLink(machine);
      if (linksTo(link, pluginRoot(machine, "amp-plugin"), machine.platform) || linksTo(link, integration(machine, "amp-plugin"), machine.platform)) {
        machine.say(`  ${machine.dryRun ? "would remove" : "removing"} the link ${link}`);
        if (!machine.dryRun) (machine.platform === "win32" ? rmdirSync : unlinkSync)(link);
      }
      if (state.ampPldb && ampPldb(machine)?.url === pldbUrl) {
        if (!program.change(["mcp", "remove", "pldb"])) return failed("amp mcp remove failed");
        if (!machine.dryRun) delete state.ampPldb;
      }
      return done("removed");
    },
  },
];

/** The marketplace Droid registered from this PDD Kit's folder: Droid names it after the folder, spaces and all. */
function droidMarketplace(program: AgentProgram, machine: Machine): string | undefined {
  const source = ` local:${machine.app} `;
  for (const line of program.query("plugin", "marketplace", "list").stdout.split(/\r?\n/)) {
    const at = `${line} `.indexOf(source);
    if (at >= 0) return line.slice(0, at).trim();
  }
  return undefined;
}
