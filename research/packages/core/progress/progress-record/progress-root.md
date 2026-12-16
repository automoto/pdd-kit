# `progressRoot`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/progress-record/progress-root.md) · [Invariants](../../../../../plans/packages/core/progress/progress-record/progress-root.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/progress-record.ts) · [`progressRoot` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-record.ts#L48)

## Evidence

repositoryRoot uses git rev-parse with the requested directory and returns no root on an ordinary failure. progressRoot then uses the resolved input path.

## Proof strategy

Compare nested paths in a temporary worktree with Git's reported top level, then repeat outside a repository and with Git unavailable. Walking up to the first progress file would select the unrelated parent.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The lookup relies on Git resolved from the process environment. It does not authorize a directory for reading, and a failed lookup with an aborted signal is rethrown.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)
