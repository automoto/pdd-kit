# `tools/call`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/mcp/server/tools-call.md) · [Invariants](../../../../../plans/packages/core/mcp/server/tools-call.md#invariants)

[Current implementation](../../../../../packages/core/src/mcp/server.ts) · [`callTool` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L262)

## Evidence

callTool compares names before checking search arguments. Unknown names use failure, while invalid search arguments use toolFailure inside a JSON-RPC result.

## Proof strategy

Generate near misses and object property names, then compare their replies with ast_grep called without paths. Returning isError for both would hide a dispatch error from the client.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The client supplies the name. Only exact matches for the two registered names select a handler, not arbitrary object properties.

[PDD Kit terms](../../../../../plans/glossary.md)
