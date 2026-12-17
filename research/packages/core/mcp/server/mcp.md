# `pdd-kit mcp`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/mcp/server/mcp.md) · [Invariants](../../../../../plans/packages/core/mcp/server/mcp.md#invariants)

[Current implementation](../../../../../packages/core/src/mcp/server.ts) · [`runMcpServer` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/server.ts#L139-L145)

## Evidence

The MCP server, the tool and the native search together keep a roots-capable client's searches inside its roots.

## Proof strategy

Drive a real client through initialization, root changes and cancellation while a call waits. Compare emitted replies, not just the server’s final roots. Reject a second initialization without resetting permissions. Compare resolved paths with the active roots even when the lexical path starts inside them.

Check the [quoted contracts](../../../../../plans/packages/core/mcp/server/mcp.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

Compare each [model property](../../../../../plans/packages/core/mcp/server/mcp.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Use the negotiated protocol and current roots. A cancelled call must not publish a later result. Keep searches inside the roots the client granted.

[PDD Kit scope and limits](../../../../verification-scope.md) · [McpRoots correspondence](root-grants-model.md) · [PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`ast_grep`](../../tools/ast-grep/ast-grep.md).

## Source revisions

- [`runMcpServer`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/server.ts#L139-L145) in `packages/core/src/mcp/server.ts`
- [`negotiateVersion`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/protocol-rules.ts#L4-L12) in `packages/core/src/mcp/protocol-rules.ts`
- [`insideFolder`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/protocol-rules.ts#L19-L25) in `packages/core/src/mcp/protocol-rules.ts`
- [`McpRootsSpec`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRootsSpec.tla#L37-L78) in `packages/core/src/mcp/McpRoots.model/McpRootsSpec.tla`
- [`runAstGrep`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep.ts#L257-L276) in `packages/core/src/tools/ast-grep.ts`
- [`ast_grep`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L102-L123) in `packages/natives/src/ast.rs`
