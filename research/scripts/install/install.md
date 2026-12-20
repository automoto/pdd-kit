# `install.sh`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/scripts/install/install.md) · [Invariants](../../../plans/scripts/install/install.md#invariants)

[Current implementation](../../../scripts/install.sh) · [`install.sh` at the reference revision](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/scripts/install.sh#L1-L570)

## Evidence

A release publishes checksums and build provenance, and the installer installs an archive only when its checksum matches and, where gh 2.52 or later can check it, its provenance too.

## Release installation model

The [TLA+ model](../../../scripts/ReleaseInstall.model/ReleaseInstall.tla) represents one release install or upgrade in Bash or PowerShell. The [specification](../../../scripts/ReleaseInstall.model/ReleaseInstallSpec.tla) checks observable calls, file ownership, and the final outcome independently of the order in which the scripts perform their checks.

- **Release choice and credentials:** an explicit tag skips discovery. A normal install tries the public redirect first. Only REST metadata requests may carry a token. A failed authenticated request retries anonymously. A failed public lookup cannot select a prerelease. Only a public 404 or a prerelease request reaches the list.
- **Integrity:** every download and certificate identity must use the selected tag. Moving a working copy aside requires a matching archive checksum and every available provenance check. A missing verifier requires a warning. A failed verification stops the install.
- **Replacement:** an unmanaged command path stops the install before lookup. Bash prepares the new copy before moving it. Windows prepares it at its final path and keeps the old copy aside. A failed move or readiness check restores the original state. The installer may drop the backup only after the CLI starts and the ownership record exists. A later launcher write or agent setup failure reports an error but leaves the new app installed.

TLC explored 201,904 states for the [main configuration](../../../scripts/ReleaseInstall.model/MCReleaseInstall.cfg) and 117 states for [eight examples](../../../scripts/ReleaseInstall.model/ReleaseInstallSpots.tla). The main check covers both hosts, seven discovery paths, four token states, four verifier states, three modes, fresh installs and upgrades, and either success or one of 15 faults. Nine deliberate changes, including skipping the checksum, losing the previous copy, leaking a credential label to a download and stalling at startup, produced counterexamples.

Run `node scripts/ReleaseInstall.model/crosscheck/replay.mjs` after installing the workspace dependencies and pinned TLA+ tools. The [recorder](../../../scripts/ReleaseInstall.model/crosscheck/record.mjs) runs the Bash installer with local archives and temporary homes. It records requests, checks, commands, exit status, warnings, and which installation survived. The first replay with a user-owned launcher exposed a failed install that had already changed the application. After adding an early ownership check, 100 generated runs and 28 edge cases agreed with TLC. A separate local check replayed 47 PowerShell 7 runs on Linux with simulated Windows commands, registry and HTTP. The release workflow exercises real Windows installations.

**Limits:** the model assumes a single installer, an unchanged filesystem except for its own operations, successful restoration and eventual completion of external calls. It abstracts tokens as labels and checksum and attestation outcomes as inputs. It does not prove the shell interpreters, cryptographic tools, network, package manager, archive extraction, launcher contents or agent settings. The [copy rules](../../../packages/setup/src/copy-plan.ts) have separate Lean proofs. Source checkouts and arbitrary combinations of errors are outside this model.

## Proof strategy

Compare a checkout install with a release install. Change one archived byte without changing the checksum list. Reconcile links and digests with the removal plan, not just the exit code. Vary attestation availability separately from digest validity.

Check the [quoted contracts](../../../plans/scripts/install/install.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Verify the selected archive before replacing an existing copy. A changed checksum must leave the current installation usable. Check the release archive before replacing files.

[PDD Kit scope and limits](../../verification-scope.md) · [PDD Kit terms](../../../plans/glossary.md)

Related operations: [`install.ps1`](install-powershell.md), [`install.cmd`](install-cmd.md), [`pdd-kit uninstall`](../../packages/setup/uninstall/uninstall.md), [`release.yml`](../../.github/workflows/release.md).

## Source revisions

- [`install.sh`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/scripts/install.sh#L1-L570) in `scripts/install.sh`
- [`install.ps1`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/scripts/install.ps1#L1-L670) in `scripts/install.ps1`
- [`recordEntries`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L45-L68) in `packages/setup/src/copy-plan.ts`
- [`planRemoval`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L74-L99) in `packages/setup/src/copy-plan.ts`
- [`release`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/.github/workflows/release.yml#L1-L573) in `.github/workflows/release.yml`
