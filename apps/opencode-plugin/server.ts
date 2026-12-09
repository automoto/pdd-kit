import { astGrepSummary, astGrepTool, runAstGrep, type AstGrepParams } from "@githubnext/pdd-kit-core";

import { addPddKitEnvironment, pldbMcpConfig, readSkills } from "./shared.ts";

/**
 * The part of OpenCode 2's plugin context this plugin uses, as `@opencode/plugin` 2.4.6 declares it. The package isn't a
 * dependency: its types pull in OpenCode's whole AI stack, and the host passes the context at run time.
 */
interface OpenCode2Context {
  location: { directory: string };
  tool: { transform(callback: (tools: { add(tool: OpenCode2Tool): void }) => void): Promise<unknown> };
  skill: { transform(callback: (skills: { get(id: string): unknown; add(skill: OpenCode2Skill): void }) => void): Promise<unknown> };
  mcp: { transform(callback: (servers: { get(name: string): unknown; set(name: string, config: typeof pldbMcpConfig): void }) => void): Promise<unknown> };
  shell: { hook(name: "create.before", callback: (input: { cwd: string; env: Record<string, string | undefined> }) => Promise<void>): Promise<unknown> };
}

interface OpenCode2Tool {
  name: string;
  description: string;
  input: Record<string, unknown>;
  execute(input: unknown, context: { signal: AbortSignal }): Promise<{ content: string; metadata: Record<string, unknown> }>;
}

interface OpenCode2Skill {
  id: string;
  name: string;
  description: string;
  path: string;
  content: string;
}

/**
 * PDD Kit for OpenCode 2: `ast_grep` as a native tool, the PDD Kit skills, the `pldb` MCP server, and `pdd-kit` first on
 * the shell's PATH. OpenCode 2 loads this file through the package's `exports["."]`.
 */
const pddKit = {
  id: "pdd-kit",
  setup: async (ctx: OpenCode2Context): Promise<void> => {
    const directory = ctx.location.directory;
    await ctx.tool.transform(tools => {
      tools.add({
        name: astGrepTool.name,
        description: astGrepTool.description,
        input: { ...astGrepTool.parameters },
        execute: async (input, context) => {
          const result = await runAstGrep(input as AstGrepParams, { cwd: directory, signal: context.signal });
          return { content: result.content[0].text, metadata: { title: astGrepSummary(result.details), ...result.details } };
        },
      });
    });
    const skills = readSkills();
    await ctx.skill.transform(editor => {
      for (const skill of skills) {
        if (!editor.get(skill.name)) editor.add({ id: skill.name, name: skill.name, description: skill.description, path: skill.path, content: skill.content });
      }
    });
    await ctx.mcp.transform(servers => {
      if (!servers.get("pldb")) servers.set("pldb", pldbMcpConfig);
    });
    await ctx.shell.hook("create.before", input => addPddKitEnvironment(input.cwd, input.env));
  },
};

export default pddKit;
