import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { astGrepSummary, astGrepTool, pldbServer, runAstGrep, sessionEnvironment, type AstGrepToolDetails } from "@githubnext/pdd-kit-core";

/** The PDD Kit skills: vendored into the published package, or the repository's own copy in a checkout. */
function skillsRoot(): string | undefined {
  return [new URL("./skills", import.meta.url), new URL("../skills/core", import.meta.url)]
    .map(url => fileURLToPath(url))
    .find(dir => existsSync(dir));
}

/**
 * Each PDD Kit skill not already installed in `~/.agents/skills`, where the installer puts them for other agents. Pi
 * reads that folder too, and two skills with one name load only the first, with a warning.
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

export default function pddKit(pi: ExtensionAPI): void {
  pi.registerTool<typeof astGrepTool.parameters, AstGrepToolDetails>({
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

  pi.registerMcpServer(pldbServer.name, { url: pldbServer.url, description: pldbServer.description });

  pi.on("resources_discover", () => ({ skillPaths: pddKitSkillPaths() }));

  pi.on("session_start", async (_event, ctx) => {
    const environment = await sessionEnvironment({ cwd: ctx.cwd });
    prependPath(environment.pathPrepend);
    Object.assign(process.env, environment.env);
  });
}
