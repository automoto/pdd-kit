# `containedRead`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/contained/contained-read.md) · [Invariants](../../../../plans/packages/natives/contained/contained-read.md#invariants)

[Current implementation](../../../../packages/natives/src/contained.rs) · [`contained_read` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L762)

## Evidence

read_now gets metadata and bytes from opened, then uses String::from_utf8. A missing file yields null rather than empty text.

## Proof strategy

Keep a hard link to each known file, alternate the published name and compare every returned pair with those two originals. Looking up the name after reading could mix the pairs.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The reader rejects links, non-files and invalid UTF-8. Holding the handle does not freeze concurrent edits to the same file.

[PDD Kit terms](../../../../plans/glossary.md)
