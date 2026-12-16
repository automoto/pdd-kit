Status: draft

# `chatLinkSpans` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `progress`, `chat`, `Markdown`, `TLA+` |

# Summary

- **What it does:** A caller gets the offsets and destination of each closed chat link.
- **Entrypoints:**
  - `chatLinkSpans`: A caller gets the offsets and destination of each closed chat link.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-place/chat-link-spans.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-place/chat-link-spans.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-place.ts)

[Progress chat links scope and limits](../../../../../research/packages/core/progress/chat-references.md) · [PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md) · [ChatLinks correspondence](../../../../../research/packages/core/progress/reference-order-model.md)

**Conditions and security:** Return disjoint spans in source order. An old bracket must not consume unrelated text.

Related operations: [`chatReference`](chat-reference.md), [`parseChatReference`](parse-chat-reference.md), [`decisionsIn`](../decisions/decisions-in.md), [`applyClaim`](../progress-record/apply-claim.md).

## Decisions

[Review: Progress chat links](../../../../../research/packages/core/progress/chat-references.md#intent-review).

# Entrypoints

## 1. [`chatLinkSpans`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L140-L155)

- **Description:** A caller gets the offsets and destination of each closed chat link.

### Formal Model

<details>
<summary>Formal model</summary>

[`ChatLinksSpec.tla:31-56`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinksSpec.tla#L31-L56)

```tla
Closed(s) == SelectSeq([i \in DOMAIN s |-> i],
    LAMBDA i : s[i] \in {"A", "B", "X"} /\ i < Len(s) /\ s[i+1] = ")")

Offset(s, i) ==
    LET count(chars) == Cardinality({k \in 1..(i-1) : s[k] \in chars}) IN
      i-1 + 52 * count({"A", "B"}) + 11 * count({"X"}) + 62 * count({"63"}) + 63 * count({"64"})

LabelStart(s, i) ==
    LET candidates == {k \in 1..(i-1) : s[k] = "[" /\ Offset(s, i) - Offset(s, k) <= 64
                       /\ \A j \in (k+1)..(i-1) : s[j] \notin {"A", "B", "X"}} IN
      IF candidates = {} THEN Offset(s, i)
      ELSE Offset(s, CHOOSE k \in candidates : \A j \in candidates : j <= k)

\* On the model's fragments, closed destinations give ordered disjoint spans from the nearest fresh bracket within 64 units or from the destination opener
ClosedSpans ==
    job.kind = "links" /\ Len(log) >= 1 =>
      LET s == job.args.tokens
          hits == Closed(s)
          spans == log[1]
      IN /\ Len(spans) = Len(hits)
         /\ \A i \in DOMAIN hits :
              /\ spans[i].reference = s[hits[i]]
              /\ spans[i].start = LabelStart(s, hits[i])
              /\ spans[i].end = Offset(s, hits[i]+2)
              /\ spans[i].start < spans[i].end
              /\ spans[i].start >= (IF i = 1 THEN 0 ELSE spans[i-1].end)
```

</details>

### Invariants

<details>
<summary>On the model's fragments, closed destinations give ordered disjoint spans from the nearest fresh bracket within 64 units or from the destination opener</summary>

```mermaid
flowchart LR
  A["Closed destination"] --> B{"Fresh opening bracket within 64 units?"}
  B -- "63 letters" --> C["Start at opening bracket"]
  B -- "64 letters" --> D["Start at closing bracket"]
```

**Caption:** The distance includes the opening bracket. With 64 letters the distance is 65, so the span starts at the closing bracket.

**Formal model**

[`ChatLinksSpec.tla:31-56`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinksSpec.tla#L31-L56)

```tla
Closed(s) == SelectSeq([i \in DOMAIN s |-> i],
    LAMBDA i : s[i] \in {"A", "B", "X"} /\ i < Len(s) /\ s[i+1] = ")")

Offset(s, i) ==
    LET count(chars) == Cardinality({k \in 1..(i-1) : s[k] \in chars}) IN
      i-1 + 52 * count({"A", "B"}) + 11 * count({"X"}) + 62 * count({"63"}) + 63 * count({"64"})

LabelStart(s, i) ==
    LET candidates == {k \in 1..(i-1) : s[k] = "[" /\ Offset(s, i) - Offset(s, k) <= 64
                       /\ \A j \in (k+1)..(i-1) : s[j] \notin {"A", "B", "X"}} IN
      IF candidates = {} THEN Offset(s, i)
      ELSE Offset(s, CHOOSE k \in candidates : \A j \in candidates : j <= k)

\* On the model's fragments, closed destinations give ordered disjoint spans from the nearest fresh bracket within 64 units or from the destination opener
ClosedSpans ==
    job.kind = "links" /\ Len(log) >= 1 =>
      LET s == job.args.tokens
          hits == Closed(s)
          spans == log[1]
      IN /\ Len(spans) = Len(hits)
         /\ \A i \in DOMAIN hits :
              /\ spans[i].reference = s[hits[i]]
              /\ spans[i].start = LabelStart(s, hits[i])
              /\ spans[i].end = Offset(s, hits[i]+2)
              /\ spans[i].start < spans[i].end
              /\ spans[i].start >= (IF i = 1 THEN 0 ELSE spans[i-1].end)
```

**Tests**

<details>
<summary>Scenario: two adjacent labels straddle the limit</summary>

```gherkin
@test @checked @SpotLabelLimit
Scenario: two adjacent labels straddle the limit
  Given A with 63 letters and B with 64 letters
  When  the model scans both links without a gap
  Then  A spans offsets 0 to 118 and B spans 183 to 237, excluding each end
```

</details>

<details>
<summary>Scenario: a space and an unfinished reference</summary>

```gherkin
@test @checked @SpotBroken
Scenario: a space and an unfinished reference
  Given a space before the close of B followed by A without a close
  When  the model scans the item without an answer
  Then  it returns no spans and omits the item
```

</details>

<details>
<summary>Scenario: a candidate adds a span</summary>

```gherkin
@test @checked @NoExtraSpan
Scenario: a candidate adds a span
  Given no input fragments
  When  a candidate appends a span for X at offset 0
  Then  the model contract refuses the extra span
```

</details>

<details>
<summary>Scenario: a syntactically closed destination can have a bad marker</summary>

```gherkin
@unit @passed
Scenario: a syntactically closed destination can have a bad marker
  Given the text [x](pdd-chat:bad)
  When  chatLinkSpans reads it
  Then  the one span starts at 0 and ends at 17 with reference pdd-chat:bad
```

</details>

Still open: should a destination without a short label count as a span? Until someone answers, the plan assumes the closing bracket starts that span.

</details>

# Glossary

[Glossary](../chat-glossary.md)
