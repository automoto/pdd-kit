# `bindingLoads`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/binding/binding-loads.md) · [Invariants](../../../../plans/packages/natives/binding/binding-loads.md#invariants)

[Current implementation](../../../../packages/natives/binding.mjs) · [`bindingLoads` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L209)

## Evidence

probeLoader checks for index.js, spawns process.execPath with ignored output and reports success only without a spawn error and with status zero.

## Proof strategy

Keep the filenames fixed and vary the loader between a clean import, a throw and exit 139. Compare with the child exit outcomes; a file-existence check would accept all three.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The child executes package code with inherited privileges. A zero exit does not establish that any particular export exists or works.

[PDD Kit terms](../../../../plans/glossary.md)
