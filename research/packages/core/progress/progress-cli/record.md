# `pdd-kit tool progress record`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/progress-cli/record.md) · [Invariants](../../../../../plans/packages/core/progress/progress-cli/record.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/progress-cli.ts) · [`runProgress` at the reference revision](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/progress-cli.ts#L422-L444)

## Evidence

A successful proof check used to finish every covered plan, even while independent review was in progress. The agent then couldn't record review or repair. [The progress tests](../../../../../packages/core/test/progress.test.ts) follow a plan through approval, a passing check, review, repair, another check and a second review. They also cover partial and stale evidence, multiple backends and repeated TLC checks.

Suppose two targets passed, then both checks failed. Replacing the receipt file atomically is insufficient: two writers could read the old passes and each restore the other's pass. The lock now covers the read, merge and replacement for that receipt. A delayed pass cannot replace a failure with a strictly later timestamp for the same target set.

The [receipt model](../../../../../packages/core/src/progress/ReceiptUpdates.model/ReceiptUpdates.tla) checks two writers, two writable target sets and an untouched third pass. It includes timestamp ties and replacement failures before publication. A tie follows publication order. A failed write can leave an old pass. The [replay](../../../../../packages/core/src/progress/ReceiptUpdates.model/crosscheck/replay.mjs) compares calls, replies and final receipts. With a starting fingerprint, a written failure returns false. A pass on changed or unreadable files returns false and saves no proof fingerprint. It does not inspect the native lock or cover eviction, crashes or clock accuracy.

## Proof strategy

Generate step sequences including skipped approval, repeated tries and changed source files. Compare the saved history and any refusal with the transition rules. A prior receipt cannot justify different inputs.

Check the [quoted contracts](../../../../../plans/packages/core/progress/progress-cli/record.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** The CLI requires `prove.attack` immediately before an explicit `proved` claim. It checks current receipts, not the reviewers' identities or findings. The agent reports whether both reviewers passed the same round. The person still authorizes proving.

[PDD Kit scope and limits](../../../../verification-scope.md) · [PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)

## Source revisions

- [`runProgress`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/progress-cli.ts#L422-L444) in `packages/core/src/progress/progress-cli.ts`
- [`isStep`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L66-L70) in `packages/core/src/progress/step-rules.ts`
- [`transitionRefusal`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L77-L101) in `packages/core/src/progress/step-rules.ts`
- [`tryRefusal`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L123-L132) in `packages/core/src/progress/step-rules.ts`
- [`waitingOn`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L135-L144) in `packages/core/src/progress/step-rules.ts`
- [`milestoneOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L147-L160) in `packages/core/src/progress/step-rules.ts`
- [`finishesMilestone`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L163-L167) in `packages/core/src/progress/step-rules.ts`
- [`planClaimRefusal`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L175-L196) in `packages/core/src/progress/step-rules.ts`
- [`setupClaimRefusal`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L199-L206) in `packages/core/src/progress/step-rules.ts`
- [`quickClaimRefusal`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L209-L216) in `packages/core/src/progress/step-rules.ts`
- [`triesAfter`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L225-L232) in `packages/core/src/progress/step-rules.ts`
- [`evidenceNeeded`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L239-L250) in `packages/core/src/progress/step-rules.ts`
- [`receiptProblem`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L257-L266) in `packages/core/src/progress/step-rules.ts`
- [`recordedWorktree`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L269-L274) in `packages/core/src/progress/step-rules.ts`
- [`covers`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L281-L287) in `packages/core/src/progress/step-rules.ts`
- [`gateStep`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L290-L301) in `packages/core/src/progress/step-rules.ts`
- [`currentProof`](https://github.com/githubnext/pdd-kit/blob/2940d6e0c0ba40d26755520c72a678f04a6e738a/packages/core/src/progress/step-rules.ts#L310-L315) in `packages/core/src/progress/step-rules.ts`
- [`allCovered`](https://github.com/githubnext/pdd-kit/blob/2940d6e0c0ba40d26755520c72a678f04a6e738a/packages/core/src/progress/step-rules.ts#L318-L330) in `packages/core/src/progress/step-rules.ts`
- [`backendGate`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L333-L342) in `packages/core/src/progress/step-rules.ts`
- [`planGate`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L345-L351) in `packages/core/src/progress/step-rules.ts`
- [`sourceCovers`](https://github.com/githubnext/pdd-kit/blob/9a1f69b8d1a80da985c1164e90a707fff5e99983/packages/core/src/progress/step-rules.ts#L364-L378) in `packages/core/src/progress/step-rules.ts`
- [`checkedConfig`](https://github.com/githubnext/pdd-kit/blob/9a1f69b8d1a80da985c1164e90a707fff5e99983/packages/core/src/progress/step-rules.ts#L381-L388) in `packages/core/src/progress/step-rules.ts`
