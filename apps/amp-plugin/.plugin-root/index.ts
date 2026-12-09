import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import type { PluginAPI } from "@ampcode/plugin";
import { astGrepTool, runAstGrep, type AstGrepParams } from "@githubnext/pdd-kit-core";

export const description = "PDD Kit: plan a spec with you, prove your code against it, and search code by its syntax tree with ast_grep.";

/** The plugin's committed copy of apps/skills/core (npm run sync:skill-copies keeps it equal). */
const skillsFolder = fileURLToPath(new URL("./skills", import.meta.url));

/** The skill folders in the plugin's `skills/`, in name order. */
export function bundledSkills(): string[] {
  return readdirSync(skillsFolder, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && existsSync(join(skillsFolder, entry.name, "SKILL.md")))
    .map(entry => entry.name)
    .sort();
}

/**
 * PDD Kit for Amp: `ast_grep` as a plugin tool, searching the workspace Amp has open, and the PDD Kit skills, registered
 * from the plugin's own `skills/` folder.
 */
export default async function pddKit(amp: PluginAPI): Promise<void> {
  const workspace = amp.system.workspaceRoot;
  const cwd = workspace ? amp.helpers.filePathFromURI(workspace) : process.cwd();
  amp.registerTool({
    name: astGrepTool.name,
    title: astGrepTool.label,
    description: astGrepTool.description,
    inputSchema: { ...astGrepTool.parameters },
    async execute(input, ctx) {
      const result = await runAstGrep(input as AstGrepParams, { cwd, signal: ctx.signal });
      return result.content[0].text;
    },
  });
  for (const name of bundledSkills()) {
    try {
      await amp.registerSkill({ path: `skills/${name}` });
    } catch (error) {
      amp.logger.log(`PDD Kit: Amp refused the ${name} skill: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
