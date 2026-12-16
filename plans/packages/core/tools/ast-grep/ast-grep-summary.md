Status: draft

# `astGrepSummary` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Summarizes the matches and files on one page of search results.
- **Entrypoints:**
  - `astGrepSummary`: Summarizes the matches and files on one page of search results.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/tools/ast-grep/ast-grep-summary.md) · [Proof strategy](../../../../../research/packages/core/tools/ast-grep/ast-grep-summary.md#proof-strategy) · [Source](../../../../../packages/core/src/tools/ast-grep.ts)

**Conditions and security:** The caller supplies the counts. The summary omits paths and source text but does not validate the counts or report parse issues.

**Boundary case:** Given a search with 51 matches across 12 files searched, astGrepSummary receives the page at skip 51 with matchCount 0 and fileCount 0. The required outcome: the summary is '0 matches in 0 files'.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`astGrepSummary`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/tools/ast-grep.ts#L279)

- **Description:** Summarizes the matches and files on one page of search results.

### Invariants

<details>
<summary>The summary uses matchCount and fileCount, not totalMatches or filesSearched, even past the last page.</summary>

```mermaid
flowchart LR
    before["a search with 51 matches across 12 files searched"] --> call["astGrepSummary receives the page at skip 51 with matchCount 0 and fileCount 0"] --> result["the summary is &#x27;0 matches in 0 files&#x27;"]
```

**Caption:** The summary uses matchCount and fileCount, not totalMatches or filesSearched, even past the last page.

**Tests**

<details>
<summary>Scenario: the summary is '0 matches in 0 files'</summary>

```gherkin
@integration @planned
Scenario: the summary is '0 matches in 0 files'
  Given a search with 51 matches across 12 files searched
  When astGrepSummary receives the page at skip 51 with matchCount 0 and fileCount 0
  Then the summary is '0 matches in 0 files'
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
