# 1. One core for every coding agent

Date: 2026-12-08

## Context

PDD Kit has three parts: workflow skills, the `pdd-kit` command that installs and runs the proof backends, and the `ast_grep` structural search tool. None of them needs a particular coding agent. An agent that can run a shell, read a skill and call a tool can use all of them.

Coding agents differ in how they take extensions. Some load native extensions that register custom tools (Atomic, Pi, OpenCode). Some install plugins that bundle skills, hooks and Model Context Protocol (MCP) servers (Claude Code, GitHub Copilot CLI, Droid, Gemini CLI). Others read configuration files and a skills folder (Codex, Kiro, Amp). Writing PDD Kit separately for each agent would multiply every change by the number of agents, and the copies would drift apart.

## Decision

- Keep one core and give each agent a thin adapter:
  - `packages/core` holds the proof backends and their pins, plan check, the workflow helpers, the `ast_grep` tool's definition and runner, and the MCP server. It imports no agent's SDK.
  - `apps/skills/core` holds the skills once, in the [Agent Skills](https://agentskills.io/specification) format.
  - `apps/<agent>/` connects the core to one agent and does nothing else.
- Give each agent the core through the strongest mechanism it has:
  - A native extension with custom tools, for agents with an extension API: Atomic and Pi (the Atomic package mirrors the Pi package), and OpenCode.
  - A plugin with skills and MCP servers, for agents with plugins: Claude Code, Copilot CLI, Droid and Gemini CLI.
  - Configuration plus skills, for the rest: Codex, Kiro and Amp.
- Serve `ast_grep` over MCP (`pdd-kit mcp`) to agents without an extension API, with the same parameters and output as the native tool.
- Ship no browser interface. The agent's terminal UI is the interface.
- Run on a person's own machine: plans and research live in the project, and questions go to the person in the agent's chat. See the [plan layout](../packages/core/docs/readable-plan.md#find-the-plan).
- Name packages in the `@githubnext/pdd-kit-*` scope.

## Consequences

- A change to a tool or a skill is made once and reaches every agent.
- Agents without an extension API get `ast_grep` through MCP. They get session setup through their own session hook, the installer, or `pdd-kit tool env`. That setup puts `pdd-kit`, the pinned Verus, and the pinned `lsc` on `PATH`, as an extension does at start.
- A feature that only one agent can provide stays out of the core.
