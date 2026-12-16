# `pdd-kit tool verus scaffold`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/verus/scaffold/scaffold.md) · [Invariants](../../../../../../plans/packages/core/backends/verus/scaffold/scaffold.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/verus/scaffold.ts) · [`scaffoldCrate` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold.ts#L129-L223)

## Evidence

The original plan singles out this case: a plain name.

## Proof strategy

Compare the manifest and created paths before and after two runs. Include a missing parent followed by an invalid component. A checked final name alone cannot protect the earlier walk.

Check the [quoted contracts](../../../../../../plans/packages/core/backends/verus/scaffold/scaffold.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Start with a Rust crate. Refuse a bad path component before creating anything below the bound folder.

[PDD Kit scope and limits](../../../../../verification-scope.md) · [PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Source revisions

- [`scaffoldCrate`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold.ts#L129-L223) in `packages/core/src/backends/verus/scaffold.ts`
- [`is_one_name`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/contained.rs#L32-L58) in `packages/natives/kernel/src/contained.rs`
- [`first_not_one_name`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/contained.rs#L62-L83) in `packages/natives/kernel/src/contained.rs`
- [`manifestPlan`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L308-L326) in `packages/core/src/backends/verus/scaffold-rules.ts`
- [`tableStart`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L234-L251) in `packages/core/src/backends/verus/scaffold-rules.ts`
- [`tableEnd`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L261-L280) in `packages/core/src/backends/verus/scaffold-rules.ts`
- [`passes`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L219-L231) in `packages/core/src/backends/verus/scaffold-rules.ts`
- [`trimmed`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L210-L216) in `packages/core/src/backends/verus/scaffold-rules.ts`
- [`withDeclaration`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L333-L346) in `packages/core/src/backends/verus/scaffold-rules.ts`
