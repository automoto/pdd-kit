# `containedIdentity`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/contained/contained-identity.md) · [Invariants](../../../../plans/packages/natives/contained/contained-identity.md#invariants)

[Current implementation](../../../../packages/natives/src/contained.rs) · [`contained_identity` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L795)

## Evidence

contained_identity reads dir_metadata on the cloned root handle and formats dev and ino. It uses the stored path only for errors.

## Proof strategy

Compare the result with Node's bigint stat of the moved folder across repeated path replacements. Reading the old path again would report 8:52.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The identity describes the open folder, not the current owner of its original path or the contents of its files.

[PDD Kit terms](../../../../plans/glossary.md)
