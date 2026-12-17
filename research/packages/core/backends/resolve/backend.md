# `pdd-kit tool backend`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/backends/resolve/backend.md) · [Invariants](../../../../../plans/packages/core/backends/resolve/backend.md#invariants)

[Current implementation](../../../../../packages/core/src/backends/resolve.ts) · [`resolveBackend` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/resolve.ts#L179-L220)

## Evidence

The Verus support probe collects diagnostic candidates before reporting whether the file can be translated.

The [registry](../../../../../packages/core/src/backends/registry-rules.ts) supplies the expected model root. The pure check compares each place with that root, not with a fixed repository path. The [registry tests](../../../../../packages/core/test/backends-registry.test.ts) cover the source-local layout and reject a misplaced model. They also check that the registry does not treat a model folder as a backend.

## Proof strategy

Compare resolution with a real tool probe on the same files. Vary aliases, test neighbors, missing paths and settings. A file extension alone is not evidence of support.

Check the [quoted contracts](../../../../../plans/packages/core/backends/resolve/backend.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Start with files in the target project. A setting cannot make a tool accept an unsupported unit.

[PDD Kit scope and limits](../../../../verification-scope.md) · [PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).

## Source revisions

- [`resolveBackend`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/resolve.ts#L179-L220) in `packages/core/src/backends/resolve.ts`
- [`subjectModel`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L23-L32) in `packages/core/src/backends/route-rules.ts`
- [`inPlaceFirst`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L35-L39) in `packages/core/src/backends/route-rules.ts`
- [`languageApplies`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L42-L46) in `packages/core/src/backends/route-rules.ts`
- [`firstRoute`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L53-L92) in `packages/core/src/backends/route-rules.ts`
- [`afterAnswer`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L99-L125) in `packages/core/src/backends/route-rules.ts`
- [`splitAtStar`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L14-L26) in `packages/core/src/backends/lemmascript/import-rules.ts`
- [`chooseAlias`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L43-L81) in `packages/core/src/backends/lemmascript/import-rules.ts`
- [`fillTarget`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L87-L96) in `packages/core/src/backends/lemmascript/import-rules.ts`
- [`isRelativeSpecifier`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L99-L103) in `packages/core/src/backends/lemmascript/import-rules.ts`
- [`isTypeScriptPath`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L113-L117) in `packages/core/src/backends/lemmascript/import-rules.ts`
- [`compiledSource`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L123-L129) in `packages/core/src/backends/lemmascript/import-rules.ts`
- [`staysInRoot`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L144-L149) in `packages/core/src/backends/lemmascript/import-rules.ts`
- [`withoutComments`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/jsonc-rules.ts#L47-L96) in `packages/core/src/backends/lemmascript/jsonc-rules.ts`
- [`withoutTrailingCommas`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/jsonc-rules.ts#L144-L173) in `packages/core/src/backends/lemmascript/jsonc-rules.ts`
- [`registryFaults`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L201-L218) in `packages/core/src/backends/registry-check-rules.ts`
- [`placeProblems`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L81-L93) in `packages/core/src/backends/registry-check-rules.ts`
- [`claimProblems`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L158-L178) in `packages/core/src/backends/registry-check-rules.ts`
- [`folderProblems`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L245-L273) in `packages/core/src/backends/registry-check-rules.ts`
- [`skillProblems`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L276-L293) in `packages/core/src/backends/registry-check-rules.ts`
- [`subjectNamed`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L296-L301) in `packages/core/src/backends/registry-check-rules.ts`
- [`withoutLocation`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L113-L129) in `packages/core/src/backends/unit-rules.ts`
- [`isTestPath`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L195-L213) in `packages/core/src/backends/unit-rules.ts`
- [`firstMentioned`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L246-L264) in `packages/core/src/backends/unit-rules.ts`
- [`exactSetting`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L267-L285) in `packages/core/src/backends/unit-rules.ts`
- [`folderSetting`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L402-L423) in `packages/core/src/backends/unit-rules.ts`
- [`tlaModuleName`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L460-L482) in `packages/core/src/backends/unit-rules.ts`
