Status: draft

# `Claude Code /pdd-graph` Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere | `progress`, `graph`, `claude-code` |

# Summary

- **What it does:** Shows the printed graph in a Claude Code pane. Its chain is `show --format graph`'s: the drawings rest on proven rules through tested adapters.
- **Entrypoints:**
  - `Claude Code /pdd-graph` → `pdd-status.js`: Shows `pdd-kit tool progress show --format graph`'s output, or the flow chart's, in a Claude Code pane titled PDD graph.

[Module](__plan__.md) · [Research](../../../../research/apps/claude-code-plugin/hooks/pdd-graph.md) · [Proof strategy](../../../../research/apps/claude-code-plugin/hooks/pdd-graph.md#proof-strategy) · [Source](../../../../apps/claude-code-plugin/.plugin-root/hooks/pdd-status.js)

[The seven /pdd-graph entrypoints](../../../../research/packages/core/progress/graph/pdd-graph-entrypoints.md) · [`Claude Code /pdd-status`](pdd-status.md) · [`progressGraph`](../../../packages/core/progress/graph/progress-graph.md)

## Decisions

Filed under `watch` in the former pdd-graph plan, as Disa grouped it; the pane runs `show --format graph`, so its chain is `progressGraph`'s. The decisions for /pdd-graph are with [`Atomic /pdd-graph`](../../atomic-extension/pdd-graph.md#decisions).

# Entrypoints

## 1. `Claude Code /pdd-graph` → [`pdd-status.js`](https://github.com/githubnext/pdd-kit/blob/b3cdfe0b29f64c51e2e80f15897191172929c7ca/apps/claude-code-plugin/.plugin-root/hooks/pdd-status.js#L40-L47)

- **Description:** Shows `pdd-kit tool progress show --format graph`'s output, or the flow chart's, in a Claude Code pane titled PDD graph.

### Invariants

<details>
<summary>Claude Code's /pdd-graph shows show --format graph's output, or the flow chart's, in a pane titled PDD graph</summary>

```mermaid
flowchart LR
  cc["Claude Code /pdd-graph: tested"] --> s["scripts/pdd-status.mjs: tested"] --> show["show --format graph: entrypoint 4"]
```

**Caption:** The pane prints show's output, not watch's: its chain is entrypoint 4's.

**Tests**

<details>
<summary>Scenario: Claude Code's /pdd-graph mod asks scripts/pdd-status for the graph, or the flow chart, and shows it in the same pane titled PDD graph</summary>

```gherkin
@integration @passed
Scenario: Claude Code's /pdd-graph mod asks scripts/pdd-status for the graph, or the flow chart, and shows it in the same pane titled PDD graph
  Given a synthetic Claude Code host
  When  /pdd-graph and /pdd-graph flow run
  Then  scripts/pdd-status gets graph or graph flow, and a pane titled PDD graph opens
```

</details>

<details>
<summary>Scenario: Claude Code's scripts/pdd-status runs the checklist, the checklist with links, open <number>, or the graph in the project folder</summary>

```gherkin
@integration @passed
Scenario: Claude Code's scripts/pdd-status runs the checklist, the checklist with links, open <number>, or the graph in the project folder
  Given each argument
  When  scripts/pdd-status runs
  Then  it runs the matching pdd-kit command in the project folder
```

</details>

Still open: the pane runs show --format graph, not watch, though this plan files it under watch as decided. Should it move under entrypoint 4? Until someone answers, the plan keeps it here

</details>

# Glossary

[Glossary](../../../graph-glossary.md)
