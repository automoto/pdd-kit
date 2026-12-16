Status: draft

# `parseChatReference` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `progress`, `chat`, `Markdown`, `TLA+` |

# Summary

- **What it does:** A caller reads a reference as a place or gets no place.
- **Entrypoints:**
  - `parseChatReference`: A caller reads a reference as a place or gets no place.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-place/parse-chat-reference.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-place/parse-chat-reference.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-place.ts)

[Progress chat links scope and limits](../../../../../research/packages/core/progress/chat-references.md) · [PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md) · [ChatLinks correspondence](../../../../../research/packages/core/progress/reference-order-model.md)

**Conditions and security:** Read the fixed header and ordered query fields. A malformed claim cannot justify a chat lookup.

Related operations: [`chatReference`](chat-reference.md), [`chatLinkSpans`](chat-link-spans.md), [`decisionsIn`](../decisions/decisions-in.md), [`applyClaim`](../progress-record/apply-claim.md).

## Decisions

[Review: Progress chat links](../../../../../research/packages/core/progress/chat-references.md#intent-review).

# Entrypoints

## 1. [`parseChatReference`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L96-L116)

- **Description:** A caller reads a reference as a place or gets no place.

### Formal Model

<details>
<summary>Formal model</summary>

[`ChatLinksSpec.tla:15-29`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinksSpec.tla#L15-L29)

```tla
\* For the model's fixed header, only valid claims and calls for the latest agent pass, and the last call for each claim wins
QueryRules ==
    job.kind = "parse" /\ Len(log) = 1 =>
      LET q == job.args
          legal == \A i \in DOMAIN q :
            /\ q[i][1] \in {"pi", "codex"}
            /\ q[i][3] # ".."
            /\ q[i][2] = "" \/ (q[i][2] = "call" /\ q[i][3] # "" /\ i > 1 /\ q[i-1][1] = q[i][1])
          indices == [i \in DOMAIN q |-> i]
          bases == SelectSeq(indices, LAMBDA i : q[i][2] = "")
          claims == [k \in DOMAIN bases |->
            LET first == bases[k]
                last == IF k = Len(bases) THEN Len(q) ELSE bases[k+1] - 1 IN
              <<q[first][1], q[first][3], IF last = first THEN "" ELSE q[last][3]>>]
      IN log[1] = [accepted |-> legal, sessions |-> IF legal THEN claims ELSE <<>>]
```

</details>

### Invariants

<details>
<summary>For the model's fixed header, only valid claims and calls for the latest agent pass, and the last call for each claim wins</summary>

```mermaid
flowchart LR
  A["codex=s, pi="] --> B{"Next call names Pi?"}
  B -- "codex.call=y" --> C["No place"]
  B -- "pi.call=y" --> D["Pi has call y"]
```

**Caption:** A later Pi claim prevents call y from attaching to Codex. TLC checks up to three fields after the fixed time.

**Formal model**

[`ChatLinksSpec.tla:15-29`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinksSpec.tla#L15-L29)

```tla
\* For the model's fixed header, only valid claims and calls for the latest agent pass, and the last call for each claim wins
QueryRules ==
    job.kind = "parse" /\ Len(log) = 1 =>
      LET q == job.args
          legal == \A i \in DOMAIN q :
            /\ q[i][1] \in {"pi", "codex"}
            /\ q[i][3] # ".."
            /\ q[i][2] = "" \/ (q[i][2] = "call" /\ q[i][3] # "" /\ i > 1 /\ q[i-1][1] = q[i][1])
          indices == [i \in DOMAIN q |-> i]
          bases == SelectSeq(indices, LAMBDA i : q[i][2] = "")
          claims == [k \in DOMAIN bases |->
            LET first == bases[k]
                last == IF k = Len(bases) THEN Len(q) ELSE bases[k+1] - 1 IN
              <<q[first][1], q[first][3], IF last = first THEN "" ELSE q[last][3]>>]
      IN log[1] = [accepted |-> legal, sessions |-> IF legal THEN claims ELSE <<>>]
```

**Tests**

<details>
<summary>Scenario: a call skips over Pi</summary>

```gherkin
@test @checked @SpotWrongAgent
Scenario: a call skips over Pi
  Given Codex session s followed by Pi without a session
  When  the next field names Codex call y
  Then  the model refuses the whole reference
```

</details>

<details>
<summary>Scenario: two calls name one claim</summary>

```gherkin
@test @checked @SpotLastCall
Scenario: two calls name one claim
  Given Pi session s with call c:1
  When  the next field names Pi call y
  Then  the model returns one Pi claim with session s and call y
```

</details>

<details>
<summary>Scenario: a candidate accepts a call without a claim</summary>

```gherkin
@test @checked @NoOppositeVerdict
Scenario: a candidate accepts a call without a claim
  Given a query with only pi.call=s after the time
  When  a candidate reports success instead of refusal
  Then  the model contract rules out success
```

</details>

<details>
<summary>Scenario: the parser reads references the writer does not emit</summary>

```gherkin
@unit @passed
Scenario: the parser reads references the writer does not emit
  Given a valid header and Pi session s
  When  a query uses pi.call.extra=y or pi.call=y?ignored
  Then  parseChatReference still returns call y
  And   a repeated call ending in y or an extra at=bad also reads with call y
  And   writing the result never reproduces those four inputs
```

</details>

<details>
<summary>Scenario: actual header and call checks</summary>

```gherkin
@unit @passed
Scenario: actual header and call checks
  Given marker pk1234abcd at 2026-12-12T09:00:00Z
  When  a reference has no claims
  Then  the parser returns an empty list and time 2026-12-12T09:00:00.000Z
  And   the parser refuses the codex/t7 path form
  And   the parser refuses a Codex call after a Gemini claim
```

</details>

Still open: should the parser refuse duplicate fields and ignored suffixes? Until someone answers, the plan describes the current replies without requiring a unique spelling.

</details>

# Glossary

[Glossary](../chat-glossary.md)
