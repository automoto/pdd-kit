# `loadNativeBinding`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/binding/load-native-binding.md) · [Invariants](../../../../plans/packages/natives/binding/load-native-binding.md#invariants)

[Current implementation](../../../../packages/natives/binding.mjs) · [`loadNativeBinding` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L169)

## Evidence

The catch block ignores the caught value and creates a new Error from missingModuleMessage and loadErrorCodes. The import path is relative to nativesDirectory, not the working directory.

## Proof strategy

Use two package copies differing only in the loader's private error text and compare their messages and causes. Wrapping with cause would leak the original text to error reporters.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The import and diagnostic loads run in the caller's process. Discarding the original error does not suppress output a module writes itself.

[PDD Kit terms](../../../../plans/glossary.md)
