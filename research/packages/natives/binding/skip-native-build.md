# `skipNativeBuild`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/binding/skip-native-build.md) · [Invariants](../../../../plans/packages/natives/binding/skip-native-build.md#invariants)

[Current implementation](../../../../packages/natives/binding.mjs) · [`skipNativeBuild` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L44)

## Evidence

The function lowercases the value or an empty default and checks membership in a three-value set. ensureNativeModule consults it before probing.

## Proof strategy

Enumerate case variants and add empty, padded and negative values. Compare against an exact case-insensitive match; a nonempty-string check would accept false and 0.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** A caller controlling this setting can skip the entire ensure step, not just compilation. It says nothing about whether a module is usable.

[PDD Kit terms](../../../../plans/glossary.md)
