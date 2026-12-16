Status: draft

# `decisionsIn` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `progress`, `chat`, `Markdown`, `TLA+` |

# Summary

- **What it does:** A caller gets the answered items with the last valid place from each item that has one.
- **Entrypoints:**
  - `decisionsIn`: A caller gets the answered items with the last valid place from each item that has one.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/decisions/decisions-in.md) · [Proof strategy](../../../../../research/packages/core/progress/decisions/decisions-in.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/decisions.ts)

[Progress chat links scope and limits](../../../../../research/packages/core/progress/chat-references.md) · [PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md) · [ChatLinks correspondence](../../../../../research/packages/core/progress/reference-order-model.md)

**Conditions and security:** Accept a list item with an answer or a valid chat place. Invalid links must not displace an earlier valid place.

Related operations: [`chatReference`](../chat-place/chat-reference.md), [`parseChatReference`](../chat-place/parse-chat-reference.md), [`chatLinkSpans`](../chat-place/chat-link-spans.md), [`applyClaim`](../progress-record/apply-claim.md).

## Decisions

[Review: Progress chat links](../../../../../research/packages/core/progress/chat-references.md#intent-review).

# Entrypoints

## 1. [`decisionsIn`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/decisions.ts#L49-L58)

- **Description:** A caller gets the answered items with the last valid place from each item that has one.

### Formal Model

<details>
<summary>Formal model</summary>

[`ChatLinksSpec.tla:58-64`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinksSpec.tla#L58-L64)

```tla
\* The model keeps an item with an answer or a valid link and selects its last valid link, if any
LastPlace ==
    job.kind = "links" /\ Len(log) = 2 =>
      LET s == job.args.tokens
          valid == {i \in DOMAIN s : s[i] \in {"A", "B"} /\ i < Len(s) /\ s[i+1] = ")"}
      IN log[2] = IF valid = {} THEN IF job.args.answer THEN "-" ELSE "omit"
                  ELSE s[CHOOSE i \in valid : \A k \in valid : k <= i]
```

</details>

### Invariants

<details>
<summary>The model keeps an item with an answer or a valid link and selects its last valid link, if any</summary>

```mermaid
flowchart LR
  A["A, B, bad marker X"] --> V["Valid links A and B"] --> B["Place B"]
  X["Only X"] --> Q{"Answer present?"}
  Q -- yes --> K["Keep without a place"]
  Q -- no --> O["Omit"]
```

**Caption:** A bad marker cannot replace place B. An answer alone keeps the item.

**Formal model**

[`ChatLinksSpec.tla:58-64`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinksSpec.tla#L58-L64)

```tla
\* The model keeps an item with an answer or a valid link and selects its last valid link, if any
LastPlace ==
    job.kind = "links" /\ Len(log) = 2 =>
      LET s == job.args.tokens
          valid == {i \in DOMAIN s : s[i] \in {"A", "B"} /\ i < Len(s) /\ s[i+1] = ")"}
      IN log[2] = IF valid = {} THEN IF job.args.answer THEN "-" ELSE "omit"
                  ELSE s[CHOOSE i \in valid : \A k \in valid : k <= i]
```

**Tests**

<details>
<summary>Scenario: the third marker is invalid</summary>

```gherkin
@test @checked @SpotLastValid
Scenario: the third marker is invalid
  Given an answer followed by A, B and X
  When  the model reads the decision
  Then  it sees three spans and returns B
```

</details>

<details>
<summary>Scenario: a candidate substitutes A for B</summary>

```gherkin
@test @checked @NoOtherPlace
Scenario: a candidate substitutes A for B
  Given an item with one valid link to B
  When  a candidate selects A instead
  Then  the model contract refuses that place
```

</details>

<details>
<summary>Scenario: the answer loses all three links but keeps its words</summary>

```gherkin
@unit @passed
Scenario: the answer loses all three links but keeps its words
  Given the Mode answer blue with links to pk1234abcd, pk1234abce and bad
  When  decisionsIn reads the item
  Then  the title is Mode and the text is **Answer:** blue.
  And   the place names pk1234abce
```

</details>

</details>

# Glossary

[Glossary](../chat-glossary.md)
