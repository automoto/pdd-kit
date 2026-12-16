[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Calls and records

**Serial calls**:
One command finishes before another begins. The model starts with no saved messages in one project.

**Workers**:
The main check uses one caller, three status agents, two hook agents and two session names, s and t. The [configuration](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/MCAgentProgress.cfg#L1-L10) fixes nine snapshots and three storage outcomes.

**jobs**:
Each caller's current command, input, phase and observations. The condition pc = done limits each rule to completed calls.

**Record**:
A snapshot for this call, absent when there is no record. A legacy record says Writing without a chat place.

**Invalid**:
A malformed JSON record. A single opening brace makes the record unreadable.

**Chat place**:
A marker, timestamp and session claims. Writing has two valid examples, link1 and link2, as does blue with quick1 and quick2.

**Footer**:
The status output for the snapshot. Writing and Checking stand for the two 19% refunds steps with their bars.

**Quick notes**:
The quick.checking step can display blue or green in this model.

**Message**:
The same progress without a plan bar. A warning reports that the record cannot be read.

**Idle**:
Droid's fallback line says No verification in progress.

**shown**:
The last saved message per agent and session. The model records before at status start or when the hook gets the lock.

**StatusResult**:
The ordered output and unchanged saved messages required of one status call. An empty sequence represents no bytes.

**HookResult**:
The output, save flag and resulting message slots required of one hook call. Gemini uses systemMessage or an empty object, and Copilot uses a progress object or no bytes.

## Checking

**Invariant**:
A rule checked at every reachable state of the configured model.

**StatusRefresh**:
The invariant that checks completed status calls.

**HookChange**:
The invariant that checks completed hook calls.

**OneEach**:
The rule for two finished hooks reading the same new green note. Peers groups those with the same agent and session.

**Green**:
The agent's announcement of the green note.

**Quiet**:
The empty object for Gemini or no bytes for Copilot.

**Test**:
One concrete example checked against the model or running code. A refuted claim states a wrong answer that TLC contradicts with an example.

**Formal model**:
A description of command behavior in TLA+. TLC explored 566,785 distinct serial states, 8,953 [example states](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpots.cfg#L1-L18) and 489 [two-caller states](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressOverlap.cfg#L1-L11).

**Replay**:
The [test harness](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/crosscheck/replay.mjs#L59-L163) runs the real command handler and compares observed results with model steps. This tests examples, not equivalence for all inputs.

## Relationships

- One record produces a status view or no line. Its visible text determines the hook message, not the identity of its chat place.
- One successful save updates one slot before output. The [comparison and save](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-progress.ts#L179-L196) share the project lock.
- The [serial examples](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpots.tla#L4-L52) and [overlap examples](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressOverlap.tla#L1-L17) include wrong claims.
- The [running tests](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/test/progress-agents.test.ts#L82-L267) also cover terminal formats, setup, expiry, argument errors and original command failures. Those cases are not general model guarantees.

## Flagged ambiguities

- “Changed” means the visible message changed. A different marker alone does not count. The same step with a different visible note does count.
- “Once” includes simultaneous calls for the same project, agent and session. It does not promise delivery after a crash, timeout or expired memory.
- The model checks one stable message during overlap, not a concurrent record change or output order. Mutation checks still have survivors.
- “Checked” means the model passed for the stated bounds. LemmaScript refused the TypeScript. The check does not prove that the code implements every model step.

## Trusted Computing Base

**Input and routing** *(assumed)*:
The CLI supplies a valid call after resolving the folder, agent and session. The model does not check parsing, stream limits, exit codes or delivery. → [runAgentProgress](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-cli.ts#L47-L69)

**Original command** *(assumed)*:
The saved command gives one trimmed line or none. The model excludes other effects, multiline output, timing and shell or platform behavior. → [originalCommand and originalLine](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-progress.ts#L90-L117)

**Record validation** *(assumed)*:
[Validation](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/progress-record.ts#L52-L105) accepts the sample records with or without valid markers. Malformed JSON yields a warning. → [progressViewAt](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/view.ts#L32-L51)

**Rendering** *(assumed)*:
The renderer supplies the model's lines in UTF-8 without colour or a width limit. No chat search or live agent is included. → [progressLine](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/render.ts#L141-L168)

**Keys** *(assumed)*:
The keys remain distinct and fresh. No collision, expiry or external edit occurs. → [shownName and remember](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-progress.ts#L150-L166)

**Project lock** *(assumed)*:
Only one caller holds the operating system lock at a time. The two-call check assumes both obtain it before timeout and release it before output. → [holdingProgressLock](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/progress-record.ts#L203-L249)

**Storage** *(assumed)*:
A replacement succeeds completely or fails before changing that key. The model excludes crashes and combined read and write failures. → [writeState](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/progress-record.ts#L311-L322)

**Translation** *(assumed)*:
The [state machine](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgress.tla#L1-L90) and [serial comparison](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/crosscheck/TraceAgentProgress.tla#L1-L27) represent the observations faithfully. No fairness or completion guarantee applies. → [pair comparison](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/crosscheck/TracePairs.tla#L1-L23)

</details>
