# PDD Kit: show where verification stands, in every agent's terminal

[Module](__research__.md)

> Historical design, not a statement of current coverage. Plan paths and references to inline decisions use the current layout. See the [original design](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/specs/2026-12-11-verification-progress.md) for the wording at the time.

| Document Metadata | Details |
| --- | --- |
| Author(s) | Disa Mhembere |
| Status | In progress (Phases 1 and 2 on branch `feat/progress-record`) |
| Team / Owner | PDD Kit |
| Created / Last Updated | 2026-12-11 |
| Breaking Changes Allowed | true (pre-release `0.1.0-alpha.3`; every change here is additive) |

## 1. Executive Summary

A person verifying code with PDD Kit can't tell where they are. Setup, planning, reviewer tries, their own approval, proving, attacks and shipping all happen in chat, and almost none of it is written down ([§2.1](#21-current-state)). This spec adds one record of progress per project, `.pdd-kit/state/progress.json`, written only through one core door, `record_step` (`pdd-kit tool progress record`). The skills call it at each step. It **refuses a step its evidence contradicts**, so what the terminal shows can be trusted. A second door, `show_progress`, turns the record into a one-line status and a short checklist in plain words. Every agent integration draws those same words: a footer and a widget in Atomic and Pi, status slots in OpenCode and Amp, a status-line command that setup offers (with consent) to Claude Code, Droid, Copilot CLI and Codex, and a message when the step changes in Gemini CLI. The record stays out of Git and serves one person on one machine; the docs say so.

## 2. Context and Motivation

### 2.1 Current State

The workflow the skills define (`apps/skills/core/pdd-kit-manual/SKILL.md:31-47`):

```text
Setup ─▶ Plan ───────────────────────────────────────────▶ You approve ─▶ Prove ──────────────────────────▶ Ship
         intent · choose backend · write spec · check ·                  implement · proof passes ·
         2 reviewers (≤5 tries) · write plan ·                           2 attackers (≤10 tries) · repair ·
         "does this match what you meant?"                               pass / blocked / fail
```

- **Architecture:** each integration in `apps/<agent>/` registers `ast_grep`, the skills and the session environment, and nothing else. No integration has any status, widget or progress code (`apps/atomic-extension/index.ts:35-60`, `apps/pi-extension/index.ts`, `apps/claude-code-plugin/.plugin-root/hooks/hooks.json`).
- **What can be read back from disk today:**

  | Signal | Where | Readable |
  | --- | --- | --- |
  | A plan folder exists | `plans/<key>.md` | by convention |
  | Plan check: passes / unchecked / fails | `checkPlan` (`packages/core/src/plans/plan-check.ts:36`), `planVerdict` (`plan-verdict-rules.ts:20`) | computed, never stored |
  | Evidence tags `@planned` `@proved` `@checked` `@refuted` | the operation plan, parsed by plan check | yes |
  | `Status: draft` / `Status: ready to prove` | first line of the operation plan | **no code reads it** |
  | Trust account justified | `TrustLedger` (`packages/core/src/trust/ledger.ts:14,23`) | printed only, never stored |
  | CI trust gate current / stale / missing … | `trustGateState` (`backends/trust-kit/file.ts:212,220`) | yes |

- **What leaves no trace:** which step is running; reviewer and attacker try counts and their results; the person's "Prove the plan" approval (`packages/core/docs/readable-plan.md:82-86`); the final pass / blocked / fail; which of several plans is active and in what order.
- **Leaking doors today:** "where are we" is implied by free text (the plan’s Decisions section, chat) that nothing validates. The only status field is a two-value line that any edit can change and no code checks.

### 2.2 The Problem

- **User impact:** a verification run takes many turns and long tool runs. The person can't see whether the agent is still settling intent, on reviewer try 4 of 5, or waiting on them to approve. After a restart they can't see where they left off.
- **Trust impact:** a progress display the agent can write freely would turn into a second place for unearned claims. `pdd-voice` and the plan rules already insist that "proved" means a check passed; the display has to keep that promise.
- **Technical debt:** nothing in `packages/core` models the workflow's states, so every integration would otherwise invent its own.

## 3. Goals, Non-Goals, and Backwards Compatibility

### 3.1 Functional Goals

