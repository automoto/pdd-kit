# Progress chat links scope and limits

[Module](__research__.md) · [Definitions and assumptions](../../../../plans/packages/core/progress/chat-glossary.md)

A chat link connects a step or answer to a place in a chat. TLC checked a bounded model, not the TypeScript. The quality check failed because the tests missed five changes and the replay reported no line coverage.

## Intent review

**Matches my intent.** The maintainer confirmed the following scope for [#648](https://github.com/githubnext/pdd-kit/pull/648).

Use the query format for chat references. A step or decision can name a marker, time and ordered session claims.

## Limits

The model covers bounded fields and fragments. It does not validate all Markdown, URL or date syntax. The parser can accept multiple spellings of the same reference.
