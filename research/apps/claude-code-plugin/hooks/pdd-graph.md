# `Claude Code /pdd-graph`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/apps/claude-code-plugin/hooks/pdd-graph.md) · [Invariants](../../../../plans/apps/claude-code-plugin/hooks/pdd-graph.md#invariants)

[Current implementation](../../../../apps/claude-code-plugin/.plugin-root/hooks/pdd-status.js)

## Evidence

From the former pdd-graph plan's sixth entrypoint, `pdd-kit tool progress watch`, `Claude Code /pdd-graph`.

## Proof strategy

Integration tests drive the mod with a synthetic Claude Code host. The printed graph's evidence is on [`progressGraph`](../../../packages/core/progress/graph/progress-graph.md#proof-strategy).
