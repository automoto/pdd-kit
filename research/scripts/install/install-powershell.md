# `install.ps1`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/scripts/install/install-powershell.md) · [Invariants](../../../plans/scripts/install/install-powershell.md#invariants)

[Current implementation](../../../scripts/install.ps1) · [`install.ps1` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/scripts/install.ps1#L11)

## Evidence

The shared installer checks include a passing Windows refusal case: the existing copy survives a checksum mismatch. [Shared cases](../../../plans/scripts/install/install.md#invariants).

The Windows path uses the same release checksum policy as the shell installer. The [shared installation model](install.md#release-installation-model) checks the Windows-specific order of replacement and rollback. Unlike Bash, Windows must prepare dependencies at the final path. The model checks that the old copy remains recoverable until the new CLI starts and records its files.

## Proof strategy

Compare the installed files before and after a failed checksum check, then retry with a known archive.

The local PowerShell 7 trace replay uses simulated Windows services. It complements the native Windows tests and is not a proof of the operating system or script interpreter.

**Trust boundary:** The checksum list must come from the selected release.

[PDD Kit terms](../../../plans/glossary.md)

Related operations: [`install.sh`](install.md).
