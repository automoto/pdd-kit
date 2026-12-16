[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Inputs and effects

**Offer**:
One call for a profile without a status line, live record or saved command. The profile can have a remembered no.
_Avoid_: renewal

**Request (`req`)**:
One offer or OpenCode operation. `route` selects Claude Code, Copilot or Droid using sh, Copilot on Windows, OpenCode installation or OpenCode removal. `dry` means preview.
_Avoid_: whole setup run

**Mode**:
`yes` and `no` are explicit options. Without an option, `prior` has a remembered no. `skip` has no terminal and `ask` has a terminal with a yes ready. OpenCode uses `none`.
_Avoid_: consent inferred from installation

**Blocked**:
The Windows Copilot route with `percent` true. A single `%` anywhere in the executable path suffices. [Command selection](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/status-line.ts#L117-L132) can stop the offer before a read.
_Avoid_: only a matched pair

**File**:
`link` records whether a symbolic link occupies the path. `body` describes the file there or at its fixed target. `gone` means absent, `unreadable` a read error other than missing, and `invalid` malformed JSON. `empty` means valid settings without this line or plugin. `kit` means the added line or the plugin URL is present.
_Avoid_: missing link for missing target

**Broken**:
A link whose target is absent. An [absent path without a link](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/status-line.ts#L78-L96) also has body `gone` but is not broken.
_Avoid_: unreadable file

**Bad**:
A broken link, unreadable file or invalid file. A readable but malformed document is bad.
_Avoid_: absent path

**Observations (`entry`, `disk`)**:
Files before and during the call. `Len` counts one file for offers and three for OpenCode, including the unexamined third file during installation.
_Avoid_: full file contents

**Step (`phase`)**:
The call's current step. `write` precedes the settings write and `done` marks the reply. `asked` records whether a prompt occurred. `fault` holds the first failed read's position or zero.
_Avoid_: progress guarantee

**Record (`rec`)**:
`none` means no record and `declined` means a remembered no. `created` and `edited` distinguish adding a file from changing one.
_Avoid_: backup

**Reply (`result`)**:
`dangling`, `invalid` and `unreadable` denote failures. `percent`, `declined` and `skip` denote success without adding a line. `skip` has no completion message. `wouldAsk` and `wouldAdd` describe previews. `added` denotes an actual addition.
_Avoid_: permission to write

## Checking

**Invariant**:
A rule that must hold in every reachable state of the bounded **formal model**.
_Avoid_: proof of the program

**Test**:
One concrete check of an **invariant** against the model or running code.
_Avoid_: SPOT

**Formal spec**:
A contract on the code itself. This plan has no such proof.
_Avoid_: model

**Formal model**:
A TLA+ description of the calls. The checker TLC explored 26,255 distinct states per [main configuration](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/MCStatusLineEligibility.cfg#L1-L5) and [example configuration](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpots.cfg#L1-L4). Both queues emptied.
_Avoid_: all possible executions

**OfferWrites**:
The rule for changing settings, asking and recording an addition. A preview never adds a line.
_Avoid_: return code

**OfferReply**:
The rule for the outcome a caller receives. A remembered no takes priority over a read problem without an explicit option.
_Avoid_: filesystem effect

**Preflight**:
The rule for failures before any OpenCode write. The file order is `opencode.json`, `tui.json`, then `cli.json` only on removal.
_Avoid_: rollback

**Lists**:
The rule for OpenCode's plugin URL. Installation reports `installed` or `already`. Removal reports `removed` or `nothing`. A preview uses the same replies.
_Avoid_: statusLine command

## Relationships

- One [modeled call](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibility.tla#L1-L75) has a fixed request and fixed input paths. It cannot overlap another call.
- [Examples and false claims](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpots.tla#L4-L51) use the same starting cases. Each false claim produced a counterexample. [Separate checks](https://github.com/githubnext/pdd-kit/blob/7fdde84a4273559a9db13907fbb717ff030ed5a0/models/tla/StatusLineEligibility/StatusLineEligibilityClients.tla#L4-L41) substitute wrong effects or replies.
- The [setup tests](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/test/setup.test.ts#L642-L751) cover linked settings and simulated Windows commands. The [removal test](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/test/uninstall.test.ts#L695-L722) covers three live links.

## Flagged ambiguities

- “No write” concerns modeled settings and status line records. The [outer setup loop](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/index.ts#L137-L162) can install an integration and save state even after an offer fails.
- “Success” can mean that setup explains why it kept existing settings. A [skipped offer](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/index.ts#L93-L103) can also lead to advice from the caller.
- “Checked” means TLC completed the finite searches. The tests rejected 23 altered rules and 50 altered model variants. Independent review confirmed that three surviving changes preserve the same logic. The checker could not evaluate 14 changes.
- The [replay coverage check](https://github.com/githubnext/pdd-kit/blob/7fdde84a4273559a9db13907fbb717ff030ed5a0/models/tla/StatusLineEligibility/crosscheck/coverage.mjs#L1-L63) covered 228 of 262 selected source lines. It does not establish equivalence for every input.

## Trusted Computing Base

**Translation and bounds** *(assumed)*:
The hand translation groups resolution, reading and link inspection into one step per file. Each path and target stays distinct and stable. The model excludes retries, renewal, status line restoration, external edits and crashes. → [`StatusLineEligibility.tla:1-40`](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibility.tla#L1-L40)

**Link identity** *(assumed)*:
The filesystem distinguishes a missing path from a missing target. It resolves live links and returns the target text of dangling links. No parent changes, chains, cycles or junctions enter the check. → [`programs.ts:145-163`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/programs.ts#L145-L163)

**Command selection** *(assumed)*:
The [Copilot definition](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/agents.ts#L461-L472) selects cmd on Windows. The model uses only the percent flag. Tests simulate Windows on Linux. No test here runs cmd.exe or checks variable expansion. → [`status-line.ts:56-65`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/status-line.ts#L56-L65)

**Consent and persistence** *(assumed)*:
An interactive answer is yes. The reread sees the same settings. No live record or saved command intervenes. A saved record persists before the next write. → [`status-line.ts:171-248`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/status-line.ts#L171-L248)

**OpenCode files** *(assumed)*:
No `.jsonc` alternative exists. Each valid list represents only whether the exact URL occurs. The model does not check formatting, unrelated values or duplicate entries. → [`agents.ts:298-347`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/agents.ts#L298-L347)

**File operations** *(assumed)*:
Each write succeeds separately at the resolved path. Failure during a write and changes between checking and writing lie outside the model. → [`json-file.ts:5-42`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/json-file.ts#L5-L42)

**Trace comparison** *(assumed)*:
The [recorder](https://github.com/githubnext/pdd-kit/blob/7fdde84a4273559a9db13907fbb717ff030ed5a0/models/tla/StatusLineEligibility/crosscheck/replay.mjs#L44-L126) maps synthetic files and actual replies to the same categories. Replay compares input and output, not every internal read or write. It checks at most eight modeled transitions before return. → [`TraceEligibility.tla:5-20`](https://github.com/githubnext/pdd-kit/blob/7fdde84a4273559a9db13907fbb717ff030ed5a0/models/tla/StatusLineEligibility/crosscheck/TraceEligibility.tla#L5-L20)

</details>
