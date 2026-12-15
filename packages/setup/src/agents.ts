import { lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, rmdirSync, symlinkSync, unlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { jsonLike, writeAtomically } from "./json-file.ts";
import { AgentProgram, type Machine, saveState, type SetupState, sha256 } from "./machine.ts";
import { addStep, type Holder, keptPlugins, listsOurPlugin, namedHolder, removeStep } from "./marketplace-rules.ts";
import { danglingTarget, present, readRegularFile, realPath } from "./programs.ts";
import { printedPath } from "./printed-path.ts";
import type { StatusLine } from "./status-line.ts";

/** How one agent's step ended: done, with what changed, or failed, with why. */
export type Outcome = { ok: true; done: string } | { ok: false; why: string };

type Failure = Extract<Outcome, { ok: false }>;

const done = (what: string): Outcome => ({ ok: true, done: what });
const failed = (why: string): Failure => ({ ok: false, why });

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
  readonly installerAction?: string;
  /** For an agent that installs PDD Kit's plugin from a marketplace: how setup reads, adds and refreshes it. */
  readonly marketplace?: Marketplace;
  /** For an agent whose own settings take a status line command: how setup adds PDD Kit's, after a yes. */
  readonly statusLine?: StatusLine;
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

const integration = (machine: Machine, name: string) => join(machine.app, "apps", name);

/** The folder an agent loads as the plugin: apps/<name>/.plugin-root when the integration keeps it there, else apps/<name>. */
const pluginRoot = (machine: Machine, name: string) => {
  const hidden = join(integration(machine, name), ".plugin-root");
  return present(hidden) ? hidden : integration(machine, name);
};

/** Who holds the marketplace that serves this PDD Kit in an agent, and its name when this PDD Kit holds it. */
export type MarketplaceHolder = { holder: "ours"; name: string } | { holder: Exclude<Holder, "ours"> };

/** How setup reads, adds and refreshes the plugin marketplace through which an agent installs PDD Kit. */
export interface Marketplace {
  /** Reads the agent's marketplace list, and checks who holds the marketplace that serves this PDD Kit. */
  holder(program: AgentProgram, machine: Machine): MarketplaceHolder;
  /** Adds this PDD Kit's folder as a marketplace: the name the agent gives it, or why adding failed. */
  add(program: AgentProgram, machine: Machine): { name: string } | Failure;
  /** For an agent that copies the plugin from the marketplace: brings the copy up to date with the folder. */
  refresh?(program: AgentProgram, name: string): Failure | undefined;
  /** For an agent whose list can hold another source's marketplace named pdd-kit: the command that removes it. */
  readonly removeCommand?: readonly string[];
}

/** An agent whose entry says how setup handles the marketplace it installs PDD Kit's plugin from. */
export interface MarketplaceAgent extends Agent {
  readonly marketplace: Marketplace;
}

/** The marketplace named pdd-kit, as one agent's list shows it, and the folder it comes from; undefined when the list can't be read. */
type NamedListing = { found: boolean; root?: string } | undefined;

/**
 * An agent that names PDD Kit's marketplace pdd-kit. Adding a marketplace this PDD Kit doesn't hold would fail (Codex,
 * Copilot CLI) or silently point the name at this PDD Kit (Claude Code), so another source's pdd-kit counts as "other".
 */
function namedMarketplace(read: (program: AgentProgram) => NamedListing): Marketplace {
  return {
    holder(program, machine) {
      const listing = read(program);
      const sameRoot = listing?.found === true && listing.root !== undefined && samePath(listing.root, machine.app, machine.platform);
      const holder = namedHolder(listing !== undefined, listing?.found === true, sameRoot);
      return holder === "ours" ? { holder, name: "pdd-kit" } : { holder };
    },
    add: (program, machine) =>
      program.change(["plugin", "marketplace", "add", machine.app]) ? { name: "pdd-kit" } : failed(`${program.name} plugin marketplace add failed`),
    removeCommand: ["plugin", "marketplace", "remove", "pdd-kit"],
  };
}

/** Claude Code and Copilot CLI list their marketplaces as JSON; `root` reads the folder a marketplace comes from. */
const jsonListing = (root: (market: Record<string, unknown>) => string | undefined) => (program: AgentProgram): NamedListing => {
  let markets: unknown;
  try {
    markets = JSON.parse(program.query("plugin", "marketplace", "list", "--json").stdout);
  } catch {
    return undefined;
  }
  if (!Array.isArray(markets)) return undefined;
  const market = markets.find(entry => (entry as { name?: unknown }).name === "pdd-kit") as Record<string, unknown> | undefined;
  return market === undefined ? { found: false } : { found: true, root: root(market) };
};

/** Codex lists its marketplaces as text: a row of name and folder each. */
function codexListing(program: AgentProgram): NamedListing {
  const row = program.query("plugin", "marketplace", "list").stdout.split(/\r?\n/).map(line => line.trim()).find(line => line.split(/\s+/)[0] === "pdd-kit");
  return row === undefined ? { found: false } : { found: true, root: row.slice("pdd-kit".length).trim() };
}

/** The marketplace Droid registered from this PDD Kit's folder: Droid names it after the folder, spaces and all. */
function droidListing(program: AgentProgram, machine: Machine): string | undefined {
  const source = ` local:${machine.app} `;
  for (const line of program.query("plugin", "marketplace", "list").stdout.split(/\r?\n/)) {
    const at = `${line} `.indexOf(source);
    if (at >= 0) return line.slice(0, at).trim();
  }
  return undefined;
}

/**
 * Droid names a local marketplace after its folder and copies the plugin from the folder's last commit, so setup finds
 * the marketplace by its source and updates the copy on a later run.
 */
const droidMarketplace: Marketplace = {
  holder(program, machine) {
    const name = droidListing(program, machine);
    return name === undefined ? { holder: "none" } : { holder: "ours", name };
  },
  add(program, machine) {
    if (!program.change(["plugin", "marketplace", "add", machine.app])) return failed("droid plugin marketplace add failed");
    return { name: droidListing(program, machine) ?? (machine.app.split(/[\\/]/).filter(Boolean).at(-1) as string) };
  },
  refresh: (program, name) => (program.change(["plugin", "marketplace", "update", name]) ? undefined : failed("droid plugin marketplace update failed")),
};

/** The marketplace that serves this PDD Kit in `agent`: added when the agent has none, refreshed when the agent copies from it. */
export function addMarketplace(program: AgentProgram, machine: Machine, agent: MarketplaceAgent): { name: string } | Failure {
  const { marketplace } = agent;
  const held = marketplace.holder(program, machine);
  const step = addStep(held.holder);
  if (step === "use" && held.holder === "ours") return marketplace.refresh?.(program, held.name) ?? { name: held.name };
  if (step === "add") return marketplace.add(program, machine);
  if (step === "refuse-other") {
    const command = marketplace.removeCommand && ` with \`${[agent.program, ...marketplace.removeCommand].join(" ")}\``;
    return failed(`${agent.label} already has a marketplace named pdd-kit from another source; remove it${command ?? ""}, then run setup again`);
  }
  return failed(`couldn't read ${agent.label}'s marketplaces`);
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

/** Removes PDD Kit's plugin and the marketplace that serves this PDD Kit from `agent` with `steps`, when this PDD Kit holds it. */
export function removeMarketplace(program: AgentProgram, machine: Machine, agent: MarketplaceAgent, steps: (name: string) => string[][]): Outcome {
  const held = agent.marketplace.holder(program, machine);
  const step = removeStep(held.holder);
  if (step === "remove" && held.holder === "ours") return removeAll(program, steps(held.name));
  if (step === "keep") return done(`kept ${agent.label}'s pdd-kit marketplace: it comes from another source`);
  if (step === "nothing") return done("nothing to remove");
  return failed(`couldn't read ${agent.label}'s marketplaces`);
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
        if (bytes === undefined) throw new Error(`${printedPath(path)} isn't a regular file of its own`);
        entries.push(`file ${shown} ${sha256(bytes)}`);
      }
    }
  };
  walk(folder, "");
  return sha256(entries.join("\n"));
}

