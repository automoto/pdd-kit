# `containedEdit`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/contained/contained-edit.md) · [Invariants](../../../../plans/packages/natives/contained/contained-edit.md#invariants)

[Current implementation](../../../../packages/natives/src/contained.rs) · [`contained_edit` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/contained.rs#L1550-L1573)

## Evidence

The original plan singles out this case: a part naming a parent is refused first.

## Proof strategy

Compare bytes and the refusal result for an absent file, a regular file and a link at each depth. Replacing an ancestor after binding distinguishes a handle walk from a string-prefix check.

Check the [quoted contracts](../../../../plans/packages/natives/contained/contained-edit.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Start with an open folder handle and individual names. A link on the walk does not authorize an edit outside that folder.

[PDD Kit scope and limits](../../../verification-scope.md) · [PDD Kit terms](../../../../plans/glossary.md)

## Source revisions

- [`contained_edit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/contained.rs#L1550-L1573) in `packages/natives/src/contained.rs`
- [`walk_to`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L188-L258) in `packages/natives/kernel/src/walk.rs`
- [`walk_existing`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L264-L334) in `packages/natives/kernel/src/walk.rs`
- [`absent`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L115-L133) in `packages/natives/kernel/src/walk.rs`
- [`is_link`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L136-L145) in `packages/natives/kernel/src/walk.rs`
- [`write_refused`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L163-L183) in `packages/natives/kernel/src/walk.rs`
- [`open_to_edit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L344-L381) in `packages/natives/kernel/src/walk.rs`
