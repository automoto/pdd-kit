# `containedOpen`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/contained/contained-open.md) · [Invariants](../../../../plans/packages/natives/contained/contained-open.md#invariants)

[Current implementation](../../../../packages/natives/src/contained.rs) · [`contained_open` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L876)

## Evidence

open_now checks dir_metadata on the opened directory before allocating a number or inserting into BOUND. On success it returns folder and checked.

## Proof strategy

Switch a link between two directories and compare the returned checked value with a stat of the intended directory. A second check of the path before opening would still allow a swap.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The initial path may follow a link. The caller must supply the expected identity from a folder it intends to bind.

[PDD Kit terms](../../../../plans/glossary.md)
