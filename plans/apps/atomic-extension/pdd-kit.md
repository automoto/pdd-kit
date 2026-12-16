Status: draft

# `pdd-kit-atomic` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Connects PDD Kit to an Atomic session using the same search, skills and paper server as the other adapters.
- **Entrypoints:**
  - `pdd-kit-atomic` → `pddKit`, `distinctNames`, `firstSet`: Connects PDD Kit to an Atomic session using the same search, skills and paper server as the other adapters.

[Module](__plan__.md) · [Research](../../../research/apps/atomic-extension/pdd-kit.md) · [Proof strategy](../../../research/apps/atomic-extension/pdd-kit.md#proof-strategy) · [Source](../../../apps/atomic-extension/index.ts)

[PDD Kit scope and limits](../../../research/verification-scope.md)

**Conditions and security:** Register tools and skills for the session. A project-local executable must not displace the selected runtime.

Related operations: [`pdd-kit-pi`](../pi-extension/pdd-kit.md), [`OpenCode plugin`](../opencode-plugin/pdd-kit.md), [`Amp plugin`](../amp-plugin/pdd-kit.md), [`session-env.mjs`](../claude-code-plugin/scripts/session-env.md), [`pdd-kit-mcp`](../claude-code-plugin/scripts/pdd-kit-mcp.md), [`sessionEnvironment`](../../packages/core/session/session-environment.md).

## Decisions

[Review: PDD Kit](../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit-atomic` → [`pddKit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/atomic-extension/index.ts#L40-L93), [`distinctNames`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/agent-variable-rules.ts#L26-L33), `firstSet`

- **Description:** Connects PDD Kit to an Atomic session using the same search, skills and paper server as the other adapters.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`agent-variable-rules.ts:26-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/agent-variable-rules.ts#L26-L33)

```typescript
/** Each of `names` once, at its first place, in their order: the variable list the generator writes. */
export function distinctNames(names: string[]): string[] {
  //@ type k nat
  // The generator lists each plugin's variable once, in the plugins' order
  //@ ensures \result === firstPlaces(names, names.length)
  // Note: the list holds each name once, and every name it was given.
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < \result.length ==> \result[i] !== \result[j]))
  //@ ensures forall(k: nat, k < names.length ==> \result.includes(names[k]))
```

[`agent-variable-rules.ts:47-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/agent-variable-rules.ts#L47-L52)

```typescript
/** The first of `values` that isn't empty, or `fallback` when every one is: the reference rule the launchers follow. */
export function firstSet(values: string[], fallback: string): string {
  //@ type k nat
  // The reference rule takes the first agent variable set to a non-empty value, in the list's order, and the fallback when none is
  //@ ensures forall(k: nat, k < values.length && values[k] !== "" && forall(j: nat, j < k ==> values[j] === "") ==> \result === values[k])
  //@ ensures forall(j: nat, j < values.length ==> values[j] === "") ==> \result === fallback
```

</details>

### Invariants

<details>
<summary>After session start, a session's shell finds the pdd-kit command</summary>

```mermaid
flowchart LR
    start["session_start"] --> env["sessionEnvironment"] --> path["PATH: verus, pdd-kit bin, then the rest"] --> shell["pdd-kit tool backend runs"]
```

**Caption:** Session start puts sessionEnvironment's folders first on PATH, so the shell finds pdd-kit.

**Tests**

<details>
<summary>Scenario: a session's shell finds the pdd-kit command after session start</summary>

```gherkin
@integration @passed
Scenario: a session's shell finds the pdd-kit command after session start
  Given the Atomic extension loaded
  When  a session starts and its shell runs pdd-kit
  Then  the command runs
```

</details>

<details>
<summary>Scenario: the session-start hook appends pdd-kit tool env's exports to the agent's env file</summary>

```gherkin
@integration @passed
Scenario: the session-start hook appends pdd-kit tool env's exports to the agent's env file
  Given Claude Code's session-start hook
  When  a session starts
  Then  the env file holds pdd-kit tool env's export lines
```

</details>

<details>
<summary>Scenario: OpenCode 1: the shell gets pdd-kit first on PATH, once</summary>

```gherkin
@integration @passed
Scenario: OpenCode 1: the shell gets pdd-kit first on PATH, once
  Given the OpenCode plugin loaded
  When  a shell starts for the session
  Then  pdd-kit's folder comes first on PATH, once
```

</details>

</details>

<details>
<summary>The extensions offer every PDD Kit skill, except one already installed for all agents in ~/.agents/skills</summary>

```mermaid
flowchart LR
    skills["pdd-plan, verus, tla"] --> there{"already in ~/.agents/skills?"}
    there -- "verus: yes" --> skip["not offered twice"]
    there -- "pdd-plan, tla: no" --> offer["offered"]
```

**Caption:** A skill the installer already put in ~/.agents/skills isn't offered a second time.

**Tests**

<details>
<summary>Scenario: offers every PDD Kit skill, except one already installed for all agents</summary>

```gherkin
@integration @passed
Scenario: offers every PDD Kit skill, except one already installed for all agents
  Given verus installed in ~/.agents/skills
  When  the extension lists its skills
  Then  it offers every skill but verus
```

</details>

<details>
<summary>Scenario: every core skill is registered from the plugin's own skills folder, and nothing is written at load</summary>

```gherkin
@integration @passed
Scenario: every core skill is registered from the plugin's own skills folder, and nothing is written at load
  Given the Amp plugin
  When  it loads
  Then  it registers every core skill from its own skills folder
  And   it writes nothing
```

</details>

<details>
<summary>Scenario: OpenCode 2: setup registers ast_grep with the core's parameters, every core skill, pldb and the PATH hook</summary>

```gherkin
@integration @passed
Scenario: OpenCode 2: setup registers ast_grep with the core's parameters, every core skill, pldb and the PATH hook
  Given the OpenCode 2 plugin
  When  setup runs
  Then  it registers every core skill and pldb
```

</details>

</details>

<details>
<summary>The extensions offer the pldb research-paper server the core names</summary>

```mermaid
flowchart LR
    core["pldbServer: https://pldb.kirancodes.me/mcp"] --> ext["registerMcpServer"] --> agent["the agent lists pldb"]
```

**Caption:** The server the core names is the one each session gets.

**Tests**

<details>
<summary>Scenario: the package offers the research-paper server the core names</summary>

```gherkin
@integration @passed
Scenario: the package offers the research-paper server the core names
  Given the Atomic extension loaded
  When  it registers MCP servers
  Then  it registers pldb at the core's URL
```

</details>

<details>
<summary>Scenario: OpenCode 1: the config hook adds the skills folder and pldb, once, and keeps the person's own pldb</summary>

```gherkin
@integration @passed
Scenario: OpenCode 1: the config hook adds the skills folder and pldb, once, and keeps the person's own pldb
  Given the OpenCode plugin
  When  its config hook runs
  Then  it adds pldb at the core's URL, once
  And   it keeps a pldb the person already has
```

</details>

</details>

<details>
<summary>The MCP start script runs Node only from an absolute PATH folder, never from the project folder or a relative PATH entry</summary>

```mermaid
flowchart LR
    path["PATH = .:/usr/bin"] --> pick{"absolute folder with node?"}
    pick -- ". : no" --> skip["skipped"]
    pick -- "/usr/bin: yes" --> run["runs /usr/bin/node"]
```

**Caption:** A node in the project folder is never run; the first absolute folder's node is.

**Tests**

<details>
<summary>Scenario: the MCP start script runs the launcher with the Node in the first absolute PATH folder that has one, whatever its name holds, never a node from the project folder or a relative PATH entry</summary>

```gherkin
@integration @passed
Scenario: the MCP start script runs the launcher with the Node in the first absolute PATH folder that has one, whatever its name holds, never a node from the project folder or a relative PATH entry
  Given a node in the project folder and one in /usr/bin
  When  the MCP start script runs
  Then  it runs /usr/bin/node
```

</details>

</details>

<details>
<summary>The generator lists each plugin's variable once, in the plugins' order</summary>

```mermaid
flowchart LR
  A["CLAUDE_PROJECT_DIR, COPILOT_SESSION_CWD"] --> A1["both, in that order"]
  B["CLAUDE_ENV_FILE twice"] --> B1["CLAUDE_ENV_FILE once"]
  C["A, B, A, C"] --> C1["A, B, C"]
```

**Caption:** distinctNames keeps the plugins' order, lists a shared variable once, and keeps a repeated name at its first place. Value domain: the rules only compare whole strings with each other and with the empty string, and never read a length or an index of one, so the proof's Unicode characters and Node's UTF-16 agree on every well-formed string. An environment value can hold a lone surrogate on Windows, which no Lean string can; packages/core/test/agent-variable-rules-domain.test.ts checks both rules in Node over 11,111 lists with lone and reversed surrogates and astral characters, against their contracts and against the code they replace (the generator's Set and the launchers' find(Boolean)). The committed test: [`agent-variable-rules-domain.test.ts:1-49`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/agent-variable-rules-domain.test.ts#L1-L49).

**Formal spec**

[`agent-variable-rules.ts:26-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/agent-variable-rules.ts#L26-L33)

```typescript
/** Each of `names` once, at its first place, in their order: the variable list the generator writes. */
export function distinctNames(names: string[]): string[] {
  //@ type k nat
  // The generator lists each plugin's variable once, in the plugins' order
  //@ ensures \result === firstPlaces(names, names.length)
  // Note: the list holds each name once, and every name it was given.
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < \result.length ==> \result[i] !== \result[j]))
  //@ ensures forall(k: nat, k < names.length ==> \result.includes(names[k]))
```

[`agent-variable-rules.ts:13-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/agent-variable-rules.ts#L13-L24)

```typescript
/** `names`' first `n` entries, each name kept at its first place only. */
//@ pure
export function firstPlaces(names: string[], n: number): string[] {
  //@ type n nat
  //@ requires n <= names.length
  //@ decreases n
  if (n === 0) return [];
  const before = firstPlaces(names, n - 1);
  const name = names[n - 1]!;
  if (before.includes(name)) return before;
  return before.concat([name]);
}
```

**Tests**

<details>
<summary>Scenario: spotDistinctKeepsOrder</summary>

```gherkin
@test @proved @spotDistinctKeepsOrder
Scenario: spotDistinctKeepsOrder
  Given the variables CLAUDE_PROJECT_DIR and COPILOT_SESSION_CWD, in that order
  When  the generator lists them
  Then  the list is CLAUDE_PROJECT_DIR, COPILOT_SESSION_CWD
```

</details>

<details>
<summary>Scenario: spotDistinctSharedOnce</summary>

```gherkin
@test @proved @spotDistinctSharedOnce
Scenario: spotDistinctSharedOnce
  Given two plugins that both name CLAUDE_ENV_FILE
  When  the generator lists them
  Then  the list is CLAUDE_ENV_FILE, once
```

</details>

<details>
<summary>Scenario: spotDistinctFirstPlace</summary>

```gherkin
@test @proved @spotDistinctFirstPlace
Scenario: spotDistinctFirstPlace
  Given the names A, B, A, C
  When  the generator lists them
  Then  the list is A, B, C
```

</details>

<details>
<summary>Scenario: spotDistinctNone</summary>

```gherkin
@test @proved @spotDistinctNone
Scenario: spotDistinctNone
  Given no plugin names a variable
  When  the generator lists them
  Then  the list is empty
```

</details>

<details>
<summary>Scenario: refuteDistinctKeepsOrder</summary>

```gherkin
@test @refuted @refuteDistinctKeepsOrder
Scenario: refuteDistinctKeepsOrder
  Given the variables CLAUDE_PROJECT_DIR and COPILOT_SESSION_CWD, in that order
  When  the generator lists them
  Then  Lean can't prove the list is COPILOT_SESSION_CWD, CLAUDE_PROJECT_DIR
```

</details>

<details>
<summary>Scenario: refuteDistinctSharedOnce</summary>

```gherkin
@test @refuted @refuteDistinctSharedOnce
Scenario: refuteDistinctSharedOnce
  Given two plugins that both name CLAUDE_ENV_FILE
  When  the generator lists them
  Then  Lean can't prove CLAUDE_ENV_FILE is listed twice
```

</details>

<details>
<summary>Scenario: refuteDistinctFirstPlace</summary>

```gherkin
@test @refuted @refuteDistinctFirstPlace
Scenario: refuteDistinctFirstPlace
  Given the names A, B, A, C
  When  the generator lists them
  Then  Lean can't prove the list is B, A, C
```

</details>

<details>
<summary>Scenario: the launcher's table of agent variables comes from the plugin entries, in their order (run npm run sync:skill-copies after editing them)</summary>

```gherkin
@integration @passed
Scenario: the launcher's table of agent variables comes from the plugin entries, in their order (run npm run sync:skill-copies after editing them)
  Given the plugin entries in scripts/sync-skill-copies.ts
  When  the launcher's agent-variables.mjs is read
  Then  it is the generator's output, CLAUDE_PROJECT_DIR and COPILOT_SESSION_CWD, then CLAUDE_ENV_FILE
```

</details>

<details>
<summary>Scenario: every plugin ships the same launcher, start and hook scripts as apps/claude-code-plugin (run npm run sync:skill-copies after editing them)</summary>

```gherkin
@integration @passed
Scenario: every plugin ships the same launcher, start and hook scripts as apps/claude-code-plugin (run npm run sync:skill-copies after editing them)
  Given every plugin that ships the launcher
  When  its agent-variables.mjs, pdd-kit.mjs and session-env.mjs are compared with the source copy
  Then  each is byte for byte the same
```

</details>

</details>

<details>
<summary>The reference rule takes the first agent variable set to a non-empty value, in the list's order, and the fallback when none is</summary>

```mermaid
flowchart LR
  A["empty, /work/project"] --> A1["/work/project"]
  B["/a, /b"] --> B1["/a"]
  C["empty, empty"] --> C1["the fallback"]
  D["no variables"] --> D1["the fallback"]
```

**Caption:** firstSet skips an empty value, takes the first of two set ones, and falls back when every value is empty or none is given. Value domain: the rules only compare whole strings with each other and with the empty string, and never read a length or an index of one, so the proof's Unicode characters and Node's UTF-16 agree on every well-formed string. An environment value can hold a lone surrogate on Windows, which no Lean string can; packages/core/test/agent-variable-rules-domain.test.ts checks both rules in Node over 11,111 lists with lone and reversed surrogates and astral characters, against their contracts and against the code they replace (the generator's Set and the launchers' find(Boolean)). The committed test: [`agent-variable-rules-domain.test.ts:1-49`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/agent-variable-rules-domain.test.ts#L1-L49).

**Formal spec**

[`agent-variable-rules.ts:47-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/agent-variable-rules.ts#L47-L52)

```typescript
/** The first of `values` that isn't empty, or `fallback` when every one is: the reference rule the launchers follow. */
export function firstSet(values: string[], fallback: string): string {
  //@ type k nat
  // The reference rule takes the first agent variable set to a non-empty value, in the list's order, and the fallback when none is
  //@ ensures forall(k: nat, k < values.length && values[k] !== "" && forall(j: nat, j < k ==> values[j] === "") ==> \result === values[k])
  //@ ensures forall(j: nat, j < values.length ==> values[j] === "") ==> \result === fallback
```

**Tests**

<details>
<summary>Scenario: spotFirstSetSkipsEmpty</summary>

```gherkin
@test @proved @spotFirstSetSkipsEmpty
Scenario: spotFirstSetSkipsEmpty
  Given the values "" and /work/project, and the fallback /elsewhere
  When  the rule picks a value
  Then  it is /work/project
```

</details>

<details>
<summary>Scenario: spotFirstSetFirstWins</summary>

```gherkin
@test @proved @spotFirstSetFirstWins
Scenario: spotFirstSetFirstWins
  Given the values /a and /b, and the fallback /elsewhere
  When  the rule picks a value
  Then  it is /a
```

</details>

<details>
<summary>Scenario: spotFirstSetFallback</summary>

```gherkin
@test @proved @spotFirstSetFallback
Scenario: spotFirstSetFallback
  Given the values "" and "", and the fallback /elsewhere
  When  the rule picks a value
  Then  it is /elsewhere
```

</details>

<details>
<summary>Scenario: spotFirstSetNoVariables</summary>

```gherkin
@test @proved @spotFirstSetNoVariables
Scenario: spotFirstSetNoVariables
  Given no values, and the fallback /elsewhere
  When  the rule picks a value
  Then  it is /elsewhere
```

</details>

<details>
<summary>Scenario: refuteFirstSetSkipsEmpty</summary>

```gherkin
@test @refuted @refuteFirstSetSkipsEmpty
Scenario: refuteFirstSetSkipsEmpty
  Given the values "" and /work/project, and the fallback /elsewhere
  When  the rule picks a value
  Then  Lean can't prove it is the empty value
```

</details>

<details>
<summary>Scenario: refuteFirstSetFirstWins</summary>

```gherkin
@test @refuted @refuteFirstSetFirstWins
Scenario: refuteFirstSetFirstWins
  Given the values /a and /b, and the fallback /elsewhere
  When  the rule picks a value
  Then  Lean can't prove it is /b
```

</details>

<details>
<summary>Scenario: refuteFirstSetFallback</summary>

```gherkin
@test @refuted @refuteFirstSetFallback
Scenario: refuteFirstSetFallback
  Given the values "" and "", and the fallback /elsewhere
  When  the rule picks a value
  Then  Lean can't prove it is the empty value
```

</details>

<details>
<summary>Scenario: the launcher takes the project folder as the proved rule does: the first agent variable set to a non-empty value, else the folder it runs in</summary>

```gherkin
@integration @passed
Scenario: the launcher takes the project folder as the proved rule does: the first agent variable set to a non-empty value, else the folder it runs in
  Given CLAUDE_PROJECT_DIR and COPILOT_SESSION_CWD, each unset, empty or set to a folder
  When  pdd-kit.mjs is imported in each of the 9 environments
  Then  its project folder is firstSet of the two values, with the folder it runs in as the fallback
```

</details>

<details>
<summary>Scenario: the session hook writes to the env file the proved rule picks: the first of two set variables, and none when no variable is set</summary>

```gherkin
@integration @passed
Scenario: the session hook writes to the env file the proved rule picks: the first of two set variables, and none when no variable is set
  Given CLAUDE_ENV_FILE and a second agent's FAKE_AGENT_ENV_FILE, each unset, empty or set to a file
  When  session-env.mjs runs in each of the 9 environments
  Then  it writes the exports to exactly the file firstSet picks, and to no file when none is set
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
