# `containedKind`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/contained/contained-kind.md) · [Invariants](../../../../plans/packages/natives/contained/contained-kind.md#invariants)

[Current implementation](../../../../packages/natives/src/contained.rs) · [`contained_kind` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L729)

## Evidence

kind_now handles a missing walk or absent final name separately from Kind::Link, which calls link_refusal.

## Proof strategy

Compare lookups with a component-by-component lstat model for files, missing parents and links. A stat of the complete path would misclassify a dangling link as missing.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The walk refuses links in parent positions too. A result does not reserve the name against later changes.

[PDD Kit terms](../../../../plans/glossary.md)
