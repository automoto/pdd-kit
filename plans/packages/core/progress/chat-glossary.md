[Module](__plan__.md)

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
The [round trip rule](chat-place/chat-reference.md#invariants) for decoded claims. Empty fields represent absent identifiers.
_Avoid_: byte equality

**QueryRules**:
The [acceptance rule](chat-place/parse-chat-reference.md#invariants) for the fixed header and short query. `bases` lists positions of claims, not calls.
_Avoid_: full URL grammar

**Closed**:
The [ordered positions](chat-place/chat-link-spans.md#invariants) of destination tokens immediately followed by a closing parenthesis.
_Avoid_: accepted references

**Offset**:
The [length](chat-place/chat-link-spans.md#invariants) of the tokens before one position. A or B includes the opener and occupies 53 units.
_Avoid_: token count

**LabelStart**:
The [offset](chat-place/chat-link-spans.md#invariants) of the last fresh opening bracket within 64 units, or the destination opener when no bracket qualifies.
_Avoid_: label width

**ClosedSpans**:
The [rule](chat-place/chat-link-spans.md#invariants) for the exact ordered spans, including those for X.
_Avoid_: link validity

**LastPlace**:
The [rule](decisions/decisions-in.md#invariants) for one list item. `omit` means no decision, while `-` means a decision without a place.
_Avoid_: last span

**RecordChats**:
The [rule](progress-record/apply-claim.md#invariants) for the chat fields and read outcome after each event. `latest` selects the last matching event.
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
