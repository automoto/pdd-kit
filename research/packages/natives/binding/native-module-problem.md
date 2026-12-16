# `nativeModuleProblem`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/binding/native-module-problem.md) · [Invariants](../../../../plans/packages/natives/binding/native-module-problem.md#invariants)

[Current implementation](../../../../packages/natives/binding.mjs) · [`nativeModuleProblem` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L212)

## Evidence

probeLoader uses codesOfStatus for the reserved interval and falls back to a signal, an EXIT_ label or NOT_STARTED. Missing index.js produces ENOENT without starting a child.

## Proof strategy

Compare identical exits with different child output, then vary the status across 139, 200, 231 and 232. Treating every nonzero exit as a code mask would misreport 139.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The probe discards stdout and stderr, but checkout guidance may include a local path. A child process is not a sandbox.

[PDD Kit terms](../../../../plans/glossary.md)
