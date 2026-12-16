# `ast_grep`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/tools/ast-grep/ast-grep.md) · [Invariants](../../../../../plans/packages/core/tools/ast-grep/ast-grep.md#invariants)

[Current implementation](../../../../../packages/core/src/tools/ast-grep.ts) · [`runAstGrep` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep.ts#L257-L276)

## Evidence

The tool pages the native search's ordered matches, and its limit line names where the next page starts.

## Proof strategy

Compare the concatenation of pages with one sorted search on the same files. Change a link target or edit a file between calls to test where the stable-input assumption ends. Compare each printed cursor with the next accepted skip, including the largest unsigned 32-bit value.

Check the [quoted contracts](../../../../../plans/packages/core/tools/ast-grep/ast-grep.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

Compare each [model property](../../../../../plans/packages/core/tools/ast-grep/ast-grep.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Respect the effective roots and skip. Return ordered matches with explicit diagnostics instead of treating unreadable input as a clean search. Keep a stable result set across pages.

[PDD Kit scope and limits](../../../../verification-scope.md) · [AstGrepPaging correspondence](../../../paging-order-model.md) · [PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`pdd-kit mcp`](../../mcp/server/mcp.md), [`astGrep`](../../../natives/ast/ast-grep.md).

## Source revisions

- [`runAstGrep`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep.ts#L257-L276) in `packages/core/src/tools/ast-grep.ts`
- [`validSkip`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.ts#L4-L10) in `packages/core/src/tools/ast-grep-paging.ts`
- [`nextPageSkip`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.ts#L12-L16) in `packages/core/src/tools/ast-grep-paging.ts`
- [`limitLine`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.ts#L23-L28) in `packages/core/src/tools/ast-grep-paging.ts`
- [`byteWindow`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/byte-rules.ts#L24-L39) in `packages/core/src/tools/byte-rules.ts`
- [`byteSpan`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/byte-rules.ts#L51-L63) in `packages/core/src/tools/byte-rules.ts`
- [`blankedBytes`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/byte-rules.ts#L66-L86) in `packages/core/src/tools/byte-rules.ts`
- [`compareBytes`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/byte-rules.ts#L89-L95) in `packages/core/src/tools/byte-rules.ts`
- [`ast_grep`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L102-L123) in `packages/natives/src/ast.rs`
