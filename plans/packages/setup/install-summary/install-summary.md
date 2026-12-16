Status: ready to prove

# `installSummary` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `TypeScript`, `LemmaScript`, `CLI` |

# Summary

- **What it does:** Names configured agents and suggests a first prompt, or explains how to set up an agent.
- **Entrypoints:**
  - `installSummary`: Names configured agents and suggests a first prompt, or explains how to set up an agent.

[Module](__plan__.md) · [Research](../../../../research/packages/setup/install-summary/install-summary.md) · [Proof strategy](../../../../research/packages/setup/install-summary/install-summary.md#proof-strategy) · [Source](../../../../packages/setup/src/install-summary.ts)

**Conditions and security:** Use only configured agents and the actions supplied for them. The summary does not establish installation success.

## Decisions

The requested behavior is in [#669](https://github.com/githubnext/pdd-kit/issues/669). Setup supplies the version, successful agent names and matching actions. Tests cover agent discovery, warning delivery and shell output, not the proof.

# Entrypoints

## 1. [`installSummary`](https://github.com/githubnext/pdd-kit/blob/5ae2531956aa3e66903f0b5d93e4027dae35b364/packages/setup/src/install-summary.ts#L1-L7)

- **Description:** Names configured agents and suggests a first prompt, or explains how to set up an agent.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`install-summary.ts:1-7`](https://github.com/githubnext/pdd-kit/blob/5ae2531956aa3e66903f0b5d93e4027dae35b364/packages/setup/src/install-summary.ts#L1-L7)

```typescript
export function installSummary(version: string, names: string, actions: string[]): string {
  // Without a configured agent, the installer explains how to run setup instead of suggesting a first prompt
  //@ ensures names === "" ==> \result === "PDD Kit " + version + " installed.\n\nInstall a supported coding agent, then run pdd-kit setup.\n"
  // With one or two actions, the installer names the configured agents and offers their actions before the first prompt
  //@ ensures names !== "" && actions.length > 0 && actions.length <= 2 ==> \result === "PDD Kit " + version + " installed for " + names + ".\n\nIn your project folder, " + actions.join(" or ") + ".\nThen ask your agent: “Verify my codebase.”\n"
  // With more than two actions or no specific action, the installer gives one restart instruction before the first prompt
  //@ ensures names !== "" && (actions.length === 0 || actions.length > 2) ==> \result === "PDD Kit " + version + " installed for " + names + ".\n\nIn your project folder, restart your preferred agent.\nThen ask your agent: “Verify my codebase.”\n"
```

</details>

### Invariants

<details>
<summary>Without a configured agent, the installer explains how to run setup instead of suggesting a first prompt</summary>

```mermaid
flowchart LR
    A["Any agent?"] --> B["No"] --> C["Run setup"]
```

**Caption:** No agent means no verification prompt.

**Formal spec**

[`install-summary.ts:1-7`](https://github.com/githubnext/pdd-kit/blob/5ae2531956aa3e66903f0b5d93e4027dae35b364/packages/setup/src/install-summary.ts#L1-L7)

```typescript
export function installSummary(version: string, names: string, actions: string[]): string {
  // Without a configured agent, the installer explains how to run setup instead of suggesting a first prompt
  //@ ensures names === "" ==> \result === "PDD Kit " + version + " installed.\n\nInstall a supported coding agent, then run pdd-kit setup.\n"
  //@ ensures names !== "" && actions.length > 0 && actions.length <= 2 ==> \result === "PDD Kit " + version + " installed for " + names + ".\n\nIn your project folder, " + actions.join(" or ") + ".\nThen ask your agent: “Verify my codebase.”\n"
  //@ ensures names !== "" && (actions.length === 0 || actions.length > 2) ==> \result === "PDD Kit " + version + " installed for " + names + ".\n\nIn your project folder, restart your preferred agent.\nThen ask your agent: “Verify my codebase.”\n"
```

**Tests**

<details>
<summary>Scenario: no agents</summary>

```gherkin
@test @proved @spotNoAgents
Scenario: no agents
  Given the installer found no agents
  When installSummary formats the message
  Then the message ends with pdd-kit setup
```

</details>

<details>
<summary>Scenario: reject an unusable prompt</summary>

```gherkin
@test @refuted @refuteNoAgents
Scenario: reject an unusable prompt
  Given no agents were configured
  When installSummary formats the message
  Then the first prompt alone is rejected
```

</details>

</details>

<details>
<summary>With one or two actions, the installer names the configured agents and offers their actions before the first prompt</summary>

```mermaid
flowchart LR
    A["Two actions"] --> B["Offer both"] --> C["Ask the agent"]
```

**Caption:** One or two actions fit on one line.

**Formal spec**

[`install-summary.ts:1-7`](https://github.com/githubnext/pdd-kit/blob/5ae2531956aa3e66903f0b5d93e4027dae35b364/packages/setup/src/install-summary.ts#L1-L7)

```typescript
export function installSummary(version: string, names: string, actions: string[]): string {
  //@ ensures names === "" ==> \result === "PDD Kit " + version + " installed.\n\nInstall a supported coding agent, then run pdd-kit setup.\n"
  // With one or two actions, the installer names the configured agents and offers their actions before the first prompt
  //@ ensures names !== "" && actions.length > 0 && actions.length <= 2 ==> \result === "PDD Kit " + version + " installed for " + names + ".\n\nIn your project folder, " + actions.join(" or ") + ".\nThen ask your agent: “Verify my codebase.”\n"
  //@ ensures names !== "" && (actions.length === 0 || actions.length > 2) ==> \result === "PDD Kit " + version + " installed for " + names + ".\n\nIn your project folder, restart your preferred agent.\nThen ask your agent: “Verify my codebase.”\n"
```

**Tests**

<details>
<summary>Scenario: one configured agent</summary>

```gherkin
@test @proved @spotOneAgent
Scenario: one configured agent
  Given only Codex was configured
  When installSummary formats the message
  Then the message names Codex and asks you to restart it before the first prompt
```

</details>

<details>
<summary>Scenario: two supported agents</summary>

```gherkin
@test @proved @spotTwoAgents
Scenario: two supported agents
  Given Atomic and Claude Code were configured
  When installSummary formats the message
  Then the message offers a new Atomic session or a Claude Code restart before the first prompt
```

</details>

</details>

<details>
<summary>With more than two actions or no specific action, the installer gives one restart instruction before the first prompt</summary>

```mermaid
flowchart LR
    A["Three actions"] --> B["One restart"] --> C["Ask the agent"]
```

**Caption:** Long lists of actions become one restart instruction.

**Formal spec**

[`install-summary.ts:1-7`](https://github.com/githubnext/pdd-kit/blob/5ae2531956aa3e66903f0b5d93e4027dae35b364/packages/setup/src/install-summary.ts#L1-L7)

```typescript
export function installSummary(version: string, names: string, actions: string[]): string {
  //@ ensures names === "" ==> \result === "PDD Kit " + version + " installed.\n\nInstall a supported coding agent, then run pdd-kit setup.\n"
  //@ ensures names !== "" && actions.length > 0 && actions.length <= 2 ==> \result === "PDD Kit " + version + " installed for " + names + ".\n\nIn your project folder, " + actions.join(" or ") + ".\nThen ask your agent: “Verify my codebase.”\n"
  // With more than two actions or no specific action, the installer gives one restart instruction before the first prompt
  //@ ensures names !== "" && (actions.length === 0 || actions.length > 2) ==> \result === "PDD Kit " + version + " installed for " + names + ".\n\nIn your project folder, restart your preferred agent.\nThen ask your agent: “Verify my codebase.”\n"
```

**Tests**

<details>
<summary>Scenario: a configured agent without an action</summary>

```gherkin
@test @proved @spotNoActions
Scenario: a configured agent without an action
  Given Codex is named without instructions
  When installSummary formats the message
  Then the message suggests restarting the preferred agent before the prompt
```

</details>

<details>
<summary>Scenario: many agents</summary>

```gherkin
@test @proved @spotManyAgents
Scenario: many agents
  Given Atomic, Pi and Codex were configured
  When installSummary formats the message
  Then the message names all three and suggests restarting the preferred agent before the prompt
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Messages

**Action**:
One instruction for starting an agent. The version and names come from setup.
_Avoid_: user response

**Result**:
The exact message that installSummary returns.
_Avoid_: rendered terminal

## Relationships

- The caller supplies the inputs and displays the result.

## Flagged ambiguities

- The function produces text. It does not change the state of the caller.

## Trusted Computing Base

**Translation** *(assumed)*:
LemmaScript translates plain strings and dense arrays faithfully for these inputs. Built-ins are unchanged. → [installSummary](https://github.com/githubnext/pdd-kit/blob/5ae2531956aa3e66903f0b5d93e4027dae35b364/packages/setup/src/install-summary.ts#L1-L7)

**Inputs and output** *(assumed)*:
Setup supplies the version, successful agent names and matching actions. Tests cover agent discovery, warning delivery and shell output, not the proof. → [installSummary](https://github.com/githubnext/pdd-kit/blob/5ae2531956aa3e66903f0b5d93e4027dae35b364/packages/setup/src/install-summary.ts#L1-L7)

</details>
