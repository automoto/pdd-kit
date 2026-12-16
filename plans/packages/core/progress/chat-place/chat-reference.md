Status: draft

# `chatReference` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `progress`, `chat`, `Markdown`, `TLA+` |

# Summary

- **What it does:** A caller writes a place as a reference and reads its claims back in order.
- **Entrypoints:**
  - `chatReference`: A caller writes a place as a reference and reads its claims back in order.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-place/chat-reference.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-place/chat-reference.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-place.ts)

[Progress chat links scope and limits](../../../../../research/packages/core/progress/chat-references.md) · [PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md) · [ChatLinks correspondence](../../../../../research/packages/core/progress/reference-order-model.md)

**Conditions and security:** Encode the marker, time and ordered claims. A call belongs to its own claim.

Related operations: [`parseChatReference`](parse-chat-reference.md), [`chatLinkSpans`](chat-link-spans.md), [`decisionsIn`](../decisions/decisions-in.md), [`applyClaim`](../progress-record/apply-claim.md).

## Decisions

[Review: Progress chat links](../../../../../research/packages/core/progress/chat-references.md#intent-review).

# Entrypoints

## 1. [`chatReference`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L86-L93)

- **Description:** A caller writes a place as a reference and reads its claims back in order.

### Formal Model

<details>
<summary>Formal model</summary>

[`ChatLinksSpec.tla:5-13`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinksSpec.tla#L5-L13)

```tla
\* In the model, a reference lists each claim before its optional call and reads back with every claim in order
OrderedClaims ==
    job.kind = "round" /\ Len(log) = 2 =>
      LET cs == job.args
          slots == [i \in 1..(2 * Len(cs)) |->
            LET c == cs[(i + 1) \div 2] IN
              IF i % 2 = 1 THEN <<c[1], "", c[2]>> ELSE <<c[1], "call", c[3]>>]
      IN /\ log[1] = SelectSeq(slots, LAMBDA p : p[2] = "" \/ p[3] # "")
         /\ log[2] = [accepted |-> TRUE, sessions |-> cs]
```

</details>

### Invariants

<details>
<summary>In the model, a reference lists each claim before its optional call and reads back with every claim in order</summary>

```mermaid
flowchart LR
  C["Codex c:1, call y"] --> Q["codex=c%3A1 & codex.call=y & pi="]
  P["Pi without a session"] --> Q
  Q --> R["Codex c:1 with y, then Pi"]
```

**Caption:** The writer puts call y before Pi. TLC checks the decoded fields for up to three claims. A separate test checks escaping.

**Formal model**

[`ChatLinksSpec.tla:5-13`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinksSpec.tla#L5-L13)

```tla
\* In the model, a reference lists each claim before its optional call and reads back with every claim in order
OrderedClaims ==
    job.kind = "round" /\ Len(log) = 2 =>
      LET cs == job.args
          slots == [i \in 1..(2 * Len(cs)) |->
            LET c == cs[(i + 1) \div 2] IN
              IF i % 2 = 1 THEN <<c[1], "", c[2]>> ELSE <<c[1], "call", c[3]>>]
      IN /\ log[1] = SelectSeq(slots, LAMBDA p : p[2] = "" \/ p[3] # "")
         /\ log[2] = [accepted |-> TRUE, sessions |-> cs]
```

**Tests**

<details>
<summary>Scenario: two claims with one call</summary>

```gherkin
@test @checked @SpotClaimOrder
Scenario: two claims with one call
  Given Codex session c:1 with call y and Pi without a session
  When  the model writes and reads the claims
  Then  the call follows Codex and both claims return unchanged
```

</details>

<details>
<summary>Scenario: an additional Pi claim changes the wire</summary>

```gherkin
@test @checked @NoExtraClaim
Scenario: an additional Pi claim changes the wire
  Given an empty claim list
  When  a candidate result adds Pi session s to the reference
  Then  the model contract refuses the candidate
```

</details>

<details>
<summary>Scenario: a colon in a session and an absent Gemini session</summary>

```gherkin
@unit @passed
Scenario: a colon in a session and an absent Gemini session
  Given marker pk1234abcd at 09:00 UTC on 12 December 2026
  And   Codex session t:7 with call c2 followed by Gemini without a session
  When  chatReference writes the place
  Then  the query ends in codex=t%3A7&codex.call=c2&gemini=
  And   parseChatReference returns the same place
```

</details>

<details>
<summary>Scenario: the model replays synthetic calls</summary>

```gherkin
@differential @passed
Scenario: the model replays synthetic calls
  Given 256 generated scripts with seed 648 and 14 edge scripts across these entrypoints
  When  TLC compares each observed result with the model at the same step
  Then  all 270 scripts agree on the fields the model retains
```

</details>

</details>

# Glossary

[Glossary](../chat-glossary.md)
