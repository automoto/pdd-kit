import { astGrepSummary, astGrepTool, runAstGrep, type AstGrepParams } from "@githubnext/pdd-kit-core";
import { tool, type Plugin } from "@opencode-ai/plugin";

import { addPddKitEnvironment, pldbMcpConfig, skillsDirectory, zodShape, type ZodBuilders } from "./shared.ts";

/** OpenCode 1's config as this plugin edits it: its skill folders and MCP servers. */
interface EditableConfig {
  skills?: { paths?: string[]; urls?: string[] };
  mcp?: Record<string, unknown>;
}

/**
 * PDD Kit for OpenCode 1: `ast_grep` as a native tool, the PDD Kit skills, the `pldb` MCP server, and `pdd-kit` first
 * on the shell's PATH, with the session and tool call the shell runs in, so `pdd-kit` can link a step to its chat. OpenCode
 * 1 loads this file through the package's `main` and calls every function it exports, so it exports only this one. It
 * reads nothing of the input OpenCode calls it with, so it takes none.
 */
const pddKit = (async () => ({
  config: async input => {
    const config = input as EditableConfig;
    const skills = skillsDirectory();
    const paths = config.skills?.paths ?? [];
    config.skills = { ...config.skills, paths: paths.includes(skills) ? paths : [...paths, skills] };
    config.mcp = { ...config.mcp, pldb: config.mcp?.pldb ?? pldbMcpConfig };
  },
  "shell.env": async ({ cwd, sessionID, callID }, output) => {
    await addPddKitEnvironment(cwd, output.env);
    if (sessionID !== undefined) output.env.PDD_KIT_OPENCODE_SESSION = sessionID;
    if (callID !== undefined) output.env.PDD_KIT_OPENCODE_CALL = callID;
  },
  tool: {
    [astGrepTool.name]: tool({
      description: astGrepTool.description,
      args: zodShape(astGrepTool.parameters, tool.schema as unknown as ZodBuilders) as unknown as Parameters<typeof tool>[0]["args"],
      async execute(args, context) {
        const result = await runAstGrep(args as AstGrepParams, { cwd: context.directory, signal: context.abort });
        return { title: astGrepSummary(result.details), output: result.content[0].text, metadata: { ...result.details } };
      },
    }),
  },
})) satisfies Plugin;

export default pddKit;