/**
 * Who holds Kiro CLI's pdd-kit power. Kiro CLI copies a power and keeps no record of where it came from, and anyone can
 * copy any files there, so setup's own power is the one whose every file is exactly what setup's last confirmed install
 * left. While a claim from a run stopped around a Kiro CLI command is saved, any other power is "stopped": no one can
 * tell whether it is setup's, so setup and uninstall leave it as it is. With no power left, setup's record of one is
 * dropped, its claim and its fingerprint.
 */
function kiroHolder(machine: Machine, state: SetupState): Holder | "stopped" {
  const folder = kiroPower(machine);
  if (!present(folder)) {
    if (!machine.dryRun) {
      delete state.kiroPending;
      delete state.kiroPower;
    }
    return "none";
  }
  try {
    if (state.kiroPower !== undefined && state.kiroPower === folderFingerprint(folder)) return "ours";
  } catch {
    // A power setup can't read is never its own.
  }
  return state.kiroPending ? "stopped" : "other";
}

/** What setup and uninstall say of a power a run stopped around a Kiro CLI command may have left. */
const kiroStopped = "an earlier setup or uninstall stopped while it changed Kiro CLI's power named pdd-kit, so setup can't tell whether this one is PDD Kit's. If it is, remove it with `kiro-cli powers uninstall pdd-kit`";

