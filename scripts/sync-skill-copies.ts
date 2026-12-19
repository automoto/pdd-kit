import { cpSync, existsSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

import { distinctNames } from "../packages/core/src/agent-variable-rules.ts";
import { printedPath } from "../packages/core/src/workflows/lib/printed-path.ts";

export const repoRoot = fileURLToPath(new URL("..", import.meta.url));
export const coreSkillsDir = join(repoRoot, "apps", "skills", "core");
/**
 * Skills that only some plugins ship, such as `pdd-status` for the agents with no other way to add the command. The folder
 * is hidden, so tools that collect skills from every `skills/` folder don't find them, and Atomic and Pi, which read
 * `apps/skills/core`, never get them.
 */
export const agentSkillsDir = join(repoRoot, "apps", "skills", ".agent-only");
export const launcherDir = "apps/claude-code-plugin/.plugin-root/scripts";
export const mcpLauncher = `${launcherDir}/pdd-kit-mcp.mjs`;
export const agentVariablesScript = "agent-variables.mjs";
export const launcherScripts = ["pdd-kit.mjs", agentVariablesScript];
export const mcpStartScripts = ["pdd-kit-mcp", "pdd-kit-mcp.cmd"];
export const sessionHookScripts = ["session-env", "session-env.cmd", "session-env.mjs"];
export const progressHookScripts = ["progress-hook", "progress-hook.cmd", "progress-hook.mjs"];
/** A plugin that carries copies of the core skills, what else it carries from the launcher's folder, and its agent's variables. */
export interface Plugin {
  readonly root: string;
  /** Starts `pdd-kit mcp` through the launcher scripts. */
  readonly mcpLauncher?: boolean;
  /** Starts the launcher by the sh and .cmd start scripts, which find Node only in absolute PATH folders. */
  readonly mcpStartScripts?: boolean;
  /** Sets up the session's shell environment at session start. */
  readonly sessionHook?: boolean;
  /** Runs `pdd-kit tool progress hook` after a tool or for a notice at session start. */
  readonly progressHook?: boolean;
  /** The variable in which the agent names the project folder, for an agent that starts the MCP server in another folder. */
  readonly projectDirVariable?: string;
  /** The variable that names the file the agent reads the session's environment from. */
  readonly envFileVariable?: string;
  /** Skills from `apps/skills/.agent-only` that this plugin ships beside the core skills. */
  readonly agentSkills?: readonly string[];
}

export const plugins: readonly Plugin[] = [
  { root: "apps/amp-plugin/.plugin-root" },
  { root: "apps/claude-code-plugin/.plugin-root", mcpLauncher: true, mcpStartScripts: true, sessionHook: true, projectDirVariable: "CLAUDE_PROJECT_DIR", envFileVariable: "CLAUDE_ENV_FILE" },
  { root: "apps/codex/.plugin-root", progressHook: true, agentSkills: ["pdd-status", "pdd-graph"] },
  { root: "apps/copilot/.plugin-root", mcpLauncher: true, progressHook: true, projectDirVariable: "COPILOT_SESSION_CWD", agentSkills: ["pdd-status", "pdd-graph"] },
  { root: "apps/droid-plugin/.plugin-root", mcpLauncher: true, mcpStartScripts: true, sessionHook: true, envFileVariable: "CLAUDE_ENV_FILE" },
  { root: "apps/gemini/.plugin-root", mcpLauncher: true, mcpStartScripts: true, progressHook: true },
  { root: "apps/kiro-cli/.plugin-root", mcpLauncher: true, mcpStartScripts: true, agentSkills: ["pdd-status", "pdd-graph"] },
];

export const pluginsWithSkillCopies = plugins.map((plugin) => plugin.root);
export const pluginsWithLauncher = plugins.filter((plugin) => plugin.mcpLauncher || plugin.sessionHook || plugin.progressHook).map((plugin) => plugin.root);
export const pluginsWithMcpLauncher = plugins.filter((plugin) => plugin.mcpLauncher).map((plugin) => plugin.root);
export const pluginsWithMcpStartScripts = plugins.filter((plugin) => plugin.mcpStartScripts).map((plugin) => plugin.root);
export const pluginsWithSessionHook = plugins.filter((plugin) => plugin.sessionHook).map((plugin) => plugin.root);
export const pluginsWithProgressHook = plugins.filter((plugin) => plugin.progressHook).map((plugin) => plugin.root);

const variables = (names: (string | undefined)[]) => `[${distinctNames(names.filter((name): name is string => name !== undefined)).map((name) => JSON.stringify(name)).join(", ")}]`;

/**
 * The launcher's table of agent variables, in the plugins' order: `pdd-kit.mjs` takes the project folder from the first
 * of `projectDirVariables` that is set, and `session-env.mjs` writes to the file the first of `envFileVariables` names.
 */
export function agentVariablesModule(list: readonly Plugin[] = plugins): string {
  return [
    `// npm run sync:skill-copies writes this file from the plugins in scripts/sync-skill-copies.ts.`,
    `export const projectDirVariables = ${variables(list.map((plugin) => plugin.projectDirVariable))};`,
    `export const envFileVariables = ${variables(list.map((plugin) => plugin.envFileVariable))};`,
    "",
  ].join("\n");
}

export function coreSkillNames(): string[] {
  if (!existsSync(coreSkillsDir)) return [];
  return readdirSync(coreSkillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(coreSkillsDir, entry.name, "SKILL.md")))
    .map((entry) => entry.name)
    .sort();
}

