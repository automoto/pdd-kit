[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Panel

**Recording**:
One entire row that opens, including its text, history and optional chat place. The model names two quick recordings `first` and `second`.
_Avoid_: row number

**Key**:
A name the pointer uses. `Row` gives both quick recordings the key `quick`. An answer's real key includes its index and title.
_Avoid_: recording

**Selection**:
The **key** under the pointer. `At` gives the positions of a key and `Point` picks its unique position. `Selection` compares positions before and after an event.
_Avoid_: highlighted line

**Preview**:
The card for the **recording** opened with Enter. `Preview` checks card identity and chat state. A ticket identifies one new loading card, not a key.
_Avoid_: current list

**Place**:
A link destination that the model represents by a **recording**. `Places` and `Linked` name first, second and answer. The steps old and plan have none.
_Avoid_: chat contents

**Cache**:
One pending ticket or finished result per serialized **recording**. `Latest` identifies the highest numbered job for that recording, not the last reply to arrive.
_Avoid_: latest reply

**Exit**:
The rule for pasting and closing. The model treats Escape and q alike. External disposal closes without a paste.
_Avoid_: going back

## Checking

**Invariant**:
A rule that must hold in every case within the stated bounds.
_Avoid_: guarantee without bounds

**Test**:
One concrete example checked against a **formal model** or the running code.
_Avoid_: SPOT

**Formal spec**:
A contract on the code itself. This plan has no in-place proof.
_Avoid_: model

**Formal model**:
A hand translation into TLA+ that TLC checks instead of the TypeScript. `Lists` contains eight possible lists and `MaxReads` bounds fresh linked openings.
_Avoid_: verified TypeScript

**Model checking**:
TLC examines the states reachable from the empty list. `Events` gives the enabled events and `Step` gives the next state for each one.
_Avoid_: testing every real session

**PanelSelection, PanelPreview, PanelExit and PanelCache**:
Checks of `Selection`, `Preview`, `Exit` and `Cache` on every enabled event. `p` is the prior state, `e` the event and `q` the resulting state.
_Avoid_: compiler proofs

**TypeOK**:
A check on list membership, chat states, read stages, ticket bounds, pastes and the target of each nonempty cache entry.
_Avoid_: a check of all TypeScript types

**Differential test**:
A replay of observed outputs through the model. The replay infers hidden import and root steps from reader activity, not from instrumentation.
_Avoid_: proof of agreement on unseen executions

## Relationships

- One panel holds one list of zero to three rows, one selection or none, and at most one open preview.
- One recording can have several reads. The standard check admits two fresh linked openings in total. The larger check admits three.
- One event advances one callback or handles one input. No event must eventually occur.

## Flagged ambiguities

- “Same decision” means the same key, not matching words after another decision moves it.
- In the panel cache, a newer search for the same recording supersedes an older search. Opening a different recording does not supersede it. OpenCode 1 has no such cache: each card gets a fresh read if linked.
- “Current” means the last load to finish. The model does not establish that the disk still holds that version.

## Trusted Computing Base

**Model fidelity** *(assumed)*:
One mounted panel receives decoded keys and arbitrary completed loads. Lists have unique keys. Names distinguish all five recordings. No keys arrive after disposal. → [`StatusPanel.tla:1-100`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanel.tla#L1-L100)

**List input** *(assumed)*:
File reads, parsing and ordering supply the modeled rows. The model merges the awaits before each completed load. It does not check file freshness. → [`view.ts:259-269`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/view.ts#L259-L269)

**Row construction** *(assumed)*:
The renderer assigns the right key and place to each row. Only one answer can occur in a modeled list. → [`render.ts:357-385`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/render.ts#L357-L385)

**Card and place** *(assumed)*:
Each uncached preview is a fresh object. A reader result changes only its chat. The model omits message text and marker discovery. → [`chat-preview.ts:49-80`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-preview.ts#L49-L80)

**Asynchronous calls** *(assumed)*:
Import succeeds. Each job can settle once with a result or rejection. Reads may finish out of order or never finish. → [`view.ts:271-288`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/view.ts#L271-L288)

**Host and link formatting** *(assumed)*:
Atomic and Pi offer paste. Callbacks return without reentry. The model omits scroll position, text width, redraw timing and return flags. It treats the link as a recording. → [`view.ts:306-351`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/view.ts#L306-L351)

**OpenCode 1 dialog callbacks** *(assumed)*:
The [synthetic host](https://github.com/githubnext/pdd-kit/blob/228bfb7f25b4eb5d916f45c5f01527d947b6c390/apps/opencode-plugin/test/status-dialog.test.ts#L31-L58) follows OpenCode 1.19.6. [Dismissal, clear and replacement](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/tui/src/ui/dialog.tsx#L109-L165) call the outgoing dialog's close handler, and [confirmation](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/tui/src/ui/dialog-alert.tsx#L18-L50) runs before clear. The plugin host calls the registered cleanup on disposal. → [`tui-plugin.ts:251-262`](https://github.com/githubnext/pdd-kit/blob/228bfb7f25b4eb5d916f45c5f01527d947b6c390/apps/opencode-plugin/tui-plugin.ts#L251-L262)

**Replay observations** *(assumed)*:
Synthetic stores, terminal methods and parsing of rendered rows stand in for real hosts. These tests check the handlers, not installed agents. → [`replay.mjs:49-197`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/crosscheck/replay.mjs#L49-L197)

</details>
