# `notifications/initialized`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/mcp/server/notifications-initialized.md) · [Invariants](../../../../../plans/packages/core/mcp/server/notifications-initialized.md#invariants)

[Current implementation](../../../../../packages/core/src/mcp/server.ts) · [`handle` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

## Evidence

The notification branch tests clientCapabilities.roots itself. refreshRoots uses ask to issue a new request with its own ID and a five-second timeout.

## Proof strategy

Compare transcripts for absent roots, roots with listChanged false and roots with listChanged true. Gating the first query on listChanged would skip clients with a fixed root list.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Advertising roots does not grant the starting directory. The server starts with no shared folders while it waits for a usable reply.

[McpRoots correspondence](root-grants-model.md) · [PDD Kit terms](../../../../../plans/glossary.md)
