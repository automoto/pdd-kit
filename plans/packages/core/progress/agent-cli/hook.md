Status: draft

# `pdd-kit tool progress hook` Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere (source designs) | `progress`, `status-line`, `hooks`, `chat` |

# Summary

- **What it does:** Reports a change after saving the message for this agent and session, using the last readable message for comparison.
- **Entrypoints:**
  - `pdd-kit tool progress hook` → `runAgentProgress`, `progressHook`: Reports a change after saving the message for this agent and session, using the last readable message for comparison.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/agent-cli/hook.md) · [Proof strategy](../../../../../research/packages/core/progress/agent-cli/hook.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/agent-cli.ts)

[Agent Progress scope and limits](../../../../../research/packages/core/progress/agent-cli/hook-delivery.md) · [PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [AgentProgress correspondence](../../../../../research/packages/core/progress/agent-cli/hook-delivery-model.md)

**Conditions and security:** Use the same project, session and agent when comparing messages. A failed save must not announce a change.

Related operations: [`pdd-kit tool progress status-line`](status-line.md).

## Decisions

[Review: Agent Progress](../../../../../research/packages/core/progress/agent-cli/hook-delivery.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool progress hook` → [`runAgentProgress`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-cli.ts#L47-L69), [`progressHook`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-progress.ts#L205-L213)

- **Description:** Reports a change after saving the message for this agent and session, using the last readable message for comparison.

### Formal Model

<details>
<summary>Formal model</summary>

[`AgentProgressSpec.tla:25-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpec.tla#L25-L56)

```tla
Message(r) == CASE r = "absent" -> ""
                [] r = "invalid" -> "warning"
                [] r = "check" -> "checking"
                [] r \in {"quick1", "quick2"} -> "blue"
                [] r = "green" -> "green"
                [] OTHER -> "writing"

HookResult(j) ==
    LET key == <<j.call.agent, j.call.session>>
        text == Message(j.record)
        send == text # "" /\ j.call.io = "ok" /\ text # j.before[key]
    IN /\ j.stored = send
       /\ shown = IF send THEN [j.before EXCEPT ![key] = text] ELSE j.before
       /\ j.out = CASE j.call.agent = "gemini" -> IF send THEN <<"systemMessage", text>> ELSE <<"{}">>
                    [] j.call.agent = "copilot" -> IF send THEN <<"progress", text>> ELSE <<>>

\* TLC checked serial hooks: each agent and session gets a changed nonempty message on successful storage, but a read or save failure sends nothing.
HookChange ==
    \A i \in Workers : LET j == jobs[i] IN
        j.pc = "done" => (j.call.kind = "hook" => HookResult(j))

Peers(i) == {w \in Workers : jobs[w].call.agent = jobs[i].call.agent /\ jobs[w].call.session = jobs[i].call.session}
Green(i) == IF jobs[i].call.agent = "gemini" THEN <<"systemMessage", "green">> ELSE <<"progress", "green">>
Quiet(i) == IF jobs[i].call.agent = "gemini" THEN <<"{}">> ELSE <<>>

\* TLC checked two completing hooks on a fresh green note with working storage: exactly one reply per distinct agent and session announces green.
OneEach ==
    (\A i \in Workers : jobs[i].pc = "done") =>
        \A i \in Workers :
            /\ jobs[i].out \in {Green(i), Quiet(i)}
            /\ shown[<<jobs[i].call.agent, jobs[i].call.session>>] = "green"
            /\ Cardinality({w \in Peers(i) : jobs[w].out = Green(w)}) = 1
```

</details>

### Invariants

<details>
<summary>TLC checked serial hooks: each agent and session gets a changed nonempty message on successful storage, but a read or save failure sends nothing.</summary>

```mermaid
sequenceDiagram
    participant G as Gemini session s
    participant M as Saved message
    G->>M: Save blue
    M-->>G: Send blue
    G->>M: Same blue, different marker
    M-->>G: Empty object, no save
    G->>M: Save green at the same step
    M-->>G: Send green
```

**Caption:** A second marker does not change the blue message. The new note green changes it without changing the step.

**Formal model**

[`AgentProgressSpec.tla:25-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpec.tla#L25-L56)

```tla
Message(r) == CASE r = "absent" -> ""
                [] r = "invalid" -> "warning"
                [] r = "check" -> "checking"
                [] r \in {"quick1", "quick2"} -> "blue"
                [] r = "green" -> "green"
                [] OTHER -> "writing"

HookResult(j) ==
    LET key == <<j.call.agent, j.call.session>>
        text == Message(j.record)
        send == text # "" /\ j.call.io = "ok" /\ text # j.before[key]
    IN /\ j.stored = send
       /\ shown = IF send THEN [j.before EXCEPT ![key] = text] ELSE j.before
       /\ j.out = CASE j.call.agent = "gemini" -> IF send THEN <<"systemMessage", text>> ELSE <<"{}">>
                    [] j.call.agent = "copilot" -> IF send THEN <<"progress", text>> ELSE <<>>

\* TLC checked serial hooks: each agent and session gets a changed nonempty message on successful storage, but a read or save failure sends nothing.
HookChange ==
    \A i \in Workers : LET j == jobs[i] IN
        j.pc = "done" => (j.call.kind = "hook" => HookResult(j))

Peers(i) == {w \in Workers : jobs[w].call.agent = jobs[i].call.agent /\ jobs[w].call.session = jobs[i].call.session}
Green(i) == IF jobs[i].call.agent = "gemini" THEN <<"systemMessage", "green">> ELSE <<"progress", "green">>
Quiet(i) == IF jobs[i].call.agent = "gemini" THEN <<"{}">> ELSE <<>>

OneEach ==
    (\A i \in Workers : jobs[i].pc = "done") =>
        \A i \in Workers :
            /\ jobs[i].out \in {Green(i), Quiet(i)}
            /\ shown[<<jobs[i].call.agent, jobs[i].call.session>>] = "green"
            /\ Cardinality({w \in Peers(i) : jobs[w].out = Green(w)}) = 1
```

**Tests**

<details>
<summary>Scenario: the same blue note needs no save</summary>

```gherkin
@test @checked @SpotAgentSameNote
Scenario: the same blue note needs no save
  Given Gemini session s has blue saved and storage works
  When the second quick record also says blue
  Then the hook returns an empty object and saves nothing
```

</details>

<details>
<summary>Scenario: a new marker alone cannot require another message</summary>

```gherkin
@test @refuted @RefutedAgentNewMarkerSends
Scenario: a new marker alone cannot require another message
  Given Gemini session s has blue saved and storage works
  When the claim requires a blue message for the second marker
  Then TLC finds an empty object instead
```

</details>

<details>
<summary>Scenario: a new note at the same step changes the message</summary>

```gherkin
@test @checked @SpotAgentNewNote
Scenario: a new note at the same step changes the message
  Given Gemini session s has blue saved and storage works
  When quick.checking now says green
  Then the hook returns a systemMessage with green
```

</details>

<details>
<summary>Scenario: the step name alone cannot suppress a new note</summary>

```gherkin
@test @refuted @RefutedAgentSameStepSilent
Scenario: the step name alone cannot suppress a new note
  Given Gemini session s has blue saved and storage works
  When the claim expects an empty object for green at quick.checking
  Then TLC finds the green message
```

</details>

<details>
<summary>Scenario: Copilot has its own memory</summary>

```gherkin
@test @checked @SpotAgentSeparateKeys
Scenario: Copilot has its own memory
  Given Gemini session s has Writing saved and Copilot session s has nothing saved
  When Copilot reads Writing with the first marker and storage works
  Then Copilot gets the progress message for Writing
```

</details>

<details>
<summary>Scenario: Gemini cannot suppress Copilot's first message</summary>

```gherkin
@test @refuted @RefutedAgentSharedKeys
Scenario: Gemini cannot suppress Copilot's first message
  Given only Gemini session s has saved Writing and storage works
  When the claim predicts silence from Copilot session s on the first Writing marker
  Then TLC finds a Copilot progress message
```

</details>

<details>
<summary>Scenario: malformed JSON changes Writing to a warning</summary>

```gherkin
@test @checked @SpotAgentBadRecord
Scenario: malformed JSON changes Writing to a warning
  Given Gemini session s has saved Writing and storage works
  When the record is a single opening brace
  Then Gemini gets the unreadable record warning as a systemMessage
```

</details>

<details>
<summary>Scenario: an invalid record is not an absent record</summary>

```gherkin
@test @refuted @RefutedAgentBadRecordIgnored
Scenario: an invalid record is not an absent record
  Given Gemini session s has saved Writing and storage works
  When the claim predicts an empty object for malformed JSON
  Then TLC finds a warning instead
```

</details>

<details>
<summary>Scenario: the change cannot be saved</summary>

```gherkin
@test @checked @SpotAgentNoSave
Scenario: the change cannot be saved
  Given Gemini session s has saved Writing
  When saving Checking fails before replacement
  Then Gemini gets an empty object and the saved messages stay unchanged
```

</details>

<details>
<summary>Scenario: a failed save cannot announce Checking</summary>

```gherkin
@test @refuted @RefutedAgentSendBeforeSave
Scenario: a failed save cannot announce Checking
  Given Gemini session s has saved Writing
  When the claim predicts Checking despite a failed replacement
  Then TLC finds an empty object
```

</details>

<details>
<summary>Scenario: an unreadable saved message stays untouched</summary>

```gherkin
@test @checked @SpotAgentReadError
Scenario: an unreadable saved message stays untouched
  Given Gemini session s has saved Writing and the legacy record still says Writing
  When reading the saved message fails
  Then Gemini gets an empty object and storage stays unchanged
```

</details>

<details>
<summary>Scenario: a failed read cannot count as a missing file</summary>

```gherkin
@test @refuted @RefutedAgentReadErrorAnnounces
Scenario: a failed read cannot count as a missing file
  Given Gemini session s has saved Writing and the legacy record still says Writing
  When the claim predicts another message because the read fails
  Then TLC finds an empty object
```

</details>

<details>
<summary>Scenario: Gemini remembers each session</summary>

```gherkin
@integration @passed
Scenario: Gemini remembers each session
  Given Gemini has no project record and gets an empty object
  When one session reads Writing twice and another reads it once
  Then only the repeated call gets an empty object
  And changing to Checking produces a new message at the same 19 percent
  And invalid JSON in the empty hook folder gives an empty object
```

</details>

<details>
<summary>Scenario: Copilot accepts both forms of the session name</summary>

```gherkin
@integration @passed
Scenario: Copilot accepts both forms of the session name
  Given no record gives no output
  When Copilot uses sessionId with cwd or session_id with COPILOT_PROJECT_DIR
  Then the first call per session sends Writing and each repeat prints nothing
```

</details>

<details>
<summary>Scenario: an old file for another session expires</summary>

```gherkin
@integration @passed
Scenario: an old file for another session expires
  Given another file is eight days old and a recent file says recent
  When Gemini saves Writing for session s
  Then it removes the old file and leaves recent unchanged
```

</details>

<details>
<summary>Scenario: the command rejects invalid agent choices</summary>

```gherkin
@integration @passed
Scenario: the command rejects invalid agent choices
  Given a valid Copilot hook payload for Writing
  When the command reads it from stdin
  Then it exits 0 with the progress message and no error output
  And missing, unsupported or extra agent names and the project option each give exit 2
```

</details>

<details>
<summary>Scenario: the message drops only a plan bar</summary>

```gherkin
@unit @passed
Scenario: the message drops only a plan bar
  Given a 19 percent plan, a 31 percent multi-plan review and an 81 percent blocked plan
  When chatLine removes their bars
  Then the percentages, plan count and stopped mark remain
  And the quick, setup and idle examples stay unchanged
```

</details>

<details>
<summary>Scenario: real replies and saved messages match the model on replay</summary>

```gherkin
@differential @passed
Scenario: real replies and saved messages match the model on replay
  Given 100 generated traces and six fixed serial traces with seed 639648
  When the command handles 628 serial calls in temporary projects
  Then TLC matches every reply and all four message slots after each call
  And a failed first save gives an empty object before a successful retry
```

</details>

</details>

<details>
<summary>TLC checked two completing hooks on a fresh green note with working storage: exactly one reply per distinct agent and session announces green.</summary>

```mermaid
sequenceDiagram
    participant A as First Gemini hook
    participant L as Project lock
    participant B as Second hook for session s
    A->>L: Acquire for session s
    B->>L: Wait
    A->>L: Save green and release
    L-->>B: Acquire after save
    B->>L: Read green and release
```

**Caption:** One hook saves green. The other reads the saved message. The lock does not order the replies after release.

**Formal model**

[`AgentProgressSpec.tla:25-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpec.tla#L25-L56)

```tla
Message(r) == CASE r = "absent" -> ""
                [] r = "invalid" -> "warning"
                [] r = "check" -> "checking"
                [] r \in {"quick1", "quick2"} -> "blue"
                [] r = "green" -> "green"
                [] OTHER -> "writing"

HookResult(j) ==
    LET key == <<j.call.agent, j.call.session>>
        text == Message(j.record)
        send == text # "" /\ j.call.io = "ok" /\ text # j.before[key]
    IN /\ j.stored = send
       /\ shown = IF send THEN [j.before EXCEPT ![key] = text] ELSE j.before
       /\ j.out = CASE j.call.agent = "gemini" -> IF send THEN <<"systemMessage", text>> ELSE <<"{}">>
                    [] j.call.agent = "copilot" -> IF send THEN <<"progress", text>> ELSE <<>>

HookChange ==
    \A i \in Workers : LET j == jobs[i] IN
        j.pc = "done" => (j.call.kind = "hook" => HookResult(j))

Peers(i) == {w \in Workers : jobs[w].call.agent = jobs[i].call.agent /\ jobs[w].call.session = jobs[i].call.session}
Green(i) == IF jobs[i].call.agent = "gemini" THEN <<"systemMessage", "green">> ELSE <<"progress", "green">>
Quiet(i) == IF jobs[i].call.agent = "gemini" THEN <<"{}">> ELSE <<>>

\* TLC checked two completing hooks on a fresh green note with working storage: exactly one reply per distinct agent and session announces green.
OneEach ==
    (\A i \in Workers : jobs[i].pc = "done") =>
        \A i \in Workers :
            /\ jobs[i].out \in {Green(i), Quiet(i)}
            /\ shown[<<jobs[i].call.agent, jobs[i].call.session>>] = "green"
            /\ Cardinality({w \in Peers(i) : jobs[w].out = Green(w)}) = 1
```

**Tests**

<details>
<summary>Scenario: two calls for one Gemini session</summary>

```gherkin
@test @checked @SpotAgentOverlap
Scenario: two calls for one Gemini session
  Given fresh session s, note green and working storage
  When two Gemini hooks both finish
  Then one returns green as a systemMessage and the other returns an empty object
```

</details>

<details>
<summary>Scenario: the two hooks cannot both announce green</summary>

```gherkin
@test @refuted @RefutedAgentBothAnnounce
Scenario: the two hooks cannot both announce green
  Given two Gemini calls for fresh session s, note green and working storage
  When the claim predicts two announcements
  Then TLC finds one empty object and one announcement
```

</details>

<details>
<summary>Scenario: both Copilot sessions see their first green note</summary>

```gherkin
@test @checked @SpotAgentOtherSession
Scenario: both Copilot sessions see their first green note
  Given fresh Copilot sessions s and t, note green and working storage
  When both hooks finish
  Then both return green progress messages
```

</details>

<details>
<summary>Scenario: sharing a project does not silence another session</summary>

```gherkin
@test @refuted @RefutedAgentLostSession
Scenario: sharing a project does not silence another session
  Given fresh Copilot sessions s and t, note green and working storage
  When the claim predicts silence for at least one session
  Then TLC finds two announcements
```

</details>

<details>
<summary>Scenario: simultaneous hooks in the same and separate processes</summary>

```gherkin
@integration @passed
Scenario: simultaneous hooks in the same and separate processes
  Given refunds is writing contracts
  When four Gemini calls run together for s and then four for t
  Then one in each group announces Writing
  And four Copilot processes for s announce Writing once
  And four more announce Checking once after the step changes
```

</details>

<details>
<summary>Scenario: three pairs of real hooks match the model</summary>

```gherkin
@differential @passed
Scenario: three pairs of real hooks match the model
  Given fresh projects with the quick note green
  When Gemini and Copilot each run a pair for s and Copilot runs a pair for s and t
  Then TLC matches the two replies and final saved messages for each pair
  And only calls with identical inputs may exchange replies in this comparison
```

</details>

</details>

# Glossary

[Glossary](glossary.md)
