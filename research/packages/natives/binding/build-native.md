# `buildNative`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/binding/build-native.md) · [Invariants](../../../../plans/packages/natives/binding/build-native.md#invariants)

[Current implementation](../../../../packages/natives/binding.mjs) · [`buildNative` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L218)

## Evidence

spawnSync receives run and build with the directory as cwd, UTF-8 output and a 64 MiB buffer limit. Only Windows selects npm.cmd and a shell.

## Proof strategy

Compare the results in two directories with different build scripts and exit codes against direct npm runs in each. Running from the caller's directory would select the wrong script.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The directory selects executable npm scripts and the environment selects npm. The Windows shell receives fixed arguments, but the package and tool still need to be trusted.

[PDD Kit terms](../../../../plans/glossary.md)
