# One operation plan

Use this skeleton once per caller-visible entrypoint, alongside its [research page and module indexes](layout.md).
Replace the placeholders from the code, contracts, check results and engineer's own words. Keep only the applicable
formal groups, tests and decisions. Repeat the invariant fold for every functional and security guarantee. Include
an adversarial scenario for each security guarantee. Keep diagrams inline and preserve every human contribution.
[Sections](sections.md) shows worked examples.

For a shared Glossary, put the whole `# Glossary` section in the owning module's `glossary.md`. On each plan
page retain the `# Glossary` heading and replace the fold with relative links such as `[Glossary](../glossary.md)`,
one per line. Keep local terms inline instead if no other operation needs them.

````markdown
Status: draft

# <Plan title>

| Author(s)  | Tags                    |
| ---------- | ----------------------- |
| <author>   | `<tag>`, `<tag>`, …     |

# Summary

- **What it does:** <one line: what the code does for its callers, in their words>
- **Entrypoints:**
  - <entrypoint exactly as the heading writes it, links as code spans>: <its description, word for word>

[Plan](__plan__.md) · [Research](<relative path to research>) · [Proof strategy](<relative path to research>#proof-strategy)

<a compact system diagram: caller, entrypoint, decision, effects and visible outcomes>

**Caption:** <what this path guarantees and where the guarantee stops>

<Scope, preconditions, postconditions, observable effects and security boundaries. Link shared evidence and definitions.>

## Decisions

- **<Question>** <Options and consequences.> **Answer:** <Choice and chat link.>

# Entrypoints

## 1. `<entrypoint as its caller sees it>` → [`<function>`](<permalink to the function's lines at its commit>)

- **Description:** <one sentence, ending with a period: what this entrypoint does for its caller, in their words>

### Formal Spec

<details>
<summary>Formal spec</summary>

[`<file>:<a>-<b>`](<permalink to the lines at their commit>)

```<language>
<signature>
    // <an invariant of this entrypoint, word for word>
    <clause>
    // <another invariant of this entrypoint, word for word>
    <clause>
```

</details>

### Formal Model

<details>
<summary>Formal model</summary>

[`<file>:<a>-<b>`](<permalink to the lines at their commit>)

```<language>
<the model's statement of each invariant, its comment that invariant word for word>
```

</details>

### Invariants

<details>
<summary><the invariant as one plain sentence, at most 200 characters></summary>

<a diagram that shows this invariant best: any kind, chosen for its rule>

**Caption:** <what it shows and the one thing to notice; each color it uses, in plain words>

**Formal spec**

[`<file>:<a>-<b>`](<permalink to the lines at their commit>)

```<language>
<signature>
    // <this invariant, word for word>
    <the clause that states it>
    <the other clauses, without their comments>
```

[`<file>:<a>-<b>`](<permalink to the lines at their commit>)

```<language>
<a helper's contract, only when the entrypoint's contract or a test here relies on it, this invariant's comment alone>
```

[`<file>:<a>-<b>`](<permalink to the lines at their commit>)

```<language>
<each spec function or lemma this invariant uses: the clauses it is about, "..." for the rest>
```

**Formal model**

[`<file>:<a>-<b>`](<permalink to the lines at their commit>)

```<language>
<the model's statement of this invariant, its comment this invariant word for word, and the definitions it needs>
```

**Tests**

<details>
<summary>Scenario: <a concrete example, named in plain words></summary>

```gherkin
@test @<evidence> @<the test's function name>
Scenario: <a concrete example, named in plain words>
  Given <real starting values>
  When  <the action>
  Then  <the result the invariant forces>
```

</details>

<details>
<summary>Scenario: <a computer use test, named in plain words></summary>

```gherkin
@<the test's tool> @<evidence>
Scenario: <a computer use test, named in plain words>
  Given <real starting values>
  When  <the action>
  Then  <what the screen shows>
```

<its storyboard: its screenshots, or a Mermaid flow of its steps until it runs>

**Caption:** <what the steps show, in plain words>

</details>

Still open: <a question about this invariant, if there is one>. Until someone answers, the plan assumes <answer>.

</details>

<the next invariant's fold; one with no contract or model anywhere holds its diagram and **Tests**>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## <Term cluster>

**<Term>**:
<One or two sentences on what it IS, using other glossary terms in **bold**, at the level of the domain.>
_Avoid_: <other words for the same thing>

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal spec** or **formal model**.
_Avoid_: property, guarantee, promise

**Test**:
One concrete example of an **invariant**, with real values, checked against a **formal spec**, a **formal model**, or the running app.
_Avoid_: SPOT

**Formal spec**:
The contract written on the code itself and proven against it.

**Formal model**:
A description of the code's behaviour in a modelling language, checked in place of the code.

## Relationships

- <A **term** relates to many/one **term** …>

## Flagged ambiguities

- "<word>" meant both <X> and <Y>. Settled: <which term means what>.

## Trusted Computing Base

**<Trusted piece>** *(assumed)*:
<What the proofs assume about it, in plain words.> → [`<file>:<a>-<b>`](<permalink to its contract at its commit>)

</details>
````
