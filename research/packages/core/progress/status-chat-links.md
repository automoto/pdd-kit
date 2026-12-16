# PDD Kit: open the chat behind each step and decision from /pdd-status

[Module](__research__.md)

> Historical design, not a statement of current coverage. Plan paths and references to inline decisions use the current layout. See the [original design](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/specs/2026-12-12-status-chat-links.md) for the wording at the time.

| Document Metadata | Details |
| --- | --- |
| Author(s) | Disa Mhembere |
| Status | Implemented (v1: phases 1 to 6), on branch `feat/status-chat-links` |
| Team / Owner | PDD Kit |
| Created / Last Updated | 2026-12-12 |
| Breaking Changes Allowed | true (pre-release; every change here is additive, and an older pdd-kit still reads the new record) |
| Builds on | [#639](https://github.com/githubnext/pdd-kit/pull/639) (progress in every agent), [the progress spec](verification-progress.md) |

## 1. Executive Summary

`/pdd-status` shows where a run stands, but you can't ask it why. Every step and every answered question happened in a
chat, and nothing points back there ([§2.1](#21-current-state)). This spec gives each step and each answer in
the plan’s Decisions section a **chat place**: the agent, its session, the time and a short marker. pdd-kit prints the marker into
the chat, and every agent keeps command output word for word. A later search for the marker finds the exact message,
in all ten agents, with no hooks.

Four doors carry it. `mark_chat_place` (`pdd-kit tool progress ref`) prints a place for "here and now". `record_step`
stamps one on each step by itself. `find_chat_place` reads it back from the agent's own chat history. `chat_preview`
turns it into what the person reads: the decision card, then the messages around it.

Atomic, Pi and OpenCode get a navigable panel: arrow keys to choose, Enter to preview, Esc to go back. Every other
agent gets the same content as a printed list, and `pdd-kit tool progress open <ref>` for the preview. The preview is
read-only: it never moves, forks or resumes the conversation.

## 2. Context and Motivation

### 2.1 Current State

- **The record knows when, not where.** `HistoryEntry` is `{ step, at, try?, backend?, note? }`
  (`packages/core/src/progress/progress-record.ts:14`). This project's own record shows `plan.review` at
  `2026-12-11T21:24:53Z`, try 2, and nothing about which chat it came from.
- **the plan’s Decisions section keeps the answers, not their source.** `pdd-plan` writes "each question, its options and the
  answer" (`apps/skills/core/pdd-plan/SKILL.md:43-45`, `:148-149`).
  `the progress look rules review` says "the person stated or confirmed each one in the chat" and
  gives no way to find it.
- **The panel only closes.** `progressPanel().handleInput` handles Esc and `q`, and ignores every other key
  (`packages/core/src/progress/view.ts:176-207`).
- **The chats exist.** This project's Atomic history holds each question as one entry, for example the "Stepper in
  footer" answer at `history://sessions/01a26286-97e1-7850-bf6d-2605f954de8f:421`.
- **Other agents' surfaces.** #639 adds an OpenCode TUI plugin (`apps/opencode-plugin/tui-plugin.ts`), post-tool
  hooks for Copilot CLI and Gemini CLI, and status lines for the rest.

```text
progress.json ── step, time ──▶ panel (Esc to close)
inline decisions ── question, options, answer          (no link)
agent's chat history ── every message, every command's output   (never read)
```

### 2.2 What each agent offers

Each fact was checked against the installed release in December 2026. The evidence, with file:line or a run of the
agent, is in [the agent observations](agent-observations.md).

| Agent (release) | Session in the shell | Chat history | Question tool, as stored | Resume | Best view |
| --- | --- | --- | --- | --- | --- |
| Atomic 0.12.2 | `ATOMIC_SESSION_ID` | SQLite store, through `SessionManager` | `ask_user_question` call and result | `atomic --session <id>` | Panel (`ctx.ui.custom`) |
| Pi 1.9.1 | `PI_SESSION_ID`, `PI_SESSION_FILE` | JSONL, `~/.pi/agent/sessions/--<cwd>--/` | none built in | `pi --session <id>` | Panel (`ctx.ui.custom`) |
| OpenCode 1.19.6 | none of its own. The plugin's `shell.env` hook gets `sessionID` and `callID` | SQLite, `~/.local/share/opencode/opencode.db`, `part.data.callID` | `question` part | `opencode -s <id>` | Panel (`DialogSelect`; source only, not run) |
| Claude Code 2.1.341 | `CLAUDE_CODE_SESSION_ID` | JSONL, `~/.claude/projects/<cwd>/<id>.jsonl` | `AskUserQuestion` call, `answers` in the next row | `claude --resume <id>` | Printed list (a mod panel is possible; not in v1) |
| Copilot CLI 1.0.125 | `COPILOT_AGENT_SESSION_ID` | JSONL, `~/.copilot/session-state/<id>/events.jsonl`, written about 1 s late | `human_response.recorded` | `copilot --resume=<id>` | Printed list (a dialog needs `--experimental`; not in v1) |
| Codex 0.177.1 | `CODEX_SESSION_ID`, `CODEX_THREAD_ID`, `CODEX_TOOL_CALL_ID` | JSONL, `~/.codex/sessions/YYYY/MM/DD/rollout-*-<thread>.jsonl` | `request_user_input` output | `codex resume <id>` | Printed list |
| Droid 1.32.4 | `FACTORY_SESSION_ID` | JSONL, `~/.factory/sessions/-<cwd>/<id>.jsonl` | `AskUser` result | `droid --resume <id>` | Printed list |
| Kiro CLI 3.10.2 | `KIRO_SESSION_ID` | JSONL, `~/.kiro/sessions/<hash>/<id>/messages.jsonl` | `pending_interaction`, `interaction_resolved` | `kiro-cli chat --resume-id <id>` | Printed list |
| Gemini CLI 0.73.0 | none (`GEMINI_CLI=1` only) | JSONL, `~/.gemini/tmp/<project>/chats/`, deleted after 30 days by default | `ask_user` call | `gemini --resume <id>` | Printed list |
| Amp 0.0.1797019240 | none outside Amp's cloud machines | online only (ampcode.com) | none found | `amp threads continue <id>` | Printed list, no preview |

None of these agents can open a session at a given message without forking or rewinding it. So "take me back" means a
read-only preview, as the person chose.

### 2.3 The Problem

- **User impact:** to recall why a step or a contract is the way it is, the person scrolls or searches old chats by
  hand, in whichever agent they used that day.
- **Trust impact:** a decision without its source can't be checked. The plan says "the person confirmed it", and
  the reader has to take that on faith.
- **Technical debt:** each agent stores chats differently, so without one core reader every integration would
  invent its own.

## 3. Goals, Non-Goals, and Backwards Compatibility

### 3.1 Functional Goals

- [ ] Each new step in `progress.json` carries a chat place, with no change to the skills' `record` calls.
- [ ] Each answered question in the plan’s Decisions section carries a chat place that `pdd-plan` writes with one short command.
- [ ] `find_chat_place` finds the exact message in every agent whose history is on this machine (nine of the ten).
- [ ] The preview opens on the decision card: the question, its options and the answer, from the plan’s Decisions section. The
      messages around that moment follow, and they scroll.
- [ ] When the message can't be shown, the preview says what is known: the time, the agent, the session and the
      command that resumes it, and why the message isn't shown.
- [ ] Atomic, Pi and OpenCode: `/pdd-status` is navigable with the keyboard, and Enter opens the preview.
- [ ] Every agent: `pdd-kit tool progress show --format checklist --links` lists each step and decision with its
      reference. `pdd-kit tool progress open <ref>` prints the preview.
- [ ] Meaning never rests on colour, the panel works in ASCII mode, and no line exceeds the width.

### 3.2 Non-Goals (Out of Scope)

- [ ] Moving, forking, rewinding or resuming a conversation. The preview is read-only.
- [ ] A navigable panel inside Claude Code (mod), Copilot CLI (`--experimental` extension), Codex, Droid, Kiro, Gemini
      or Amp. They get the printed list in v1, and the standalone viewer in the next phase.
- [ ] Reading Amp's online history. Amp places show "what's known" only.
- [ ] Mouse clicks. Atomic's extension worker gets no mouse callbacks for custom components
      (`docs/extensions/ui.md:643` in Atomic 0.12.2).
- [ ] Links for steps recorded before this change. They show their time only.
- [ ] Sharing places across machines. The record stays local, as the progress spec decided.

### 3.3 Backwards Compatibility

The new `chat` field is optional. `isHistoryEntry` accepts keys it doesn't know
(`progress-record.ts:58-61`), so an older pdd-kit reads a new record unchanged. A the plan’s Decisions section without places still
passes `plan check`. The status line `record` prints gains a short marker at its end, and #639's status lines don't
print the marker.

## 4. Proposed Solution (High-Level Design)

### 4.1 System Architecture Diagram

```mermaid
flowchart TB
  skill["pdd-plan / pdd-prove<br/>(agent-neutral words)"] -->|"pdd-kit tool progress record …"| record["record_step"]
  skill -->|"after each answer:<br/>pdd-kit tool progress ref"| mark["mark_chat_place"]
  env["agent's shell environment<br/>session ids · OPENCODE call id"] -->|untrusted| detect["chat_place_here<br/>airlock"]
  record --> detect
  mark --> detect
  detect -->|"ChatPlace + marker printed to stdout"| chat[("agent's chat history<br/>keeps the marker word for word")]
  detect --> store[("progress.json · inline decisions")]
  store --> find["find_chat_place<br/>one reader per agent"]
  chat --> find
  find --> preview["chat_preview<br/>decision card · messages · what's known"]
  preview --> panel["Atomic · Pi · OpenCode panel"]
  preview --> printed["show --links · open &lt;ref&gt;<br/>every agent"]
```

The airlock is `chat_place_here`. It turns the shell's environment, which any parent process can set, into a
`ChatPlace`. Readers never trust a place's session alone. A place counts as found only when the marker appears in
that session's history.

### 4.2 Architectural Pattern

The **marker** carries the design. A place is not a pointer that has to stay valid. It is a claim, "this marker was
printed in that agent's chat", that the reader checks by searching. This approach works the same in every agent,
needs no hook, and tolerates late writes (Copilot) and sessions that don't know themselves yet (Claude Code, Gemini).
It also fails honestly: no marker found means "not found", never a wrong message.

The panel follows the existing split. The core builds the content and draws rows (`panelRows`). Each integration
supplies keys, width, theme and, for Atomic and OpenCode, a chat reader of its own.

### 4.3 Key Components and File Ownership

| Path | Action | Owns |
| --- | --- | --- |
| `packages/core/src/progress/chat-place.ts` | add | `ChatPlace`, `chat_place_here` (environment → place), marker minting, the `pdd-chat:` reference format |
| `packages/core/src/progress/chat-readers/reader.ts` | add | The `ChatReader` contract every agent's reader meets, and the order in which [§5.5](#55-one-reader-contract-for-every-agent) picks a reader |
| `packages/core/src/progress/chat-readers/<agent>.ts` | add | One reader per agent: its public way to read chats (an export or search command, or a published file format), the release it was checked against, and how it cuts out the messages around a marker |
| `packages/core/src/progress/chat-find.ts` | add | `find_chat_place`: picks readers from the place, bounds the read, and names each failure |
| `packages/core/src/progress/chat-preview.ts` | add | `chat_preview`: the decision card from the plan’s Decisions section, messages, and what's known |
| `packages/core/src/progress/decisions-read.ts` | add | Reads the questions and their places from the plan’s Decisions section |
| `packages/core/src/progress/progress-record.ts` | change | Optional `chat` on `HistoryEntry`, `SetupProgress` and `QuickProgress`, and its parser |
| `packages/core/src/progress/progress-cli.ts` | change | `ref`, `open`, `show --links`; `record` stamps a place and prints its marker |
| `packages/core/src/progress/view.ts` | change | `progressPanel` gains a cursor, the preview level and the key map. `panelRows` draws both levels |
| `packages/core/src/progress/render.ts` | change | Rows for decisions, a column that says whether each row has a chat link, and the `--links` list |
| `apps/atomic-extension/index.ts`, `apps/pi-extension/index.ts` | change | Pass a host `ChatReader` built on `ctx.sessionManager`, and the "put in prompt" action |
| `apps/opencode-plugin/index.ts` | change | `shell.env` adds `PDD_KIT_AGENT_SESSION` and `PDD_KIT_AGENT_CALL` |
| `apps/opencode-plugin/tui-plugin.ts` | change | `/pdd-status` slash command, a `DialogSelect` of rows, and a preview dialog |
| `apps/skills/core/pdd-plan/SKILL.md` | change | One step: after an answer, run `pdd-kit tool progress ref` and put its output beside the answer |
| `docs/agent-guides/core.md`, `apps/*/README.md` | change | The new commands, the panel's keys, and what each agent can show |
| `packages/core/test/progress/chat-*.test.ts` | add | Readers against recorded fixtures per agent, refusals, preview and panel |

### 4.4 The Door Set at a Glance

`chat_place_here`, `mark_chat_place`, `record_step` (changed), `find_chat_place`, `chat_preview`, `open_chat_place`.
No door has an irreversible effect. `record_step` and `mark_chat_place` only add to local files.

## 5. Detailed Design

### 5.1 The Doors (Entrypoint Contracts)

```text
chat_place_here(env: Env, now: Instant): ChatPlace
// Guarantee: names every agent session the environment claims, with a new marker.
// Never throws. No agent found → ChatPlace { sessions: [], … }, still useful by time and marker.

mark_chat_place(project: ProjectRoot): ChatReference
// Guarantee: prints one reference that a later search can find in this chat.
// CLI: pdd-kit tool progress ref [--project DIR]
//      stdout: the reference, as Markdown: [chat, 12 Dec 01:34](pdd-chat:copilot/e682d050…/pk7f3a9c2e?at=…)
//      exit 0 always. A reference with no session still carries its time and marker.

record_step(project, claim): Result<Progress, StepRefused>            // changed
// Guarantee, unchanged: appends the claimed step only when its evidence holds.
// New: the appended entry carries chat_place_here(env, now). stdout ends with "· ref pk7f3a9c2e".

find_chat_place(place: ChatPlace, readers: ChatReaders, budget: ReadBudget): Result<ChatExcerpt, ChatUnreachable>
// Guarantee: returns the messages around the marker, or says why it can't.
// ChatUnreachable =
//   | NoMarker                      // step recorded before this feature
//   | HistoryOnline(agent)          // Amp
//   | HistoryNotFound(agent, session?)  // deleted, moved or another machine
//   | MarkerNotFound(agent, session?)   // history read, marker absent (rewound, still being written)
//   | ReadRefused(path, reason)     // permission, size budget, unreadable format

chat_preview(item: StatusItem, excerpt: Result<ChatExcerpt, ChatUnreachable>, decisions: Decisions): Preview
// Guarantee: the decision card first, then the messages or what is known.
// Preview = { card?: DecisionCard; messages: Message[] } | { card?: DecisionCard; known: KnownPlace }
// KnownPlace = { agent, time, session?, resumeCommand?, why: ChatUnreachable }

open_chat_place(project, ref: ChatReference | StepSelector): Preview   // CLI: pdd-kit tool progress open
// Guarantee: prints the same preview the panel shows, as plain text fitted to the width.
```

| Door | Joint | One sentence | Every exit | Real refusals | Trust edge |
| --- | --- | --- | --- | --- | --- |
| `chat_place_here` | Yes | Names where "here" is | Never fails; empty sessions are legal | Marker minted only here | **The airlock**: environment → place |
| `mark_chat_place` | Yes | Prints a findable reference | Always exits 0 | Reference format parsed once, in `chat-place.ts` | Through `chat_place_here` |
| `record_step` | Yes | Appends an evidenced step | Unchanged refusals; a place never causes a refusal | Unchanged | Through `chat_place_here` |
| `find_chat_place` | Yes | Finds the marker's messages | Each failure named; bounded read; never a guess | A session claim counts only with the marker found | History files are untrusted input |
| `chat_preview` | Yes | Builds what the person reads | Total: every input yields a preview | Card and known place are separate types | Text is cleaned of control characters, as #640 did for notes |
| `open_chat_place` | Yes | Prints one preview | Exit 1 with the reason for an unknown ref | Same parser as the panel | n/a |

### 5.2 Wire Interfaces

```text
pdd-kit tool progress ref [--project DIR]                                    # mark_chat_place
pdd-kit tool progress record …                                               # unchanged arguments; stamps a place
pdd-kit tool progress show --format checklist --links [--width N]            # every step and decision with its ref
pdd-kit tool progress open <pdd-chat:…> | <plan> <step> [--try N] [--width N] # open_chat_place
```

The reference URI is `pdd-chat:<agent>/<session or ->/<marker>?at=<ISO time>[&call=<id>]`. The agent is one of
`atomic pi opencode claude copilot codex droid kiro gemini amp unknown`. The Markdown link text is the plain time, so
the plan’s Decisions section reads well on GitHub, where the link goes nowhere.

### 5.3 Data Model

```text
ChatPlace = {
  marker: "pk" + 8 lowercase hex,      // new for each place; the search key
  at: ISO time,
  sessions: { agent: Agent, session: string, call?: string }[],  // every claim the environment makes
}
HistoryEntry  += chat?: ChatPlace
SetupProgress += chat?: ChatPlace
QuickProgress += chat?: ChatPlace
```

`sessions` keeps every claim because a shell can inherit another agent's variables. For example, Copilot started
from Atomic's shell sees both `ATOMIC_SESSION_ID` and `COPILOT_AGENT_SESSION_ID`. The reader tries each claim, and the
session whose history holds the marker wins. The innermost agent is listed first, by a fixed order of each agent's
own marker variable (`CODEX_TOOL_CALL_ID`, `PDD_KIT_AGENT_CALL`, `COPILOT_CLI`, `CLAUDECODE`, `GEMINI_CLI`, …), so
the first try usually succeeds.

In the plan’s Decisions section, each answer line ends with its reference:

```markdown
- **Whether a cut status line keeps its colour.** The question offered two options: keep a cut line plain, or paint
  whatever part of the phrase survives the cut. **Answer:** paint what survives. [chat, 11 Dec 20:41](pdd-chat:atomic/01a26286…/pk3c91e07a?at=2026-12-11T20:41:07Z)
```

### 5.4 Algorithms and State Management

**Finding a marker** (`find_chat_place`):

```text
for claim in place.sessions (innermost first), then agent-only claims:
  reader = readers[claim.agent]               // host reader first, else the core reader (§5.5)
  files  = reader.locate(claim.session ?? newest histories for this project, near place.at)
  for file in files (at most budget.files, each read up to budget.bytes, streamed):
    hit = reader.search(file, place.marker)   // a text search, then a parse of the matching record only
    if hit: return reader.around(file, hit, before: 6, after: 4)
return the most telling failure: HistoryOnline > HistoryNotFound > MarkerNotFound > ReadRefused
```

- Gemini and Amp have no session in the shell. The Gemini reader searches the project's chat files around `at`.
  Amp returns `HistoryOnline` with the thread, when a future Amp plugin hook stamps it.
- Copilot writes about a second late, and Claude Code writes the running call after it ends. So nothing is resolved
  at record time. The panel resolves when the person opens a row.
- Gemini rewrites a message each time it changes, so its reader takes the last copy of each message id.

**The panel's states** (Atomic, Pi and OpenCode, drawn by the core):

```text
List ──Enter──▶ Preview(loading) ──found──▶ Preview(card + messages)
  ▲                    │                         │
  └──────Esc───────────┴──not found──▶ Preview(card + what's known)
List ──Esc or q──▶ closed
```

- The list keeps the current layout: now, next, then each stage. Each plan's steps and its decisions sit under it.
  `↑`/`↓` (and `k`/`j`) move a cursor over rows that can open: steps with history, and decisions. Headings are
  skipped.
- The record still updates the list while it is open. The cursor stays on the same step or decision, not on the
  same row number.
- The preview is one scrollable column. It shows the card first. A step without a question shows its tries and
  notes in the card's place. The messages follow, each labelled "You" or "Agent", with its time.
- A long message wraps. It never cuts mid-word except where one word is wider than the panel.
- `p` in Atomic and Pi puts the reference in the prompt (`setEditorText`), so the person can ask the agent about
  it. The key is offered only where the host has the action.

**Look and accessibility.** Impeccable's craft floor ("States", "Copy", "Coverage"), applied to a terminal. The
panel is checked with the same harness as today's panel tests.

| Concern | Rule |
| --- | --- |
| Focus | The cursor row shows `▸` (ASCII `>`) and bold, never colour alone |
| Links | A right-hand word says `chat` when the row links to its chat. A row without a link says nothing more, so a record from before this change reads as it did. A link never rests on colour or underline alone |
| Colour | Theme tones only (`accent`, `muted`, `warning`, `error`, `success`), never fixed colours, so contrast follows the user's theme |
| Copy | The bottom edge names each key's action: `↑↓ choose · Enter open · Esc close`, and in the preview `↑↓ scroll · p put in prompt · Esc back` |
| States | Loading shows `Reading the chat…` within one frame. Not found names the reason and the resume command. A plan with no decisions shows no Decisions heading |
| Narrow widths | The cue drops `p`, then `↑↓`, before it cuts words. The time column drops before labels. ASCII marks as today |
| Reading order | Each row reads alone, left to right: mark, label, status word, link word, so a screen reader gets the same sentence |
| Motion | None. The panel redraws only on a key or a record change |

### 5.5 One reader contract for every agent

A person may open a link in a different CLI from the one that made it. So no agent gets a special case in core.
Every agent's reader meets one small contract:

```text
ChatReader = {
  agent: Agent,
  checkedAt: string,                      // the agent release the reader was checked against, e.g. "Claude Code 2.1.341"
  find(claim, marker, budget): Result<ChatExcerpt, ChatUnreachable>,
  resumeCommand(session): string,         // e.g. "claude --resume <id>"
}
```

`find_chat_place` picks a reader for each claim in this order. It takes the first that answers:

1. **A host reader, through the agent's plugin API.** This applies inside Atomic and Pi (`ctx.sessionManager`) and
   inside OpenCode (`api.client`). It reads chats the way the agent itself does, whatever storage the person chose.
   Atomic's store, for example, may be SQLite or a shared PostgreSQL database.
2. **A core reader, through the agent's own public way to read its chats.** It works from any shell, for any CLI:

   | Agent | Public way to read chats | How the core reader uses it |
   | --- | --- | --- |
   | Claude Code, Copilot CLI, Droid, Kiro CLI, Gemini CLI, Pi | JSONL files at the paths in [§2.2](#22-what-each-agent-offers) | Reads them read-only, streamed |
   | Codex | Rollout JSONL files; `codex app-server` `thread/items/list` answered with no login | Reads the files; the app-server is the fallback when a format check fails |
   | Atomic | None that reads one session alone: `atomic storage export --since` writes every session changed since a time, from every project | Reads nothing outside Atomic. The preview gives the time and `atomic --session <id>`, and Atomic's own panel reads the session through its API |
   | OpenCode | `opencode.db`, which is safe to read while OpenCode runs (WAL, `busy_timeout`) | Opens it read-only with `node:sqlite` until an export command is confirmed |
   | Amp | `amp threads export <id>`, which needs a login and the network | Never runs on its own. The preview shows the command for the person to run |

3. **What's known.** The time, the agent, the session, `resumeCommand`, and the reason no reader answered.

Two rules keep the readers honest:

- **A reader only searches.** It finds one marker in one session's chat and returns the messages around it. That is
  the whole contract, so a new agent needs only a small reader.
- **A reader states the release it was checked against.** When a record's shape doesn't match what the reader knows,
  it refuses with `ReadRefused` and names that release: "pdd-kit reads Claude Code chats as checked at 2.1.341".
  It never guesses. The fixtures in Phase 2 come from that release, and a reader's `checkedAt` changes only with them.

## 6. Alternatives Considered

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| A: Store only the session and time, then match by time | No marker in the chat | Lands a few messages off. Ambiguous in busy sessions. No session at all in Gemini and Amp | Rejected |
| B: Post-tool hooks stamp the exact tool-call id | Exact in Claude Code, Copilot, Pi, Atomic and OpenCode | Hook consent and trust per agent. Droid and Gemini hooks give no call id. Kiro needs a trusted workspace | Rejected as the main path; OpenCode's free `callID` is kept |
| C: A marker printed into the chat, found by search | Works in all ten agents. Exact. No hooks. Honest failure | Adds about 15 characters to the `record` output. A search costs a file read when the panel opens | **Selected** |
| D: Jump, fork or resume to the message | Lands in the real chat | No agent opens at a message. Forking changes the person's session | Rejected (the person chose preview only) |
| F: Read each agent's private storage schema directly (Atomic's SQLite tables, Copilot's `session-store.db`) | No export step | Breaks when the agent changes its schema. Misses Atomic's PostgreSQL storage. Ties core to one agent's internals | Rejected for the general rule in §5.5 |
| E: A standalone `pdd-kit status` full-screen viewer | One panel for every agent | Codex's `!` has no terminal. A second window to run | **Next phase** (Phase 7), after the in-agent panels |

## 7. Cross-Cutting Concerns

### 7.1 Security and Privacy

- **Single trust transition:** environment variables are untrusted. `chat_place_here` is the one place that reads
  them, and a session claim counts only when its history holds the marker.
- **Reading other agents' files:** only below each agent's own history folder, read-only, without following a
  symbolic link out of it, streamed, and capped by size and file count. SQLite files (OpenCode, Codex's index) are
  opened read-only through `node:sqlite`. No reader starts a program.
- **What the preview shows:** the person's own chats, on their own machine, in their own terminal. The panel sends
  nothing to the model. Codex's `!pdd-kit tool progress open` output does reach the model's context, and its README
  says so.
- **Secrets in chats:** the preview shows at most the 10 messages around the marker, each cut to a few hundred
  characters with a "more" line. It never writes chat text to disk. the plan’s Decisions section holds only the reference, never
  chat text.
- **Control characters:** chat text goes through the cleaning #640 added for notes before any row is drawn.

### 7.2 Overhead

- **Agent:** one extra shell command per answered question. `pdd-plan` usually asks one to three. `record` calls
  are unchanged.
- **Record:** about 120 bytes per step.
- **Panel:** nothing is read until a row is opened. A search is bounded (a default of 8 files and 64 MB in all), and
  the result is cached for as long as the panel is open.

## 8. Implementation Phases and Test Plan

Each slice starts with one failing behavior test through a public door.

- **Phase 1: places.** `chat_place_here` with environments from each agent's research, inherited variables included.
  `record` stamps a place and prints the marker. `ref` prints a parseable reference. An older record without places
  still reads. A record with places is read by the old parser (test the release before this change).
- **Phase 2: readers.** One fixture per agent, built from a real or source-shaped transcript in the research folder.
  Each reader finds a marker, refuses a missing one, takes Gemini's last copy, bounds its reads and never follows a
  symbolic link out. Then `find_chat_place` picks the session whose history holds the marker when two agents claim the
  shell.
- **Phase 3: preview.** `chat_preview` totality: each `ChatUnreachable` gives the resume command for its agent. The
  card comes from the plan’s Decisions section, with and without a place. `open` and `show --links` print what the panel shows.
- **Phase 4: panel.** Key map, cursor kept across record changes, preview scrolling, narrow widths, ASCII, theme tones
  only, the `p` action offered only with the host action. Atomic and Pi host readers (`ctx.sessionManager`).
- **Phase 5: OpenCode.** `shell.env` exports the session and call ids. The TUI `/pdd-status` dialog, then a run in the
  real OpenCode TUI before release, because the dialog API was checked in source only.
- **Phase 6: skill and docs.** The one-step change to `pdd-plan`, `npm run sync:skill-copies`, the READMEs and
  `core.md`.
- **Phase 7 (next phase): standalone viewer.** `pdd-kit status` opens the same panel full-screen in any terminal,
  such as a second tab beside any CLI. It uses `progressPanel` with a small terminal host (raw keys, alternate
  screen, `SIGWINCH`), and the core readers of §5.5. Without a terminal, as under Codex's `!`, it refuses and prints
  `pdd-kit tool progress show --links` output instead.
- **Interactive verification:** in Atomic, answer a `pdd-plan` question, then open `/pdd-status`, select the decision
  and press Enter. The preview shows the question card and the answer message. In Claude Code, run
  `pdd-kit tool progress open <ref>` from the same plan. It prints the same card and the `AskUserQuestion` exchange.

## 9. Open Questions / Unresolved Issues

- [x] **The skill's step.** One `ref` command per answer, run right after the person answers. Settled 2026-12-12.
- [x] **Reading chats outside the agent that made them.** Every agent, Atomic included, gets a reader that meets one
      contract and uses the agent's most stable public way to read its chats ([§5.5](#55-one-reader-contract-for-every-agent)).
      No reader depends on an agent's private storage schema. Settled 2026-12-12.
- [x] **Atomic's export by session.** `atomic storage export` takes `--since` and `--limit`, not a session ID
      (Atomic 0.12.2's `docs/storage/export-import.md`), so it would write unrelated sessions to disk before any read
      budget applies. Outside Atomic, the reader reads nothing and the preview gives the time and the reopen command.
      Settled in review of #648.
- [x] **OpenCode's export.** No export command was confirmed, so the reader opens `opencode.db` read-only with
      `node:sqlite`. OpenCode 2.5.1's `shell.env` hook gives no session or call ID, and 2.x may keep chats in another
      table, so the `/pdd-status` dialog and the reader target OpenCode 1.19.6. OpenCode 2 gets the printed list.
- [x] **Amp.** Time only in v1: the preview shows the time, the agent and the `amp threads export` command to run.
      No change to the Amp plugin. Settled 2026-12-12.
- [x] **The next phase.** A standalone `pdd-kit status` viewer ([§8](#8-implementation-phases-and-test-plan), Phase 7).
      The Claude Code mod and the Copilot `--experimental` dialog are not planned. Settled 2026-12-12.
- [ ] **Unverified at run time:** OpenCode's `DialogSelect` in the real TUI, Droid's shell environment and Kiro's
      transcript rows (both need a login), and Codex's `CODEX_TOOL_CALL_ID` (source only).
