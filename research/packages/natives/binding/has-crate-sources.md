# `hasCrateSources`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/binding/has-crate-sources.md) · [Invariants](../../../../plans/packages/natives/binding/has-crate-sources.md#invariants)

[Current implementation](../../../../packages/natives/binding.mjs) · [`hasCrateSources` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L65)

## Evidence

The function calls existsSync on just the joined Cargo.toml path. ensureNativeModule uses this result to decide whether to attempt a build.

## Proof strategy

Vary the presence of the top-level manifest, nested manifests and Rust files independently. A recursive search would falsely mark a release with a nested crate as buildable.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The check does not validate the manifest, the build scripts or the directory's origin. It is not permission to run untrusted code.

[PDD Kit terms](../../../../plans/glossary.md)
