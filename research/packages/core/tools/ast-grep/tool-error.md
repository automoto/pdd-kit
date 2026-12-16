# `ToolError`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/tools/ast-grep/tool-error.md) · [Invariants](../../../../../plans/packages/core/tools/ast-grep/tool-error.md#invariants)

[Current implementation](../../../../../packages/core/src/tools/ast-grep.ts) · [`ToolError` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/tools/ast-grep.ts#L182)

## Evidence

The MCP server uses instanceof ToolError to distinguish expected failures from errors it logs with a stack. The constructor sets the name after calling the Error constructor.

## Proof strategy

Compare caught values for omitted, empty and nonempty reasons. Contrast a plain Error named ToolError, which fails the class check despite the same name.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The constructor copies the supplied text without redaction. The MCP server can send the message to the caller.

[PDD Kit terms](../../../../../plans/glossary.md)
