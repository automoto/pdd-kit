# How the words read

Part of the [create-plan-artifact](../SKILL.md) skill: how every sentence of a plan, and of an answer about a
spec, reads. State scope and decisions in the operation plan. Keep the evidence and reasoning in the linked
research page. Each sentence should help the engineer judge the guarantee.

## The reader

Write for an engineer who knows the language and the platform, and is new to the product's domain, this
codebase's files, names and tables, how the plan was made, and maybe formal methods. They
review the plan weeks later, often skimming, often in a second language. A useful test: could they explain
each invariant to a colleague after one read of its fold, its title, its Gherkin and its formal spec, opening the
Glossary for a name, without opening a file?

## Simplified Technical English

The words follow ASD-STE100 Simplified Technical English, the standard aerospace manuals use so readers
act correctly on the first read. Code names are its "technical names", formal terms its "technical words".
Apply it strictly: each extra word is one more place to misread a condition.

| Rule | Why |
| --- | --- |
| One fact a sentence. | Two facts joined by "and" or a comma hide which one the "unless" belongs to. |
| At most 25 words a sentence (20 for an instruction). | Long sentences hide the "unless". |
| At most six sentences a paragraph, usually one to three. | Skimming readers stop at walls of text. |
| Active voice, naming who acts. | "`check_limit` refuses the request" says where to look; "the request is refused" doesn't. |
| Present tense for what code does. | "The parser rejects an empty line" is a fact the reader can test. |
| One word for one thing, everywhere, and one meaning for each word. | "The handler", then "the endpoint", then "the route" reads as three things. |
| The most specific word: "refuses", "deletes", "returns 404", rather than "handles" or "processes". | A vague verb leaves the reader to guess the effect. |
| Noun clusters of three words at most. | "upload size limit check failure path" makes the reader guess. |
| Keep "the", "a", "that", "because". | Telegraphic text is shorter but slower to read. |
| Only words that carry meaning: cut "note that", "basically", "in order to", "it is important to". | Filler costs a read and says nothing. |

Concise means complete in fewer words. Every condition, bound and failure case stays when you meet a limit;
a title too long to hold them all becomes two invariants. Before you hand the plan back, find each sentence
over 25 words and split it where it says "and", "which", "so" or a semicolon: that is where its second
fact starts.

## Effect first

