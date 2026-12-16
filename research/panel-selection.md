# Status Panel scope and limits

[Module](__research__.md) · [Definitions and assumptions](../plans/panel-glossary.md)

Shows the selected step or answer while the list changes and chat reads finish. TLC checks a bounded model, not the TypeScript.

## Intent review

**Matches my intent.** The maintainer confirmed the following scope for [#648](https://github.com/githubnext/pdd-kit/pull/648).

Only the latest read for a recording can update its cached preview. A read for another recording keeps its own cache entry.

## Limits

Keep the selection when its exact row key remains. Moving an answer to another index can change its key. Model checks use bounded interactions and synthetic transcripts.
