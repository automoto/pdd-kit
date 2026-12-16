# `resources/templates/list`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/mcp/server/resources-templates-list.md) · [Invariants](../../../../../plans/packages/core/mcp/server/resources-templates-list.md#invariants)

[Current implementation](../../../../../packages/core/src/mcp/server.ts) · [`handle` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

## Evidence

The method has its own switch case that returns an empty array, so clients can distinguish an empty catalog from an unknown method.

## Proof strategy

Vary the cursor and compare the result with the fixed resource listing. Copying the resource descriptor into the template list would imply unsupported parameter substitution.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The response advertises no template that accepts a caller's folder or file name. This does not establish what other methods may read.

[PDD Kit terms](../../../../../plans/glossary.md)
