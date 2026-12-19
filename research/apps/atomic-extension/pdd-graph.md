# `Atomic /pdd-graph`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/apps/atomic-extension/pdd-graph.md) · [Invariants](../../../plans/apps/atomic-extension/pdd-graph.md#invariants)

[Current implementation](../../../apps/atomic-extension/index.ts)

## Evidence

The former pdd-graph plan's first entrypoint covered both commands, and the former status-panel plan's third entrypoint did too. Their invariants are here for this command, and on the other host's page for that one. The former pdd-graph plan's Summary, its table of what each entrypoint rests on, is in [the seven /pdd-graph entrypoints](../../packages/core/progress/graph/pdd-graph-entrypoints.md).

## Proof strategy

TLC checks the bounded StatusPanel model (MCStatusPanel, MCStatusPanelFolds and MCStatusPanelTabs). A replay of the real Atomic and Pi handlers against the model agreed on 126 traces. The stress configuration MaxReads3 did not run, and the model states no liveness.

The drawings' gates are on [`progressGraph`](../../packages/core/progress/graph/progress-graph.md#proof-strategy) and [`graphPanelRows`](../../packages/core/progress/view/graph-panel-rows.md#proof-strategy). The host command and its key decoding are tested only.
