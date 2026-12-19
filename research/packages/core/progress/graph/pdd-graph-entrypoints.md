# /pdd-graph: the seven entrypoints

[Module](__research__.md) · [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) · [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md)

The former pdd-graph plan was the top plan for /pdd-graph: the seven entrypoints the hosts register, each traced from the host down to the proven rules. Its Summary follows unchanged, then where each entrypoint's invariants are now. Disa's intent answer and the decisions are on [`Atomic /pdd-graph`](../../../../../plans/apps/atomic-extension/pdd-graph.md#decisions).

## The former Summary

- **What it does:** Shows a verification run as a checklist or a graph, in seven entrypoints the hosts register. Each entrypoint reaches proven rules and drawings through tested adapters; the panel's selection is modelled in TLA+. This plan names, for each, what is proven, what is only tested and what is trusted.
- **Entrypoints:**
  - `Atomic /pdd-graph`, `Pi /pdd-graph` → `pddKit`, `pddKit`, `progressPanel`: Both commands open the progress panel over the chat on the graph view, drawn as the metro map, the flow chart or the compact line by the room the panel has.
  - `Atomic /pdd-status`, `Pi /pdd-status` → `pddKit`, `pddKit`, `progressPanel`: Both commands open the same panel on the checklist, where g switches to the graph with the same item selected.
  - `OpenCode 1 /pdd-status` → `registerStatusDialog`: The command lists the recorded steps and answered questions in OpenCode's dialog, from the same groups the checklist reads, and opens one's card.
  - `pdd-kit tool progress show --format graph` → `progressGraph`: Prints the checklist's top, then the plan drawn as the metro map, the flow chart or the compact line, then the record note, for 80 columns unless a width is given.
  - `pdd-kit tool progress show --format mermaid` → `mermaidGraph`: Prints the focused plan as a Mermaid flow chart, for a pull request or a plan, with every move back the history records.
  - `pdd-kit tool progress watch`, `Claude Code /pdd-graph` → `watchPanel`, `pdd-status.mjs`: watch opens the same panel full-screen in a terminal beside any agent, and Claude Code's /pdd-graph shows the printed graph in a pane titled PDD graph.
  - `Codex, Copilot and Kiro pdd-graph skill`, `Droid and Gemini /pdd-graph` → `SKILL.md`, `pdd-graph.md`, `pdd-graph.toml`: The agent runs show --format graph, its flow chart or its Mermaid chart and replies with pdd-kit's output exactly, in one fenced block.

| Entrypoint | Proven for every input | Modelled in TLA+ | Tested only | Trusted |
| --- | --- | --- | --- | --- |
| 1, Atomic and Pi /pdd-graph | progressGroupsOf, focusIndex, marks; metroMap with metro-rules; flow-rules; compactDrawing with compact-rules and panelDrawing | the panel's selection, view switch, folds and reloads | progressPanel's drawing, render.ts's progressGroups, metro.ts, the metro layout's largest fitting choice, flow.ts and flowChart, compact-drawing.ts and its row assembly, the switch rule's sizes, key decoding | the agent's TUI and the terminal |
| 2, Atomic and Pi /pdd-status | progressGroupsOf, focusIndex, marks | the same model | checklistRows and the adapter | the agent's TUI |
| 3, OpenCode /pdd-status | progressGroupsOf, focusIndex | the dialog's cards | the dialog and panelChecklist | OpenCode's dialogs |
| 4, show --format graph | as entrypoint 1, without panelDrawing | none | progressGraph and the adapters | the terminal or the reader |
| 5, show --format mermaid | progressGroupsOf, allMoves, mermaidChart | none | mermaidGraph | the Mermaid viewer |
| 6, watch and Claude Code's pane | watchAction, missingTerminal, and entrypoint 1's or 4's units | the panel, as entrypoint 1 | key splitting, the terminal setup, the pane | the terminal, Claude Code's pane |
| 7, the agents' skills | entrypoints 4 and 5's units | none | the skill and command files' text | the model's relay |

**Caption:** What each entrypoint rests on. The unit plans hold the contracts: [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md), [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md), [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md), [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md), [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md), [`pdd-kit tool progress watch`](../../../../../plans/packages/core/progress/progress-cli/watch.md) and `status-panel`.

Still open: does the layout itself match your intent: seven entrypoints, each a chain from the host down to the proven units, with the rule functions as proven helpers in the unit plans? Until someone answers, the plan assumes it does.

## Where each entrypoint is now

| Former entrypoint | Caller | Operation pages |
| --- | --- | --- |
| 1 | `Atomic /pdd-graph`, `Pi /pdd-graph` | [pdd-graph](../../../../../plans/apps/atomic-extension/pdd-graph.md), [pdd-graph](../../../../../plans/apps/pi-extension/pdd-graph.md) |
| 2 | `Atomic /pdd-status`, `Pi /pdd-status` | [pdd-status](../../../../../plans/apps/atomic-extension/pdd-status.md), [pdd-status](../../../../../plans/apps/pi-extension/pdd-status.md) |
| 3 | `OpenCode 1 /pdd-status` | [status-dialog](../../../../../plans/apps/opencode-plugin/tui-plugin/status-dialog.md) |
| 4 | `pdd-kit tool progress show --format graph` | [progress-graph](../../../../../plans/packages/core/progress/graph/progress-graph.md) |
| 5 | `pdd-kit tool progress show --format mermaid` | [mermaid-graph](../../../../../plans/packages/core/progress/graph/mermaid-graph.md) |
| 6 | `pdd-kit tool progress watch`, `Claude Code /pdd-graph` | [watch](../../../../../plans/packages/core/progress/progress-cli/watch.md), [pdd-graph](../../../../../plans/apps/claude-code-plugin/hooks/pdd-graph.md) |
| 7 | `Codex, Copilot and Kiro pdd-graph skill`, `Droid and Gemini /pdd-graph` | [pdd-graph](../../../../../plans/apps/skills/.agent-only/pdd-graph/pdd-graph.md), [pdd-graph](../../../../../plans/apps/droid-plugin/commands/pdd-graph.md), [pdd-graph](../../../../../plans/apps/gemini/commands/pdd-graph.md) |

The rule functions the former unit plans showed as entrypoints are helper contracts in these operations' folds: graph-rules and the marks in [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md), `allMoves` and the Mermaid chart in [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md), the metro map and the flow chart's rules in [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md), the compact line in [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md), the watch keys in [`pdd-kit tool progress watch`](../../../../../plans/packages/core/progress/progress-cli/watch.md) and [`pdd-kit tool progress open`](../../../../../plans/packages/core/progress/progress-cli/open.md), and the status panel's model in [`progressPanel`](../../../../../plans/packages/core/progress/view/progress-panel.md).
