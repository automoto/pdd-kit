# `updateNotice`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/core/update-check/update-notice.md) · [Invariants](../../../../plans/packages/core/update-check/update-notice.md#invariants)

[Current implementation](../../../../packages/core/src/update-check.ts)

## Evidence

The [`decision tests`](https://github.com/githubnext/pdd-kit/blob/da6c5cfb328998013c767b7fc3cabcc539c82adc/packages/core/src/update-rules.test.ts#L56-L84) check the last millisecond before a day passes, exactly one day, disabled checks and a checkout. The [`contrary examples`](https://github.com/githubnext/pdd-kit/blob/da6c5cfb328998013c767b7fc3cabcc539c82adc/packages/core/src/update-rules.test.ts#L136-L164) state wrong results that fail to prove.

The input times are nonnegative safe integer milliseconds. A negative value means no prior claim. The caller checks the cached tag and compares it with the installed version. The rule returns two independent decisions: start a lookup and show a notice.

[Integration tests](../../../../packages/core/test/update.test.ts) hold the cache lock during a second request and exercise the 24-hour cutoff and clock rollback. A separate Linux run started the detached lookup against GitHub. The next call showed 0.0.9 once, and the installed version stayed at 0.0.8 until an explicit update.

## Proof strategy

Run from the repository root:

```sh
node bin/pdd-kit.mjs tool lemmascript trust packages/core/src/update-rules.ts packages/core/src/update-rules.test.ts
node --import ./packages/core/test/support/hermetic.ts --test --test-force-exit packages/core/test/update.test.ts
```

The trust check passed for the four decision functions and eleven examples. It rejected all eleven contrary results. The proofs rely on LemmaScript translating plain TypeScript data and integer operations into Lean faithfully.

The [mutation results for the shared rules](../update/update.md#proof-strategy) include this decision.

**Trust boundary:** The proof assumes the caller supplies the correct flags and times. The application rereads the cache under a nonblocking file lock before saving a claim. It releases the lock before the network request. A busy lock skips the notice. A completed lookup retries the write briefly. If the lock stays busy, the result can be lost until the next lookup. The caller treats invalid times as absent. It moves a future timestamp back to the corrected clock without repeating the action immediately. Losing or replacing the cache can reset the limits.

[PDD Kit terms](../../../../plans/glossary.md)

Related operations: [`pdd-kit update`](../update/update.md).
