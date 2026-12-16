# `containedList`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/contained/contained-list.md) · [Invariants](../../../../plans/packages/natives/contained/contained-list.md#invariants)

[Current implementation](../../../../packages/natives/src/contained.rs) · [`contained_list` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L815)

## Evidence

list_now opens the requested folder without creating it, returns null for a missing folder or file, filters with is_one_name and sorts the mapped entries by name.

## Proof strategy

Permute creation order and compare listed names and kinds with sorted, permitted names from a no-follow directory scan. Following a would label it folder instead of link.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Names that cannot be decoded as Unicode or used as one name on this host are omitted. An empty result need not mean the directory is empty.

[PDD Kit terms](../../../../plans/glossary.md)
