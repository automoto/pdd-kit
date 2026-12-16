# `loadErrorCodes`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/binding/load-error-codes.md) · [Invariants](../../../../plans/packages/natives/binding/load-error-codes.md#invariants)

[Current implementation](../../../../packages/natives/binding.mjs) · [`loadErrorCodes` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L94)

## Evidence

createRequire resolves from index.js. The function adds normalized codes to a Set and filters LOAD_ERROR_CODES rather than forwarding loader messages.

## Proof strategy

Vary both candidate failures, including duplicate missing modules and errors without codes. Compare with fixed expected lists; returning encounter order would reverse this example.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Both candidates can execute code in the caller's process. Restricting returned codes does not isolate the loaded modules.

[PDD Kit terms](../../../../plans/glossary.md)
