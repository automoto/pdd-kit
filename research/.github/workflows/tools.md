# `tools.yml`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/.github/workflows/tools.md) · [Invariants](../../../plans/.github/workflows/tools.md#invariants)

[Current implementation](../../../.github/workflows/tools.yml) · [`tools` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/.github/workflows/tools.yml#L1-L339)

## Evidence

The original plan singles out this case: `any`, a platform-independent archive, is one pack-zip packs.

## Proof strategy

Compare the release inventory and checksums with the requested tool-platform pairs. Corrupt one filename, mode or digest. A valid ZIP directory alone does not establish the identity of a tool.

Check the [quoted contracts](../../../plans/.github/workflows/tools.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Build archives from the pinned sources for the supported platforms. Never publish an incomplete or unchecked set.

[PDD Kit scope and limits](../../verification-scope.md) · [PDD Kit terms](../../../plans/glossary.md)

## Source revisions

- [`tools`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/.github/workflows/tools.yml#L1-L339) in `.github/workflows/tools.yml`
- [`knownPlatform`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L23-L29) in `packages/core/src/pack-zip-rules.ts`
- [`linksKept`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L31-L36) in `packages/core/src/pack-zip-rules.ts`
- [`entryKind`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L38-L49) in `packages/core/src/pack-zip-rules.ts`
- [`nameKept`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L61-L66) in `packages/core/src/pack-zip-rules.ts`
- [`entryMode`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L68-L80) in `packages/core/src/pack-zip-rules.ts`
- [`externalAttributes`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L82-L90) in `packages/core/src/pack-zip-rules.ts`
- [`entryBefore`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L106-L115) in `packages/core/src/pack-zip-rules.ts`
- [`nameFlags`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L117-L133) in `packages/core/src/pack-zip-rules.ts`
- [`relativeTarget`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L161-L167) in `packages/core/src/pack-zip-rules.ts`
- [`linkKept`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L169-L182) in `packages/core/src/pack-zip-rules.ts`
- [`keepsCompressed`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L184-L189) in `packages/core/src/pack-zip-rules.ts`
- [`entryZip64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L191-L196) in `packages/core/src/pack-zip-rules.ts`
- [`directoryRecord`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L198-L220) in `packages/core/src/pack-zip-rules.ts`
- [`readBack`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L222-L235) in `packages/core/src/pack-zip-rules.ts`
- [`zip64End`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L237-L245) in `packages/core/src/pack-zip-rules.ts`
- [`versionNeeded`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L247-L253) in `packages/core/src/pack-zip-rules.ts`
- [`glibcVersions`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L128-L132) in `packages/core/src/glibc-floor-rules.ts`
- [`floorIndex`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L314-L322) in `packages/core/src/glibc-floor-rules.ts`
- [`platformOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L355-L357) in `packages/core/src/glibc-floor-rules.ts`
- [`lastEndAt`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L112-L131) in `packages/core/src/zip-read-rules.ts`
- [`endRecordAt`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L169-L194) in `packages/core/src/zip-read-rules.ts`
- [`zip64End`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L200-L227) in `packages/core/src/zip-read-rules.ts`
- [`blockAfter`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L260-L267) in `packages/core/src/zip-read-rules.ts`
- [`zip64Block`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L286-L311) in `packages/core/src/zip-read-rules.ts`
- [`centralEntries`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L446-L485) in `packages/core/src/zip-read-rules.ts`
- [`entrySpans`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L546-L574) in `packages/core/src/zip-read-rules.ts`
- [`partsOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/part-rules.ts#L90-L137) in `packages/core/src/part-rules.ts`
- [`firstTooLarge`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/part-rules.ts#L65-L83) in `packages/core/src/part-rules.ts`
- [`readyModules`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/fstar-lib-rules.ts#L44-L65) in `packages/core/src/fstar-lib-rules.ts`
- [`missingSources`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/fstar-lib-rules.ts#L68-L86) in `packages/core/src/fstar-lib-rules.ts`
- [`isToolsTag`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L18-L35) in `packages/core/src/tool-manifest-rules.ts`
- [`isCommit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L38-L54) in `packages/core/src/tool-manifest-rules.ts`
- [`unlisted`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L60-L84) in `packages/core/src/tool-manifest-rules.ts`
- [`eachOnce`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L87-L94) in `packages/core/src/tool-manifest-rules.ts`
- [`missingParts`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L97-L118) in `packages/core/src/tool-manifest-rules.ts`
- [`wrongSums`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L124-L156) in `packages/core/src/tool-manifest-rules.ts`
- [`tripleOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L29-L45) in `packages/core/src/backends/verus/toolset-rules.ts`
- [`bundleOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L48-L64) in `packages/core/src/backends/verus/toolset-rules.ts`
- [`lookup`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L245-L273) in `packages/core/src/backends/verus/toolset-rules.ts`
- [`renamed`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L276-L282) in `packages/core/src/backends/verus/toolset-rules.ts`
- [`archiveOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L285-L302) in `packages/core/src/backends/verus/toolset-rules.ts`
- [`toolchainArchives`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L318-L366) in `packages/core/src/backends/verus/toolset-rules.ts`
- [`fetchTakesArguments`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L51-L55) in `packages/core/src/backends/pinned-download-rules.ts`
- [`wrongDigests`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L61-L75) in `packages/core/src/backends/pinned-download-rules.ts`
- [`copyAllowed`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-csharp/nuget-rules.ts#L54-L83) in `packages/core/src/backends/pulse-csharp/nuget-rules.ts`
