Status: draft

# `updateNotice` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `cli`, `installer`, `behavior` |

# Summary

- **What it does:** Offers one notice about a newer stable release without waiting for GitHub.
- **Entrypoints:**
  - `updateNotice`: Reads the cached release, claims any due lookup and returns a notice only when the agent should show one.

[Module](__plan__.md) · [Research](../../../../research/packages/core/update-check/update-notice.md) · [Proof strategy](../../../../research/packages/core/update-check/update-notice.md#proof-strategy) · [Source](../../../../packages/core/src/update-check.ts)

```mermaid
flowchart LR
    Start["Agent checks for a notice"] --> Enabled{"Release and checks on?"}
    Enabled -->|No| Quiet["Stay quiet"]
    Enabled -->|Yes| Cache["Read cache"]
    Cache -->|Lookup due| Claim["Claim and refresh in background"]
    Cache -->|Newer release and notice due| Show["Show update command"]
```

**Caption:** The agent can show a cached result now. A background lookup supplies the next result.

**Conditions and security:** A source checkout, PDD_KIT_NO_UPDATE_CHECK=1 or PDD_KIT_OFFLINE=1 suppresses both actions. The check never installs anything.

**Formal coverage:** Lean checks [`noticeDecision`](https://github.com/githubnext/pdd-kit/blob/da6c5cfb328998013c767b7fc3cabcc539c82adc/packages/core/src/update-rules.ts#L42-L50) on parsed inputs. Tests cover the cache, lock and hook replies. The proof does not cover the clock, concurrent processes, GitHub or agent displays.

Related operations: [`pdd-kit update`](../update/update.md).

## Decisions

Count 24 hours from each lookup and from each notice for the same release. If the clock moves back, count from the corrected time. Neither action repeats immediately.

# Entrypoints

## 1. `updateNotice`

- **Description:** Reads the cached release, claims any due lookup and returns a notice only when the agent should show one.

### Invariants

<details>
<summary>A second request within 24 hours neither repeats the same notice nor starts another lookup.</summary>

```mermaid
flowchart LR
    First["Day 1 · 09:00"] --> Shown["Claim lookup and show 0.0.9"]
    Shown -->|23 hours later| Quiet["No lookup or notice"]
    Shown -->|24 hours later| Due["Both due again"]
```

**Caption:** The same release is eligible again at exactly 24 hours if it is still newer.

**Tests**

<details>
<summary>Scenario: two agents share the same cache</summary>

```gherkin
@integration @passed
Scenario: two agents share the same cache
  Given a lookup found 0.0.9 and one agent just announced it to a user running 0.0.8
  When another agent checks one second later
  Then it starts no lookup and returns no notice
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
