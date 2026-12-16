# `missingModuleMessage`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/binding/missing-module-message.md) · [Invariants](../../../../plans/packages/natives/binding/missing-module-message.md#invariants)

[Current implementation](../../../../packages/natives/binding.mjs) · [`missingModuleMessage` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L138)

## Evidence

The checkout branch takes precedence. builtPlatforms extracts labels from local filenames before the optional-package and unsupported-host branches are considered.

## Proof strategy

Vary the manifest and local builds across none, matching and foreign, and compare the recommended actions. Always suggesting optional dependencies would miss a misplaced release archive.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The function inserts supplied platform and code strings as given. A checkout message also includes the checkout path; only the version field has a restricted format.

[PDD Kit terms](../../../../plans/glossary.md)
