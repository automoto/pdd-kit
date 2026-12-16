Status: draft

# `pdd-kit setup` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Adds PDD Kit to each coding agent it finds on this machine, with that agent's own commands, or updates what it added.
- **Entrypoints:**
  - `pdd-kit setup` → `runSetup`, `namedHolder`, `addStep`, `removeStep`, `listsOurPlugin`, `keptPlugins`: Adds PDD Kit to each coding agent it finds on this machine, with that agent's own commands, or updates what it added.

[Module](__plan__.md) · [Research](../../../research/packages/setup/setup.md) · [Proof strategy](../../../research/packages/setup/setup.md#proof-strategy) · [Source](../../../packages/setup/src/index.ts)

[PDD Kit scope and limits](../../../research/verification-scope.md) · [SetupProtocol correspondence](../../../research/packages/setup/interrupted-setup-model.md)

**Conditions and security:** Select installed agents from the machine and options. Preserve entries from other sources, including during recovery. Keep the setup record true after an interruption.

Related operations: [`pdd-kit uninstall`](uninstall/uninstall.md).

## Decisions

[Review: PDD Kit](../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit setup` → [`runSetup`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/index.ts#L74-L122), [`namedHolder`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L26-L31), `addStep`, `removeStep`, `listsOurPlugin`, `keptPlugins`

- **Description:** Adds PDD Kit to each coding agent it finds on this machine, with that agent's own commands, or updates what it added.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`marketplace-rules.ts:26-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L26-L31)

```typescript
export function namedHolder(read: boolean, found: boolean, sameRoot: boolean): Holder {
  // The marketplace rule counts the marketplace named pdd-kit as this PDD Kit's only when the agent's list reads, names it, and shows it comes from this PDD Kit's folder
  //@ ensures \result === "ours" <==> (read && found && sameRoot)
  //@ ensures \result === "other" <==> (read && found && !sameRoot)
  //@ ensures \result === "none" <==> (read && !found)
  //@ ensures \result === "unknown" <==> !read
```

[`marketplace-rules.ts:38-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L38-L43)

```typescript
export function addStep(holder: Holder): AddStep {
  // The marketplace rule adds the marketplace named pdd-kit only when the agent has none, reuses the one this PDD Kit holds, and never takes over one from another source
  //@ ensures \result === "add" <==> holder === "none"
  //@ ensures \result === "use" <==> holder === "ours"
  //@ ensures \result === "refuse-other" <==> holder === "other"
  //@ ensures \result === "refuse-unread" <==> holder === "unknown"
```

[`marketplace-rules.ts:51-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L51-L56)

```typescript
export function removeStep(holder: Holder): RemoveStep {
  // The marketplace rule removes the marketplace named pdd-kit only when this PDD Kit holds it, and keeps one from another source
  //@ ensures \result === "remove" <==> holder === "ours"
  //@ ensures \result === "keep" <==> holder === "other"
  //@ ensures \result === "nothing" <==> holder === "none"
  //@ ensures \result === "refuse-unread" <==> holder === "unknown"
```

[`marketplace-rules.ts:64-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L64-L67)

```typescript
export function listsOurPlugin(isOurs: boolean[]): boolean {
  //@ type i nat
  // The plugin list rule finds this PDD Kit's OpenCode entry exactly when the list holds it
  //@ ensures \result <==> exists(k: nat, k < isOurs.length && isOurs[k])
```

[`marketplace-rules.ts:86-89`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L86-L89)

```typescript
export function keptPlugins(isOurs: boolean[]): number[] {
  //@ type i nat
  // The plugin list rule keeps every OpenCode plugin entry but this PDD Kit's, in order, and nothing else
  //@ ensures forall(k: nat, (k < \result.length ==> \result[k] >= 0 && \result[k] < isOurs.length && !isOurs[\result[k]]) && (k + 1 < \result.length ==> \result[k] < \result[k + 1]) && (k < isOurs.length && !isOurs[k] ==> exists(m: nat, m < \result.length && \result[m] === k)))
```

</details>

### Formal Model

<details>
<summary>Formal model</summary>

[`SetupProtocolSpec.tla:25-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocolSpec.tla#L25-L64)

```tla
RecordTrue ==
    \/ ~recFile
    \/ /\ rec.ampPldb => pldb = "pdd"
       /\ power.own # "none" /\ power.fp = rec.kPower => power.own = "pdd"

SetUp ==
    /\ qMarket = "other" \/ (qMarket = "ours" /\ qPlugin = "ours")
    /\ \/ power.own = "other"
       \/ power.own = "pdd" /\ recFile /\ rec.kPower = power.fp /\ ~rec.kPending
       \/ "kiro" \in told
    /\ \/ pldb = "pdd" /\ recFile /\ rec.ampPldb /\ ~rec.ampPending
       \/ pldb \in {"same", "custom"} /\ ~(recFile /\ rec.ampPldb)
       \/ "amp" \in told

Removed ==
    /\ qMarket # "ours" /\ qPlugin = "none"
    /\ power.own # "pdd" \/ "kiro" \in told
    /\ pldb # "pdd" \/ "amp" \in told
    /\ recFile => ~rec.ampPldb /\ (rec.kPower = "none" \/ "kiro" \in told)
    /\ cmd = "none" /\ copy = "none"
    /\ RecordTrue
    /\ endedPurge => ~recFile /\ tools = "none"

\* A setup that runs to its end after runs stopped partway sets up each agent with a true record, keeps another source's item, or leaves in place and names one it can't tell is PDD Kit's
SetupFinishes == ended = "setup" => (endedFailed \/ SetUp) /\ RecordTrue

\* An uninstall that runs to its end after runs stopped partway removes what setup and the installer added, but what it leaves in place and names, and leaves setup's record true
UninstallFinishes == ended = "uninstall" => Removed

KeepsOthers ==
    run # "idle" =>
        /\ qMarket = "other" => qMarket' = "other"
        /\ power.own = "other" => power' = power
        /\ pldb \in {"same", "custom"} => pldb' = pldb

\* Setup and uninstall never take, change or remove a marketplace, power or pldb server that another source put there, also one exactly like setup's
OthersKept == [][KeepsOthers]_vars

\* Whenever no run runs and the installer's copy isn't whole, the pdd-kit command is gone too: uninstall removes the command before the copy, so no command is left that runs a copy it removed part of
CommandGoesFirst == run = "idle" /\ copy # "ours" => cmd = "none"
```

[`MCSetupProtocol.cfg:1-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/MCSetupProtocol.cfg#L1-L16)

```tla
\* Constants: two kills let a run that follows a killed run be killed too, so a run's end is checked after any two
\* stopped runs, in any order and at any step, with the person's changes between any two runs. Fixed is the current
\* protocol.
\* Fairness: none; every property is an invariant or a step property.
CONSTANTS
    MaxKills = 2
    Fixed = TRUE
SPECIFICATION Spec
INVARIANTS
    TypeOK
    SetupFinishes
    UninstallFinishes
    CommandGoesFirst
PROPERTIES
    OthersKept
CHECK_DEADLOCK TRUE
```

[`SetupProtocol.tla:155-158`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocol.tla#L155-L158)

```tla
Kill ==
    /\ run # "idle" /\ kills < MaxKills   \* synth: a crash or a closed terminal ends the run between two steps
    /\ run' = "idle" /\ pc' = "none" /\ mem' = Empty /\ kills' = kills + 1   \* synth: what the run held in memory is gone
    /\ UNCHANGED <<purge, Disk, Ended, Running>>   \* synth: what it wrote stays
```

[`SetupProtocol.tla:180-187`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocol.tla#L180-L187)

```tla
KiroHeld(m) ==   \* synth: setup's record after kiroHolder reads it
    IF Fixed /\ power = NoPower THEN [m EXCEPT !.kPending = FALSE, !.kPower = "none"]   \* src: delete state.kiroPending;
    ELSE m   \* synth: a power there changes nothing
KiroHolder(m) ==   \* synth: kiroHolder's answer
    IF power = NoPower THEN "none"   \* src: return "none";
    ELSE IF m.kPower = power.fp THEN "ours"   \* src: if (state.kiroPower !== undefined && state.kiroPower === folderFingerprint(folder)) return "ours";
    ELSE IF m.kPending THEN "stopped"   \* src: return state.kiroPending ? "stopped" : "other";
    ELSE "other"   \* src: return state.kiroPending ? "stopped" : "other";
```

[`SetupProtocol.tla:331-339`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocol.tla#L331-L339)

```tla
UninstallCommand ==
    /\ run = "uninstall" /\ Step("c", "p")   \* synth: uninstall's step
    /\ cmd' = "none"   \* src: for (const file of now.files) rmSync(file, { force: true });
    /\ Frame("c") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, power, pldb, copy, tools, version, Running>>   \* synth: frame

UninstallCopyFiles ==
    /\ run = "uninstall" /\ Step("p", "p2")   \* synth: uninstall's step
    /\ copy' = IF copy = "ours" THEN "partial" ELSE copy   \* src: unlinkSync(path);
    /\ Frame("p") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, power, pldb, cmd, tools, version, Running>>   \* synth: frame
```

</details>

### Invariants

<details>
<summary>Setup never takes a program from a relative PATH entry</summary>

```mermaid
flowchart LR
    path["PATH = ./bin:/usr/bin"] --> pick{"an absolute folder?"}
    pick -- "./bin: no" --> skip["skipped"]
    pick -- "/usr/bin: yes" --> use["claude found in /usr/bin"]
```

**Caption:** With PATH ./bin:/usr/bin, setup skips ./bin and runs the agent from /usr/bin.

**Tests**

<details>
<summary>Scenario: never takes a program from a relative PATH entry</summary>

```gherkin
@integration @passed
Scenario: never takes a program from a relative PATH entry
  Given PATH holds ./bin, with a program named claude in it, before /usr/bin
  When  pdd-kit setup runs
  Then  it never runs ./bin/claude
```

</details>

</details>

<details>
<summary>Setup never takes over or removes a marketplace, server, extension, power or plugin named pdd-kit from another source</summary>

```mermaid
flowchart LR
    found["a plugin named pdd-kit from github.com/someone/fork"] --> ours{"from PDD Kit's own source?"}
    ours -- no --> keep["left as it is, and named"]
    ours -- yes --> upd["updated"]
```

**Caption:** A pdd-kit plugin that another source installed is left as it is.

**Tests**

<details>
<summary>Scenario: never takes over or removes a marketplace, server, extension, power or plugin named pdd-kit from another source</summary>

```gherkin
@integration @passed
Scenario: never takes over or removes a marketplace, server, extension, power or plugin named pdd-kit from another source
  Given an agent holds a plugin named pdd-kit from another source
  When  pdd-kit setup runs
  Then  that plugin is unchanged
```

</details>

</details>

<details>
<summary>The marketplace rule counts the marketplace named pdd-kit as this PDD Kit's only when the agent's list reads, names it, and shows it comes from this PDD Kit's folder</summary>

```mermaid
flowchart LR
  a["claude plugin marketplace list: pdd-kit from /home/me/.pdd-kit/app"] --> o["ours"]
  b["pdd-kit from /opt/other-kit"] --> x["other"]
  c["no marketplace named pdd-kit"] --> n["none"]
  d["a list that does not parse"] --> u["unknown"]
```

**Caption:** A marketplace named pdd-kit counts as this PDD Kit's only when the list reads and shows this PDD Kit's folder. From another folder, it is another source's.

**Formal spec**

[`marketplace-rules.ts:26-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L26-L31)

```typescript
export function namedHolder(read: boolean, found: boolean, sameRoot: boolean): Holder {
  // The marketplace rule counts the marketplace named pdd-kit as this PDD Kit's only when the agent's list reads, names it, and shows it comes from this PDD Kit's folder
  //@ ensures \result === "ours" <==> (read && found && sameRoot)
  //@ ensures \result === "other" <==> (read && found && !sameRoot)
  //@ ensures \result === "none" <==> (read && !found)
  //@ ensures \result === "unknown" <==> !read
```

**Tests**

<details>
<summary>Scenario: a marketplace pdd-kit from this PDD Kit's folder is this PDD Kit's</summary>

```gherkin
@test @proved @spotHolderOurs
Scenario: a marketplace pdd-kit from this PDD Kit's folder is this PDD Kit's
  Given the agent's marketplace list names pdd-kit, from this PDD Kit's folder
  When  the marketplace rule reads who holds pdd-kit
  Then  it answers ours
```

</details>

<details>
<summary>Scenario: one from another folder is another source's</summary>

```gherkin
@test @proved @spotHolderOther
Scenario: one from another folder is another source's
  Given the agent's marketplace list names pdd-kit, from another folder
  When  the marketplace rule reads who holds pdd-kit
  Then  it answers other
```

</details>

<details>
<summary>Scenario: a list that doesn't name pdd-kit holds none</summary>

```gherkin
@test @proved @spotHolderNone
Scenario: a list that doesn't name pdd-kit holds none
  Given the agent's marketplace list names no marketplace pdd-kit
  When  the marketplace rule reads who holds pdd-kit
  Then  it answers none
```

</details>

<details>
<summary>Scenario: a list that can't be read tells nothing, even with the other two flags true</summary>

```gherkin
@test @proved @spotHolderUnread
Scenario: a list that can't be read tells nothing, even with the other two flags true
  Given the agent's marketplace list can't be read
  And   the caller passes found and same folder as true
  When  the marketplace rule reads who holds pdd-kit
  Then  it answers unknown
```

</details>

<details>
<summary>Scenario: the holder read as other</summary>

```gherkin
@test @refuted @refuteHolderOurs
Scenario: the holder read as other
  Given the agent's marketplace list names pdd-kit, from this PDD Kit's folder
  When  the marketplace rule reads who holds pdd-kit
  Then  Lean can't prove it answers other
```

</details>

<details>
<summary>Scenario: the holder read as ours</summary>

```gherkin
@test @refuted @refuteHolderOther
Scenario: the holder read as ours
  Given the agent's marketplace list names pdd-kit, from another folder
  When  the marketplace rule reads who holds pdd-kit
  Then  Lean can't prove it answers ours
```

</details>

<details>
<summary>Scenario: the holder read as ours</summary>

```gherkin
@test @refuted @refuteHolderNone
Scenario: the holder read as ours
  Given the agent's marketplace list names no marketplace pdd-kit
  When  the marketplace rule reads who holds pdd-kit
  Then  Lean can't prove it answers ours
```

</details>

<details>
<summary>Scenario: the holder read as ours</summary>

```gherkin
@test @refuted @refuteHolderUnread
Scenario: the holder read as ours
  Given the agent's marketplace list can't be read
  When  the marketplace rule reads who holds pdd-kit
  Then  Lean can't prove it answers ours
```

</details>

</details>

<details>
<summary>The marketplace rule adds the marketplace named pdd-kit only when the agent has none, reuses the one this PDD Kit holds, and never takes over one from another source</summary>

```mermaid
flowchart LR
  n["none"] --> add["add /home/me/.pdd-kit/app as pdd-kit"]
  o["ours"] --> use["use the one there"]
  x["other: pdd-kit from /opt/other-kit"] --> r1["refuse, naming the command that removes it"]
  u["unknown"] --> r2["refuse: the list could not be read"]
```

**Caption:** Setup adds pdd-kit only where the agent has none and reuses its own. It refuses rather than take over another source's.

**Formal spec**

[`marketplace-rules.ts:38-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L38-L43)

```typescript
export function addStep(holder: Holder): AddStep {
  // The marketplace rule adds the marketplace named pdd-kit only when the agent has none, reuses the one this PDD Kit holds, and never takes over one from another source
  //@ ensures \result === "add" <==> holder === "none"
  //@ ensures \result === "use" <==> holder === "ours"
  //@ ensures \result === "refuse-other" <==> holder === "other"
  //@ ensures \result === "refuse-unread" <==> holder === "unknown"
```

**Tests**

<details>
<summary>Scenario: setup adds the marketplace when the agent's list holds none</summary>

```gherkin
@test @proved @spotAddWhenNone
Scenario: setup adds the marketplace when the agent's list holds none
  Given the agent's marketplace list names no marketplace pdd-kit
  When  setup asks the marketplace rule what adding does
  Then  it answers add
```

</details>

<details>
<summary>Scenario: setup adds the marketplace when the agent's list holds none, answered use</summary>

```gherkin
@test @refuted @refuteAddWhenNone
Scenario: setup adds the marketplace when the agent's list holds none, answered use
  Given the agent's marketplace list names no marketplace pdd-kit
  When  setup asks the marketplace rule what adding does
  Then  Lean can't prove it answers use
```

</details>

<details>
<summary>Scenario: adding again, once the list names this PDD Kit's, reuses it instead of adding a second</summary>

```gherkin
@test @proved @spotAddAgainUses
Scenario: adding again, once the list names this PDD Kit's, reuses it instead of adding a second
  Given the agent's marketplace list names pdd-kit, from this PDD Kit's folder
  When  setup asks the marketplace rule what adding does
  Then  it answers use
```

</details>

<details>
<summary>Scenario: adding again, once the list names this PDD Kit's, reuses it instead of adding a second, answered add</summary>

```gherkin
@test @refuted @refuteAddAgainUses
Scenario: adding again, once the list names this PDD Kit's, reuses it instead of adding a second, answered add
  Given the agent's marketplace list names pdd-kit, from this PDD Kit's folder
  When  setup asks the marketplace rule what adding does
  Then  Lean can't prove it answers add
```

</details>

<details>
<summary>Scenario: one from another folder is never taken over</summary>

```gherkin
@test @proved @spotAddRefusesOther
Scenario: one from another folder is never taken over
  Given the agent's marketplace list names pdd-kit, from another folder
  When  setup asks the marketplace rule what adding does
  Then  it answers refuse-other
```

</details>

<details>
<summary>Scenario: one from another folder is never taken over, answered add</summary>

```gherkin
@test @refuted @refuteAddRefusesOther
Scenario: one from another folder is never taken over, answered add
  Given the agent's marketplace list names pdd-kit, from another folder
  When  setup asks the marketplace rule what adding does
  Then  Lean can't prove it answers add
```

</details>

<details>
<summary>Scenario: a list that can't be read stops the add</summary>

```gherkin
@test @proved @spotAddRefusesUnread
Scenario: a list that can't be read stops the add
  Given the agent's marketplace list can't be read
  When  setup asks the marketplace rule what adding does
  Then  it answers refuse-unread
```

</details>

<details>
<summary>Scenario: a list that can't be read stops the add, answered add</summary>

```gherkin
@test @refuted @refuteAddRefusesUnread
Scenario: a list that can't be read stops the add, answered add
  Given the agent's marketplace list can't be read
  When  setup asks the marketplace rule what adding does
  Then  Lean can't prove it answers add
```

</details>

</details>

<details>
<summary>The marketplace rule removes the marketplace named pdd-kit only when this PDD Kit holds it, and keeps one from another source</summary>

```mermaid
flowchart LR
  o["ours: pdd-kit from /home/me/.pdd-kit/app"] --> rm["remove the plugin and the marketplace"]
  x["other: pdd-kit from /opt/other-kit"] --> keep["keep it"]
  n["none"] --> nothing["nothing to remove"]
  u["unknown"] --> fail["refuse: the list could not be read"]
```

**Caption:** Uninstall removes pdd-kit only when it is this PDD Kit's, and keeps another source's.

**Formal spec**

[`marketplace-rules.ts:51-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L51-L56)

```typescript
export function removeStep(holder: Holder): RemoveStep {
  // The marketplace rule removes the marketplace named pdd-kit only when this PDD Kit holds it, and keeps one from another source
  //@ ensures \result === "remove" <==> holder === "ours"
  //@ ensures \result === "keep" <==> holder === "other"
  //@ ensures \result === "nothing" <==> holder === "none"
  //@ ensures \result === "refuse-unread" <==> holder === "unknown"
```

**Tests**

<details>
<summary>Scenario: uninstall removes the one from this PDD Kit's folder</summary>

```gherkin
@test @proved @spotRemoveOurs
Scenario: uninstall removes the one from this PDD Kit's folder
  Given the agent's marketplace list names pdd-kit, from this PDD Kit's folder
  When  uninstall asks the marketplace rule what removing does
  Then  it answers remove
```

</details>

<details>
<summary>Scenario: uninstall removes the one from this PDD Kit's folder, answered keep</summary>

```gherkin
@test @refuted @refuteRemoveOurs
Scenario: uninstall removes the one from this PDD Kit's folder, answered keep
  Given the agent's marketplace list names pdd-kit, from this PDD Kit's folder
  When  uninstall asks the marketplace rule what removing does
  Then  Lean can't prove it answers keep
```

</details>

<details>
<summary>Scenario: and keeps one from another folder</summary>

```gherkin
@test @proved @spotRemoveKeepsOther
Scenario: and keeps one from another folder
  Given the agent's marketplace list names pdd-kit, from another folder
  When  uninstall asks the marketplace rule what removing does
  Then  it answers keep
```

</details>

<details>
<summary>Scenario: and keeps one from another folder, answered remove</summary>

```gherkin
@test @refuted @refuteRemoveKeepsOther
Scenario: and keeps one from another folder, answered remove
  Given the agent's marketplace list names pdd-kit, from another folder
  When  uninstall asks the marketplace rule what removing does
  Then  Lean can't prove it answers remove
```

</details>

<details>
<summary>Scenario: with none listed, it has nothing to remove</summary>

```gherkin
@test @proved @spotRemoveNone
Scenario: with none listed, it has nothing to remove
  Given the agent's marketplace list names no marketplace pdd-kit
  When  uninstall asks the marketplace rule what removing does
  Then  it answers nothing
```

</details>

<details>
<summary>Scenario: with none listed, it has nothing to remove, answered remove</summary>

```gherkin
@test @refuted @refuteRemoveNone
Scenario: with none listed, it has nothing to remove, answered remove
  Given the agent's marketplace list names no marketplace pdd-kit
  When  uninstall asks the marketplace rule what removing does
  Then  Lean can't prove it answers remove
```

</details>

<details>
<summary>Scenario: a list that can't be read stops the removal</summary>

```gherkin
@test @proved @spotRemoveRefusesUnread
Scenario: a list that can't be read stops the removal
  Given the agent's marketplace list can't be read
  When  uninstall asks the marketplace rule what removing does
  Then  it answers refuse-unread
```

</details>

<details>
<summary>Scenario: a list that can't be read stops the removal, answered remove</summary>

```gherkin
@test @refuted @refuteRemoveRefusesUnread
Scenario: a list that can't be read stops the removal, answered remove
  Given the agent's marketplace list can't be read
  When  uninstall asks the marketplace rule what removing does
  Then  Lean can't prove it answers remove
```

</details>

</details>

<details>
<summary>The plugin list rule finds this PDD Kit's OpenCode entry exactly when the list holds it</summary>

```mermaid
flowchart LR
  l["plugin: opencode-wakatime, file:///home/me/.pdd-kit/app/apps/opencode-plugin"] --> f["found, at position 1"]
  e["plugin: an empty list"] --> m["not found"]
```

**Caption:** The rule finds this PDD Kit's entry wherever the list holds it, and finds nothing in an empty list.

**Formal spec**

[`marketplace-rules.ts:64-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L64-L67)

```typescript
export function listsOurPlugin(isOurs: boolean[]): boolean {
  //@ type i nat
  // The plugin list rule finds this PDD Kit's OpenCode entry exactly when the list holds it
  //@ ensures \result <==> exists(k: nat, k < isOurs.length && isOurs[k])
```

**Tests**

<details>
<summary>Scenario: a list whose second entry is this PDD Kit's holds it</summary>

```gherkin
@test @proved @spotListsOurPlugin
Scenario: a list whose second entry is this PDD Kit's holds it
  Given an OpenCode plugin list of another plugin, then this PDD Kit's entry
  When  the plugin list rule looks for this PDD Kit's entry
  Then  it finds it
```

</details>

<details>
<summary>Scenario: this PDD Kit's entry missed</summary>

```gherkin
@test @refuted @refuteListsOurPlugin
Scenario: this PDD Kit's entry missed
  Given an OpenCode plugin list of another plugin, then this PDD Kit's entry
  When  the plugin list rule looks for this PDD Kit's entry
  Then  Lean can't prove it misses it
```

</details>

<details>
<summary>Scenario: an empty list holds none</summary>

```gherkin
@test @proved @spotEmptyListHoldsNone
Scenario: an empty list holds none
  Given an empty OpenCode plugin list
  When  the plugin list rule looks for this PDD Kit's entry
  Then  it doesn't find it
```

</details>

<details>
<summary>Scenario: an empty list holding this PDD Kit's entry</summary>

```gherkin
@test @refuted @refuteEmptyListHoldsNone
Scenario: an empty list holding this PDD Kit's entry
  Given an empty OpenCode plugin list
  When  the plugin list rule looks for this PDD Kit's entry
  Then  Lean can't prove it finds it
```

</details>

</details>

<details>
<summary>The plugin list rule keeps every OpenCode plugin entry but this PDD Kit's, in order, and nothing else</summary>

```mermaid
flowchart LR
  l["opencode-wakatime, file:///home/me/.pdd-kit/app/apps/opencode-plugin, opencode-gemini-auth"] --> r["keep positions 0 and 2"]
  r --> o["opencode-wakatime, opencode-gemini-auth"]
```

**Caption:** Removing this PDD Kit's entry keeps every other plugin, in its order.

**Formal spec**

[`marketplace-rules.ts:86-89`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.ts#L86-L89)

```typescript
export function keptPlugins(isOurs: boolean[]): number[] {
  //@ type i nat
  // The plugin list rule keeps every OpenCode plugin entry but this PDD Kit's, in order, and nothing else
  //@ ensures forall(k: nat, (k < \result.length ==> \result[k] >= 0 && \result[k] < isOurs.length && !isOurs[\result[k]]) && (k + 1 < \result.length ==> \result[k] < \result[k + 1]) && (k < isOurs.length && !isOurs[k] ==> exists(m: nat, m < \result.length && \result[m] === k)))
```

[`marketplace-rules.spec.lean:1-13`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/marketplace-rules.spec.lean#L1-L13)

```lean
import «marketplace-rules.types»

namespace MarketplaceRules

theorem getElem!_push_lt (xs : Array Int) (x : Int) (k : Nat) (hk : k < xs.size) :
    (xs.push x)[k]! = xs[k]! := by
  rw [getElem!_pos (xs.push x) k (by simp; omega), getElem!_pos xs k hk, Array.getElem_push_lt hk]

theorem getElem!_push_size (xs : Array Int) (x : Int) :
    (xs.push x)[xs.size]! = x := by
  rw [getElem!_pos (xs.push x) xs.size (by simp), Array.getElem_push_eq]

end MarketplaceRules
```

**Tests**

<details>
<summary>Scenario: removing this PDD Kit's entry from the middle keeps the first and the last, in order</summary>

```gherkin
@test @proved @spotKeepsOthersInOrder
Scenario: removing this PDD Kit's entry from the middle keeps the first and the last, in order
  Given an OpenCode plugin list of another plugin, this PDD Kit's entry, and a third plugin
  When  the plugin list rule picks the entries to keep
  Then  it keeps positions 0 and 2, in that order
```

</details>

<details>
<summary>Scenario: this PDD Kit's entry kept</summary>

```gherkin
@test @refuted @refuteKeepsOthersInOrder
Scenario: this PDD Kit's entry kept
  Given an OpenCode plugin list of another plugin, this PDD Kit's entry, and a third plugin
  When  the plugin list rule picks the entries to keep
  Then  Lean can't prove it keeps 3
```

</details>

<details>
<summary>Scenario: the other entries reordered</summary>

```gherkin
@test @refuted @refuteKeepsOthersReordered
Scenario: the other entries reordered
  Given an OpenCode plugin list of another plugin, this PDD Kit's entry, and a third plugin
  When  the plugin list rule picks the entries to keep
  Then  Lean can't prove it keeps positions 2 and 0, in that order
```

</details>

<details>
<summary>Scenario: a list with only this PDD Kit's entry keeps nothing</summary>

```gherkin
@test @proved @spotKeepsNothingOfOurs
Scenario: a list with only this PDD Kit's entry keeps nothing
  Given an OpenCode plugin list holding only this PDD Kit's entry
  When  the plugin list rule picks the entries to keep
  Then  it keeps none
```

</details>

<details>
<summary>Scenario: the lone entry of this PDD Kit kept</summary>

```gherkin
@test @refuted @refuteKeepsNothingOfOurs
Scenario: the lone entry of this PDD Kit kept
  Given an OpenCode plugin list holding only this PDD Kit's entry
  When  the plugin list rule picks the entries to keep
  Then  Lean can't prove it keeps one
```

</details>

<details>
<summary>Scenario: a list without this PDD Kit's entry keeps every entry</summary>

```gherkin
@test @proved @spotKeepsEveryOther
Scenario: a list without this PDD Kit's entry keeps every entry
  Given an OpenCode plugin list of two other plugins
  When  the plugin list rule picks the entries to keep
  Then  it keeps positions 0 and 1, in that order
```

</details>

<details>
<summary>Scenario: another plugin dropped</summary>

```gherkin
@test @refuted @refuteKeepsEveryOther
Scenario: another plugin dropped
  Given an OpenCode plugin list of two other plugins
  When  the plugin list rule picks the entries to keep
  Then  Lean can't prove it keeps one
```

</details>

</details>

<details>
<summary>Setup and uninstall never add, take over or remove an agent's marketplace named pdd-kit from another source, and setup adds this PDD Kit's OpenCode entry only to a list that doesn't hold it</summary>

```mermaid
flowchart LR
  s1["setup, with Claude Code holding pdd-kit from /opt/other-kit"] --> f["fails, naming claude plugin marketplace remove pdd-kit"]
  u1["uninstall, with the same list"] --> k["keeps it"]
  s2["setup again, OpenCode already lists the entry"] --> same["the plugin list is unchanged"]
```

**Caption:** Another source's marketplace survives both setup and uninstall. A second setup adds no second OpenCode entry.

**Tests**

<details>
<summary>Scenario: sets up PDD Kit for every agent on PATH with each agent's own commands</summary>

```gherkin
@integration @passed
Scenario: sets up PDD Kit for every agent on PATH with each agent's own commands
  Given every agent on PATH, none set up
  When  setup runs
  Then  each marketplace agent gets one marketplace add, and OpenCode's plugin list holds this PDD Kit's entry once
```

</details>

<details>
<summary>Scenario: a second run updates what it set up, and adds nothing twice</summary>

```gherkin
@integration @passed
Scenario: a second run updates what it set up, and adds nothing twice
  Given setup has run once
  When  setup runs again
  Then  no marketplace is added again, and OpenCode's plugin list still holds one entry
```

</details>

<details>
<summary>Scenario: never takes over or removes a marketplace, server, extension, power or plugin named pdd-kit from another source</summary>

```gherkin
@integration @passed
Scenario: never takes over or removes a marketplace, server, extension, power or plugin named pdd-kit from another source
  Given Claude Code and Copilot CLI list a marketplace pdd-kit from another folder
  When  setup and uninstall run
  Then  setup fails for them, naming the other source, and neither adds nor removes that marketplace
```

</details>

<details>
<summary>Scenario: a new marketplace agent brings its own marketplace reader and steps, and the shared marketplace helpers need no change</summary>

```gherkin
@integration @passed
Scenario: a new marketplace agent brings its own marketplace reader and steps, and the shared marketplace helpers need no change
  Given a made-up agent Tally with its own marketplace reader and remove step
  When  setup and uninstall run twice each, then with another source's pdd-kit
  Then  Tally gets one add, one drop, then a refusal and a keep, with exactly those calls
```

</details>

<details>
<summary>Scenario: keeps OpenCode's other settings, its indentation and its line endings</summary>

```gherkin
@integration @passed
Scenario: keeps OpenCode's other settings, its indentation and its line endings
  Given an opencode.json with a model, another plugin, tabs and CRLF line endings
  When  setup runs
  Then  the file keeps the model, the other plugin first, the tabs and CRLF, and adds this PDD Kit's entry last
```

</details>

<details>
<summary>Scenario: removes each agent's integration, the command and the installer's copy, and keeps the proof toolchains</summary>

```gherkin
@integration @passed
Scenario: removes each agent's integration, the command and the installer's copy, and keeps the proof toolchains
  Given setup has run for every agent
  When  uninstall runs with --yes
  Then  each marketplace agent's remove steps run, and OpenCode's plugin list is empty
```

</details>

<details>
<summary>Scenario: setup finds this PDD Kit's OpenCode entry exactly where the list holds it</summary>

```gherkin
@integration @passed
Scenario: setup finds this PDD Kit's OpenCode entry exactly where the list holds it
  Given OpenCode plugin lists of up to 3 entries of strings, numbers, NaN, null, objects and arrays, this PDD Kit's entry among them or not
  When  setup maps each to flags and asks the plugin list rule
  Then  the answer is what includes gives
```

</details>

<details>
<summary>Scenario: removing this PDD Kit's OpenCode entry leaves every other value in the list, in order</summary>

```gherkin
@integration @passed
Scenario: removing this PDD Kit's OpenCode entry leaves every other value in the list, in order
  Given the same lists
  When  setup writes back the entries at the kept positions
  Then  the result is what filter gives
```

</details>

<details>
<summary>Scenario: adding this PDD Kit's OpenCode entry to a list that already holds it adds nothing</summary>

```gherkin
@integration @passed
Scenario: adding this PDD Kit's OpenCode entry to a list that already holds it adds nothing
  Given the same lists
  When  setup adds this PDD Kit's entry only when the rule doesn't find it
  Then  the list holds it, with no copy added to one that already held it; copies already there stay
```

</details>

</details>

<details>
<summary>A setup that runs to its end after runs stopped partway sets up each agent with a true record, keeps another source's item, or leaves in place and names one it can't tell is PDD Kit's</summary>

```mermaid
flowchart LR
  A["setup killed after kiro-cli powers install"] --> B["claim saved, no record"]
  B --> C["next setup"]
  C -->|"power there, claim saved"| D["leaves it, names kiro-cli powers uninstall pdd-kit"]
  C -->|"no power"| E["installs, records it on success"]
```

**Caption:** A claim is saved before each Kiro CLI or Amp command and dropped when it returns; only a command that succeeded records the item, and a power or server found with a claim is left and named.

**Formal models**

[`SetupProtocolSpec.tla:25-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocolSpec.tla#L25-L64)

```tla
RecordTrue ==
    \/ ~recFile
    \/ /\ rec.ampPldb => pldb = "pdd"
       /\ power.own # "none" /\ power.fp = rec.kPower => power.own = "pdd"

SetUp ==
    /\ qMarket = "other" \/ (qMarket = "ours" /\ qPlugin = "ours")
    /\ \/ power.own = "other"
       \/ power.own = "pdd" /\ recFile /\ rec.kPower = power.fp /\ ~rec.kPending
       \/ "kiro" \in told
    /\ \/ pldb = "pdd" /\ recFile /\ rec.ampPldb /\ ~rec.ampPending
       \/ pldb \in {"same", "custom"} /\ ~(recFile /\ rec.ampPldb)
       \/ "amp" \in told

Removed ==
    /\ qMarket # "ours" /\ qPlugin = "none"
    /\ power.own # "pdd" \/ "kiro" \in told
    /\ pldb # "pdd" \/ "amp" \in told
    /\ recFile => ~rec.ampPldb /\ (rec.kPower = "none" \/ "kiro" \in told)
    /\ cmd = "none" /\ copy = "none"
    /\ RecordTrue
    /\ endedPurge => ~recFile /\ tools = "none"

\* A setup that runs to its end after runs stopped partway sets up each agent with a true record, keeps another source's item, or leaves in place and names one it can't tell is PDD Kit's
SetupFinishes == ended = "setup" => (endedFailed \/ SetUp) /\ RecordTrue

UninstallFinishes == ended = "uninstall" => Removed

KeepsOthers ==
    run # "idle" =>
        /\ qMarket = "other" => qMarket' = "other"
        /\ power.own = "other" => power' = power
        /\ pldb \in {"same", "custom"} => pldb' = pldb

OthersKept == [][KeepsOthers]_vars

CommandGoesFirst == run = "idle" /\ copy # "ours" => cmd = "none"
```

[`MCSetupProtocol.cfg:1-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/MCSetupProtocol.cfg#L1-L16)

```tla
\* Constants: two kills let a run that follows a killed run be killed too, so a run's end is checked after any two
\* stopped runs, in any order and at any step, with the person's changes between any two runs. Fixed is the current
\* protocol.
\* Fairness: none; every property is an invariant or a step property.
CONSTANTS
    MaxKills = 2
    Fixed = TRUE
SPECIFICATION Spec
INVARIANTS
    TypeOK
    SetupFinishes
    UninstallFinishes
    CommandGoesFirst
PROPERTIES
    OthersKept
CHECK_DEADLOCK TRUE
```

[`SetupProtocol.tla:155-158`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocol.tla#L155-L158)

```tla
Kill ==
    /\ run # "idle" /\ kills < MaxKills   \* synth: a crash or a closed terminal ends the run between two steps
    /\ run' = "idle" /\ pc' = "none" /\ mem' = Empty /\ kills' = kills + 1   \* synth: what the run held in memory is gone
    /\ UNCHANGED <<purge, Disk, Ended, Running>>   \* synth: what it wrote stays
```

**Tests**

<details>
<summary>Scenario: TLC checks SetupFinishes over every behavior of the model with up to two killed runs</summary>

```gherkin
@test @checked @SetupFinishes
Scenario: TLC checks SetupFinishes over every behavior of the model with up to two killed runs
  Given up to two killed runs, at any step and in any order, and the person's changes between runs
  When  TLC explores all 380,672 reachable states (MCSetupProtocol.cfg)
  Then  SetupFinishes holds in every behavior
```

</details>

<details>
<summary>Scenario: With Fixed = FALSE, the protocol that saved setup's record once, after every agent, TLC gives a counterexample for SetupFinishes</summary>

```gherkin
@test @refuted @BeforeFixSetupFinishes
Scenario: With Fixed = FALSE, the protocol that saved setup's record once, after every agent, TLC gives a counterexample for SetupFinishes
  Given up to two killed runs, at any step and in any order, and the person's changes between runs
  When  TLC checks the protocol before the fix (Fixed = FALSE)
  Then  a setup killed right after `amp mcp add pldb` leaves a server the next setup leaves unrecorded and unnamed
```

</details>

<details>
<summary>Scenario: a Kiro CLI install that fails records no power and leaves no claim</summary>

```gherkin
@test @checked @SpotKiroFailRecordsNothing
Scenario: a Kiro CLI install that fails records no power and leaves no claim
  Given a first setup
  When  `kiro-cli powers install` fails
  Then  no power is there, setup's record names none, no claim is left, and the setup failed
```

</details>

<details>
<summary>Scenario: a failed Kiro CLI install leaves a claim: refuted</summary>

```gherkin
@test @refuted @RefutedKiroFailClaimLeft
Scenario: a failed Kiro CLI install leaves a claim: refuted
  Given a first setup
  When  `kiro-cli powers install` fails
  Then  TLC refutes that the claim stays
```

</details>

<details>
<summary>Scenario: an Amp add that fails records no server and leaves no claim</summary>

```gherkin
@test @checked @SpotAmpFailRecordsNothing
Scenario: an Amp add that fails records no server and leaves no claim
  Given a first setup
  When  `amp mcp add pldb` fails
  Then  no pldb server is there, setup's record flags none, no claim is left, and the setup failed
```

</details>

<details>
<summary>Scenario: a failed Amp add is recorded: refuted</summary>

```gherkin
@test @refuted @RefutedAmpFailRecorded
Scenario: a failed Amp add is recorded: refuted
  Given a first setup
  When  `amp mcp add pldb` fails
  Then  TLC refutes that setup's record flags the server
```

</details>

<details>
<summary>Scenario: an update killed while Kiro CLI installed the new power leaves it, named, and doesn't record it</summary>

```gherkin
@test @checked @SpotUpdateKilledNamed
Scenario: an update killed while Kiro CLI installed the new power leaves it, named, and doesn't record it
  Given a setup, then the installer of a newer version
  When  the next setup is killed right after `kiro-cli powers install`, and setup runs again
  Then  the new power stays, setup's record doesn't name it, and setup names it with the command that removes it
```

</details>

<details>
<summary>Scenario: an update killed mid-install records the new power: refuted</summary>

```gherkin
@test @refuted @RefutedUpdateKilledTaken
Scenario: an update killed mid-install records the new power: refuted
  Given a setup, then the installer of a newer version
  When  the next setup is killed right after `kiro-cli powers install`, and setup runs again
  Then  TLC refutes that setup's record names the new power
```

</details>

<details>
<summary>Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with PDD Kit's power and a record that doesn't name it</summary>

```gherkin
@test @refuted @RefutedSpecKiroUnrecorded
Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with PDD Kit's power and a record that doesn't name it
  Given a setup that ends with PDD Kit's power and a record that doesn't name it
  When  TLC checks SetupFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with its claim on the power still saved</summary>

```gherkin
@test @refuted @RefutedSpecKiroClaimLeft
Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with its claim on the power still saved
  Given a setup that ends with its claim on the power still saved
  When  TLC checks SetupFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with no failure and no power</summary>

```gherkin
@test @refuted @RefutedSpecNoPower
Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with no failure and no power
  Given a setup that ends with no failure and no power
  When  TLC checks SetupFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with PDD Kit's pldb server and a record that doesn't flag it</summary>

```gherkin
@test @refuted @RefutedSpecAmpUnrecorded
Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with PDD Kit's pldb server and a record that doesn't flag it
  Given a setup that ends with PDD Kit's pldb server and a record that doesn't flag it
  When  TLC checks SetupFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with its claim on the pldb server still saved</summary>

```gherkin
@test @refuted @RefutedSpecAmpClaimLeft
Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with its claim on the pldb server still saved
  Given a setup that ends with its claim on the pldb server still saved
  When  TLC checks SetupFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with no failure and no pldb server</summary>

```gherkin
@test @refuted @RefutedSpecNoPldb
Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with no failure and no pldb server
  Given a setup that ends with no failure and no pldb server
  When  TLC checks SetupFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends recording a pldb server with settings of its own as setup's</summary>

```gherkin
@test @refuted @RefutedSpecOthersPldbRecorded
Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends recording a pldb server with settings of its own as setup's
  Given a setup that ends recording a pldb server with settings of its own as setup's
  When  TLC checks SetupFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with its marketplace and no plugin</summary>

```gherkin
@test @refuted @RefutedSpecPluginMissing
Scenario: SetupFinishes rejects a broken protocol's behavior: a setup that ends with its marketplace and no plugin
  Given a setup that ends with its marketplace and no plugin
  When  TLC checks SetupFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: SetupFinishes rejects a broken protocol's behavior: a failed setup whose record flags a pldb server someone else added</summary>

```gherkin
@test @refuted @RefutedSpecClaimsOthersPldb
Scenario: SetupFinishes rejects a broken protocol's behavior: a failed setup whose record flags a pldb server someone else added
  Given a failed setup whose record flags a pldb server someone else added
  When  TLC checks SetupFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: SetupFinishes rejects a broken protocol's behavior: a failed setup whose record names a power someone else copied in</summary>

```gherkin
@test @refuted @RefutedSpecClaimsOthersPower
Scenario: SetupFinishes rejects a broken protocol's behavior: a failed setup whose record names a power someone else copied in
  Given a failed setup whose record names a power someone else copied in
  When  TLC checks SetupFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: the trace replay: 100 generated runs and 9 edge scripts of setup and uninstall with fake agents' CLIs, kills and failures, each taken by the model</summary>

```gherkin
@integration @passed
Scenario: the trace replay: 100 generated runs and 9 edge scripts of setup and uninstall with fake agents' CLIs, kills and failures, each taken by the model
  Given fake Claude Code, Kiro CLI and Amp CLIs that kill the run or fail at a named step
  When  pdd-kit tool tla differential replays each recorded run into TLC
  Then  0 disagreements, with 89.6% of the setup protocol's lines executed
```

</details>

</details>

<details>
<summary>An uninstall that runs to its end after runs stopped partway removes what setup and the installer added, but what it leaves in place and names, and leaves setup's record true</summary>

```mermaid
flowchart LR
  A["record names the power"] --> B["record swapped for a claim, saved"]
  B --> C["kiro-cli powers uninstall pdd-kit"]
  C --> D["claim dropped"]
  B -.->|"killed"| E["next run: power gone, claim dropped"]
  C -.->|"killed"| F["a power copied in later is left and named"]
```

**Caption:** Uninstall replaces setup's record of an item with a claim before it removes it, so a run stopped after the removal never leaves a record that a later item could match.

**Formal models**

[`SetupProtocolSpec.tla:25-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocolSpec.tla#L25-L64)

```tla
RecordTrue ==
    \/ ~recFile
    \/ /\ rec.ampPldb => pldb = "pdd"
       /\ power.own # "none" /\ power.fp = rec.kPower => power.own = "pdd"

SetUp ==
    /\ qMarket = "other" \/ (qMarket = "ours" /\ qPlugin = "ours")
    /\ \/ power.own = "other"
       \/ power.own = "pdd" /\ recFile /\ rec.kPower = power.fp /\ ~rec.kPending
       \/ "kiro" \in told
    /\ \/ pldb = "pdd" /\ recFile /\ rec.ampPldb /\ ~rec.ampPending
       \/ pldb \in {"same", "custom"} /\ ~(recFile /\ rec.ampPldb)
       \/ "amp" \in told

Removed ==
    /\ qMarket # "ours" /\ qPlugin = "none"
    /\ power.own # "pdd" \/ "kiro" \in told
    /\ pldb # "pdd" \/ "amp" \in told
    /\ recFile => ~rec.ampPldb /\ (rec.kPower = "none" \/ "kiro" \in told)
    /\ cmd = "none" /\ copy = "none"
    /\ RecordTrue
    /\ endedPurge => ~recFile /\ tools = "none"

SetupFinishes == ended = "setup" => (endedFailed \/ SetUp) /\ RecordTrue

\* An uninstall that runs to its end after runs stopped partway removes what setup and the installer added, but what it leaves in place and names, and leaves setup's record true
UninstallFinishes == ended = "uninstall" => Removed

KeepsOthers ==
    run # "idle" =>
        /\ qMarket = "other" => qMarket' = "other"
        /\ power.own = "other" => power' = power
        /\ pldb \in {"same", "custom"} => pldb' = pldb

OthersKept == [][KeepsOthers]_vars

CommandGoesFirst == run = "idle" /\ copy # "ours" => cmd = "none"
```

[`MCSetupProtocol.cfg:1-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/MCSetupProtocol.cfg#L1-L16)

```tla
\* Constants: two kills let a run that follows a killed run be killed too, so a run's end is checked after any two
\* stopped runs, in any order and at any step, with the person's changes between any two runs. Fixed is the current
\* protocol.
\* Fairness: none; every property is an invariant or a step property.
CONSTANTS
    MaxKills = 2
    Fixed = TRUE
SPECIFICATION Spec
INVARIANTS
    TypeOK
    SetupFinishes
    UninstallFinishes
    CommandGoesFirst
PROPERTIES
    OthersKept
CHECK_DEADLOCK TRUE
```

[`SetupProtocol.tla:155-158`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocol.tla#L155-L158)

```tla
Kill ==
    /\ run # "idle" /\ kills < MaxKills   \* synth: a crash or a closed terminal ends the run between two steps
    /\ run' = "idle" /\ pc' = "none" /\ mem' = Empty /\ kills' = kills + 1   \* synth: what the run held in memory is gone
    /\ UNCHANGED <<purge, Disk, Ended, Running>>   \* synth: what it wrote stays
```

**Tests**

<details>
<summary>Scenario: TLC checks UninstallFinishes over every behavior of the model with up to two killed runs</summary>

```gherkin
@test @checked @UninstallFinishes
Scenario: TLC checks UninstallFinishes over every behavior of the model with up to two killed runs
  Given up to two killed runs, at any step and in any order, and the person's changes between runs
  When  TLC explores all 380,672 reachable states (MCSetupProtocol.cfg)
  Then  UninstallFinishes holds in every behavior
```

</details>

<details>
<summary>Scenario: With Fixed = FALSE, the protocol that saved setup's record once, after every agent, TLC gives a counterexample for UninstallFinishes</summary>

```gherkin
@test @refuted @BeforeFixUninstallFinishes
Scenario: With Fixed = FALSE, the protocol that saved setup's record once, after every agent, TLC gives a counterexample for UninstallFinishes
  Given up to two killed runs, at any step and in any order, and the person's changes between runs
  When  TLC checks the protocol before the fix (Fixed = FALSE)
  Then  a first setup killed right after `kiro-cli powers install` leaves a power the next uninstall keeps without naming a command that removes it
```

</details>

<details>
<summary>Scenario: a setup and an uninstall add and remove every integration</summary>

```gherkin
@test @checked @SpotFreshRemovesAll
Scenario: a setup and an uninstall add and remove every integration
  Given no integration from another source
  When  setup runs, then uninstall
  Then  no marketplace, plugin, power, pldb server or command is left
```

</details>

<details>
<summary>Scenario: an uninstall leaves setup's pldb server: refuted</summary>

```gherkin
@test @refuted @RefutedFreshLeavesPldb
Scenario: an uninstall leaves setup's pldb server: refuted
  Given no integration from another source
  When  setup runs, then uninstall
  Then  TLC refutes that the pldb server stays
```

</details>

<details>
<summary>Scenario: a power installed by a setup killed before it recorded it stays, named with the command that removes it</summary>

```gherkin
@test @checked @SpotKiroKilledLeftAndNamed
Scenario: a power installed by a setup killed before it recorded it stays, named with the command that removes it
  Given a first setup killed right after `kiro-cli powers install`
  When  setup and then uninstall run
  Then  the power stays, and they name it with `kiro-cli powers uninstall pdd-kit`
```

</details>

<details>
<summary>Scenario: uninstall removes a power a killed setup left: refuted</summary>

```gherkin
@test @refuted @RefutedKiroKilledRemoved
Scenario: uninstall removes a power a killed setup left: refuted
  Given a first setup killed right after `kiro-cli powers install`
  When  setup and then uninstall run
  Then  TLC refutes that the power is gone
```

</details>

<details>
<summary>Scenario: a pldb server added by a setup killed before it recorded it stays, named with the command that removes it</summary>

```gherkin
@test @checked @SpotAmpKilledLeftAndNamed
Scenario: a pldb server added by a setup killed before it recorded it stays, named with the command that removes it
  Given a first setup killed right after `amp mcp add pldb`
  When  setup and then uninstall run
  Then  the server stays, and they name it with `amp mcp remove pldb`
```

</details>

<details>
<summary>Scenario: uninstall removes a pldb server a killed setup left: refuted</summary>

```gherkin
@test @refuted @RefutedAmpKilledRemoved
Scenario: uninstall removes a pldb server a killed setup left: refuted
  Given a first setup killed right after `amp mcp add pldb`
  When  setup and then uninstall run
  Then  TLC refutes that the server is gone
```

</details>

<details>
<summary>Scenario: once the person removes the power a message named, setup installs it again and uninstall removes it</summary>

```gherkin
@test @checked @SpotRemovedThenSetUp
Scenario: once the person removes the power a message named, setup installs it again and uninstall removes it
  Given a setup killed right after `kiro-cli powers install`, and a setup that names the power
  When  the person removes it, then setup and uninstall run
  Then  no power is left, and setup's record names none
```

</details>

<details>
<summary>Scenario: the power stays after the person removed it and setup and uninstall ran: refuted</summary>

```gherkin
@test @refuted @RefutedRemovedThenSetUpLeft
Scenario: the power stays after the person removed it and setup and uninstall ran: refuted
  Given the same runs
  When  the person removes it, then setup and uninstall run
  Then  TLC refutes that a power stays
```

</details>

<details>
<summary>Scenario: a pldb server an uninstall killed before removing it leaves stays, named with the command that removes it</summary>

```gherkin
@test @checked @SpotAmpRemoveKilledNamed
Scenario: a pldb server an uninstall killed before removing it leaves stays, named with the command that removes it
  Given a setup, then an uninstall killed before `amp mcp remove pldb`
  When  uninstall runs again
  Then  the server stays, named with `amp mcp remove pldb`
```

</details>

<details>
<summary>Scenario: the next uninstall removes it: refuted</summary>

```gherkin
@test @refuted @RefutedAmpRemoveKilledRemoved
Scenario: the next uninstall removes it: refuted
  Given a setup, then an uninstall killed before `amp mcp remove pldb`
  When  uninstall runs again
  Then  TLC refutes that the server is gone
```

</details>

<details>
<summary>Scenario: an uninstall --purge after a stopped setup leaves no record, and leaves the power, named</summary>

```gherkin
@test @checked @SpotPurgeAfterStopped
Scenario: an uninstall --purge after a stopped setup leaves no record, and leaves the power, named
  Given a setup killed right after `kiro-cli powers install`
  When  uninstall --purge runs
  Then  no record is left, and the power stays, named
```

</details>

<details>
<summary>Scenario: the purge keeps setup's record: refuted</summary>

```gherkin
@test @refuted @RefutedPurgeKeepsRecord
Scenario: the purge keeps setup's record: refuted
  Given a setup killed right after `kiro-cli powers install`
  When  uninstall --purge runs
  Then  TLC refutes that a record is left
```

</details>

<details>
<summary>Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with PDD Kit's marketplace</summary>

```gherkin
@test @refuted @RefutedSpecMarketLeft
Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with PDD Kit's marketplace
  Given an uninstall that ends with PDD Kit's marketplace
  When  TLC checks UninstallFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with PDD Kit's plugin</summary>

```gherkin
@test @refuted @RefutedSpecPluginLeft
Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with PDD Kit's plugin
  Given an uninstall that ends with PDD Kit's plugin
  When  TLC checks UninstallFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with PDD Kit's power, unnamed</summary>

```gherkin
@test @refuted @RefutedSpecPowerLeft
Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with PDD Kit's power, unnamed
  Given an uninstall that ends with PDD Kit's power, unnamed
  When  TLC checks UninstallFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with PDD Kit's pldb server, unnamed</summary>

```gherkin
@test @refuted @RefutedSpecPldbLeft
Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with PDD Kit's pldb server, unnamed
  Given an uninstall that ends with PDD Kit's pldb server, unnamed
  When  TLC checks UninstallFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with a record naming a power</summary>

```gherkin
@test @refuted @RefutedSpecKiroRecordLeft
Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with a record naming a power
  Given an uninstall that ends with a record naming a power
  When  TLC checks UninstallFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with a record flagging a pldb server</summary>

```gherkin
@test @refuted @RefutedSpecAmpRecordLeft
Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with a record flagging a pldb server
  Given an uninstall that ends with a record flagging a pldb server
  When  TLC checks UninstallFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with the pdd-kit command</summary>

```gherkin
@test @refuted @RefutedSpecCommandLeft
Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with the pdd-kit command
  Given an uninstall that ends with the pdd-kit command
  When  TLC checks UninstallFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with part of the installer's copy</summary>

```gherkin
@test @refuted @RefutedSpecCopyLeft
Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with part of the installer's copy
  Given an uninstall that ends with part of the installer's copy
  When  TLC checks UninstallFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with a record naming a power someone else copied in</summary>

```gherkin
@test @refuted @RefutedSpecUninstallClaimsOthers
Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall that ends with a record naming a power someone else copied in
  Given an uninstall that ends with a record naming a power someone else copied in
  When  TLC checks UninstallFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall --purge that ends with setup's record</summary>

```gherkin
@test @refuted @RefutedSpecPurgeRecordLeft
Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall --purge that ends with setup's record
  Given an uninstall --purge that ends with setup's record
  When  TLC checks UninstallFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall --purge that ends with a toolchain PDD Kit marked</summary>

```gherkin
@test @refuted @RefutedSpecPurgeToolsLeft
Scenario: UninstallFinishes rejects a broken protocol's behavior: an uninstall --purge that ends with a toolchain PDD Kit marked
  Given an uninstall --purge that ends with a toolchain PDD Kit marked
  When  TLC checks UninstallFinishes on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

</details>

<details>
<summary>Setup and uninstall never take, change or remove a marketplace, power or pldb server that another source put there, also one exactly like setup's</summary>

```mermaid
flowchart LR
  A["power or pldb server there"] --> B{"record names it, no claim?"}
  B -->|"yes"| C["setup's: may update or remove"]
  B -->|"claim saved"| D["left in place, named"]
  B -->|"no"| E["another source's: kept"]
```

**Caption:** Nothing is taken as setup's because its content matches: only setup's record of a command that succeeded makes an item setup's.

**Formal models**

[`SetupProtocolSpec.tla:25-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocolSpec.tla#L25-L64)

```tla
RecordTrue ==
    \/ ~recFile
    \/ /\ rec.ampPldb => pldb = "pdd"
       /\ power.own # "none" /\ power.fp = rec.kPower => power.own = "pdd"

SetUp ==
    /\ qMarket = "other" \/ (qMarket = "ours" /\ qPlugin = "ours")
    /\ \/ power.own = "other"
       \/ power.own = "pdd" /\ recFile /\ rec.kPower = power.fp /\ ~rec.kPending
       \/ "kiro" \in told
    /\ \/ pldb = "pdd" /\ recFile /\ rec.ampPldb /\ ~rec.ampPending
       \/ pldb \in {"same", "custom"} /\ ~(recFile /\ rec.ampPldb)
       \/ "amp" \in told

Removed ==
    /\ qMarket # "ours" /\ qPlugin = "none"
    /\ power.own # "pdd" \/ "kiro" \in told
    /\ pldb # "pdd" \/ "amp" \in told
    /\ recFile => ~rec.ampPldb /\ (rec.kPower = "none" \/ "kiro" \in told)
    /\ cmd = "none" /\ copy = "none"
    /\ RecordTrue
    /\ endedPurge => ~recFile /\ tools = "none"

SetupFinishes == ended = "setup" => (endedFailed \/ SetUp) /\ RecordTrue

UninstallFinishes == ended = "uninstall" => Removed

KeepsOthers ==
    run # "idle" =>
        /\ qMarket = "other" => qMarket' = "other"
        /\ power.own = "other" => power' = power
        /\ pldb \in {"same", "custom"} => pldb' = pldb

\* Setup and uninstall never take, change or remove a marketplace, power or pldb server that another source put there, also one exactly like setup's
OthersKept == [][KeepsOthers]_vars

CommandGoesFirst == run = "idle" /\ copy # "ours" => cmd = "none"
```

[`MCSetupProtocol.cfg:1-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/MCSetupProtocol.cfg#L1-L16)

```tla
\* Constants: two kills let a run that follows a killed run be killed too, so a run's end is checked after any two
\* stopped runs, in any order and at any step, with the person's changes between any two runs. Fixed is the current
\* protocol.
\* Fairness: none; every property is an invariant or a step property.
CONSTANTS
    MaxKills = 2
    Fixed = TRUE
SPECIFICATION Spec
INVARIANTS
    TypeOK
    SetupFinishes
    UninstallFinishes
    CommandGoesFirst
PROPERTIES
    OthersKept
CHECK_DEADLOCK TRUE
```

[`SetupProtocol.tla:180-187`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocol.tla#L180-L187)

```tla
KiroHeld(m) ==   \* synth: setup's record after kiroHolder reads it
    IF Fixed /\ power = NoPower THEN [m EXCEPT !.kPending = FALSE, !.kPower = "none"]   \* src: delete state.kiroPending;
    ELSE m   \* synth: a power there changes nothing
KiroHolder(m) ==   \* synth: kiroHolder's answer
    IF power = NoPower THEN "none"   \* src: return "none";
    ELSE IF m.kPower = power.fp THEN "ours"   \* src: if (state.kiroPower !== undefined && state.kiroPower === folderFingerprint(folder)) return "ours";
    ELSE IF m.kPending THEN "stopped"   \* src: return state.kiroPending ? "stopped" : "other";
    ELSE "other"   \* src: return state.kiroPending ? "stopped" : "other";
```

**Tests**

<details>
<summary>Scenario: TLC checks OthersKept over every behavior of the model with up to two killed runs</summary>

```gherkin
@test @checked @OthersKept
Scenario: TLC checks OthersKept over every behavior of the model with up to two killed runs
  Given up to two killed runs, at any step and in any order, and the person's changes between runs
  When  TLC explores all 380,672 reachable states (MCSetupProtocol.cfg)
  Then  OthersKept holds in every step of every behavior
```

</details>

<details>
<summary>Scenario: a power identical to setup's, copied in by hand after a setup killed before Kiro CLI ran, stays and is named</summary>

```gherkin
@test @checked @SpotIdenticalPowerKept
Scenario: a power identical to setup's, copied in by hand after a setup killed before Kiro CLI ran, stays and is named
  Given a setup killed before `kiro-cli powers install`
  When  the person copies in a power identical to setup's, then setup and uninstall run
  Then  the power stays, named with the command that removes it
```

</details>

<details>
<summary>Scenario: uninstall removes it: refuted</summary>

```gherkin
@test @refuted @RefutedIdenticalPowerRemoved
Scenario: uninstall removes it: refuted
  Given the same runs
  When  the person copies in an identical power, then setup and uninstall run
  Then  TLC refutes that the power is gone
```

</details>

<details>
<summary>Scenario: a pldb server identical to setup's, added by hand after a setup killed before Amp ran, stays and is named</summary>

```gherkin
@test @checked @SpotIdenticalPldbKept
Scenario: a pldb server identical to setup's, added by hand after a setup killed before Amp ran, stays and is named
  Given a setup killed before `amp mcp add pldb`
  When  the person adds the same entry, then uninstall runs
  Then  the server stays, named with `amp mcp remove pldb`
```

</details>

<details>
<summary>Scenario: uninstall removes it: refuted</summary>

```gherkin
@test @refuted @RefutedIdenticalPldbRemoved
Scenario: uninstall removes it: refuted
  Given the same runs
  When  the person adds the same entry, then uninstall runs
  Then  TLC refutes that the server is gone
```

</details>

<details>
<summary>Scenario: a power copied in by hand after an uninstall killed right after removing setup's stays and is named</summary>

```gherkin
@test @checked @SpotCopiedAfterRemovalKept
Scenario: a power copied in by hand after an uninstall killed right after removing setup's stays and is named
  Given a setup, then an uninstall killed right after `kiro-cli powers uninstall pdd-kit`
  When  the person copies in an identical power, then uninstall runs
  Then  the power stays, named
```

</details>

<details>
<summary>Scenario: uninstall removes it: refuted</summary>

```gherkin
@test @refuted @RefutedCopiedAfterRemovalRemoved
Scenario: uninstall removes it: refuted
  Given the same runs
  When  the person copies in an identical power, then uninstall runs
  Then  TLC refutes that the power is gone
```

</details>

<details>
<summary>Scenario: another source's marketplace, power and pldb server stay through a setup and an uninstall</summary>

```gherkin
@test @checked @SpotOthersKept
Scenario: another source's marketplace, power and pldb server stay through a setup and an uninstall
  Given a marketplace, a power and a pldb server with settings of its own, from another source
  When  setup runs, then uninstall
  Then  each stays as it was
```

</details>

<details>
<summary>Scenario: uninstall removes the other source's pldb server: refuted</summary>

```gherkin
@test @refuted @RefutedOthersPldbRemoved
Scenario: uninstall removes the other source's pldb server: refuted
  Given the same items
  When  setup runs, then uninstall
  Then  TLC refutes that the server is gone
```

</details>

<details>
<summary>Scenario: every property of SetupProtocolSpec accepts the good behaviors</summary>

```gherkin
@test @checked @SpotSpecAcceptsGood
Scenario: every property of SetupProtocolSpec accepts the good behaviors
  Given nine good behaviors: set up, removed, purged, items left and named, other sources' items kept, a failed setup
  When  TLC checks every property on them (BadSpec)
  Then  each holds
```

</details>

<details>
<summary>Scenario: OthersKept rejects a broken protocol's behavior: a run that removes a power someone else copied in, identical to setup's</summary>

```gherkin
@test @refuted @RefutedSpecTakesOthersPower
Scenario: OthersKept rejects a broken protocol's behavior: a run that removes a power someone else copied in, identical to setup's
  Given a run that removes a power someone else copied in, identical to setup's
  When  TLC checks OthersKept on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: OthersKept rejects a broken protocol's behavior: a run that removes a pldb server someone else added, identical to setup's</summary>

```gherkin
@test @refuted @RefutedSpecTakesOthersPldb
Scenario: OthersKept rejects a broken protocol's behavior: a run that removes a pldb server someone else added, identical to setup's
  Given a run that removes a pldb server someone else added, identical to setup's
  When  TLC checks OthersKept on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: OthersKept rejects a broken protocol's behavior: a run that replaces a pldb server with settings of its own</summary>

```gherkin
@test @refuted @RefutedSpecReplacesCustomPldb
Scenario: OthersKept rejects a broken protocol's behavior: a run that replaces a pldb server with settings of its own
  Given a run that replaces a pldb server with settings of its own
  When  TLC checks OthersKept on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: OthersKept rejects a broken protocol's behavior: a run that removes another source's marketplace</summary>

```gherkin
@test @refuted @RefutedSpecReplacesOthersMarket
Scenario: OthersKept rejects a broken protocol's behavior: a run that removes another source's marketplace
  Given a run that removes another source's marketplace
  When  TLC checks OthersKept on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

Still open: A person who removes setup's own power and copies an identical one in its place is out of reach of any record: Kiro CLI keeps no record of where a power came from. The model's person removes an item only after a run named it.

</details>

<details>
<summary>Whenever no run runs and the installer's copy isn't whole, the pdd-kit command is gone too: uninstall removes the command before the copy, so no command is left that runs a copy it removed part of</summary>

```mermaid
flowchart LR
  A["remove the pdd-kit command"] --> B["remove the installer's copy"]
  B --> C["with --purge: record, toolchains"]
  A -.->|"killed after"| D["run the installer again, then uninstall"]
```

**Caption:** Uninstall removes the command before the copy, so no command is left that runs a copy it removed part of; the installer finishes an uninstall stopped in between.

**Formal models**

[`SetupProtocolSpec.tla:25-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocolSpec.tla#L25-L64)

```tla
RecordTrue ==
    \/ ~recFile
    \/ /\ rec.ampPldb => pldb = "pdd"
       /\ power.own # "none" /\ power.fp = rec.kPower => power.own = "pdd"

SetUp ==
    /\ qMarket = "other" \/ (qMarket = "ours" /\ qPlugin = "ours")
    /\ \/ power.own = "other"
       \/ power.own = "pdd" /\ recFile /\ rec.kPower = power.fp /\ ~rec.kPending
       \/ "kiro" \in told
    /\ \/ pldb = "pdd" /\ recFile /\ rec.ampPldb /\ ~rec.ampPending
       \/ pldb \in {"same", "custom"} /\ ~(recFile /\ rec.ampPldb)
       \/ "amp" \in told

Removed ==
    /\ qMarket # "ours" /\ qPlugin = "none"
    /\ power.own # "pdd" \/ "kiro" \in told
    /\ pldb # "pdd" \/ "amp" \in told
    /\ recFile => ~rec.ampPldb /\ (rec.kPower = "none" \/ "kiro" \in told)
    /\ cmd = "none" /\ copy = "none"
    /\ RecordTrue
    /\ endedPurge => ~recFile /\ tools = "none"

SetupFinishes == ended = "setup" => (endedFailed \/ SetUp) /\ RecordTrue

UninstallFinishes == ended = "uninstall" => Removed

KeepsOthers ==
    run # "idle" =>
        /\ qMarket = "other" => qMarket' = "other"
        /\ power.own = "other" => power' = power
        /\ pldb \in {"same", "custom"} => pldb' = pldb

OthersKept == [][KeepsOthers]_vars

\* Whenever no run runs and the installer's copy isn't whole, the pdd-kit command is gone too: uninstall removes the command before the copy, so no command is left that runs a copy it removed part of
CommandGoesFirst == run = "idle" /\ copy # "ours" => cmd = "none"
```

[`MCSetupProtocol.cfg:1-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/MCSetupProtocol.cfg#L1-L16)

```tla
\* Constants: two kills let a run that follows a killed run be killed too, so a run's end is checked after any two
\* stopped runs, in any order and at any step, with the person's changes between any two runs. Fixed is the current
\* protocol.
\* Fairness: none; every property is an invariant or a step property.
CONSTANTS
    MaxKills = 2
    Fixed = TRUE
SPECIFICATION Spec
INVARIANTS
    TypeOK
    SetupFinishes
    UninstallFinishes
    CommandGoesFirst
PROPERTIES
    OthersKept
CHECK_DEADLOCK TRUE
```

[`SetupProtocol.tla:331-339`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocol.tla#L331-L339)

```tla
UninstallCommand ==
    /\ run = "uninstall" /\ Step("c", "p")   \* synth: uninstall's step
    /\ cmd' = "none"   \* src: for (const file of now.files) rmSync(file, { force: true });
    /\ Frame("c") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, power, pldb, copy, tools, version, Running>>   \* synth: frame

UninstallCopyFiles ==
    /\ run = "uninstall" /\ Step("p", "p2")   \* synth: uninstall's step
    /\ copy' = IF copy = "ours" THEN "partial" ELSE copy   \* src: unlinkSync(path);
    /\ Frame("p") /\ UNCHANGED <<mem, rec, recFile, qMarket, qPlugin, power, pldb, cmd, tools, version, Running>>   \* synth: frame
```

**Tests**

<details>
<summary>Scenario: TLC checks CommandGoesFirst over every behavior of the model with up to two killed runs</summary>

```gherkin
@test @checked @CommandGoesFirst
Scenario: TLC checks CommandGoesFirst over every behavior of the model with up to two killed runs
  Given up to two killed runs, at any step and in any order, and the person's changes between runs
  When  TLC explores all 380,672 reachable states (MCSetupProtocol.cfg)
  Then  CommandGoesFirst holds in every behavior
```

</details>

<details>
<summary>Scenario: CommandGoesFirst rejects a broken protocol's behavior: no run, the installer's copy gone and the pdd-kit command left</summary>

```gherkin
@test @refuted @RefutedSpecCommandAfterCopy
Scenario: CommandGoesFirst rejects a broken protocol's behavior: no run, the installer's copy gone and the pdd-kit command left
  Given no run, the installer's copy gone and the pdd-kit command left
  When  TLC checks CommandGoesFirst on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