type OpenCodeFile = { path: string; text: string; config: Record<string, unknown>; key: "plugin" | "plugins" };

const openCodeEntry = (machine: Machine) => pathToFileURL(integration(machine, "opencode-plugin")).href;

/**
 * OpenCode loads a plugin from a folder named by a file URL in the plugin list of its global config, opencode.json.
 * OpenCode 1.x's terminal UI reads its own plugin list, in tui.json, so the plugin's part that draws in it is listed
 * there too. OpenCode 2 moves tui.json's list into its own cli.json, under plugins, so uninstall removes the URL from
 * there as well. Setup edits no file's .jsonc form: for opencode.json that fails the step, and for tui.json setup names
 * the URL to add.
 */
function openCodeConfig(machine: Machine, name: "opencode" | "tui" | "cli"): OpenCodeFile | { jsonc: string } | Failure {
  const folder = join(machine.configHome, "opencode");
  const path = join(folder, `${name}.json`);
  const key = name === "cli" ? "plugins" : "plugin";
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    // Only a file that isn't there gets a new one: setup never writes over one it can't read, nor over a link whose
    // target is gone, which the rename would replace.
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") return failed(`couldn't read ${printedPath(path)}: ${(error as Error).message}`);
    const target = danglingTarget(path);
    if (target !== undefined) return failed(`${printedPath(path)} is a link to ${printedPath(target)}, which isn't there; fix or remove the link, then run setup again`);
    const jsonc = join(folder, `${name}.jsonc`);
    if (present(jsonc)) {
      if (name !== "opencode") return { jsonc };
      return failed(`OpenCode's settings are in ${jsonc}, which setup doesn't edit; add ${openCodeEntry(machine)} to its plugin list`);
    }
    return { path, text: "", config: { $schema: `https://opencode.ai/${name === "tui" ? "tui" : "config"}.json` }, key };
  }
  try {
    const config = JSON.parse(text) as unknown;
    if (typeof config !== "object" || config === null || Array.isArray(config)) return failed(`${path} doesn't hold a JSON object`);
    const plugins = (config as Record<string, unknown>)[key];
    if (plugins !== undefined && !Array.isArray(plugins)) return failed(`the ${key} entry in ${path} isn't a list`);
    return { path: realPath(path), text, config: config as Record<string, unknown>, key };
  } catch {
    return failed(`${path} isn't valid JSON; fix it, then run setup again`);
  }
}

