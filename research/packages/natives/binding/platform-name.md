# `platformName`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/binding/platform-name.md) · [Invariants](../../../../plans/packages/natives/binding/platform-name.md#invariants)

[Current implementation](../../../../packages/natives/binding.mjs) · [`platformName` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L58)

## Evidence

platformName branches on linux and win32, adds msvc for Windows and otherwise joins only platform and arch. The Linux default reads glibcVersionRuntime.

## Proof strategy

Compare the release directory labels with explicit host records and flip musl on Windows and macOS as controls. A platform-and-arch-only rule would merge both Linux builds.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** A label is not a support check. If Linux report inspection throws, automatic detection defaults to gnu.

[PDD Kit terms](../../../../plans/glossary.md)
