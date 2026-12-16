# `previewRows`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/view/preview-rows.md) · [Invariants](../../../../../plans/packages/core/progress/view/preview-rows.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/view.ts) · [`previewRows` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L279)

## Evidence

The renderer wraps the preview before it bounds the scroll offset. A long card can therefore occupy more screen rows than it has paragraphs.

## Proof strategy

Compare large offsets against the final body rows of an unscrolled full-height rendering at the same width. Slicing directly at offset 999 would leave an empty box.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The prompt cue requires a defined place and a defined putInPrompt value. Rendering checks neither callability nor the place itself.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
