# `resources/read`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/mcp/server/resources-read.md) · [Invariants](../../../../../plans/packages/core/mcp/server/resources-read.md#invariants)

[Current implementation](../../../../../packages/core/src/mcp/server.ts) · [`readResource` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L255)

## Evidence

The recorded integration test already covers another URI and an absent URI. Both requests produce empty contents. [Shared cases](../../../../../plans/packages/core/mcp/server/pdd-status.md#invariants).

An error would stop Codex refreshing the footer. The handler returns empty contents for an unknown or absent URI. See the [passing cases](../../../../../packages/core/test/mcp.test.ts).

## Proof strategy

Interleave a roots withdrawal with a footer read. Compare its last permission check with the workspace tool.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Use the thread location only under the active project permissions.

[McpProgress correspondence](status-permissions-model.md) · [PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`pdd_status`](pdd-status.md).
