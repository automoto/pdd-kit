# `notifications/roots/list_changed`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/mcp/server/notifications-roots-list-changed.md) · [Invariants](../../../../../plans/packages/core/mcp/server/notifications-roots-list-changed.md#invariants)

[Current implementation](../../../../../packages/core/src/mcp/server.ts) · [`refreshRoots` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L193)

## Evidence

refreshRoots clears the allowed folders immediately and checks rootsAsked after resolving real paths. withLatestRoots retries a check if a newer query started during it.

## Proof strategy

Permute replies to three overlapping queries and compare new calls with a model keyed by request order. Applying the last arriving reply would reinstate a withdrawn root.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Only usable local file roots from the latest reply count. A refresh does not promise to stop a search already running in the native tool.

[McpRoots correspondence](root-grants-model.md) · [PDD Kit terms](../../../../../plans/glossary.md)
