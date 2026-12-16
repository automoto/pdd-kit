# `pdd-kit tool <backend> install`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/backends/verifier-archives/install.md) · [Invariants](../../../../../plans/packages/core/backends/verifier-archives/install.md#invariants)

[Current implementation](../../../../../packages/core/src/backends/verifier-archives.ts) · [`verifierInstall` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/verifier-archives.ts#L132)

## Evidence

verifierInstall waits for the backend installer before printing success. pinnedToolHome checks usability before the offline stop and before starting a download.

## Proof strategy

Compare empty and fully populated tools folders offline while recording download attempts. Reject both a fetch on a miss and a blanket refusal of usable cached tools.

Check the [quoted contracts](../../../../../plans/packages/core/backends/verifier-archives/install.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** New verifier archives use the configured release source and pinned digests. Installation alone does not establish that the backend's ready check passes.

[PDD Kit scope and limits](../../../../verification-scope.md) · [VerifierInstall correspondence](tool-publication-model.md) · [PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).
