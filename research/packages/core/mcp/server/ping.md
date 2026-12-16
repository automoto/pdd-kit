# `ping`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/mcp/server/ping.md) · [Invariants](../../../../../plans/packages/core/mcp/server/ping.md#invariants)

[Current implementation](../../../../../packages/core/src/mcp/server.ts) · [`handle` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

## Evidence

handle treats only an absent ID as a notification and returns ok with an empty object for ping without waiting for roots.

## Proof strategy

Compare replies for integer 0, string 0 and an omitted ID. A truthiness check would mistake integer 0 for a notification and drop the reply.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** A ping reply confirms responsiveness only. It does not confirm access to a workspace or readiness of a tool.

[PDD Kit terms](../../../../../plans/glossary.md)
