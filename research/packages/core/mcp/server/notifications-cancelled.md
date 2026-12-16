# `notifications/cancelled`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/mcp/server/notifications-cancelled.md) · [Invariants](../../../../../plans/packages/core/mcp/server/notifications-cancelled.md#invariants)

[Current implementation](../../../../../packages/core/src/mcp/server.ts) · [`handle` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

## Evidence

handle aborts the controller found by requestId. callTool checks the signal on refusal, success and failure and removes the entry when done.

## Proof strategy

Hold two calls with IDs 7 and the string 7 at the roots query, cancel only the integer and return no roots. Stringifying IDs would suppress the wrong reply.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Only a matching ID in the running search map is signalled. The notification cannot retract a reply already sent or cancel every kind of request.

[McpRoots correspondence](root-grants-model.md) · [PDD Kit terms](../../../../../plans/glossary.md)
