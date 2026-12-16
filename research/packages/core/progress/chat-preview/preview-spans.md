# `previewSpans`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-preview/preview-spans.md) · [Invariants](../../../../../plans/packages/core/progress/chat-preview/preview-spans.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-preview.ts) · [`previewSpans` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-preview.ts#L118)

## Evidence

printedTextKeepingLines splits on line feeds before calling printedText. The marked message also has a written cue so the location remains readable without colour.

## Proof strategy

Generate message bodies containing each control code at different wrap points and inspect the joined spans per line. Escaping the entire message at once would turn a real line break into visible text.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Message text is escaped before wrapping. This does not sanitize every field of a caller-built preview, such as the title or a reader's refusal reason.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
