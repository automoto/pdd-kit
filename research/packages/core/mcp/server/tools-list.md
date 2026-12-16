# `tools/list`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/mcp/server/tools-list.md) · [Invariants](../../../../../plans/packages/core/mcp/server/tools-list.md#invariants)

[Current implementation](../../../../../packages/core/src/mcp/server.ts) · [`handle` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

## Evidence

The response uses the core search schema and appends statusTool from status-line.ts, including its UI metadata rather than just its name.

## Proof strategy

Compare the descriptors for clients with no roots capability, empty roots and one root. Filtering out an app-only tool on the server would remove it from the status picker.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Visibility and read-only hints guide clients. They do not authorize a call or prevent a client from sending one.

[PDD Kit terms](../../../../../plans/glossary.md)