- [ ] One project-wide progress record, `.pdd-kit/state/progress.json`, covering setup per backend, every plan in order, the active plan, its current step, try counts, what it's waiting on, and the result.
- [ ] One core door that records a step and **refuses** a step that the project's own evidence contradicts.
- [ ] One core door that renders the record as a one-line status, a checklist, or JSON, in `pdd-voice` wording (no "stage", "round" or "adversary").
- [ ] Every agent with a status area shows it:
  - Atomic and Pi: a footer line and a checklist widget, both automatic.
  - OpenCode 1.x and 2.x: a status slot, automatic.
  - Amp: a status item, automatic where the experimental API exists.
  - Claude Code, Droid, Copilot CLI and Codex: a status-line command that `pdd-kit setup` offers per agent, with consent, kept alongside any status line the user already has; `pdd-kit uninstall` restores the original.
- [ ] Gemini CLI, plus Copilot CLI as a second channel: a short hook message, only when the step changes.
- [ ] Kiro CLI and every other agent: `record_step` prints the new status line, so it shows in the tool output in the chat; `pdd-kit tool progress show` prints it on demand.
- [ ] The record survives restarts: a new session shows where the last one stopped.

### 3.2 Non-Goals (Out of Scope)

- [ ] No browser UI or hosted dashboard (ADR 0001: "Ship no browser interface").
- [ ] No inference of steps from the chat or from watching tool calls. The skills record steps; the integrations only draw.
- [ ] No timing, estimates or percentages. The display says where you are and what's next, not how long it will take.
- [ ] The progress record is not committed to Git and isn't shared. PDD Kit is a single-user application: the record describes one person's work on one machine, and the docs say so. Plans and the plan’s Decisions section stay committed as today.
- [ ] People don't record steps. `pdd-kit tool progress record` is for the skills; people read progress with `show`.
- [ ] No change to what a proof, plan check or trust account means. Evidence is read, never redefined.
- [ ] No status UI for Kiro CLI or Gemini CLI beyond §3.1. Neither offers a status area a plugin can use (Kiro 3.10.x docs; Gemini CLI v0.73.0 `footerItems.ts:9-71`).

### 3.3 Backwards Compatibility

Breaking changes are allowed (pre-release), but nothing here breaks:

- **`pdd-kit` command routing:** `progress` sits under `pdd-kit tool`, so `cli-route.ts` and its Lean proof (`cli-route.proof.lean`) don't change. `runTool` already dispatches `plan`, `env` and `backend` before backends (`backends/tool-cli.ts:160-170`); `progress` joins them. A backend can't be named `progress`, and a registry test asserts that.
- **Projects without `progress.json`:** they show "No verification in progress", and every skill still works. Skills that run in a project from before this change record the step they're on and go on.
- **User settings:** setup changes an agent's status line only after the person says yes, and records the original so uninstall restores it exactly.

## 4. Proposed Solution (High-Level Design)

### 4.1 System Architecture Diagram

```mermaid
flowchart TB
  skill["Skills<br/>pdd-setup · pdd-plan · pdd-prove · pdd-ship"] -->|"pdd-kit tool progress record …<br/>(untrusted claim)"| record["record_step<br/>AIRLOCK: checks the claim against evidence"]
  record -->|reads| evidence["Evidence<br/>plan check · inline decisions · receipts · trust gate state"]
  tools["pdd-kit tool &lt;backend&gt; prove / trust / check"] -->|"exit code + files digest"| receipts[(".pdd-kit/state/receipts/")]
  receipts --> evidence
  record -->|"atomic write, under lock"| file[(".pdd-kit/state/progress.json<br/>local, not committed")]
  file --> show["show_progress<br/>line · checklist · json"]
  show --> atomic["Atomic / Pi<br/>setStatus + setWidget"]
  show --> oc["OpenCode TUI slot · Amp status item"]
  show --> sl["status-line command<br/>Claude Code · Droid · Copilot · Codex (MCP)"]
  show --> hook["hook message on change<br/>Gemini · Copilot"]
  show --> chat["record's own stdout<br/>every agent, incl. Kiro"]
```

The airlock is `record_step`. Everything after it trusts the record because every write went through the evidence check.

### 4.2 Architectural Pattern

