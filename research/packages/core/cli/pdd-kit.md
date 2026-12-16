# `pdd-kit`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/core/cli/pdd-kit.md) · [Invariants](../../../../plans/packages/core/cli/pdd-kit.md#invariants)

[Current implementation](../../../../packages/core/src/cli.ts) · [`parseCommandLine` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli.ts#L84-L104)

## Evidence

The original plan singles out this case: pdd-kit tool hands the tool its options as they are, --help included.

## Proof strategy

Generate word sequences around `--`, help flags and unknown verbs. Compare the route with the selected handler, stdout, stderr and exit code. Correct parsing alone does not establish dispatch.

Check the [quoted contracts](../../../../plans/packages/core/cli/pdd-kit.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Parse the supplied words before dispatch. An option such as `--help` must not become a positional command.

[PDD Kit scope and limits](../../../verification-scope.md) · [PDD Kit terms](../../../../plans/glossary.md)

## Source revisions

- [`parseCommandLine`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli.ts#L84-L104) in `packages/core/src/cli.ts`
- [`routeLeadingWords`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli-route.ts#L33-L48) in `packages/core/src/cli-route.ts`
- [`routeParsed`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli-route.ts#L54-L94) in `packages/core/src/cli-route.ts`
