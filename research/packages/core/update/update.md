# `pdd-kit update`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/core/update/update.md) · [Invariants](../../../../plans/packages/core/update/update.md#invariants)

[Current implementation](../../../../packages/core/src/update.ts)

## Evidence

The [`decision tests`](https://github.com/githubnext/pdd-kit/blob/da6c5cfb328998013c767b7fc3cabcc539c82adc/packages/core/src/update-rules.test.ts#L6-L55) cover patch 10 after 9, a stable release after its candidate, an unmarked copy, an upgrade, a downgrade, a current install and a prerelease target. The [`contrary examples`](https://github.com/githubnext/pdd-kit/blob/da6c5cfb328998013c767b7fc3cabcc539c82adc/packages/core/src/update-rules.test.ts#L86-L135) require the opposite results and fail to prove.

The rules compare exact integers and stable flags. When both versions are prereleases with the same numbers, the numeric rule ties. Only the TypeScript adapter orders their suffixes. Neither installation nor notification accepts a prerelease target.

[Integration tests](../../../../packages/core/test/update.test.ts) exercise the running TypeScript with an isolated home directory. The tests substitute release responses and installer calls.

In a separate Linux run, the new updater used a real minimal 0.0.8 install and its own installer. It found 0.0.9 through the signed-in GitHub CLI and installed that release. It preserved the state file and skipped agent setup. A second call reported no update.

## Proof strategy

Run from the repository root:

```sh
node bin/pdd-kit.mjs tool lemmascript trust packages/core/src/update-rules.ts packages/core/src/update-rules.test.ts
node --import ./packages/core/test/support/hermetic.ts --test --test-force-exit packages/core/test/update.test.ts
```

The trust check passed for the four decision functions and eleven examples. It rejected all eleven contrary results. The proofs rely on LemmaScript translating plain TypeScript data and integer operations into Lean faithfully.

The mutation check changed one rule at a time. The implementation and example proofs caught all 30 contract changes. The implementation proofs caught 57 of 60 code changes. In each remaining case, `<` became `<=` after an inequality check. An independent Lean check confirmed that the two comparisons agree on that branch. Both `spec-quality` checks passed. These counts cover the selected mutations, not every possible edit.

**Trust boundary:** The caller parses the tag, reads the install marker and setup record, and interprets the result. GitHub identifies the latest stable release. The bundled installer checks downloads, replaces files and runs setup. The proof does not guarantee rollback if setup fails.

[PDD Kit terms](../../../../plans/glossary.md)

Related operations: [`updateNotice`](../update-check/update-notice.md).
