Status: draft

# `pdd-kit tool pulse-c survey` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Runs PAL without permissive translation and separates unsupported C constructs from later type errors.
- **Entrypoints:**
  - `pdd-kit tool pulse-c survey` → `surveyTool`: Runs PAL without permissive translation and separates unsupported C constructs from later type errors.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/pulse-c/tools/survey.md) · [Proof strategy](../../../../../../research/packages/core/backends/pulse-c/tools/survey.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/pulse-c/tools.ts)

**Conditions and security:** A survey reports translation limits, not proof success. A type error may still require an annotation before verification can succeed.

**Boundary case:** Given PAL's only error for src/msgbuf.c is (internal, after normalize_casts) not an array type on line 2, I run pdd-kit tool pulse-c survey src/msgbuf.c. The required outcome: the survey says PAL can annotate the code in place and separately lists one later type error on line 2.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool pulse-c survey` → [`surveyTool`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-c/tools.ts#L41)

- **Description:** Runs PAL without permissive translation and separates unsupported C constructs from later type errors.

### Invariants

<details>
<summary>A completed survey with only internal pass errors lists them as type errors rather than declaring that PAL cannot annotate the unit in place.</summary>

```mermaid
flowchart LR
    before["PAL&#x27;s only error for src/msgbuf.c is (internal, after normalize_casts) not an array type on line 2"] --> call["I run pdd-kit tool pulse-c survey src/msgbuf.c"] --> result["the survey says PAL can annotate the code in place and separately lists one later type error on line 2"]
```

**Caption:** A completed survey with only internal pass errors lists them as type errors rather than declaring that PAL cannot annotate the unit in place.

**Tests**

<details>
<summary>Scenario: the survey says PAL can annotate the code in place and separately lists one later type error on line 2</summary>

```gherkin
@integration @planned
Scenario: the survey says PAL can annotate the code in place and separately lists one later type error on line 2
  Given PAL's only error for src/msgbuf.c is (internal, after normalize_casts) not an array type on line 2
  When I run pdd-kit tool pulse-c survey src/msgbuf.c
  Then the survey says PAL can annotate the code in place and separately lists one later type error on line 2
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
