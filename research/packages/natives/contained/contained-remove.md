# `containedRemove`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/contained/contained-remove.md) · [Invariants](../../../../plans/packages/natives/contained/contained-remove.md#invariants)

[Current implementation](../../../../packages/natives/src/contained.rs) · [`contained_remove` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L853)

## Evidence

remove_now walks only the parents before calling names::remove. The platform implementations recurse on folders, not on links.

## Proof strategy

Generate directory trees with links at different depths and compare the outside files before and after removal. Resolving the final link first would delete its target.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Recursive removal may already have removed some entries if a later operation fails. It is not a transaction.

[PDD Kit terms](../../../../plans/glossary.md)
