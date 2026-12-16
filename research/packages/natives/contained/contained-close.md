# `containedClose`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/contained/contained-close.md) · [Invariants](../../../../plans/packages/natives/contained/contained-close.md#invariants)

[Current implementation](../../../../packages/natives/src/contained.rs) · [`contained_close` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L896)

## Evidence

contained_close removes one key from BOUND. The bound helper checks that key and clones the handle before a walk.

## Proof strategy

Generate close and lookup sequences for two bindings to one folder. Compare with a set of open numbers; closing by path would wrongly invalidate both.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Closing the binding does not cancel work that already copied its directory handle.

[PDD Kit terms](../../../../plans/glossary.md)
