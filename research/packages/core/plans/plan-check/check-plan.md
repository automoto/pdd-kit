# `pdd-kit tool plan check`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/plans/plan-check/check-plan.md) · [Invariants](../../../../../plans/packages/core/plans/plan-check/check-plan.md#invariants)

[Current implementation](../../../../../packages/core/src/plans/plan-check.ts) · [`checkPlan` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-check.ts#L36-L49)

## Evidence

The original plan singles out this case: a section out of the shape, or missing, is refused.

## Proof strategy

Vary a clause, diagram, glossary entry and scenario tag separately in a passing page. Recheck the page, not just the parser helpers. A valid outline cannot establish the truth of a contract.

Check the [quoted contracts](../../../../../plans/packages/core/plans/plan-check/check-plan.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Check the named page against its code and tests. Unreadable evidence cannot count as a pass.

[PDD Kit scope and limits](../../../../verification-scope.md) · [PDD Kit terms](../../../../../plans/glossary.md)

## Source revisions

- [`checkPlan`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-check.ts#L36-L49) in `packages/core/src/plans/plan-check.ts`
- [`readFrom`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L15-L19) in `packages/core/src/plans/promise-rules.ts`
- [`cutsOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L39-L45) in `packages/core/src/plans/promise-rules.ts`
- [`bestIndex`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L68-L73) in `packages/core/src/plans/promise-rules.ts`
- [`isSpaceIn`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L89-L91) in `packages/core/src/plans/promise-rules.ts`
- [`isWordChar`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L96-L98) in `packages/core/src/plans/promise-rules.ts`
- [`runEnd`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L103-L108) in `packages/core/src/plans/promise-rules.ts`
- [`spaceEnd`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L119-L124) in `packages/core/src/plans/promise-rules.ts`
- [`blockCut`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L155-L160) in `packages/core/src/plans/promise-rules.ts`
- [`contractEnd`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L168-L170) in `packages/core/src/plans/promise-rules.ts`
- [`commentCut`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L180-L193) in `packages/core/src/plans/promise-rules.ts`
- [`decodeEntities`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L173-L176) in `packages/core/src/plans/outline-rules.ts`
- [`readTag`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L282-L286) in `packages/core/src/plans/outline-rules.ts`
- [`planVerdict`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L20-L27) in `packages/core/src/plans/plan-verdict-rules.ts`
- [`mergeUnread`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L53-L60) in `packages/core/src/plans/plan-verdict-rules.ts`
- [`boldLabelText`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L82-L88) in `packages/core/src/plans/plan-verdict-rules.ts`
- [`groupKindOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L102-L107) in `packages/core/src/plans/plan-verdict-rules.ts`
- [`groupLabelOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L115-L119) in `packages/core/src/plans/plan-verdict-rules.ts`
- [`sectionReferenceOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L126-L129) in `packages/core/src/plans/plan-verdict-rules.ts`
- [`isRefutedTestName`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L135-L137) in `packages/core/src/plans/plan-verdict-rules.ts`
- [`isTestNameText`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L145-L147) in `packages/core/src/plans/plan-verdict-rules.ts`
- [`inClass`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L25-L32) in `packages/core/src/plans/subsection-rules.ts`
- [`inClass`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L22-L32) in `packages/core/src/plans/commit-link-rules.ts`
- [`runEndFrom`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L36-L43) in `packages/core/src/plans/subsection-rules.ts`
- [`runEndFrom`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L59-L66) in `packages/core/src/plans/commit-link-rules.ts`
- [`runEnd`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L46-L63) in `packages/core/src/plans/subsection-rules.ts`
- [`runEnd`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L69-L86) in `packages/core/src/plans/commit-link-rules.ts`
- [`numberedTitle`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L80-L91) in `packages/core/src/plans/subsection-rules.ts`
- [`decimalOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L95-L100) in `packages/core/src/plans/subsection-rules.ts`
- [`numberIs`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L107-L127) in `packages/core/src/plans/subsection-rules.ts`
- [`subsectionOrder`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L130-L140) in `packages/core/src/plans/subsection-rules.ts`
- [`outOfOrder`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L143-L155) in `packages/core/src/plans/subsection-rules.ts`
- [`foldKind`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L183-L200) in `packages/core/src/plans/subsection-rules.ts`
- [`homeOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L203-L211) in `packages/core/src/plans/subsection-rules.ts`
- [`asciiLower`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L36-L42) in `packages/core/src/plans/commit-link-rules.ts`
- [`sameIgnoringCase`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L46-L55) in `packages/core/src/plans/commit-link-rules.ts`
- [`isCommitName`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L90-L94) in `packages/core/src/plans/commit-link-rules.ts`
- [`hasScheme`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L103-L110) in `packages/core/src/plans/commit-link-rules.ts`
- [`urlStartEnd`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L114-L121) in `packages/core/src/plans/commit-link-rules.ts`
- [`refKindEnd`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L125-L135) in `packages/core/src/plans/commit-link-rules.ts`
- [`refAt`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L154-L164) in `packages/core/src/plans/commit-link-rules.ts`
- [`refAfterSlash`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L172-L179) in `packages/core/src/plans/commit-link-rules.ts`
- [`codeRef`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L195-L217) in `packages/core/src/plans/commit-link-rules.ts`
- [`azureGitLink`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L224-L231) in `packages/core/src/plans/commit-link-rules.ts`
- [`linkPinsCommit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L242-L255) in `packages/core/src/plans/commit-link-rules.ts`
- [`isWord`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L259-L263) in `packages/core/src/plans/commit-link-rules.ts`
- [`treeWord`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L267-L271) in `packages/core/src/plans/commit-link-rules.ts`
- [`dashFrom`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L275-L282) in `packages/core/src/plans/commit-link-rules.ts`
- [`commitPart`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L290-L309) in `packages/core/src/plans/commit-link-rules.ts`
- [`lemmaScriptClause`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L161-L172) in `packages/core/src/plans/contract-name-rules.ts`
- [`palClauses`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L244-L262) in `packages/core/src/plans/contract-name-rules.ts`
- [`csharpStrings`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L362-L384) in `packages/core/src/plans/contract-name-rules.ts`
- [`verbatimText`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L397-L415) in `packages/core/src/plans/contract-name-rules.ts`
- [`takesClauses`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L439-L443) in `packages/core/src/plans/contract-name-rules.ts`
- [`callReaches`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L468-L477) in `packages/core/src/plans/contract-name-rules.ts`
- [`boldTexts`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L498-L526) in `packages/core/src/plans/contract-name-rules.ts`
- [`explained`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L637-L650) in `packages/core/src/plans/contract-name-rules.ts`
- [`unexplained`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L673-L695) in `packages/core/src/plans/contract-name-rules.ts`
- [`lineKind`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L166-L184) in `packages/core/src/plans/scenario-rules.ts`
- [`lineTags`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L236-L266) in `packages/core/src/plans/scenario-rules.ts`
- [`readScenarios`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L317-L357) in `packages/core/src/plans/scenario-rules.ts`
- [`testNamesOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L370-L386) in `packages/core/src/plans/scenario-rules.ts`
- [`linkTargetsOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L450-L471) in `packages/core/src/plans/scenario-rules.ts`
- [`declaresName`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L58-L73) in `packages/core/src/plans/plan-test-rules.ts`
- [`isUnknownTest`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L101-L118) in `packages/core/src/plans/plan-test-rules.ts`
- [`isTestsFile`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L126-L144) in `packages/core/src/plans/plan-test-rules.ts`
- [`isMissingTest`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L150-L155) in `packages/core/src/plans/plan-test-rules.ts`
- [`isMarkedAbove`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L198-L220) in `packages/core/src/plans/plan-test-rules.ts`
- [`hostedTail`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L228-L241) in `packages/core/src/plans/plan-test-rules.ts`
- [`canState`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L247-L251) in `packages/core/src/plans/plan-test-rules.ts`
- [`nextPlace`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L258-L265) in `packages/core/src/plans/plan-test-rules.ts`
- [`firstPlace`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L268-L281) in `packages/core/src/plans/plan-test-rules.ts`
