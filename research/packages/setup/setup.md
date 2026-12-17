# `pdd-kit setup`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/packages/setup/setup.md) · [Invariants](../../../plans/packages/setup/setup.md#invariants)

[Current implementation](../../../packages/setup/src/index.ts) · [`runSetup` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/index.ts#L74-L122)

## Evidence

Setup and uninstall, run again after a run stopped partway, finish from a true record and never touch an item another source put there.

## Proof strategy

Interrupt each install between the agent edit and its record. Run setup again and compare the record and settings with a clean setup, retaining one foreign entry throughout. Run setup and removal after partial agent edits, including a pre-existing entry owned by another source.

Check the [quoted contracts](../../../plans/packages/setup/setup.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

Compare each [model property](../../../plans/packages/setup/setup.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Select installed agents from the machine and options. Preserve entries from other sources, including during recovery. Keep the setup record true after an interruption.

[PDD Kit scope and limits](../../verification-scope.md) · [SetupProtocol correspondence](interrupted-setup-model.md) · [PDD Kit terms](../../../plans/glossary.md)

Related operations: [`pdd-kit uninstall`](uninstall/uninstall.md).

## Source revisions

- [`runSetup`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/index.ts#L74-L122) in `packages/setup/src/index.ts`
- [`namedHolder`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L26-L35) in `packages/setup/src/marketplace-rules.ts`
- [`addStep`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L38-L48) in `packages/setup/src/marketplace-rules.ts`
- [`removeStep`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L51-L61) in `packages/setup/src/marketplace-rules.ts`
- [`listsOurPlugin`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L64-L78) in `packages/setup/src/marketplace-rules.ts`
- [`keptPlugins`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L86-L105) in `packages/setup/src/marketplace-rules.ts`
- [`runUninstall`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/uninstall.ts#L234-L407) in `packages/setup/src/uninstall.ts`
- [`SetupProtocolSpec`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocolSpec.tla#L25-L64) in `packages/setup/src/SetupProtocol.model/SetupProtocolSpec.tla`
