# `codesStatus`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/binding/codes-status.md) · [Invariants](../../../../plans/packages/natives/binding/codes-status.md#invariants)

[Current implementation](../../../../packages/natives/binding.mjs) · [`codesStatus` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L109)

## Evidence

The encoder starts at 200 and uses one bit per entry in LOAD_ERROR_CODES. Unknown strings are ignored here, not converted to OTHER_CODE as they are in loadErrorCodes.

## Proof strategy

Enumerate all 32 subsets, require distinct statuses with empty equal to 200 and full equal to 231, then permute and repeat entries. Adding one value per occurrence would double-count EACCES.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The status carries only five membership bits. An unrelated child exit in the same range cannot be distinguished from an encoded result.

[PDD Kit terms](../../../../plans/glossary.md)
