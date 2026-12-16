Status: draft

# `containedWriteNew` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Creates missing parent folders and writes UTF-8 text only to a newly created file.
- **Entrypoints:**
  - `containedWriteNew` → `contained_write_new`: Creates missing parent folders and writes UTF-8 text only to a newly created file.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/contained/contained-write-new.md) · [Proof strategy](../../../../research/packages/natives/contained/contained-write-new.md#proof-strategy) · [Source](../../../../packages/natives/src/contained.rs)

**Conditions and security:** A link on the way is an error. Exclusive creation protects an existing name but does not roll back a later write failure.

**Boundary case:** Given on Linux, folder 7 contains a link named config pointing to the absent file fresh, the caller awaits containedWriteNew(7, ["config"], "enabled"). The required outcome: the result is false, config is still a link and fresh is still absent.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `containedWriteNew` → [`contained_write_new`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L904)

- **Description:** Creates missing parent folders and writes UTF-8 text only to a newly created file.

### Invariants

<details>
<summary>If a dangling symbolic link occupies the final name, creation returns false and does not create its target.</summary>

```mermaid
flowchart LR
    before["on Linux, folder 7 contains a link named config pointing to the absent file fresh"] --> call["the caller awaits containedWriteNew(7, [&quot;config&quot;], &quot;enabled&quot;)"] --> result["the result is false, config is still a link and fresh is still absent"]
```

**Caption:** If a dangling symbolic link occupies the final name, creation returns false and does not create its target.

**Tests**

<details>
<summary>Scenario: the result is false, config is still a link and fresh is still absent</summary>

```gherkin
@integration @planned
Scenario: the result is false, config is still a link and fresh is still absent
  Given on Linux, folder 7 contains a link named config pointing to the absent file fresh
  When the caller awaits containedWriteNew(7, ["config"], "enabled")
  Then the result is false, config is still a link and fresh is still absent
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
