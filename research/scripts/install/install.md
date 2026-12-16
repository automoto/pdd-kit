# `install.sh`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/scripts/install/install.md) · [Invariants](../../../plans/scripts/install/install.md#invariants)

[Current implementation](../../../scripts/install.sh) · [`install.sh` at the reference revision](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/scripts/install.sh#L1-L570)

## Evidence

A release publishes checksums and build provenance, and the installer installs an archive only when its checksum matches and, where gh 2.52 or later can check it, its provenance too.

## Proof strategy

Compare a checkout install with a release install. Change one archived byte without changing the checksum list. Reconcile links and digests with the removal plan, not just the exit code. Vary attestation availability separately from digest validity.

Check the [quoted contracts](../../../plans/scripts/install/install.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Verify the selected archive before replacing an existing copy. A changed checksum must leave the current installation usable. Check the release archive before replacing files.

[PDD Kit scope and limits](../../verification-scope.md) · [PDD Kit terms](../../../plans/glossary.md)

Related operations: [`install.ps1`](install-powershell.md), [`install.cmd`](install-cmd.md), [`pdd-kit uninstall`](../../packages/setup/uninstall/uninstall.md), [`release.yml`](../../.github/workflows/release.md).

## Source revisions

- [`install.sh`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/scripts/install.sh#L1-L570) in `scripts/install.sh`
- [`install.ps1`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/scripts/install.ps1#L1-L670) in `scripts/install.ps1`
- [`recordEntries`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L45-L68) in `packages/setup/src/copy-plan.ts`
- [`planRemoval`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L74-L99) in `packages/setup/src/copy-plan.ts`
- [`release`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/.github/workflows/release.yml#L1-L573) in `.github/workflows/release.yml`
