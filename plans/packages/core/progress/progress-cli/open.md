Status: draft

# `pdd-kit tool progress open` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Shows a numbered step or answer, or previews the chat named by a reference.
- **Entrypoints:**
  - `pdd-kit tool progress open` → `open`, `currentSelection`: Shows a numbered step or answer, or previews the chat named by a reference.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/progress-cli/open.md) · [Proof strategy](../../../../../research/packages/core/progress/progress-cli/open.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/progress-cli.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** The digest checks selection freshness, not permission to read a chat. Without --expect a number selects the current row.

**Boundary case:** Given I saved the digest of row 2 named Rounding from show --format json --links and a new recorded step now occupies row 2, I run pdd-kit tool progress open 2 with --expect set to the saved digest. The required outcome: the command exits 1, reports that the row changed on stderr and leaves stdout empty.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

### Watch keys, from the former watch-keys plan

The watch-keys decisions, `currentSelection`'s included, are with [`pdd-kit tool progress watch`](watch.md#decisions).

# Entrypoints

## 1. `pdd-kit tool progress open` → [`open`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L333), [`currentSelection`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L65-L69)

- **Description:** Shows a numbered step or answer, or previews the chat named by a reference.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`watch-rules.ts:65-67`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L65-L67)

```typescript
export function currentSelection(hasExpected: boolean, expected: string, actual: string): boolean {
  // Opening a numbered row with an expected target requires the current target to match it
  //@ ensures \result <==> (!hasExpected || expected === actual)
```

</details>

### Invariants

<details>
<summary>If a numbered row exists but its digest differs from a valid --expect digest, the command exits 1 without printing a preview.</summary>

```mermaid
flowchart LR
    before["I saved the digest of row 2 named Rounding from show --format json --links and a new recorded step now occupies row 2"] --> call["I run pdd-kit tool progress open 2 with --expect set to the saved digest"] --> result["the command exits 1, reports that the row changed on stderr and leaves stdout empty"]
```

**Caption:** If a numbered row exists but its digest differs from a valid --expect digest, the command exits 1 without printing a preview.

**Tests**

<details>
<summary>Scenario: the command exits 1, reports that the row changed on stderr and leaves stdout empty</summary>

```gherkin
@integration @planned
Scenario: the command exits 1, reports that the row changed on stderr and leaves stdout empty
  Given I saved the digest of row 2 named Rounding from show --format json --links and a new recorded step now occupies row 2
  When I run pdd-kit tool progress open 2 with --expect set to the saved digest
  Then the command exits 1, reports that the row changed on stderr and leaves stdout empty
```

</details>

</details>

<details>
<summary>Opening a numbered row with an expected target requires the current target to match it</summary>

```mermaid
flowchart LR
    ask["open row 3"] --> has{"the picker gave a target?"}
    has -- no --> yes1["opens row 3"]
    has -- yes --> same{"row 3 still holds a12e?"}
    same -- yes --> yes2["opens row 3"]
    same -- no --> no["refused: the selected row changed"]
```

**Caption:** A picker that showed target a12e opens row 3 only while row 3 still holds a12e. A plain numbered open has no target to match.

**Formal spec**

[`watch-rules.ts:65-67`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L65-L67)

```typescript
export function currentSelection(hasExpected: boolean, expected: string, actual: string): boolean {
  // Opening a numbered row with an expected target requires the current target to match it
  //@ ensures \result <==> (!hasExpected || expected === actual)
```

**Tests**

<details>
<summary>Scenario: without a picker a numbered open takes the current row</summary>

```gherkin
@test @proved @spotNoExpectation
Scenario: without a picker a numbered open takes the current row
  Given no expected target, and the row holds a12e
  When  currentSelection checks the row
  Then  it returns true
```

</details>

<details>
<summary>Scenario: a picker can open the same target it showed</summary>

```gherkin
@test @proved @spotSameSelection
Scenario: a picker can open the same target it showed
  Given the expected target a12e, and the row holds a12e
  When  currentSelection checks the row
  Then  it returns true
```

</details>

<details>
<summary>Scenario: a number that now points to another target can't open it for the picker</summary>

```gherkin
@test @proved @spotChangedSelection
Scenario: a number that now points to another target can't open it for the picker
  Given the expected target a12f, and the row holds a12e
  When  currentSelection checks the row
  Then  it returns false
```

</details>

<details>
<summary>Scenario: a changed target can't open</summary>

```gherkin
@test @refuted @refuteChangedSelection
Scenario: a changed target can't open
  Given the expected target a12f, and the row holds a12e
  When  a test claims currentSelection returns true
  Then  LemmaScript refuses that claim
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
[Glossary](../watch-glossary.md)
