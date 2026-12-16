Status: draft

# `containedOpen` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Binds a directory handle only after checking the folder identity supplied by the caller.
- **Entrypoints:**
  - `containedOpen` → `contained_open`: Binds a directory handle only after checking the folder identity supplied by the caller.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/contained/contained-open.md) · [Proof strategy](../../../../research/packages/natives/contained/contained-open.md#proof-strategy) · [Source](../../../../packages/natives/src/contained.rs)

**Conditions and security:** The initial path may follow a link. The caller must supply the expected identity from a folder it intends to bind.

**Boundary case:** Given a checkout link named work pointed to folder 8:41 when the caller inspected it, the link changes to folder 8:52 before containedOpen("work", "8:41") opens it. The required outcome: the promise rejects because work changed and no folder number is returned.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `containedOpen` → [`contained_open`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L876)

- **Description:** Binds a directory handle only after checking the folder identity supplied by the caller.

### Invariants

<details>
<summary>If the opened folder's device:number differs from found, the promise rejects without returning a binding.</summary>

```mermaid
flowchart LR
    before["a checkout link named work pointed to folder 8:41 when the caller inspected it"] --> call["the link changes to folder 8:52 before containedOpen(&quot;work&quot;, &quot;8:41&quot;) opens it"] --> result["the promise rejects because work changed and no folder number is returned"]
```

**Caption:** If the opened folder's device:number differs from found, the promise rejects without returning a binding.

**Tests**

<details>
<summary>Scenario: the promise rejects because work changed and no folder number is returned</summary>

```gherkin
@integration @planned
Scenario: the promise rejects because work changed and no folder number is returned
  Given a checkout link named work pointed to folder 8:41 when the caller inspected it
  When the link changes to folder 8:52 before containedOpen("work", "8:41") opens it
  Then the promise rejects because work changed and no folder number is returned
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