**An event-sourced state machine with an evidence-checked write door and a pure renderer.**
- `progress-rules.ts` is pure: legal transitions, refusals, labels. It names the steps and milestones and asks `step-rules.ts`, which holds each decision on plain values and is proved with LemmaScript, as the repository proves its other `*-rules.ts` modules.
- One effectful writer (`progress-store.ts`) holds the lock and replaces the file atomically.
- Rendering is pure and lives in core, so all ten integrations show the same words and stay thin adapters (AGENTS.md, "One core, thin adapters").

### 4.3 Key Components and File Ownership

| Path | Action | Owns |
| --- | --- | --- |
| `packages/core/src/progress/progress-rules.ts` | add | The step type, the lists of steps, the milestones and the try caps, asking `step-rules.ts` for each decision. Pure. |
| `packages/core/src/progress/step-rules.ts` (+ `.lean` proof files) | add | Legal transitions, try caps, refusal reasons, who the run waits on, milestones, claims, tries and which evidence a step needs, proved with LemmaScript. Pure. |
| `packages/core/src/progress/evidence.ts` | add | Reads the evidence one step needs: plan check, the the plan’s Decisions section status, receipts, trust gate state. |
| `packages/core/src/progress/receipts.ts` | add | Writes and reads `.pdd-kit/state/receipts/`: what a gate tool's run proved, and about which files. |
| `packages/core/src/progress/progress-store.ts` | add | Reads `.pdd-kit/state/progress.json`; writes it under a lock with an atomic rename. |
| `packages/core/src/progress/render.ts` | add | `progressLine`, `progressChecklist`, `progressJson`. Pure. |
| `packages/core/src/progress/progress-cli.ts` | add | `pdd-kit tool progress record \| show \| --help`. |
| `packages/core/src/backends/tool-cli.ts` | change | Dispatch `progress`; after a gate tool runs, write its receipt (one chokepoint for receipts). |
| `packages/core/src/mcp/server.ts` | change | Advertise a status-line provider for Codex (experimental entrypoint). |
| `packages/core/src/index.ts` | change | Export `readProgress`, `progressLine`, `progressChecklist`, `watchProgress`. |
| `apps/atomic-extension/index.ts`, `apps/pi-extension/index.ts` | change | `setStatus("pdd-kit", line)`, `setWidget("pdd-kit", checklist)`; refresh on `session_start`, `tool_result` and file change. |
| `apps/opencode-plugin/tui.tsx` (new), `package.json` | add / change | `exports["./tui"]`: 1.x `api.slots.register` and 2.x `ui.slot({ append: "prompt.footer.status" })`. |
| `apps/amp-plugin/.plugin-root/index.ts` | change | `amp.experimental?.createStatusItem()`, when present. |
| `packages/setup/src/statusline.ts` | add | Offer, install and restore the status line for Claude Code, Droid and Copilot CLI. Codex's provider is turned on by the user. |
| `packages/setup/src/agents.ts`, `machine.ts` | change | Per-agent status-line offer; `SetupState.statusLine` records the original value. |
| `apps/gemini/.plugin-root/hooks/hooks.json`, `apps/copilot/.plugin-root/com.github.copilot/hooks/hooks.json` | add | After a tool runs: `pdd-kit tool progress hook <agent>`. |
| `apps/skills/core/{pdd-kit-manual,pdd-setup,pdd-plan,pdd-prove,pdd-ship}/SKILL.md` | change | One `progress record` line at each step; then `npm run sync:skill-copies`. |
| `packages/core/test/progress/*.test.ts`, `apps/*/test/*` | add | Vertical slices from §8. |
| `docs/agent-guides/core.md`, `agent-integrations.md`, `apps/*/README.md` | change | The progress record, the status line per agent, how to turn it off, and the single-user limitation. |

### 4.4 The Door Set at a Glance (Stranger-Across-Time View)

