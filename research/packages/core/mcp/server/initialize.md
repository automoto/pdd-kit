# `initialize`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/mcp/server/initialize.md) · [Invariants](../../../../../plans/packages/core/mcp/server/initialize.md#invariants)

[Current implementation](../../../../../packages/core/src/mcp/server.ts) · [`handle` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

## Evidence

handle checks initialized before assigning clientCapabilities. On the first request negotiateVersion keeps a supported version and otherwise selects the newest one.

## Proof strategy

Vary both requests' versions and roots flags, repeating before and after a roots reply. Compare later access with a session receiving only the first request. Renegotiation could drop the restriction.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The client declares its own capabilities. A client that never declares roots does not get the same folder restriction as one that declares roots and lists none.

[McpRoots correspondence](root-grants-model.md) · [PDD Kit terms](../../../../../plans/glossary.md)
