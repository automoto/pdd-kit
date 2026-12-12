# Progress chat links Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `progress`, `chat`, `Markdown`, `TLA+` |

# Summary

- **What it does:** A chat link connects a step or answer to a place in a chat. TLC checked a bounded model, not the TypeScript. The quality check failed because the tests missed five changes and the replay reported no line coverage.
- **Entrypoints:**
  - `chatReference`, `parseChatReference`: A caller writes a place as a reference and reads its claims back in order.
  - `parseChatReference`: A caller reads a reference as a place or gets no place.
  - `chatLinkSpans`: A caller gets the offsets and destination of each closed chat link.
  - `decisionsIn`: A caller gets the answered items with the last valid place from each item that has one.
  - `applyClaim`, `parseRecord`: A caller applies a step and checks whether the record with its optional chat fields reads back.

# Entrypoints

## 1. [`chatReference`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L86-L93), [`parseChatReference`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L96-L116)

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

## 2. [`parseChatReference`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L96-L116)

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

## 3. [`chatLinkSpans`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L140-L155)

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

## 4. [`decisionsIn`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/decisions.ts#L49-L58)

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

## 5. [`applyClaim`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/progress-record.ts#L167-L197), [`parseRecord`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/progress-record.ts#L82-L95)

- **Description:** A caller applies a step and checks whether the record with its optional chat fields reads back.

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

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Chat places

**ChatPlace**:
A **marker**, time and ordered list of **claims**. The example marker `pk00000001` has time `2026-12-12T00:00:00.000Z`.
_Avoid_: message

**Marker**:
A tag such as `pk00000001`. It does not establish who wrote a message.
_Avoid_: identity

**Claim**:
An agent name with optional session and call identifiers. The triple `codex, c:1, y` names call `y` in session `c:1`.
_Avoid_: confirmed session

**Reference**:
The `pdd-chat:` destination with a marker, a time and query fields for claims. The model uses decoded triples after one valid time.
_Avoid_: transcript

**Span**:
A reference and two offsets in UTF-16 units, counting from zero. The end points just past the closing parenthesis.
_Avoid_: valid place

**Fresh bracket**:
A `[` at or after the previous destination's stopping point. The destination opener begins with `](`.
_Avoid_: Markdown validation

**A, B and X**:
The model names two valid places `A` and `B` with markers `pk00000001` and `pk00000002`. `X` has bad marker `x`.
_Avoid_: real chats

**Row**:
A step in the record. The model uses `-` for missing chat and `none` for an absent row.
_Avoid_: status line

## Model vocabulary

**job**:
One input script, such as three steps. Its `kind` selects the calls and `args` holds their inputs.
_Avoid_: process

**log**:
The sequence of visible results for a **job**. The first result is `log[1]`.
_Avoid_: stored chat