`record_step`, `show_progress`, `watch_progress`, `issue_receipt`, `offer_status_line` ⚠ (edits a user's agent settings, only with consent), `restore_status_line` ⚠.

## 5. Detailed Design

### 5.1 The Doors (Entrypoint Contracts)

```text
record_step(project: ProjectRoot, claim: StepClaim): Result<Progress, StepRefused>
// Guarantee: appends the claimed step to the project's progress only when its evidence holds.
// CLI:  pdd-kit tool progress record <plan-slug|--setup BACKEND> <step> [--try N] [--outcome proved|blocked|failed] [--note TEXT]
//       stdout: the new one-line status; exit 0 recorded, 1 refused (reason on stderr), 2 usage.
// StepRefused =
//   | UnknownStep(step)                         -- not in the step type
//   | IllegalTransition(from, to)               -- e.g. prove.attack before plan.approved
//   | TryOutOfRange(kind, n, cap)               -- review > 5, attack > 10, or not the next try
//   | EvidenceMissing(step, what, howToFix)     -- e.g. "plan check fails: 2 problems; run pdd-kit tool plan check …"
//   | RecordUnreadable(path, why)               -- corrupt JSON; never overwritten silently

show_progress(project: ProjectRoot, format: Line | Checklist | Json | Hook(agent), width?: number): string
// Guarantee: renders the recorded progress without changing it.
// CLI:  pdd-kit tool progress show [--format line|checklist|json] [--width N]
//       pdd-kit tool progress status-line <claude|copilot|droid>: an agent's statusLine command. Reads the agent's JSON
//         from stdin, takes the project from it, runs the status line setup found first, then prints PDD Kit's line.
//       pdd-kit tool progress hook <gemini|copilot>: an after-tool hook. Prints the agent's message only when the line
//         changed in that session.

watch_progress(project: ProjectRoot, onChange: (p: Progress) => void): Disposable
// Guarantee: calls onChange after each committed write to the record (for Atomic, Pi, OpenCode, Amp).

issue_receipt(run: GateRun): void
// Guarantee: records that one gate tool's run passed or failed on these files' exact contents.
// Called only from runTool (tool-cli.ts) after a gate tool returns. Never from skills.

offer_status_line(agent: StatusLineAgent, machine: Machine, state: SetupState): Outcome   ⚠
// Guarantee: installs PDD Kit's status line for one agent only after the person agrees.
restore_status_line(agent: StatusLineAgent, machine: Machine, state: SetupState): Outcome  ⚠
// Guarantee: puts back exactly the status line setup found, or removes PDD Kit's.
```

**The step type** is a sum type; independent booleans aren't allowed:

```text
Step =
  | Setup   { backend, step: "install" | "connect" | "ready" }
  | Quick   { step: "checking" | "done" }      -- inline work with no plan folder, under the synthetic slug "inline"
  | Plan    { step: "intent" | "backend" | "spec" | "check" | "review" | "write" | "intent-review" | "ready" }
  | Approved                                    -- the person said "Prove the plan"
  | Prove   { step: "implement" | "attack" | "repair" }
  | Proved  { outcome: "proved" | "blocked" | "failed" }
  | Ship    { step: "build" | "ci" | "done" }
WaitingOn = "agent" | "reviewers" | "attackers" | "you" | "tools"   -- derived from Step, never claimed
```

**Evidence per step** (what `record_step` checks; everything else needs only a legal transition):

| Claimed step | Evidence that must hold | Cost |
| --- | --- | --- |
| `Setup.ready` (backend B) | a passing receipt from B's ready check (`knowledge.ts:55`), no older than the pinned tool's install | read one file |
| `Plan.review` try N | N = previous try + 1, N ≤ 5 | none |
| `Plan.ready` | `checkPlan(operation)` passes, and the operation plan’s first line is `Status: ready to prove` | parse only |
| `Approved` | the plan's current step is `Plan.ready` | none (a person's word can't be checked by code; the record says "you approved", with the time) |
| `Prove.attack` try N | N = previous + 1, N ≤ 10, and the step is past `Approved` | none |
| `Proved { proved }` | current step `prove.attack`, an explicit claim that both reviewers passed the same round, and passing `trust` receipts (`tlc` for TLA+) of the plan's backends, on the files as they are now, that together were given every file the plan's formal specs link: the source itself and its LemmaScript Lean modules, a Rust file within the checked crate and scope, or every configuration beside a linked TLA+ model. Separate runs count together, each set of targets' last run. A refusal names the rest: "proved needs a passing run of pdd-kit tool verus trust covering: src/lib.rs" | fingerprint the files; list the repository's files |
| `Proved { blocked \| failed }` | `--note` names why | none |
| `Ship.done` | `trustGateState` is `current` for each backend the plan used | read one file |

**Receipts** (`.pdd-kit/state/receipts/<backend>-<tool>.json`, the last run of each set of targets, newest first, up to 64): `{ version: 3, backend, tool, runs: [{ exitCode, worktree, targets: [{ path, folder }], at }] }`. A `tlc` run's exit code is TLC's verdict, 0 only on `PASS`. Earlier proof receipts could conflate distinct scopes, so they must be renewed; older ready receipts still count. `runTool` writes one after `trust` or `tlc` returns, and after a backend's ready check. `targets` is what the run was given to check, from the project's top: the files for LemmaScript, PAL and pal-csharp, Verus's crate folder or the files and folders named by `--files` relative to it, and the two files of a TLC module/configuration pair. Verus never covers a nested crate. A linked model needs every `*.cfg` in its own folder checked with its same-named `.tla`. A target binds only files the fingerprint below reads (git lists them, and they aren't links): a file git ignores binds nothing, and a TLC run binds the pair only when the fingerprint reads both the spec and the configuration TLC read. `proved` likewise needs each file the plan proves to be one the fingerprint reads. `worktree` is the fingerprint below. A proof receipt keeps it only if the run exited 0 and the fingerprints before and after the run match. They let `record_step` check "proved" in milliseconds without running a proof again, and they go stale by themselves when the code changes. The fingerprint is one SHA-256 over each file git doesn't ignore, named by its git blob id, leaving out `.pdd-kit`. Git's index gives the id of each file git sees unchanged. Only files `git ls-files --modified --others` lists are read, streamed, up to 8 at a time. So the cost follows what changed: about 75 ms on this repository, and 2.2 s with 600 MB changed and 3,000 new files, in about 200 MB of memory. A file whose content didn't change keeps its id however its timestamps moved. A receipt is written only in a project that already has `.pdd-kit/state/`. The backend's ready check runs through `pdd-kit tool <backend> ready`, which leaves the `ready` receipt.

