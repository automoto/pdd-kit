# `Amp pdd-status`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/apps/amp-plugin/pdd-status.md) · [Invariants](../../../plans/apps/amp-plugin/pdd-status.md#invariants)

[Current implementation](../../../apps/amp-plugin/.plugin-root/index.ts) · [`statusMessage` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/amp-plugin/.plugin-root/index.ts#L53)

## Evidence

The handler asks progressView for the workspace and measures the longest run of backticks in the checklist. The empty-state path returns one plain line. The [dialog tests](../../../apps/amp-plugin/test/amp-plugin.test.ts) exercise an active plan, a missing record and embedded backticks.

## Proof strategy

Generate notes with runs of zero to eight backticks and compare the longest run with the enclosing fence. A fixed three-character fence fails on the example. The fixture exercises the registered handler, not the full host UI.

**Trust boundary:** Treat the note as display text, not Markdown instructions.

[PDD Kit terms](../../../plans/glossary.md)

Related operations: [`pdd-kit tool progress show`](../../packages/core/progress/progress-cli/show.md).