/** Adds PDD Kit's plugin to the plugin list in `file` unless it is there; whether it wasn't. */
function addOpenCodePlugin(machine: Machine, file: OpenCodeFile): boolean {
  const entry = openCodeEntry(machine);
  const plugins = (file.config[file.key] as unknown[] | undefined) ?? [];
  if (listsOurPlugin(plugins.map(plugin => plugin === entry))) return false;
  machine.say(`  ${machine.dryRun ? "would add" : "adding"} ${entry} to the plugin list in ${printedPath(file.path)}`);
  if (!machine.dryRun) writeAtomically(file.path, jsonLike(file.text, { ...file.config, [file.key]: [...plugins, entry] }));
  return true;
}

/** Removes PDD Kit's plugin from the plugin list in `file`; whether it was there. */
function removeOpenCodePlugin(machine: Machine, file: OpenCodeFile): boolean {
  const entry = openCodeEntry(machine);
  const plugins = (file.config[file.key] as unknown[] | undefined) ?? [];
  const ours = plugins.map(plugin => plugin === entry);
  if (!listsOurPlugin(ours)) return false;
  machine.say(`  ${machine.dryRun ? "would remove" : "removing"} ${entry} from the plugin list in ${printedPath(file.path)}`);
  if (!machine.dryRun) writeAtomically(file.path, jsonLike(file.text, { ...file.config, [file.key]: keptPlugins(ours).map(at => plugins[at]) }));
  return true;
}

const ampLink = (machine: Machine) => join(machine.configHome, "amp", "plugins", "pdd-kit");
const ampSettings = (machine: Machine) => join(machine.configHome, "amp", "settings.json");
const pldbUrl = "https://pldb.kirancodes.me/mcp";

/** Whether `server` is exactly the entry `amp mcp add pldb <url>` writes for setup: the URL, and nothing else. */
const isSetupPldb = (server: unknown) =>
  typeof server === "object" &&
  server !== null &&
  !Array.isArray(server) &&
  JSON.stringify(Object.keys(server)) === '["url"]' &&
  (server as { url: unknown }).url === pldbUrl;

/** What setup and uninstall say of a pldb server a run stopped around an Amp command may have left. */
const ampStopped = "an earlier setup or uninstall stopped while it changed Amp's pldb server, so setup can't tell whether this one is PDD Kit's. If it is, remove it with `amp mcp remove pldb`";

/** Amp's pldb server as its settings hold it, or undefined when it has none. */
function ampPldb(machine: Machine): unknown {
  try {
    const servers = (JSON.parse(readFileSync(ampSettings(machine), "utf8")) as Record<string, Record<string, unknown> | undefined>)["amp.mcpServers"];
    return servers?.pldb;
  } catch {
    return undefined;
  }
}

