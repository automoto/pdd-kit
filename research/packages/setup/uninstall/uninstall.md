# `pdd-kit uninstall`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/setup/uninstall/uninstall.md) · [Invariants](../../../../plans/packages/setup/uninstall/uninstall.md#invariants)

[Current implementation](../../../../packages/setup/src/uninstall.ts) · [`runUninstall` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/uninstall.ts#L234-L407)

## Evidence

The installer records what it puts in its copy, and uninstall removes from the copy only what that record shows unchanged. An install marks the tool folder it made, and uninstall --purge removes a tool folder only by that mark.

## Proof strategy

Vary a recorded link target, file digest and tool mark independently. Compare both the kept paths and reported removals after a repeat. A matching path with changed bytes must survive. Compare each recorded digest or target with its live counterpart before deletion. Run the mark writer and reader over the same version and then substitute a different version.

Check the [quoted contracts](../../../../plans/packages/setup/uninstall/uninstall.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Use the saved setup and copy records. Never infer ownership from a filename alone. Keep changes made after installation. Purge only marked tool folders.

[PDD Kit scope and limits](../../../verification-scope.md) · [SetupProtocol correspondence](../interrupted-setup-model.md) · [PDD Kit terms](../../../../plans/glossary.md)

Related operations: [`install.sh`](../../../scripts/install/install.md), [`pdd-kit tool <backend> <tool>`](../../core/backends/tool-cli/run-tool.md), [`pdd-kit setup`](../setup.md).

## Source revisions

- [`runUninstall`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/uninstall.ts#L234-L407) in `packages/setup/src/uninstall.ts`
- [`recordEntries`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L45-L68) in `packages/setup/src/copy-plan.ts`
- [`planRemoval`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L74-L99) in `packages/setup/src/copy-plan.ts`
- [`safeFolder`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/removal-rules.ts#L86-L91) in `packages/setup/src/removal-rules.ts`
- [`isMarkFor`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/removal-rules.ts#L69-L79) in `packages/setup/src/removal-rules.ts`
- [`foldersBetween`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/removal-rules.ts#L98-L116) in `packages/setup/src/removal-rules.ts`
- [`install.sh`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/install.sh#L1-L568) in `scripts/install.sh`
- [`pinnedToolHome`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install.ts#L204-L851) in `packages/core/src/backends/install.ts`
