# `pdd-kit tool progress open`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/progress-cli/open.md) · [Invariants](../../../../../plans/packages/core/progress/progress-cli/open.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/progress-cli.ts) · [`open` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L333) (before the operation path migration)

## Evidence

show and open hash the serialized target with SHA-256. open checks currentSelection before building the preview or starting a chat lookup.

## Proof strategy

Keep a row number fixed while changing its label, answer or chat marker. Compare each guarded open with an unchanged control. Checking the number alone would show the wrong chat.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The digest checks selection freshness, not permission to read a chat. Without --expect a number selects the current row.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)

The trust gate on watch-rules.ts with watch-rules.test.ts ended `justified`, with 38 proven and 10 refuted, on `merge/pdd-graph-main`; it passed after the fifth review round too.

## Evidence from the former /pdd-graph plans

`currentSelection` was the former watch-keys plan's fourth entrypoint.

## Helper contracts

The whole contract of each helper that states an invariant is in the plan's formal spec, and its invariants are folds there. A helper that states none has its contract below.

### Helper contracts from the former [`pdd-kit tool progress watch`](../../../../../plans/packages/core/progress/progress-cli/watch.md) plan

- [`currentSelection`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L65-L69): Lets a picker open a numbered row only while the row still holds the target that the picker showed. Reached from `pdd-kit tool progress open`. (Former [`pdd-kit tool progress watch`](../../../../../plans/packages/core/progress/progress-cli/watch.md) plan, entrypoint 4.)
