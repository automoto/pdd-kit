# LemmaScript test file selection scope and limits

[Module](__research__.md) · [Definitions and assumptions](../plans/test-selection-glossary.md)

Includes test files that contain only wrong claims. Lean checked which paths the selector returns, not how often the caller reads disk.

## Intent review

**Matches my intent.** The maintainer confirmed the following scope for [#641](https://github.com/githubnext/pdd-kit/pull/641).

Select each present unit path once. Include eligible neighboring test files even when they contain only refuted claims.

## Limits

The contract specifies membership and uniqueness, not ordering or the number of disk reads. Test ordering against the previous rule. Treat file discovery and filesystem observations as assumptions.
