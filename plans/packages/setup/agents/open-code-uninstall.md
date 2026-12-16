Status: draft

# `OpenCode.uninstall` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `setup`, `interface`, `behavior` |

# Summary

- **What it does:** Removes the PDD Kit URL from OpenCode plugin lists.
- **Entrypoints:**
  - `OpenCode.uninstall` → `uninstall`: Removes the PDD Kit URL from OpenCode plugin lists.

[Module](__plan__.md) · [Research](../../../../research/packages/setup/agents/open-code-uninstall.md) · [Proof strategy](../../../../research/packages/setup/agents/open-code-uninstall.md#proof-strategy) · [Source](../../../../packages/setup/src/agents.ts)

[StatusLineEligibility correspondence](../../../../research/packages/setup/settings-checks-model.md)

**Conditions and security:** A broken link is not an absent settings file.

**Boundary case:** Given valid opencode.json and tui.json but a broken cli.json link, uninstall checks the lists. The required outcome: neither valid list changes.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`OpenCode.install`](install-opencode.md).

## Decisions

The eligibility model checks removal and installation together. It checks the extra list only for removal. [Shared cases](install-opencode.md#invariants).

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `OpenCode.uninstall` → [`uninstall`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/setup/src/agents.ts#L621-L627)

- **Description:** Removes the PDD Kit URL from OpenCode plugin lists.

### Invariants

<details>
<summary>An unreadable removal list prevents changes to the other lists.</summary>

```mermaid
flowchart LR
    before["valid opencode.json and tui.json but a broken cli.json link"] --> call["uninstall checks the lists"] --> result["neither valid list changes"]
```

**Caption:** An unreadable removal list prevents changes to the other lists.

**Tests**

<details>
<summary>Scenario: neither valid list changes</summary>

```gherkin
@integration @planned
Scenario: neither valid list changes
  Given valid opencode.json and tui.json but a broken cli.json link
  When uninstall checks the lists
  Then neither valid list changes
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
