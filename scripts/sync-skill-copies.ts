import { cpSync, existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = fileURLToPath(new URL("..", import.meta.url));
export const coreSkillsDir = join(repoRoot, "apps", "skills", "core");
export const launcherDir = "apps/claude-code-plugin/.plugin-root/scripts";
export const mcpLauncher = `${launcherDir}/pdd-kit-mcp.mjs`;
export const launcherScripts = ["pdd-kit.mjs", "pdd-kit-mcp.mjs"];
export const mcpStartScripts = ["pdd-kit-mcp", "pdd-kit-mcp.cmd"];
export const sessionHookScripts = ["session-env", "session-env.cmd", "session-env.mjs"];
export const pluginsWithSkillCopies = ["apps/amp-plugin/.plugin-root", "apps/claude-code-plugin/.plugin-root", "apps/codex/.plugin-root", "apps/copilot/.plugin-root", "apps/droid-plugin/.plugin-root", "apps/gemini/.plugin-root", "apps/kiro-cli/.plugin-root"];
export const pluginsWithMcpLauncher = ["apps/claude-code-plugin/.plugin-root", "apps/copilot/.plugin-root", "apps/droid-plugin/.plugin-root", "apps/gemini/.plugin-root", "apps/kiro-cli/.plugin-root"];
export const pluginsWithMcpStartScripts = ["apps/claude-code-plugin/.plugin-root", "apps/droid-plugin/.plugin-root", "apps/gemini/.plugin-root", "apps/kiro-cli/.plugin-root"];
export const pluginsWithSessionHook = ["apps/claude-code-plugin/.plugin-root", "apps/droid-plugin/.plugin-root"];

export function coreSkillNames(): string[] {
  if (!existsSync(coreSkillsDir)) return [];
  return readdirSync(coreSkillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(coreSkillsDir, entry.name, "SKILL.md")))
    .map((entry) => entry.name)
    .sort();
}

export function syncSkillCopies(): void {
  for (const plugin of pluginsWithSkillCopies) {
    const skills = join(repoRoot, plugin, "skills");
    rmSync(skills, { recursive: true, force: true });
    for (const name of coreSkillNames()) {
      cpSync(join(coreSkillsDir, name), join(skills, name), { recursive: true });
    }
  }
  const copyScript = (plugin: string, script: string) => {
    const copy = join(repoRoot, plugin, "scripts", script);
    if (copy !== join(repoRoot, launcherDir, script)) cpSync(join(repoRoot, launcherDir, script), copy);
  };
  for (const plugin of pluginsWithMcpLauncher) {
    for (const script of launcherScripts) copyScript(plugin, script);
  }
  for (const plugin of pluginsWithMcpStartScripts) {
    for (const script of mcpStartScripts) copyScript(plugin, script);
  }
  for (const plugin of pluginsWithSessionHook) {
    for (const script of sessionHookScripts) copyScript(plugin, script);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  syncSkillCopies();
  console.log(`Copied ${coreSkillNames().length} skills into ${pluginsWithSkillCopies.join(", ")}, the pdd-kit launcher scripts into ${pluginsWithMcpLauncher.join(", ")}, the scripts that start it into ${pluginsWithMcpStartScripts.join(", ")}, and the session-start hook into ${pluginsWithSessionHook.join(", ")}.`);
}
