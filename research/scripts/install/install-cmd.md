# `install.cmd`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/scripts/install/install-cmd.md) · [Invariants](../../../plans/scripts/install/install-cmd.md#invariants)

[Current implementation](../../../scripts/install.cmd) · [`install.cmd` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/scripts/install.cmd#L3)

## Evidence

The batch file uses the script directory and exits with ERRORLEVEL.

## Proof strategy

Run with a test installer in a folder with spaces. Check both the argument vector and exit status.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The wrapper names Windows PowerShell under SystemRoot, not a project command.

[PDD Kit terms](../../../plans/glossary.md)

Related operations: [`install.sh`](install.md).