| Door | Joint | One sentence | Honest name | Every exit | Real refusals | Trust edge | Chokepoint |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `record_step` | Yes | Appends an evidenced step | Yes; "record" not "set": it can refuse | A refusal leaves the file unchanged; a crash mid-write can't tear it (atomic rename) | The `Step` sum type; caps in rules | **The** airlock: claim → evidence → record | Sole writer of `progress.json` |
| `show_progress` | Yes | Renders the record | Yes; read-only | Unreadable record → "Progress record unreadable: …", exit 0, never blank | n/a | n/a | n/a |
| `issue_receipt` | Yes | Records a gate run's result | Yes | Write failure → warning, the tool's own exit code unchanged | Only `runTool` calls it | Tool result → evidence | Sole writer of receipts |
| `offer_status_line` ⚠ | Yes | Installs the status line with consent | Yes | Declined → nothing written; `--dry-run` prints the change | No write without a yes | Person's consent | Sole editor of agents' status-line settings |
| `restore_status_line` ⚠ | Yes | Restores the original | Yes | Original changed since → leave it, say so | Restores only what setup recorded | n/a | Same |

### 5.2 Wire Interfaces (Same Doors on the Wire)

```text
pdd-kit tool progress record refunds plan.review --try 2     # record_step   → 0 | 1 refused | 2 usage
pdd-kit tool progress show --format line                     # show_progress → 0
pdd-kit tool progress status-line claude                     # show_progress → the original status line, then PDD Kit's
pdd-kit tool progress hook gemini                            # show_progress → {"systemMessage": line} or {}
MCP (pdd-kit mcp): tool "pdd_status" with _meta["openai/ui"].entrypoints[{type:"statusline", resourceUri:"ui://pdd-kit/statusline"}]
```

### 5.3 Data Model / Schema

`.pdd-kit/state/progress.json` and `.pdd-kit/state/receipts/` are local state. The first write puts a `.gitignore` of `*` in `.pdd-kit/state/`, so git ignores the folder and the person's own `.gitignore` isn't touched:

```jsonc
{
  "version": 1,
  "setup": { "verus": { "step": "ready", "at": "2026-12-11T10:02:00Z" } },
  "plans": [
    { "slug": "refunds", "order": 1, "step": { "kind": "plan", "step": "review" },
      "tries": { "review": 2 }, "outcome": null,
      "history": [{ "step": { "kind": "plan", "step": "intent" }, "at": "…" }] },
    { "slug": "ledger", "order": 2, "step": null }
  ],
  "active": "refunds"
}
```