export function syncSkillCopies(): void {
  for (const plugin of plugins) {
    const skills = join(repoRoot, plugin.root, "skills");
    rmSync(skills, { recursive: true, force: true });
    const sources = [...coreSkillNames().map((name) => join(coreSkillsDir, name)), ...(plugin.agentSkills ?? []).map((name) => join(agentSkillsDir, name))];
    for (const source of sources) {
      cpSync(source, join(skills, basename(source)), { recursive: true });
    }
  }
  writeFileSync(join(repoRoot, launcherDir, agentVariablesScript), agentVariablesModule());
  const copyScript = (plugin: string, script: string) => {
    const copy = join(repoRoot, plugin, "scripts", script);
    if (copy !== join(repoRoot, launcherDir, script)) cpSync(join(repoRoot, launcherDir, script), copy);
  };
  for (const plugin of pluginsWithLauncher) {
    for (const script of launcherScripts) copyScript(plugin, script);
  }
  for (const plugin of pluginsWithMcpLauncher) copyScript(plugin, basename(mcpLauncher));
  for (const plugin of pluginsWithMcpStartScripts) {
    for (const script of mcpStartScripts) copyScript(plugin, script);
  }
  for (const plugin of pluginsWithSessionHook) {
    for (const script of sessionHookScripts) copyScript(plugin, script);
  }
  for (const plugin of pluginsWithProgressHook) {
    for (const script of progressHookScripts) copyScript(plugin, script);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  syncSkillCopies();
  const agentOnly = plugins.filter((plugin) => plugin.agentSkills?.length).map((plugin) => `${plugin.agentSkills!.join(", ")} into ${printedPath(plugin.root)}`);
  console.log(`Copied ${coreSkillNames().length} skills into ${pluginsWithSkillCopies.map(printedPath).join(", ")}, ${agentOnly.join(", ")}, the pdd-kit launcher scripts into ${pluginsWithLauncher.map(printedPath).join(", ")}, the MCP launcher into ${pluginsWithMcpLauncher.map(printedPath).join(", ")}, the scripts that start it into ${pluginsWithMcpStartScripts.map(printedPath).join(", ")}, the session-start hook into ${pluginsWithSessionHook.map(printedPath).join(", ")}, and the progress hook into ${pluginsWithProgressHook.map(printedPath).join(", ")}.`);
}
