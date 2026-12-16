# `containedReplace`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/contained/contained-replace.md) · [Invariants](../../../../plans/packages/natives/contained/contained-replace.md#invariants)

[Current implementation](../../../../packages/natives/src/contained.rs) · [`contained_replace` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L1042)

## Evidence

contained_replace copies the buffer before queuing work. Both staging paths sync the new file before rename and refuse a link found at the initial destination check.

## Proof strategy

Alternate two distinct large buffers and compare concurrent reads with the complete originals while checking the backup. Truncating in place could expose a prefix and change both names.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The move is not conditional on the old identity. A concurrent replacement can be overwritten, and Windows can report a mismatch after the new file is in place.

[PDD Kit terms](../../../../plans/glossary.md)