`history` is append-only; the current step is its last entry. Inline work (`pdd-kit-manual`'s small-request path) is recorded under the synthetic slug `inline` and renders as `⊢ PDD · quick check · <what>`. Recording `Quick.done` clears it from the line.

### 5.4 Algorithms and State Management

```text
record_step(project, claim)
  take the lock .pdd-kit/state/progress.lock (a file made only when absent; one older than 30 s is stale)
  read progress.json            -- missing → empty; corrupt → RecordUnreadable, stop
  rules.next(current, claim)    -- IllegalTransition | TryOutOfRange | ok
  evidence.for(claim)           -- EvidenceMissing(step, what, howToFix) | ok
  append to history; write progress.json.tmp; rename over progress.json
  release the lock; print progressLine(new)
```

**Rendering, plain words** (`pdd-voice`): no "stage", "round", "adversary" or "SPOT":

```text
line:       ⊢ PDD refunds (1 of 3) ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan
waiting:    ⊢ PDD refunds ▓▓▓▓▓▓▓░░░░░ 56% · Waiting for you: approve the plan to start proving (plans/refunds.md)
blocked:    ⊢ PDD refunds ▓▓▓▓▓▓▓▓▓▓░░ ✗ 81% · Blocked: the spec needs a decision
checklist:  refunds, plan 1 of 3 · 31% done
            Now:  Reviewers are checking the contracts (try 2 of 5)
            Next: Write the plan

            ✓ Set up                                     done
              ✓ Verus                                    done
            ● Plan                                       2 of 5 done
              ✓ What it should do, and how to check it   done
              ✓ Contracts written and checked            done
              ● Reviewers agree with the contracts       now, try 2 of 5
              ○ Plan written for you to read             to do
              ○ You approve the plan                     to do
            ○ Prove                                      0 of 2 done
              ○ Code and its proof                       to do
              ○ Proof passes security testing            to do
            ○ Ship                                       0 of 1 done
              ○ Build and CI check the proof             to do
```

Nothing takes rows above the prompt by default: the footer line carries a twelve-cell bar and the active plan's percentage. Each of the eight milestones counts the same, the one the plan is on counts half until its last step, and tries don't move it, so `plan.review` reads 31% on try 1 and on try 5. `✗` beside the bar marks a blocked or failed run. Several plans show the active plan's percentage only, after `(1 of 3)`. The checklist groups the steps by stage: Set up (each backend), Plan (5 steps), Prove (2) and Ship (1). Each stage has its own mark (`✓` all done, `●` under way, `✗` stopped, `○` not started) and how many of its steps are done. It opens on demand with `/pdd-status` as an overlay boxed under a title with the plan and its percentage (`⊢ PDD Kit · refunds · 31%`), with "Esc to close" in its bottom edge. The line is cut to `--width`, or to `COLUMNS` in a status-line command.

The checklist opens on what's happening now and what's next, and every step carries its status in words beside its mark, after `gh pr checks`, so a screen reader and a monochrome terminal read the same as the colour. Colour is a second channel only, as cargo and npm use it: `show` colours a terminal's output unless `NO_COLOR` is set, prints plain text when its output isn't a terminal, and uses ASCII marks (`[x]`, `[>]`, `[ ]`, `[!]`) for `TERM=dumb` or a locale that isn't UTF-8, after clig.dev. A line too wide for its width drops what's next, then the bar, before it cuts any words. A checklist too wide moves a step's tries to a line of their own and shortens labels, never status words. The checklist ends, in `show` and in `/pdd-status`, with one line, "Recorded by pdd-kit on this machine. CI's trust gate decides what's proved.", because the record is a note of the run and not a proof of it.

**Refresh per agent:**

| Agent | Mechanism | Refresh |
| --- | --- | --- |
| Atomic, Pi | `setStatus` in the footer, with the eight-mark stepper; `/pdd-status` opens the checklist as an overlay (`ctx.ui.custom`, `overlay: true`) that says "Esc to close" | `watch_progress` + `tool_execution_end` + `session_start` (statuses reset on reload) |
| OpenCode 2.x / 1.x | `ui.slot({ append: "prompt.footer.status" })` / `api.slots.register` | reactive signal fed by `watch_progress` |
| Amp | `amp.experimental?.createStatusItem().update({ text })` | `watch_progress`, `session.start`, `tool.result`, `agent.end` |
| Claude Code, Copilot CLI | user `statusLine` → `pdd-kit tool progress status-line <agent>` | per event; `refreshInterval: 5` (seconds) |
| Droid | user `statusLine` → `pdd-kit tool progress status-line droid` (no timer) | on its snapshot changes, after each model response; lags while idle |
| Codex | experimental MCP status-line provider `pdd_status` (user turns on `tui_extensions_statusline`, restarts, then picks it in `/statusline`; it replaces Codex's built-in footer items) | 1 s |
| Gemini CLI, Copilot CLI | after-tool hook → `pdd-kit tool progress hook <agent>`: Gemini `systemMessage`, Copilot `{"type":"progress"}` line | only when the line changed, keyed by session id |
| Kiro, any other | `record_step`'s stdout in the chat; `show` on demand (a Kiro power hook's output reaches only the model) | each record |

**Status-line coexistence:** if the agent already has a status line, setup writes its command to `~/.pdd-kit/statusline/<agent>.json`. `pdd-kit tool progress status-line <agent>` reads stdin once, runs that command with the same stdin, and prints PDD Kit's line under its output. It starts the original command only through `program-launch.ts` (bash with `--norc --noprofile`, AGENTS.md). Setup records the original setting in `SetupState.statusLine[agent]`.

## 6. Alternatives Considered

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| A. Infer progress from disk only | No skill changes; every agent | Can't see steps, tries, approval or result; shows "Planning" for hours | Rejected as the source; kept as the evidence behind the record |
| B. Extensions watch tool calls and skill loads | Automatic | Atomic, Pi and OpenCode only; breaks when skill text changes; logic forked per agent | Rejected (ADR 0001) |
| C. Skills record steps; the record trusts them | Simple | The display becomes a second place for unearned claims | Rejected |
| **D. Skills record; core refuses unevidenced steps; receipts make "proved" cheap to check** | Honest display; one airlock; works in every agent | Skills must call it; receipts add a write after gate tools | **Selected** |
| E. New top-level `pdd-kit status` command | Short to type | Changes `cli-route.ts` and its Lean proof | Rejected for v1; `pdd-kit tool progress` routes for free |
| F. Setup writes status lines automatically | Smooth | Silently edits a setting the agents call security-sensitive | Rejected; setup asks first |

## 7. Cross-Cutting Concerns

### 7.1 Security and Privacy

- **Singular trust transition:** a skill's claim becomes a recorded step only in `record_step`.
- **Programs:** every command started from these doors goes through `program-launch.ts` (status-line wrapper, ready checks). `program-lookup.test.ts`'s allowlist doesn't grow.
- **User settings:** only `offer_status_line` and `restore_status_line` edit them, only after a yes, with `--dry-run` support. Uninstall restores only a value that still matches what setup wrote.
- **Untrusted folders:** Claude Code and Droid show nothing until the folder is trusted; the status line shows "No verification in progress" rather than an error when there's no record.
- **No secrets:** the record holds steps, slugs and timestamps, and no file contents. Receipts hold hashes, not contents.
- **Tests:** temporary `HOME`, `PDD_KIT_TOOLS_HOME` and agent configuration folders, as AGENTS.md requires.

## 8. Implementation Phases and Test Plan

Each item is one vertical red-green-refactor slice through a public door.

**Phase 1: the record and the line (works in every agent through `record`'s stdout).**
1. `record_step` writes a first step to an empty project; `show --format line` prints it.
2. `IllegalTransition`: `prove.attack` before `Approved` is refused, and the file is unchanged.
3. `TryOutOfRange`: review try 6 is refused; try 3 after try 1 is refused.
4. `EvidenceMissing`: `plan.ready` while plan check fails names the problems and the fix command; it passes once the plan and the plan’s Decisions section are fixed.
5. `RecordUnreadable`: corrupt JSON is never overwritten.
6. Two concurrent `record` calls both land (lock + atomic rename).
7. The progress rules proved with LemmaScript in `step-rules.ts`: transitions total, caps hold, `WaitingOn` is derived. `progress-rules.ts`, `progress-record.ts` and `evidence.ts` ask it.
8. Skills: each workflow skill records its steps; `npm run sync:skill-copies`; `tests/skills.test.ts` and `tests/plugins.test.ts` pass.

**Phase 2: Atomic and Pi.**
9. On `session_start` the extension draws the line and the checklist from an existing record.
10. A `record` in the shell redraws both, without a tool-result event (watcher).
11. `ctx.hasUI === false` (print or JSON mode): nothing drawn, no error.

**Phase 3: receipts and "proved".** Built with Phase 1, so that no step is recorded without its evidence.
12. A passing `trust` writes a receipt. Only an explicit `proved` claim after `prove.attack` can finish the proof. A passing ready check writes a receipt; `Setup.ready` is accepted.
13. Editing one unit file afterwards makes `Proved { proved }` refused as stale.
14. `Ship.done` refused while `trustGateState` is `stale`.
15. Gates record their own steps (#535). Through `runTool`, a passing `plan check` of `plans/KEY.md` records `plan.check` for a plan at `plan.intent`, `plan.backend` or `plan.spec`. A passing `trust` (`tlc` for TLA+) saves evidence without moving any plan. A passing `trust-gate --check` records `ship.done` for each plan of that backend at `ship.build` or `ship.ci`. A passing `ready` records `setup.ready` unless the setup is there already. Each claim goes through the same `withClaim` as `record`, so its rules and evidence decide. `gateStep` in `step-rules.ts` names the step, and its proved contract says the step may follow the plan's and never moves it to an earlier milestone. A project with no `.pdd-kit/state/` gets no write and no new output, and a record that can't be read or written costs one line on stderr, never the gate's exit code.

**Phase 4: opt-in status lines (Claude Code, Droid, Copilot CLI).**
15. Setup asks; "no" writes nothing; `--dry-run` prints the edit.
16. Existing status line → wrapper prints both; uninstall restores the original statusLine value.
17. Checked against each agent at a named release (AGENTS.md, "Check each agent's format against the agent"): Claude Code 2.1.341 `statusLine` (a plugin can't set it), Droid 1.32.4 `statusLine` (`droid statusline-probe`), Copilot CLI 1.0.125 `statusLine` (`copilot help config`).

**Phase 5: OpenCode, Amp, Codex, Gemini and Copilot hooks.**
18. OpenCode 2.x slot and 1.x slot draw the line; checked against v2.5.1 and v1.19.6. OpenCode 1.x reads TUI plugins only from `tui.json`, so setup adds the plugin there too.
19. Amp: with `createStatusItem` the line updates; without it, nothing breaks.
20. Codex: `pdd-kit mcp` advertises the provider; with the feature flag off, Codex behaves as before.
21. Gemini: the after-tool hook prints a `systemMessage` only when the step changed in this session.
22. Copilot: the hook prints a progress line when the step changes. Copilot 1.0.125 reads an Agent Plugins plugin's hooks only from `com.github.copilot/hooks/hooks.json`, and drops a `temporary` line at the next reply, so the line stays.

**Interactive check:** in Atomic, run a plan on `packages/core/src/null-file.ts` in a scratch copy of the repository. The footer moves through each step, the widget ticks, the approval step reads "Waiting for you", and a `/reload` keeps it all.

## 9. Open Questions / Unresolved Issues

Settled:
- [x] **Sharing across teammates:** not supported. PDD Kit is a single-user application; the core guide and each integration's README say the record is local and per machine.
- [x] **Inline work:** shown as "quick check" under the synthetic slug `inline`.
- [x] **Who records:** the skills, and the gates for the steps their own result shows (#535): `plan check`, `trust-gate --check` and `ready`. The agent records `proved` after independent review. The CLI can check the active step and proof receipts, not the reviewers’ verdicts. People read with `show`.
- [x] **Evidence for `Setup.ready`:** a receipt from the backend's ready check, as for the other gate tools.

Still open, to settle while implementing:
- [ ] **Unverified agent facts, to check at a named release:**
  - Does Amp's `createStatusItem` draw in Amp's terminal UI?
  - Which OpenCode 1.x release added terminal-UI plugin slots?
  - Gemini CLI's after-tool hook event name and its `systemMessage` shape (v0.73.0)?
  - Copilot CLI hooks' `{"type":"progress","temporary":true}` shape?
  - The UI-tree schema for Codex's status-line provider?
