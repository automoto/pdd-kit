# SpecQualityJobs: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../../../../models/tla/SpecQualityJobs/SpecQualityJobs.tla) · [Properties](../../../../../models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla)

Each worker owns its working tree until the check completes. Retries run after workers stop. Timeouts can leave a partial result, not evidence of a full run.

## Trace evidence

[The replay harness](../../../../../models/tla/SpecQualityJobs/crosscheck/replay.mjs) compared implementation behavior with the model on 13 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions.

## Operations

- [`pdd-kit tool <backend> mutate`](mutate.md#proof-strategy)
