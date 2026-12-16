# `ensureNativeModule`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/binding/ensure-native-module.md) · [Invariants](../../../../plans/packages/natives/binding/ensure-native-module.md#invariants)

[Current implementation](../../../../packages/natives/binding.mjs) · [`ensureNativeModule` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L266)

## Evidence

The skip branch returns before probing. A loadable stale checkout gets a warning, a failed release probe exits without building, and build success requires a fresh bindingLoads result.

## Proof strategy

Vary the skip flag, manifest, initial import and post-build import in isolated folders. Compare the build count and exit callback with the expected branches; trusting npm status alone would accept the broken loader.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The checkout must be trusted to run npm scripts. The env option controls the skip check, not the child environment, and a build failure can print build output.

[PDD Kit terms](../../../../plans/glossary.md)
