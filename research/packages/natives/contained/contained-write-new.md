# `containedWriteNew`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/contained/contained-write-new.md) · [Invariants](../../../../plans/packages/natives/contained/contained-write-new.md#invariants)

[Current implementation](../../../../packages/natives/src/contained.rs) · [`contained_write_new` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L904)

## Evidence

write_new_now requests Access::CreateNew and maps AlreadyExists to false before write_all. Other open errors follow the refusal path.

## Proof strategy

Race two different texts for one unused name and require one true, one false and the winner's text. A separate existence check followed by a normal write could let both win.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** A link on the way is an error. Exclusive creation protects an existing name but does not roll back a later write failure.

[PDD Kit terms](../../../../plans/glossary.md)
