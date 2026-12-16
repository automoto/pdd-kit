# `astGrepSummary`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/tools/ast-grep/ast-grep-summary.md) · [Invariants](../../../../../plans/packages/core/tools/ast-grep/ast-grep-summary.md#invariants)

[Current implementation](../../../../../packages/core/src/tools/ast-grep.ts) · [`astGrepSummary` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/tools/ast-grep.ts#L279)

## Evidence

formatResult counts the returned matches and groups their paths separately from the full search totals. OpenCode uses the summary as its result title.

## Proof strategy

Vary totals and diagnostics while holding the page fixed and compare the resulting strings. Using the overall total would report 51 matches on an empty page.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The caller supplies the counts. The summary omits paths and source text but does not validate the counts or report parse issues.

[PDD Kit terms](../../../../../plans/glossary.md)
