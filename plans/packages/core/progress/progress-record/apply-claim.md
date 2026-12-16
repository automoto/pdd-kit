Status: draft

# `applyClaim` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `progress`, `chat`, `Markdown`, `TLA+` |

# Summary

- **What it does:** Updates the progress record and preserves the chat places that survive each event.
- **Entrypoints:**
  - `applyClaim`: Updates the progress record and preserves the chat places that survive each event.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/progress-record/apply-claim.md) · [Proof strategy](../../../../../research/packages/core/progress/progress-record/apply-claim.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/progress-record.ts)

[Progress chat links scope and limits](../../../../../research/packages/core/progress/chat-references.md) · [PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [ChatLinks correspondence](../../../../../research/packages/core/progress/reference-order-model.md)

**Conditions and security:** Update the targeted history. Parsing must reject a bad marker that survives the update.

Related operations: [`parseRecord`](parse-record.md), [`chatReference`](../chat-place/chat-reference.md), [`parseChatReference`](../chat-place/parse-chat-reference.md), [`chatLinkSpans`](../chat-place/chat-link-spans.md), [`decisionsIn`](../decisions/decisions-in.md).

## Decisions

[Review: Progress chat links](../../../../../research/packages/core/progress/chat-references.md#intent-review).

# Entrypoints

## 1. [`applyClaim`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/progress-record.ts#L167-L197)

- **Description:** Updates the progress record and preserves the chat places that survive each event.

### Formal Model

<details>
<summary>Formal model</summary>

[`ChatLinksSpec.tla:66-78`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinksSpec.tla#L66-L78)

```tla
\* The model keeps all plan chats and only the latest setup and quick rows, clears completed quick work and refuses any remaining bad marker
RecordChats ==
    job.kind = "record" /\ log # <<>> =>
      LET events == SubSeq(job.args, 1, Len(log))
          selected == SelectSeq(events, LAMBDA e : e[1] = "plan")
          plan == [i \in DOMAIN selected |-> selected[i][2]]
          latest(kinds) == LET matches == SelectSeq(events, LAMBDA e : e[1] \in kinds)
                           IN IF matches = <<>> \/ matches[Len(matches)][1] = "done" THEN "none"
                              ELSE matches[Len(matches)][2]
          setup == latest({"setup"})
          quick == latest({"quick", "done"})
          live == {plan[i] : i \in DOMAIN plan} \cup {setup, quick}
      IN log[Len(log)] = [rows |-> [plan |-> plan, setup |-> setup, quick |-> quick], readable |-> "X" \notin live]
```

</details>

### Invariants

<details>
<summary>The model keeps all plan chats and only the latest setup and quick rows, clears completed quick work and refuses any remaining bad marker</summary>

```mermaid
flowchart LR
  A["Plan A, X, B"] --> H["History still holds X"] --> R["Refuse record"]
  B["Quick X"] --> D["Quick done"] --> E["No quick row"] --> Y["Read record"]
```

**Caption:** With no other bad marker, deleting the quick row removes X. Adding B to a plan cannot remove X from history.

**Formal model**

[`ChatLinksSpec.tla:66-78`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinksSpec.tla#L66-L78)

```tla
\* The model keeps all plan chats and only the latest setup and quick rows, clears completed quick work and refuses any remaining bad marker
RecordChats ==
    job.kind = "record" /\ log # <<>> =>
      LET events == SubSeq(job.args, 1, Len(log))
          selected == SelectSeq(events, LAMBDA e : e[1] = "plan")
          plan == [i \in DOMAIN selected |-> selected[i][2]]
          latest(kinds) == LET matches == SelectSeq(events, LAMBDA e : e[1] \in kinds)
                           IN IF matches = <<>> \/ matches[Len(matches)][1] = "done" THEN "none"
                              ELSE matches[Len(matches)][2]
          setup == latest({"setup"})
          quick == latest({"quick", "done"})
          live == {plan[i] : i \in DOMAIN plan} \cup {setup, quick}
      IN log[Len(log)] = [rows |-> [plan |-> plan, setup |-> setup, quick |-> quick], readable |-> "X" \notin live]
```

**Tests**

<details>
<summary>Scenario: setup loses its chat and quick work finishes</summary>

```gherkin
@test @checked @SpotReplaced
Scenario: setup loses its chat and quick work finishes
  Given setup with A followed by setup without a chat
  When  quick work with X starts and finishes
  Then  setup alone reads without a chat before quick work starts
  And   the record fails to read during quick work
  And   the final record reads with no quick row
```

</details>

<details>
<summary>Scenario: a bad place in plan history</summary>

```gherkin
@test @checked @SpotBadHistory
Scenario: a bad place in plan history
  Given plan entries A and X
  When  the model appends B
  Then  the history holds A, X and B in order and fails to read
```

</details>

<details>
<summary>Scenario: a candidate accepts a retained bad marker</summary>

```gherkin
@test @checked @NoOppositeRead
Scenario: a candidate accepts a retained bad marker
  Given a quick row with X
  When  a candidate reports that the record reads
  Then  the model contract rules out that result
```

</details>

<details>
<summary>Scenario: optional chat does not mean optional validation</summary>

```gherkin
@unit @passed
Scenario: optional chat does not mean optional validation
  Given a version 1 quick.checking row without chat
  When  parseRecord reads it and then reads it with place pk1234abcd
  Then  both records return unchanged
  And   a Pi session named .hidden instead makes parseRecord throw RecordUnreadable
```

</details>

</details>

# Glossary

[Glossary](../chat-glossary.md)
