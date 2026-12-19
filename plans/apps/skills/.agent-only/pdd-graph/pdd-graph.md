Status: draft

# `pdd-graph` Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere | `progress`, `graph`, `skill` |

# Summary

- **What it does:** Relays `pdd-kit tool progress show`'s graph, flow chart or Mermaid output exactly, in one fenced block. The text is tested; the model's relay is trusted.
- **Entrypoints:**
  - `Codex, Copilot and Kiro pdd-graph skill` → `SKILL.md`: The agent runs show --format graph, its flow chart or its Mermaid chart and replies with pdd-kit's output exactly, in one fenced block.

[Module](__plan__.md) · [Research](../../../../../research/apps/skills/.agent-only/pdd-graph/pdd-graph.md) · [Proof strategy](../../../../../research/apps/skills/.agent-only/pdd-graph/pdd-graph.md#proof-strategy) · [Source](../../../../../apps/skills/.agent-only/pdd-graph/SKILL.md)

[The seven /pdd-graph entrypoints](../../../../../research/packages/core/progress/graph/pdd-graph-entrypoints.md) · [`progressGraph`](../../../../packages/core/progress/graph/progress-graph.md) · [`mermaidGraph`](../../../../packages/core/progress/graph/mermaid-graph.md)

## Decisions

The decisions for /pdd-graph are with [`Atomic /pdd-graph`](../../../atomic-extension/pdd-graph.md#decisions).

# Entrypoints

## 1. `Codex, Copilot and Kiro pdd-graph skill` → [`SKILL.md`](https://github.com/githubnext/pdd-kit/blob/b3cdfe0b29f64c51e2e80f15897191172929c7ca/apps/skills/.agent-only/pdd-graph/SKILL.md#L1-L17)

- **Description:** The agent runs show --format graph, its flow chart or its Mermaid chart and replies with pdd-kit's output exactly, in one fenced block.

### Invariants

<details>
<summary>Each agent's pdd-graph command or skill asks for show's output exactly, in one fenced block, and one plain line when it fails</summary>

```mermaid
flowchart LR
  p["the person types pdd-graph"] --> m["the model: trusted"] --> cmd["show --format graph, flow or mermaid: entrypoints 4 and 5"]
  cmd --> r["the reply: the output exactly, in one fenced block"]
```

**Caption:** The instructions are tested as text. The model's relay is trusted: nothing checks that it copies the output unchanged.

**Tests**

<details>
<summary>Scenario: where the model shows /pdd-graph, the command asks for pdd-kit's output exactly, the right command for the flow chart or Mermaid, and one line when it fails</summary>

```gherkin
@unit @passed
Scenario: where the model shows /pdd-graph, the command asks for pdd-kit's output exactly, the right command for the flow chart or Mermaid, and one line when it fails
  Given the shipped skill and command files
  When  the test reads them
  Then  each names the right command and asks for the output exactly
```

</details>

Still open: nothing checks that a model relays the output unchanged. Is the instruction enough? Until someone answers, the plan assumes it is

</details>

# Glossary

[Glossary](../../../../graph-glossary.md)
