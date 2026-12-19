import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getMarkdownTheme, type ExtensionAPI } from "@bastani/atomic";
import { getCapabilities, hyperlink, Key, Markdown, matchesKey, Text, truncateToWidth, visibleWidth } from "@bastani/atomic-tui";
import { astGrepSummary, astGrepTool, atomicReader, progressDisplay, progressPanel, runAstGrep, sessionEnvironment, storedSessionReader, updateNotice, type AstGrepToolDetails, type PanelKey, type PanelView } from "@githubnext/pdd-kit-core";

/**
 * The theme colour of each tone in the /pdd-status and /pdd-graph panels: green for done, the warning colour (the theme's orange) for the step under way, red for a
 * stop, and muted (not dim, which is too faint to read) for what is still to do. A mark and a word always say the same.
 */
const toneColours = { done: "success", now: "warning", "to-do": "muted", stopped: "error", attention: "warning", muted: "muted" } as const;

/** A tone in the agent's theme: bold for what leads, and bold in the warning colour for what waits on the person. */
const themePaint = (theme: { fg(color: (typeof toneColours)[keyof typeof toneColours], text: string): string; bold(text: string): string }) =>
  (tone: keyof typeof toneColours | "strong" | "selected", text: string) => tone === "selected" ? `\x1b[7m${theme.bold(text)}\x1b[27m` : tone === "strong" ? theme.bold(text) : tone === "attention" ? theme.bold(theme.fg("warning", text)) : theme.fg(toneColours[tone], text);

/** The key that opens a preview's numbered file, 1 to 9, in any form the terminal sends. */
const fileKeyOf = (data: string): PanelKey | undefined => {
  const digit = (["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const).find(digit => matchesKey(data, digit));
  return digit === undefined ? undefined : `file-${digit}`;
};

/** Which of the /pdd-status panel's keys `data` is: the arrows, Enter, Page Up and Page Down, g, Tab, j, k, p, o and 1 to 9, in any form the terminal sends. */
const panelKeyOf = (data: string): PanelKey | undefined =>
  matchesKey(data, Key.up) ? "up" : matchesKey(data, Key.down) ? "down" : matchesKey(data, Key.enter) ? "open" : matchesKey(data, Key.pageUp) ? "page-up" : matchesKey(data, Key.pageDown) ? "page-down" : matchesKey(data, "g") ? "switch-view" : matchesKey(data, Key.tab) ? "next-plan" : matchesKey(data, "j") ? "down" : matchesKey(data, "k") ? "up" : matchesKey(data, "p") ? "paste" : matchesKey(data, "o") ? "open-in-editor" : fileKeyOf(data);

/** The PDD Kit skills: vendored into the published package, or the repository's own copy in a checkout. */
function skillsRoot(): string | undefined {
  return [new URL("./skills", import.meta.url), new URL("../skills/core", import.meta.url)]
    .map(url => fileURLToPath(url))
    .find(dir => existsSync(dir));
}

/**
 * Each PDD Kit skill not already installed in `~/.agents/skills`, where the installer puts them for other agents. Atomic
 * reads that folder too, and two skills with one name would both load.
 */
export function pddKitSkillPaths(home: string = homedir()): string[] {
  const root = skillsRoot();
  if (!root) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && existsSync(join(root, entry.name, "SKILL.md")))
    .filter(entry => !existsSync(join(home, ".agents", "skills", entry.name, "SKILL.md")))
    .map(entry => join(root, entry.name));
}

function prependPath(entries: readonly string[]): void {
  const rest = (process.env.PATH ?? "").split(delimiter).filter(entry => entry && !entries.includes(entry));
  process.env.PATH = [...entries, ...rest].join(delimiter);
}

export default function pddKit(atomic: ExtensionAPI): void {
  atomic.registerTool<typeof astGrepTool.parameters, AstGrepToolDetails>({
    ...astGrepTool,
    promptGuidelines: [...astGrepTool.promptGuidelines],
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      return runAstGrep(params, { cwd: ctx.cwd, signal });
    },
    renderCall(args, theme) {
      let text = theme.fg("toolTitle", theme.bold("ast_grep "));
      if (args.pat) text += theme.fg("accent", args.pat);
      if (args.paths?.length) text += " " + theme.fg("dim", args.paths.join(", "));
      return new Text(text, 0, 0);
    },
    renderResult(result, _options, theme) {
      const first = result.content[0];
      const text = result.details ? astGrepSummary(result.details) : first?.type === "text" ? first.text : "";
      return new Text(theme.fg("muted", text), 0, 0);
    },
  });

  atomic.on("resources_discover", () => ({ skillPaths: pddKitSkillPaths() }));

  const progress = progressDisplay(process.stdout);

  atomic.on("session_start", async (_event, ctx) => {
    const environment = await sessionEnvironment({ cwd: ctx.cwd });
    prependPath(environment.pathPrepend);
    Object.assign(process.env, environment.env);
    if (ctx.hasUI) await progress.start(ctx.cwd, { setStatus: (key, text) => ctx.ui.setStatus(key, text), ...ctx.ui.theme === undefined ? {} : { paint: themePaint(ctx.ui.theme) } });
    const notice = ctx.hasUI ? updateNotice({ inProcess: true }) : undefined;
    if (notice !== undefined) ctx.ui.notify(notice, "info");
  });

  const openPanel = async (ctx: Parameters<Parameters<typeof atomic.registerCommand>[1]["handler"]>[1], view: PanelView) => {
    if (!ctx.hasUI) return;
    await ctx.ui.custom<void>((tui, theme, _keybindings, done) => progressPanel(ctx.cwd, {
      view,
      requestRender: () => tui.requestRender(),
      close: () => done(),
      isClose: data => matchesKey(data, Key.escape) || matchesKey(data, "q"),
      keyOf: panelKeyOf,
      measure: visibleWidth,
      fit: (text, width) => truncateToWidth(text, width),
      paint: themePaint(theme),
      rows: () => tui.terminal.rows,
      putInPrompt: text => ctx.ui.pasteToEditor(text),
      renderMarkdown: (text, width) => new Markdown(text, 0, 0, getMarkdownTheme()).render(width),
      ...getCapabilities().hyperlinks ? { hyperlink } : {},
      opensLinksItself: true,
      readers: { atomic: storedSessionReader(atomicReader, async session => (await ctx.sessionManager.getSessionStore().load(session)).entries) },
    }), { overlay: true });
  };

  atomic.registerCommand("pdd-status", {
    description: "Show where this project's verification stands, step by step",
    handler: async (_args, ctx) => await openPanel(ctx, "checklist"),
  });

  atomic.registerCommand("pdd-graph", {
    description: "Show this project's verification as a graph: each step, the path the run took and each move back",
    handler: async (_args, ctx) => await openPanel(ctx, "graph"),
  });

  atomic.on("tool_execution_end", async (_event, ctx) => {
    await progress.refresh(ctx.cwd);
  });

  atomic.on("session_shutdown", () => {
    progress.stop();
  });
}