The Summary's bullets and each invariant's title open with what a user, a caller or the stored data sees: "A
refund larger than what is left is refused, and the charge is unchanged", rather than "`issue_refund` checks the
cap". The Summary's Entrypoints bullet is the place for the code's names, each written as its heading writes it,
then the entrypoint's Description word for word: one sentence on what it does for its caller ("The support page
refunds part of a charge.").
For a bug fix, the title states the fixed behavior. A Gherkin scenario gives one concrete example with real
values: the example is the picture, the title names the pattern in it. The comment above the clause that states an
invariant is its title, word for word, so the formal spec says it in the same words
([sections.md](sections.md#the-invariants-own-words)).

## A caption under every figure

A caption says what a diagram or a picture shows and the one thing to notice, in one or two sentences with real
values, and names each color it uses: `**Caption:** One renewal of a loan due on day 10, top to bottom: it is
checked, then due on day 24. Green: proven with Verus.` The reader understands the figure from its caption alone.

## Use the code's own names

Call each thing by the name the code uses: the type, field, column, route or parameter. If the request
body has a list called `entries`, the plan says `entries`, rather than "rows" or "records". The reader checks the
plan against the code, and every synonym makes them map two vocabularies. The same goes for actions:
"`coalesce_entries` adds the `entries` with the same `sensor_id` together".

## Every name in the Glossary

Each function, type, file, table, library or domain term the reader hasn't seen gets a Glossary entry: what
it IS, with a value, and the words to avoid for it:

```markdown
**Lease**:
A lock on a **job** that expires by itself; a lease of 30 seconds keeps other **workers** off the job.
_Avoid_: claim, hold
```

A spec function or predicate is a name too, and the easiest to leave unexplained, since its definition sits
in a fold: its entry says what it promises, with a sample value. A name gets an entry when the reader needs it
to judge a promise. Refer to another plan by what it covers, with a link, so the reader can follow it.

## Show a small real value

Show a data concept by a small value with realistic content and only the fields the promise uses, in a
Gherkin line or a Glossary entry:

```json
{ "entries": [ { "sensor_id": "s-17", "value": 2 } ] }
```

A definition ("a batch has one or more entries…") moves the jargon to new words; a value teaches it.

## Words before notation

A title or a Gherkin line says each case in words ("two entries for the same sensor, with values 2 and −1"),
and uses notation only after the reader was shown it: `A×2`, tuples, arrows between names, set notation, `·`
and `⊆` all need that first. Write a call and its result as a sentence: "`parse_size("2k")` returns `2048`".
Every invariant opens with a diagram of its rule, in place of a chain of arrows or a numbered list of steps. Pick the
kind by what the rule is about: a state machine for moves between states, a sequence for a request and its reply, a
flowchart with a diamond for "only when", two subgraphs for a before and after, or any other kind that shows it
better ([sections.md](sections.md#an-invariants-diagram)).

## Point to code so the reader knows what is there

A reference gives the file and the lines as a Markdown link with line anchors (`#L48`), right above the code
it shows, at the commit the lines come from ([sections.md](sections.md#links-to-code)). Copy the line numbers from
the file at that commit as you read it now, since an older plan, a summary or memory may point elsewhere: a link to
the wrong lines sends the reviewer to the wrong code.

## Formal words: few, each in the Glossary

Use a formal word only when a promise needs it, and give it a Glossary entry. Prefer the plain phrase in a
title: "the caller must pass a list that is not empty" before "precondition". Say "formally verified" or
"empirically verified" (or "tested") in place of "verified" alone.

Every plan has a few such words, often first met in the folds and tests: the checker ("the tool that checks the code against
its contract for every input"), test (an example a check runs on, such as one the checker proves from the spec alone), trusted
(taken as given, unchecked), `requires` and `ensures` (what a caller must make true; what the function
promises), and the build (the step that writes the code and the proofs this plan specifies). Each has an entry, first in the Glossary, and so does each keyword, operator,
attribute, wrapper type and named result the plan's formal text uses that the language lacks:

| Notation | Means |
| --- | --- |
| `-> (r: Result<…>)` | names the result `r`, so the contract can talk about it |
| `old(account)` | `account` as it was when the call started |
| `a ==> b` | if `a` holds, then `b` holds |
| `forall\|i: int\| 0 <= i < n ==> …` | for every whole number `i` from 0 to n − 1 |
| `open spec fn` | a function only the checker evaluates; it never runs |

## Before and after

These invented examples come from different kinds of code; they show the rules, not any project.

**An invariant's title.**

> Before: "spot_neg_row: [u×2, u×-1] → Err", with a paragraph explaining the check order below it.
>
> After: the fold titled "A file with any row of 0 or fewer bytes is refused, and no stored usage changes",
> holding its formal spec and its tests, with no paragraph.

**A test as a scenario.**

> Before: `Scenario: spot_neg_row / Given [u×2, u×-1] / When import / Then Err`
>
> After:
>
> ```gherkin
> @test @proved @spot_neg_row
> Scenario: a file with a negative bytes row is refused and nothing changes
>   Given user u-9 has 100 bytes stored
>   When  import_usage reads the rows (u-9, 2) and (u-9, -1)
>   Then  it refuses the file
>   And   u-9 still has 100 bytes stored
> ```

**A contract that names a predicate.**

> Before: the contract `ensures settle_post(*old(account), *account, amount, r)`, then "the next section
> states what this promises."
>
> After: show the linked signature, contract and predicate under `**Formal spec**`. Define the predicate in the Glossary:
>
> **`settle_post`**:
> The result of a **settlement**: with 50 available, `settle(30)` leaves 20.
> With the same balance, `settle(60)` returns `Insufficient` and leaves 50.

**A trusted piece.**

> Before: "The wrapper is trusted to pass the value through untouched."
>
> After: quote the contract in the invariant's formal spec. Link it from the Glossary's Trusted Computing Base:
>
> ```markdown
> **Reply writer** *(assumed)*:
> Sends the **reply** it is given, byte for byte, and changes nothing else. → [`net.rs:40-46`](https://github.com/<owner>/<repo>/blob/<commit>/src/net.rs#L40-L46)
> ```

**The Summary and one invariant.**

> Before: the quota rule shows all four responses to `POST /jobs`. Its test queues a job instead of checking the refusal.
>
> After: put all four responses in the Summary.

```mermaid
flowchart LR
    post["POST /jobs"] -->|Not signed in| auth["401: refused"]
    post -->|Signed in| quota{"Jobs queued?"}
    quota -->|5| full["429: refused"]
    quota -->|Fewer than 5| save["Save the job"]
    save -->|Saved| queued["202: queued"]
    save -->|Failed| error["500: save failed"]
```

**Caption:** `POST /jobs` returns 401 without sign-in and 429 at the limit of 5 queued jobs.
Otherwise it returns 202 after queuing the job or 500 if the save fails.

In the quota fold, show only the refusal. This example has a planned integration test and no formal contract.

````markdown
<details>
<summary>POST /jobs returns 429 when a signed-in user already has 5 jobs queued</summary>

```mermaid
flowchart LR
    user["Signed in, 5 jobs queued"] -->|POST /jobs| reply["429: refused"]
```

**Caption:** With 5 jobs queued, a signed-in user gets 429 for the sixth job.

**Tests**

<details>
<summary>Scenario: the service refuses a sixth job</summary>

```gherkin
@integration @planned
Scenario: the service refuses a sixth job
  Given a signed-in user has 5 jobs queued
  When  the user submits another job with POST /jobs
  Then  the service returns 429
```

</details>

</details>
````

## Read it as a newcomer before you hand it back

Read the Summary, every heading and title, and every Gherkin line once, as the engineer above. Each place they would stop has
one fix:

| Stop | Fix |
| --- | --- |
| A name with no Glossary entry | Add its entry, with a value. |
| A title that needs a paragraph to make sense | Rewrite the title, or split the invariant. |
| An explanation in an invariant fold | State its guarantee in the title or a Gherkin line. Move definitions to the Glossary and reasoning to research. |
| A thing named by its role ("the shared crate") | Its name or path, and a Glossary entry. |
| A term of art or a process word | A plain word, or a Glossary entry. |
| A sentence read twice | Split it: one fact, at most 25 words. |

## Check the words

1. Is every domain term in the Glossary with a value, or replaced by the code's name?
2. Do the Summary, each Description and each invariant's title open with what a caller or user sees, and does the
   Summary's Entrypoints bullet name each entrypoint as its heading does, with its Description word for word?
3. Is every name called by one name only, everywhere?
4. Is there notation or an arrow chain in a title or a Gherkin line that the reader wasn't shown in words?
5. Does every line reference link the file and lines, right above the code it shows?
6. Does each sentence state one fact in at most 25 words (20 for an instruction), each paragraph six
   sentences at most, and each noun cluster three words at most?
7. Is the passive voice hiding who acts, or a vague verb hiding the effect?
8. Is each formal word needed, and in the Glossary?
9. Is there filler to cut without losing a condition?
10. Does every invariant open with a diagram of any kind that shows its rule best, in place of a chain of arrows or a
    numbered list?
11. Does every figure have its caption, naming its colors in plain words?
