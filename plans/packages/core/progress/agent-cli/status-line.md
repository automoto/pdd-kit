Status: draft

# `pdd-kit tool progress status-line` Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere (source designs) | `progress`, `status-line`, `hooks`, `chat` |

# Summary

- **What it does:** Shows the agent's own output before the current project line, even on a repeat.
- **Entrypoints:**
  - `pdd-kit tool progress status-line` → `runAgentProgress`, `statusLine`: Shows the agent's own output before the current project line, even on a repeat.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/agent-cli/status-line.md) · [Proof strategy](../../../../../research/packages/core/progress/agent-cli/status-line.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/agent-cli.ts)

[Agent Progress scope and limits](../../../../../research/packages/core/progress/agent-cli/hook-delivery.md) · [PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [AgentProgress correspondence](../../../../../research/packages/core/progress/agent-cli/hook-delivery-model.md)

**Conditions and security:** Render the original line and current project state without advancing hook memory.

Related operations: [`pdd-kit tool progress hook`](hook.md).

## Decisions

[Review: Agent Progress](../../../../../research/packages/core/progress/agent-cli/hook-delivery.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool progress status-line` → [`runAgentProgress`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-cli.ts#L47-L69), [`statusLine`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-progress.ts#L133-L148)

- **Description:** Shows the agent's own output before the current project line, even on a repeat.

### Formal Model

<details>
<summary>Formal model</summary>

[`AgentProgressSpec.tla:6-23`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpec.tla#L6-L23)

```tla
Footer(r) == CASE r = "absent" -> <<>>
               [] r = "invalid" -> <<"warning">>
               [] r = "check" -> <<"checkingBar">>
               [] r \in {"quick1", "quick2"} -> <<"blue">>
               [] r = "green" -> <<"green">>
               [] OTHER -> <<"writingBar">>

StatusResult(j) ==
    LET pdd == Footer(j.record) IN
    /\ shown = j.before
    /\ j.out = CASE j.call.own = "original" -> <<"original">> \o pdd
                 [] j.call.own = "" /\ j.record = "absent" /\ j.call.agent = "droid" -> <<"idle">>
                 [] OTHER -> pdd

\* TLC checked serial calls: status shows any original before any current line without changing hook memory, and only Droid shows idle when both are absent.
StatusRefresh ==
    \A i \in Workers : LET j == jobs[i] IN
        j.pc = "done" => (j.call.kind = "status-line" => StatusResult(j))
```

</details>

### Invariants

<details>
<summary>TLC checked serial calls: status shows any original before any current line without changing hook memory, and only Droid shows idle when both are absent.</summary>

```mermaid
flowchart LR
    A["Claude: original and Writing"] --> B["original, then Writing with bar"]
    B -->|"new chat marker only"| C["original, then Writing with bar"]
    C -->|"step changes"| D["original, then Checking with bar"]
```

**Caption:** Claude shows both lines again after a marker change. The next step changes the wording even though both steps show 19%.

**Formal model**

[`AgentProgressSpec.tla:6-23`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpec.tla#L6-L23)

```tla
Footer(r) == CASE r = "absent" -> <<>>
               [] r = "invalid" -> <<"warning">>
               [] r = "check" -> <<"checkingBar">>
               [] r \in {"quick1", "quick2"} -> <<"blue">>
               [] r = "green" -> <<"green">>
               [] OTHER -> <<"writingBar">>

StatusResult(j) ==
    LET pdd == Footer(j.record) IN
    /\ shown = j.before
    /\ j.out = CASE j.call.own = "original" -> <<"original">> \o pdd
                 [] j.call.own = "" /\ j.record = "absent" /\ j.call.agent = "droid" -> <<"idle">>
                 [] OTHER -> pdd

\* TLC checked serial calls: status shows any original before any current line without changing hook memory, and only Droid shows idle when both are absent.
StatusRefresh ==
    \A i \in Workers : LET j == jobs[i] IN
        j.pc = "done" => (j.call.kind = "status-line" => StatusResult(j))
```

**Tests**

<details>
<summary>Scenario: Claude prints both lines in order</summary>

```gherkin
@test @checked @SpotAgentOriginalFirst
Scenario: Claude prints both lines in order
  Given Claude has original output and refunds is writing contracts with the second marker
  When the status call returns
  Then the original comes before Writing with its bar
  And the specification rejects a change to Gemini memory for session s
```

</details>

<details>
<summary>Scenario: the progress line cannot come first</summary>

```gherkin
@test @refuted @RefutedAgentOriginalLast
Scenario: the progress line cannot come first
  Given Claude has original output and refunds is writing contracts with the second marker
  When the claim puts Writing before the original
  Then TLC finds the opposite order
```

</details>

<details>
<summary>Scenario: Droid has neither line</summary>

```gherkin
@test @checked @SpotAgentIdle
Scenario: Droid has neither line
  Given Droid has no original output and the project has no record
  When the status call returns
  Then Droid gets only the idle line
  And the specification rejects a change to Gemini memory for session s
```

</details>

<details>
<summary>Scenario: an idle Droid cannot stay silent</summary>

```gherkin
@test @refuted @RefutedAgentIdleSilent
Scenario: an idle Droid cannot stay silent
  Given Droid has no original output and no record
  When the claim predicts no output
  Then TLC finds the idle line
```

</details>

<details>
<summary>Scenario: the project comes from the agent's input</summary>

```gherkin
@integration @passed
Scenario: the project comes from the agent's input
  Given only the refunds project has a record and NO_COLOR is set
  When Claude supplies project_dir, Copilot supplies current_dir or Droid supplies cwd
  Then each prints the plain Writing line from that project
  And invalid JSON uses the command folder
```

</details>

<details>
<summary>Scenario: status adapts to the terminal</summary>

```gherkin
@integration @passed
Scenario: status adapts to the terminal
  Given refunds is ready for approval in a UTF-8 terminal
  When Droid draws the status
  Then Waiting for you has colour
  And writing contracts uses ASCII on a dumb terminal or with the C locale
  And Claude with COLUMNS set to 50 drops the bar and next step
  And the word wide sets no width
```

</details>

<details>
<summary>Scenario: empty project output differs by agent</summary>

```gherkin
@integration @passed
Scenario: empty project output differs by agent
  Given no record and no original
  When each status command runs
  Then Claude and Copilot print nothing
  And Droid prints No verification in progress
```

</details>

<details>
<summary>Scenario: the setup line names Verus</summary>

```gherkin
@integration @passed
Scenario: the setup line names Verus
  Given setup.install names verus
  When Claude and Gemini read the record
  Then the status and hook name Verus and say installing it
  And setup.ready gives a view saying Verus is set up and a Set up group naming Verus
```

</details>

<details>
<summary>Scenario: the original receives the agent's input</summary>

```gherkin
@integration @passed
Scenario: the original receives the agent's input
  Given Claude's saved command copies stdin and prints coloured red text with trailing spaces
  When the project differs from the command folder
  Then the copy in the project equals the input
  And the trimmed original precedes the Writing line
  And Droid with no record shows just its original when present
```

</details>

<details>
<summary>Scenario: a failed original contributes no partial output</summary>

```gherkin
@integration @passed
Scenario: a failed original contributes no partial output
  Given Copilot has a Writing line
  When the command exits 3, sleeps for 30 seconds or is not a string
  Then Copilot gets only the Writing line
```

</details>

<details>
<summary>Scenario: the command reads a pipe</summary>

```gherkin
@integration @passed
Scenario: the command reads a pipe
  Given Copilot names the refunds project on stdin
  When the checkout command reads the pipe
  Then it exits 0 with the Writing line and no error output
  And hook help exits 0 and lists Gemini and Copilot
```

</details>

<details>
<summary>Scenario: the second marker leaves both status lines intact</summary>

```gherkin
@differential @passed
Scenario: the second marker leaves both status lines intact
  Given Claude has an original and refunds is writing contracts
  When the marker changes from pk00000001 to pk00000002
  Then each call returns the original and the same Writing line
  And the saved hook messages do not change
```

</details>

</details>

# Glossary

[Glossary](glossary.md)
