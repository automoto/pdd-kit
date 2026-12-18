import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import type { PluginAPI, StatusItem } from "@ampcode/plugin";
import { astGrepTool, progressDisplay, progressView, runAstGrep, updateNotice, type AstGrepParams } from "@githubnext/pdd-kit-core";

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
 * The verification progress of the project `cwd` is in, as a status item in Amp's status line: shown while the project
 * has a progress record, redrawn when a session starts, after each tool and turn, and whenever the record changes.
 * Status items are an experimental Amp API, so an Amp without it shows nothing.
 */
async function showProgress(amp: PluginAPI, cwd: string): Promise<(() => void) | undefined> {
  const experimental = amp.experimental;
  if (experimental === undefined) return;
  let item: StatusItem | undefined;
  const display = progressDisplay();
  const refresh = () => void display.refresh();
  amp.on("tool.result", refresh);
  amp.on("agent.end", refresh);
  amp.onDispose(() => display.stop());
  await display.start(cwd, {
    setStatus(_key, text) {
      if (text === undefined) {
        item?.unsubscribe();
        item = undefined;
      } else {
        item ??= experimental.createStatusItem();
        item.update({ text });
      }
    },
  });
  return refresh;
}

/**
 * The checklist of the project `cwd` is in, as Markdown for a dialog: in a code block, so its columns stay aligned,
 * fenced with more backticks than any run in it. Without a record it says so in a plain line.
 */
async function statusMessage(cwd: string): Promise<string> {
  const view = await progressView(cwd);
  if (view === undefined) return "No verification in progress in this project.";
  if (view.checklist.length === 0) return view.line;
  const text = view.checklist.join("\n");
  const fence = "`".repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map(run => run[0].length + 1)));
  return `${fence}text\n${text}\n${fence}`;
}

/**
 * PDD Kit for Amp: `ast_grep` as a plugin tool, searching the workspace Amp has open, the PDD Kit skills, registered
 * from the plugin's own `skills/` folder, the project's verification progress in the status line, and its checklist
 * in a dialog from the command palette's `PDD Kit: pdd-status`.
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
  amp.registerCommand("pdd-status", { title: "pdd-status", category: "PDD Kit", description: "Where verification stands in this project" }, async ctx => {
    await ctx.ui.confirm({ title: "PDD Kit", message: await statusMessage(cwd), confirmButtonText: "Close" });
  });
  const refresh = await showProgress(amp, cwd);
  amp.on("session.start", () => {
    refresh?.();
    const notice = updateNotice({ inProcess: true });
    if (notice !== undefined) amp.ui.notify(notice).catch(() => {});
  });
}