/** Every 5 seconds, or as often as the status line the agent had: its refresh interval, in seconds. */
const refreshEvery = (original: Record<string, unknown> | undefined) =>
  typeof original?.refreshInterval === "number" ? Math.min(original.refreshInterval, 5) : 5;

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
    marketplace: namedMarketplace(jsonListing(market => (market.source === "directory" && typeof market.path === "string" ? market.path : undefined))),
    // Claude Code runs the command with its shell, in the project's folder, and re-runs it every refreshInterval seconds.
    statusLine: {
      settings: machine => join(machine.env.CLAUDE_CONFIG_DIR ? resolve(machine.env.CLAUDE_CONFIG_DIR) : join(machine.home, ".claude"), "settings.json"),
      // On Windows, Git Bash when it is installed, else PowerShell (https://code.claude.com/docs/en/statusline#windows-configuration).
      shell: platform => (platform === "win32" ? "bash-or-powershell" : "sh"),
      setting: (command, original) => ({ ...original, type: "command", command, padding: original?.padding ?? 0, refreshInterval: refreshEvery(original) }),
    },
    install(program, machine) {
      const market = addMarketplace(program, machine, this);
      if (!("name" in market)) return market;
      return program.change(["plugin", "install", `pdd-kit@${market.name}`, "--scope", "user"]) ? done("installed") : failed("claude plugin install failed");
    },
    uninstall(program, machine) {
      return removeMarketplace(program, machine, this, name => [
        ["plugin", "uninstall", `pdd-kit@${name}`, "--scope", "user"],
        ["plugin", "marketplace", "remove", name],
      ]);
    },
  } satisfies MarketplaceAgent,
  {
    id: "codex",
    label: "Codex",
    program: "codex",
    check: "codex mcp list",
    afterwards: "Restart Codex.",
    marketplace: namedMarketplace(codexListing),
    install(program, machine) {
      if (!present(machine.command)) return failed(`the pdd-kit command isn't at ${machine.command}; run PDD Kit's installer first`);
      const market = addMarketplace(program, machine, this);
      if (!("name" in market)) return market;
      if (!program.change(["plugin", "add", `pdd-kit@${market.name}`])) return failed("codex plugin add failed");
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
      const plugin = removeMarketplace(program, machine, this, name => [
        ["plugin", "remove", `pdd-kit@${name}`],
        ["plugin", "marketplace", "remove", name],
      ]);
      const holder = codexServerHolder(program, machine);
      if (holder === "unknown") return failed("couldn't read Codex's MCP servers");
      if (holder === "ours" && !program.change(["mcp", "remove", "pdd-kit"])) return failed("codex mcp remove failed");
      if (holder === "other") machine.say("  Kept Codex's pdd-kit MCP server: it runs another command.");
      return plugin;
    },
  } satisfies MarketplaceAgent,
  {
    id: "copilot",
    label: "Copilot CLI",
    program: "copilot",
    check: "copilot plugin list",
    afterwards: "Restart Copilot CLI.",
    marketplace: namedMarketplace(jsonListing(market => /^Local: (.+)$/.exec(String(market.source))?.[1])),
    // Copilot CLI runs the command with Node's shell: /bin/sh, or cmd.exe on Windows.
    statusLine: {
      settings: machine => join(machine.env.COPILOT_HOME ? resolve(machine.env.COPILOT_HOME) : join(machine.home, ".copilot"), "settings.json"),
      shell: platform => (platform === "win32" ? "cmd" : "sh"),
      setting: (command, original) => ({ ...original, type: "command", command, refreshInterval: refreshEvery(original) }),
    },
    install(program, machine) {
      const market = addMarketplace(program, machine, this);
      if (!("name" in market)) return market;
      return program.change(["plugin", "install", `pdd-kit@${market.name}`]) ? done("installed") : failed("copilot plugin install failed");
    },
    uninstall(program, machine) {
      return removeMarketplace(program, machine, this, name => [
        ["plugin", "uninstall", "pdd-kit"],
        ["plugin", "marketplace", "remove", name, "--force"],
      ]);
    },
  } satisfies MarketplaceAgent,
  {
    id: "droid",
    label: "Droid",
    program: "droid",
    check: "droid plugin list",
    afterwards: "Restart Droid.",
    marketplace: droidMarketplace,
    // Droid runs the command with sh -c and has no timer; beside the agent's own status line it shows one row more.
    statusLine: {
      settings: machine => join(machine.home, ".factory", "settings.json"),
      shell: () => "sh",
      setting: (command, original) => ({
        ...original,
        type: "command",
        command,
        padding: original?.padding ?? 0,
        ...(original ? { maxRows: Math.min(3, (typeof original.maxRows === "number" ? original.maxRows : 1) + 1) } : {}),
      }),
    },
    install(program, machine) {
      const market = addMarketplace(program, machine, this);
      if (!("name" in market)) return market;
      const installed = program.query("plugin", "list").stdout.includes(`pdd-kit@${market.name}`);
      const step = installed ? ["plugin", "update", `pdd-kit@${market.name}`] : ["plugin", "install", `pdd-kit@${market.name}`, "--scope", "user"];
      return program.change(step) ? done(installed ? "updated" : "installed") : failed(`droid ${step.slice(0, 2).join(" ")} failed`);
    },
    uninstall(program, machine) {
      return removeMarketplace(program, machine, this, name => [
        ["plugin", "uninstall", `pdd-kit@${name}`, "--scope", "user"],
        ["plugin", "marketplace", "remove", name],
      ]);
    },
  } satisfies MarketplaceAgent,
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
      const holder = kiroHolder(machine, state);
      if (holder === "other") {
        return failed("Kiro CLI already has a power named pdd-kit that setup didn't install; remove it with `kiro-cli powers uninstall pdd-kit`, then run setup again");
      }
      if (holder === "stopped") return failed(`${kiroStopped}, then run setup again`);
      // Kiro CLI copies a power, so every run installs it again, which updates the copy. A claim is saved first and
      // dropped once the command returns: only an install that succeeded makes the power setup's.
      if (!machine.dryRun) {
        state.kiroPending = true;
        saveState(machine, state);
      }
      const installed = program.change(["powers", "install", pluginRoot(machine, "kiro-cli")]);
      if (!machine.dryRun) {
        if (installed) state.kiroPower = folderFingerprint(kiroPower(machine));
        delete state.kiroPending;
        saveState(machine, state);
      }
      return installed ? done("installed") : failed("kiro-cli powers install failed");
    },
    uninstall(program, machine, state) {
      switch (kiroHolder(machine, state)) {
        case "ours":
          // Setup's record of the power goes before the power does, so a run stopped in between never leaves a record
          // that a power copied in later could match.
          if (!machine.dryRun) {
            delete state.kiroPower;
            state.kiroPending = true;
            saveState(machine, state);
          }
          if (!program.change(["powers", "uninstall", "pdd-kit"])) return failed("kiro-cli powers uninstall failed");
          if (!machine.dryRun) delete state.kiroPending;
          return done("removed");
        case "none":
          return done("nothing to remove");
        case "stopped":
          return done(`kept Kiro CLI's pdd-kit power: ${kiroStopped}`);
        default:
          return done("kept Kiro CLI's pdd-kit power: setup didn't install it");
      }
    },
  },
  {
    id: "opencode",
    label: "OpenCode",
    program: "opencode",
    check: "the plugin lists in ~/.config/opencode/opencode.json and tui.json",
    afterwards: "Restart OpenCode.",
    install(_program, machine) {
      const files = [openCodeConfig(machine, "opencode"), openCodeConfig(machine, "tui")];
      const problem = files.find(file => "ok" in file);
      if (problem) return problem as Failure;
      for (const file of files) {
        if ("jsonc" in file) machine.say(`  OpenCode's terminal settings are in ${printedPath(file.jsonc)}, which setup doesn't edit; add ${openCodeEntry(machine)} to its plugin list to see verification progress there`, "notice");
      }
      const added = files.map(file => "path" in file && addOpenCodePlugin(machine, file));
      return done(added.includes(true) ? "installed" : "already in the plugin list");
    },
    uninstall(_program, machine) {
      const files = [openCodeConfig(machine, "opencode"), openCodeConfig(machine, "tui"), openCodeConfig(machine, "cli")];
      const problem = files.find(file => "ok" in file);
      if (problem) return problem as Failure;
      const removed = files.map(file => "path" in file && removeOpenCodePlugin(machine, file));
      return done(removed.includes(true) ? "removed" : "nothing to remove");
    },
  },
  {
    id: "amp",
    label: "Amp",
    program: "amp",
    check: "amp plugins list",
    afterwards: "In Amp, run thread: reload configuration, or restart Amp.",
    installerAction: "restart Amp",
    install(program, machine, state) {
      const link = ampLink(machine);
      const target = pluginRoot(machine, "amp-plugin");
      const before = integration(machine, "amp-plugin");
      if (present(link) && !linksTo(link, target, machine.platform)) {
        if (!linksTo(link, before, machine.platform)) return failed(`${link} already holds another plugin named pdd-kit; move it away, then run setup again`);
        // Setup's own link to apps/amp-plugin, where the plugin was before it moved into .plugin-root.
        machine.say(`  ${machine.dryRun ? "would remove" : "removing"} the link ${printedPath(link)} to ${printedPath(before)}`);
        if (!machine.dryRun) (machine.platform === "win32" ? rmdirSync : unlinkSync)(link);
      }
      if (!linksTo(link, target, machine.platform)) {
        machine.say(`  ${machine.dryRun ? "would link" : "linking"} ${printedPath(link)} to ${printedPath(target)}`);
        if (!machine.dryRun) {
          mkdirSync(dirname(link), { recursive: true });
          symlinkSync(target, link, machine.platform === "win32" ? "junction" : "dir");
        }
      }
      // A plugin can't add an MCP server, so pldb goes into Amp's settings; setup leaves a pldb that was there already.
      // A claim is saved before `amp mcp add` and dropped once it returns: only an add that succeeded makes the server
      // setup's. A server whose entry is exactly setup's, found with a claim, may be setup's or anyone's.
      const server = ampPldb(machine);
      if (server === undefined) {
        if (!machine.dryRun) {
          delete state.ampPldb;
          state.ampPending = true;
          saveState(machine, state);
        }
        const added = program.change(["mcp", "add", "pldb", pldbUrl]);
        if (!machine.dryRun) {
          if (added) state.ampPldb = true;
          delete state.ampPending;
          saveState(machine, state);
        }
        if (!added) return failed("amp mcp add failed");
      } else if (state.ampPending) {
        if (isSetupPldb(server)) return failed(`${ampStopped}, then run setup again`);
        if (!machine.dryRun) {
          delete state.ampPending;
          saveState(machine, state);
        }
      }
      return done("installed");
    },
    uninstall(program, machine, state) {
      const link = ampLink(machine);
      if (linksTo(link, pluginRoot(machine, "amp-plugin"), machine.platform) || linksTo(link, integration(machine, "amp-plugin"), machine.platform)) {
        machine.say(`  ${machine.dryRun ? "would remove" : "removing"} the link ${printedPath(link)}`);
        if (!machine.dryRun) (machine.platform === "win32" ? rmdirSync : unlinkSync)(link);
      }
      const server = ampPldb(machine);
      if (state.ampPldb && isSetupPldb(server)) {
        // Setup's record of the server goes before the server does, so a run stopped in between never leaves a record a
        // server added later could match.
        if (!machine.dryRun) {
          delete state.ampPldb;
          state.ampPending = true;
          saveState(machine, state);
        }
        if (!program.change(["mcp", "remove", "pldb"])) return failed("amp mcp remove failed");
        if (!machine.dryRun) delete state.ampPending;
      } else if (state.ampPending && isSetupPldb(server)) {
        machine.say(`  Kept Amp's pldb server: ${ampStopped}.`);
      } else if (!machine.dryRun) {
        // A record of a server that is gone, or of one whose entry isn't exactly setup's: someone else's settings.
        if (state.ampPldb && server !== undefined) machine.say("  Kept Amp's pldb server: its settings aren't exactly the ones setup adds.");
        delete state.ampPldb;
        delete state.ampPending;
      }
      return done("removed");
    },
  },
];
