# `pdd_status`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/mcp/server/pdd-status.md) · [Invariants](../../../../../plans/packages/core/mcp/server/pdd-status.md#invariants)

[Current implementation](../../../../../packages/core/src/mcp/server.ts) · [`runMcpServer` at the reference revision](https://github.com/githubnext/pdd-kit/blob/98fdb02b04450f82a47665a634474e1e9c9094ea/packages/core/src/mcp/server.ts#L141-L387)

## Evidence

After initialization, a caller can read progress for a project. TLC checked a model of one read overlapping up to two requests for roots.

## Proof strategy

Withdraw a root before and after the final comparison. Compare retry events and the result with the latest settled request. A later withdrawal cannot retract a reply.

Compare each [model property](../../../../../plans/packages/core/mcp/server/pdd-status.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** After initialization, use the current roots and the requested workspace. Do not return a result based on withdrawn grants.

[McpProgress correspondence](status-permissions-model.md)[Definitions and assumptions](../../../../../plans/packages/core/mcp/server/pdd-status.md#glossary)

Related operations: [`resources/read`](resources-read.md).

## Source revisions

- [`runMcpServer`](https://github.com/githubnext/pdd-kit/blob/98fdb02b04450f82a47665a634474e1e9c9094ea/packages/core/src/mcp/server.ts#L141-L387) in `packages/core/src/mcp/server.ts`
- [`progressReader`](https://github.com/githubnext/pdd-kit/blob/98fdb02b04450f82a47665a634474e1e9c9094ea/packages/core/src/mcp/status-line.ts#L55-L69) in `packages/core/src/mcp/status-line.ts`