**OrderedClaims**:
The [round trip rule](#1-chatreference-parsechatreference) for decoded claims. Empty fields represent absent identifiers.
_Avoid_: byte equality

**QueryRules**:
The [acceptance rule](#2-parsechatreference) for the fixed header and short query. `bases` lists positions of claims, not calls.
_Avoid_: full URL grammar

**Closed**:
The [ordered positions](#3-chatlinkspans) of destination tokens immediately followed by a closing parenthesis.
_Avoid_: accepted references

**Offset**:
The [length](#3-chatlinkspans) of the tokens before one position. A or B includes the opener and occupies 53 units.
_Avoid_: token count

**LabelStart**:
The [offset](#3-chatlinkspans) of the last fresh opening bracket within 64 units, or the destination opener when no bracket qualifies.
_Avoid_: label width

**ClosedSpans**:
The [rule](#3-chatlinkspans) for the exact ordered spans, including those for X.
_Avoid_: link validity

**LastPlace**:
The [rule](#4-decisionsin) for one list item. `omit` means no decision, while `-` means a decision without a place.
_Avoid_: last span

**RecordChats**:
The [rule](#5-applyclaim-parserecord) for the chat fields and read outcome after each event. `latest` selects the last matching event.
_Avoid_: complete record validation

**Model bounds**:
The [main check](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/MCChatLinks.cfg#L1-L10) uses up to three claims, three direct query fields, three fragments or three record events per script. The four groups run separately.
_Avoid_: production limits

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal spec** or **formal model**.
_Avoid_: guarantee outside the bounds

**Test**:
One concrete example of an **invariant**, with real values, checked against a **formal spec**, a **formal model**, or the running app.
_Avoid_: SPOT

**Formal spec**:
The contract written on the code itself and proven against it. No such proof covers these functions.
_Avoid_: passing test

**Formal model**:
A description of the code's behaviour in a modelling language, checked in place of the code. TLC explored 32,253 distinct states for the main bounds.
_Avoid_: TypeScript proof

**TLC**:
The checker that explores the states of a TLA+ model. It checked [eight examples](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinksSpots.tla#L5-L28) and [alternate results](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinksClients.tla#L6-L19).
_Avoid_: implementation checker

**Replay**:
A comparison between synthetic TypeScript calls and model steps. The [recording code](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/crosscheck/replay.mjs#L56-L144) selects the fields to compare.
_Avoid_: proof of agreement

**Trusted Computing Base**:
The assumptions below connect the model to TypeScript. A passing example supports only the inputs it uses.
_Avoid_: checked conclusions

## Relationships

- One **ChatPlace** has zero or more **claims**.
- One **span** contains one **reference** and need not name a **ChatPlace**.
- One decision has at most one **ChatPlace**.
- Each **job** has one **log**.

## Flagged ambiguities

- A parsed reference need not match the writer's spelling. The [examples](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/crosscheck/examples.test.mjs#L15-L29) include ignored suffixes and a second time.
- The [design](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/specs/2026-12-12-status-chat-links.md#L231-L233) puts the agent in the path. The current writer puts it in the query.
- An answered item need not contain a place. The [decision examples](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/crosscheck/examples.test.mjs#L31-L37) check word removal only on one item.

## Trusted Computing Base

**Translation to TLA+** *(assumed)*:
The hand translation preserves these synchronous observations. Neither replay nor TLC proves this for all inputs. The model excludes readers, panels, files, timing and agent environments. → [`ChatLinks.tla:1-82`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/ChatLinks.tla#L1-L82)

**Header and parameter conversion** *(assumed)*:
The model starts after one valid marker and one canonical time. It assumes URLSearchParams preserves decoded order. Date parsing and percent escapes have examples only. → [`chat-place.ts:86-116`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L86-L116)

**Claim alphabet** *(assumed)*:
Claims use Pi or Codex with session absent, `s` or `c:1`, and call absent or `y`. The main direct query check uses empty, `s`, `y` or `..`. A separate example uses `c:1` as a call. The model also tries an unknown agent and an unknown part. These examples do not check the full identifier grammar. → [`MCChatLinks.tla:6-9`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/MCChatLinks.tla#L6-L9)

**Markdown fragments** *(assumed)*:
The scanner uses nine ASCII fragments plus one unfinished input. Each destination ends at a close, space or input end. Nested destinations and other whitespace remain unchecked. → [`MCChatLinks.tla:10-15`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/ChatLinks/MCChatLinks.tla#L10-L15)

**Decision text** *(assumed)*:
One item supplies an answer flag and a link sequence. The model omits list parsing, titles and text removal. A test checks the words for one item. → [`decisions.ts:10-58`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/decisions.ts#L10-L58)

**Record fields** *(assumed)*:
One plan, one setup and quick work use ordinary JSON and otherwise valid fields. The model checks only chat retention and bad markers. It bypasses evidence checks and continues in memory after a read refusal. It does not check writes or locks. → [`progress-record.ts:52-95`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/progress-record.ts#L52-L95)

</details>
