# `pdd-kit tool <backend> knowledge`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/backends/tool-cli/knowledge.md) · [Invariants](../../../../../plans/packages/core/backends/tool-cli/knowledge.md#invariants)

[Current implementation](../../../../../packages/core/src/backends/tool-cli.ts) · [`knowledgeOf` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/tool-cli.ts#L447)

## Evidence

knowledgeOf prints only after backendSetupKnowledge finishes. Verus uses commandCrate to reject an outside file even though crateFolder alone can return the project root.

## Proof strategy

Compare a nested crate with a sibling crate reached by relative path and by a directory link. Reject falling back to the current crate for either outside path.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** This prints commands, not proof results. Verus checks the resolved crate location before suggesting where to run them.

[PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](run-tool.md).
