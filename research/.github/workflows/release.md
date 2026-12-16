# `release.yml`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/.github/workflows/release.md) · [Invariants](../../../plans/.github/workflows/release.md#invariants)

[Current implementation](../../../.github/workflows/release.yml) · [`release` at the reference revision](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/.github/workflows/release.yml#L1-L573)

## Evidence

The original plan singles out this case: the repository carries the checkout version.

## Proof strategy

Compare archive manifests after removing the expected platform differences. Test a non-release tag and a missing install result. A build alone does not authorize publication.

Check the [quoted contracts](../../../plans/.github/workflows/release.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Only publish a release for a matching tag after all platform archives pass their install checks.

[PDD Kit scope and limits](../../verification-scope.md) · [PDD Kit terms](../../../plans/glossary.md)

Related operations: [`install.sh`](../../scripts/install/install.md).

## Source revisions

- [`release`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/.github/workflows/release.yml#L1-L573) in `.github/workflows/release.yml`
- [`archiveDifferences`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/release-rules.ts#L314-L331) in `packages/core/src/release-rules.ts`
- [`isReleaseTag`](https://github.com/githubnext/pdd-kit/blob/39afb8e719c2a9b95a38080bfa7170791805319f/packages/core/src/release-rules.ts#L387-L391) in `packages/core/src/release-rules.ts`
