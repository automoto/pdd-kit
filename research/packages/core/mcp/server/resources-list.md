# `resources/list`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/mcp/server/resources-list.md) · [Invariants](../../../../../plans/packages/core/mcp/server/resources-list.md#invariants)

[Current implementation](../../../../../packages/core/src/mcp/server.ts) · [`handle` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

## Evidence

handle returns statusResource directly. The descriptor and the status tool's entrypoint use the same statusLineUri constant.

## Proof strategy

Compare listings with and without a progress file and match the resource URI to the status tool's advertised entrypoint. A second hard-coded URI could leave the picker pointing at a missing resource.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The listing exposes resource metadata, not the contents of a project's progress record. Listing the resource does not grant access to a project.

[PDD Kit terms](../../../../../plans/glossary.md)
