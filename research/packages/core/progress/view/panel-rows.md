# `panelRows`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/view/panel-rows.md) · [Invariants](../../../../../plans/packages/core/progress/view/panel-rows.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/view.ts) · [`panelRows` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L267)

## Evidence

Decision keys include their zero-based index. The pointer replaces the first indentation span, so selection remains visible without colour.

## Proof strategy

Build lists with repeated titles and vary the selected key, including a missing key. Compare pointer positions to the chosen index. Matching by title would mark both answers.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The host supplies text measurement, clipping and optional painting. The pointer selects a row for display; rendering does not open a session.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
