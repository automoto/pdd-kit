# Plans and research by module

A caller should be able to start at either root and find the same operation. `plans/` says what must hold.
`research/` says why, how to establish it and where the evidence stops. Keep both at the repository root.
Use the code's logical structure for both trees. Follow a user journey in the diagram, not in the folder
names. A new view of the system doesn't need a new documentation hierarchy.

## Map the operations before writing

For a project or migration from scratch with no specified or established target language, plan for Lean.
Use the destination's module names, not the source language's tree. For a documentation-only request,
describe the proposed layout without creating the Lake package.

For [native Lean](../../lean4/SKILL.md#package-layout), follow the Lake library's import paths.
For a root package, `Refunds/Limit.lean` maps to `plans/Refunds/Limit/issue_refund.md` and
`research/Refunds/Limit/issue_refund.md` for `issueRefund`. An import-only `Refunds.lean` adds no
second operation. Don't carry `crates/` or `src/` over from a Rust source tree.

1. Inventory the existing documents, decisions, diagrams and inbound links. Separately enumerate public functions,
   methods, routes, commands, message or event handlers and user actions in scope. Check declarations, exports,
   registrations, imports and callers. Record the implementing symbol, file and owner for each operation.
2. Preserve every directory from the repository root through the actual package, crate or project folder.
   Below it follow logical modules. Omit source wrappers and module entry files unless they represent independent
   modules. Don't use the published name, a repository name or an invented workspace. For new code, choose the
   proposed hierarchy first and use it for both trees and the eventual declarations.
3. Preserve directory names exactly, then logical names and casing, then the project's documentation filename
   convention. Without an established convention, use descriptive `snake_case`. Keep API spelling in headings
   and prose. Never add issue numbers, dates, arbitrary numbers or versions to paths.
4. Give each caller-visible entrypoint exactly one pair with identical relative paths and casing:
   `plans/<key>.md` and `research/<key>.md`. The key includes the owner path. Disambiguate names using their
   real owner or API, not a counter. Link re-exports and aliases to that pair. A private helper, invariant,
   proof obligation or test isn't another operation. Sharing state doesn't merge operations.

For a [standalone spec](../../pdd-plan/SKILL.md#standalone-specifications), start from its production
source module just as you would for implemented code. A public `canRefund` in `Refunds/Limit.lean`
gets `Refunds/Limit/can_refund.md` below both roots. Link a private predicate from its consumers
instead of giving it an invented API. If the spec defines a protocol, use its public actions and logical
owner, not the checker, configuration files or `.model` suffix. For a plan-only request, mark the
source path as proposed.

Examples of owners below **both** roots, not folders to copy:

| Source | Owner |
| --- | --- |
| Lean `Fair/Tickets.lean` (module `Fair.Tickets` in a root package) | `Fair/Tickets/` |
| Lean `games/fair/Fair/Tickets.lean` (existing Lake package in `games/fair/`) | `games/fair/Fair/Tickets/` |
| Rust `games/fair/src/lib.rs` (package `moon-fair`) | `games/fair/` |
| Rust `games/fair/src/rides/carousel.rs` or `games/fair/src/rides/carousel/mod.rs` | `games/fair/rides/carousel/` |
| TypeScript `packages/Arcade/src/PrizeBooth/index.ts` | `packages/Arcade/PrizeBooth/` |
| Python `services/billing/src/payments/cards/__init__.py` | `services/billing/payments/cards/` |
| Go `internal/storage/cache.go` | `internal/storage/` |
| Java `services/auth/src/main/java/com/example/auth/session/` | `services/auth/com/example/auth/session/` |

For a port, use **target** modules. Map upstream APIs to target entrypoints in a separate research document
such as `migration_coverage.md`. Explain any unmapped cases. Don't recreate upstream folders in the target.

## Connect every level

Start at `plans/__plan__.md` and `research/__research__.md`. Put the corresponding index in every covered
directory, including intermediate workspace folders, packages and leaves with only one operation. Reserve
these filenames for indexes. Evidence-only collections such as fault reports need neither indexes nor plan modules.

On each index describe the responsibility in a sentence. Link to the parent index unless at the root, the
counterpart index, immediate child indexes, directly owned operations and applicable shared documents.
Use the same operation order on both sides. Don't list every descendant or put contracts or findings in indexes.

Calculate relative Markdown links from the containing file. Every operation page links to its local index, its
counterpart and each shared document it needs. Link directly to the heading for a proof strategy or a particular
invariant's rationale. For example, from `plans/games/fair/tickets/reserve_seat.md`:

```markdown
[Plan](__plan__.md) · [Research](../../../../research/games/fair/tickets/reserve_seat.md)
[Proof strategy](../../../../research/games/fair/tickets/reserve_seat.md#proof-strategy) · [Glossary](../glossary.md)
```

When a journey crosses modules, show it once in the nearest common owner's `__plan__.md`. Use a
small captioned map with links to the relevant child modules. Link the design comparison from the
matching `__research__.md`. Keep the proposal, sources, tradeoffs and candidate properties in the
owning research page, not in the index.

For example, a web form and an API might both take part in a booking. Follow the code on each side:

```text
Source                                Same key under plans/ and research/
apps/web/src/Rooms/BookingForm.tsx  →  apps/web/Rooms/BookingForm/submit.md
services/api/src/Rooms/Reserve.ts   →  services/api/Rooms/Reserve/reserve.md
```

**Caption:** The form submits the request. The API reserves the room. Each public operation keeps its
own pair. The root indexes connect the two branches. Don't collect them under a new `booking/` folder.

Share a definition, assumption, property catalog or model explanation once at the nearest common owner.
Link it from the owning index and every dependent page. Create a shared page only when it serves a purpose.

## Write the pair

Use the [operation template](template.md) for intent. Quote the contract on the real code or the justified
executable model. State each functional and security invariant independently in caller terms. Give it an inline
diagram, caption and concrete Gherkin scenarios, including adversarial cases for security. Capture decisions,
remaining questions and their assumptions there. Put experimental results, inventories, fault reports and
intermediate work in research instead. Retain test status on the plan without copying logs into it.

On the research page, start with the same API name and links. Write only what applies:

- **Observations:** identify source revisions, reference implementations and behavior callers can observe.
  Cite relevant prior work at the point it informs a choice.
- **Rationale:** trace the feature or failure to the responsible entrypoint, then to the property and its check.
  Keep optional ideas distinct from agreed behavior. For each candidate property, connect evidence to the plan invariant it supports or challenges.
  Give edge cases, counterexamples and rejected alternatives. Label observations, intended guarantees,
  hypotheses, confirmed defects and open questions separately.
- **Proof strategy:** use the heading `## Proof strategy`. Explain the formalization, proof steps, assumptions,
  trusted dependencies and tool limits. Say how differential and property-based tests can distinguish correct
  from incorrect behavior. Link to the actual formal files and applicable shared reasoning. Distinguish proposed
  checks from results.

For example, a plan might promise that a refused reservation leaves the seat owner unchanged. In research,
explain why a check of the number of occupied seats is insufficient: swapping two owners preserves that number.
Propose comparing the entire ownership map before and after a refusal. Don't report a swap as an observed defect
without evidence.

Organize model reasoning by the behavior's owner, never by checker. Give an independent protocol without a
source owner its own logical module. Keep executable models beside the owning source, outside both
documentation trees. For example, `games/fair/src/tickets/SeatOwnership.model/` holds the TLA+ files,
while `research/games/fair/tickets/seat_ownership.md` explains them. For a shared model, keep one copy
at the nearest common source owner. Document the abstraction, assumptions, state transitions,
implementation mapping and limitations once in that owner's research. Each operation still has its own
plan and proof strategy. For existing code replay real implementation traces against the model and report
mismatches or missing traces. A model check alone doesn't establish correspondence.

## Migrate without losing intent

Map each old path and section to its new owner before moving content. Split grouped plans, merge duplicate
coverage and preserve human wording, decisions, review status, figures, evidence and guarantees. Move status
and decisions onto the operation, not into separate files. Convert standalone diagrams to inline figures and
keep supporting material with its research. Repair inbound links, cross-links and anchors, including callers
outside the trees. Compare the result against the original inventory before removing superseded paths. Don't
change a guarantee to make the migration easier. Surface conflicts and unassigned material instead.

## Validate and report

Run the plan check on each operation. Also use a script to check the following against the independent
inventory. Plan syntax alone can't establish coverage.

1. Compare both index sets to the code's logical modules, including both roots. Check casing and operation order.
   Matching trees can both be wrong. Trace each operation back to its owning source or proposed declaration.
2. Compare each tree's operation paths and identifiers to the inventory, one pair per entrypoint. Reconcile
   all guarantees, scenarios, decisions and contributions against the migration map.
3. Walk each tree from its own root. Check parent, child, operation, counterpart and dependency links in both
   directions where required. Resolve paths and heading anchors. Check inbound links and stale paths too.
4. Find orphans, missing or duplicate operations and unnecessary copies of shared evidence. Fix discrepancies
   and rerun. If something can't be checked, say what and why.

Report modules covered, plan indexes, research indexes, entrypoint pairs, shared research documents, broken
links, orphaned documents, missing or duplicate entrypoints and remaining coverage gaps. Name the checks run.
