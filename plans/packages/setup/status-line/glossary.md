[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Status lines

**Profile**:
A resolved settings path for one agent. A is the first path. B starts without a file and can receive a copy of A before the second offer.
_Avoid_: account

**Setting**:
The whole `statusLine` value in a **profile**, including its options. `mine` means `echo sky` and `theirs` means `echo night`. `kit1` and `kit2` use different PDD Kit paths. `padded1` and `padded2` keep those commands but change the padding to 7 in the [replay](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/replay.mjs#L72-L106).
_Avoid_: entire file

**Restore record**:
One [record per agent](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/machine.ts#L27-L53) with the path, creation flag (`created`), earlier **setting** (`before`), last written setting (`wrote`) and hashes. `live` means this record exists. `declined` remembers a no instead. `none` means setup has neither.
_Avoid_: backup

**Renewal**:
Setup's update of its own **setting** for a PDD Kit command at another path. Setup keeps the **restore record**'s path, `created`, `before` and `original`, even when the settings file now has other keys.
_Avoid_: second install

**Saved command**:
A separate file for a personal command such as `echo sky`. The record holds its hash in `original` only if setup saved one. The model uses a yes or no for `original`.
_Avoid_: saved settings

**File hash (`written`)**:
The SHA-256 hash of the entire settings file that setup last wrote. The model uses the **file** value instead of the hash.
_Avoid_: hash of the command

**Permission**:
A restore outside a dry run with a matching listing and no settings read error. The listing binds the serialized live **restore record** and the path as it resolves now. A missing file counts as no setting.
_Avoid_: operating system permission

**Request (`req`)**:
One offer or restore for a **profile** (`file`). `cmd` names the requested command. `mode` distinguishes the [options and the case with no terminal or option](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L528-L550) (`yes`, `no`, `skip`), possible answers (`askYes`, `askNo`) and `restore`. `dry` marks a preview and `bound` represents the listing comparison.
_Avoid_: session

**Observed state (`disk`, `initial`, `entry`)**:
Two **profiles**, the **saved command** and the in-memory **restore record**. `initial` is the state at the start of the call. `entry` starts with that state and includes any modeled changes during the prompt.
_Avoid_: durable storage

**File**:
A **setting** and an `extra` flag for one other key, the night theme. `empty` has no status line, `missing` has no file and `bad` represents invalid JSON. The theme can appear before or after **renewal** or disappear after renewal.
_Avoid_: bytes

**Step (`phase`)**:
The current point in the call. `write` precedes the first settings write. On **renewal**, `renew` checks the saved command. `renewRecord` precedes the record update and `renewWrite` precedes the settings update. `offered` and `restored` mark replies. `asked` records a prompt and `result` classifies the reply.
_Avoid_: completion guarantee

## Checking

**Invariant**:
A rule that must hold in every reachable state of the **formal model** within its bounds.
_Avoid_: unbounded proof

**Test**:
One concrete example of an **invariant** checked against a **formal model** or the running code.
_Avoid_: SPOT

**Formal spec**:
A contract on the code itself. This plan has no such proof.
_Avoid_: model

**Formal model**:
A description of the code's behavior in TLA+ that TLC checks instead of the code.
_Avoid_: TypeScript proof

**TLC**:
The tool that checks the TLA+ model, not the TypeScript. The [five rules and 13 checks of wrong outcomes](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/MCStatusLine.cfg#L1-L9) passed on 12,684 distinct states. The [16 examples](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpots.cfg#L1-L7) passed on the same number of states. Both searches finished with no queued states.
_Avoid_: proof of all executions

**Differential test**:
A comparison of the model with calls to setup and uninstall for temporary Claude profiles on [generated traces](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/replay.mjs#L20-L30) and [48 fixed cases](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/replay.mjs#L31-L51). All three seeds gave zero disagreements. The replay runs neither Claude itself nor other agents. The [replay](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/TraceStatusLine.tla#L9-L30) checks the setting and saved command during the prompt and the results at call boundaries, not every internal write. The [Claude tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/replay.mjs#L151-L214) also compare the stored record, hashes and restored setting on the calls they exercise.
_Avoid_: proof of correspondence

**Line coverage**:
The share of `status-line.ts` that the [replay measured](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/coverage.mjs#L1-L35) with V8, Node's JavaScript engine. Each seed reached 247 of 265 lines (93.21%), excluding blank lines and comments. The measurement uses the innermost V8 range at the first nonspace character on each line. It counts neither branches nor checks of the result. The [replay files](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/manifest.json#L1-L17) include the [shared helper for reading coverage reports](https://github.com/githubnext/pdd-kit/blob/7fdde84a4273559a9db13907fbb717ff030ed5a0/models/tla/McpRoots/crosscheck/coverage.mjs#L43-L81).
_Avoid_: branch coverage

**Wrong outcome**:
A possible error, such as saving the old file hash on renewal. The [checks](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineClients.tla#L4-L61) substitute a wrong result or file state and check that the rule rejects it. Separately, TLC found a counterexample to each of [16 wrong claims](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpots.tla#L4-L73).
_Avoid_: observed bug

**Mutation test**:
A test of whether the checks notice a deliberate change. The quality checks for planning and after proof passed for the default selection, not every possible change. Of 237 available changes to the rules, the checks tried 30, detected 20 and could not judge nine. One had the same meaning. Of 307 available model changes, the checks tried 60, detected 37 and could not judge 17. Six had the same meaning.
_Avoid_: proof of the TypeScript

**Equivalent change**:
A change in notation that leaves the meaning intact. Seven changes replaced the first `/\` bullet with `\/`. An independent comparison with SANY, the TLA+ parser, confirmed the same two conditions in the same order at each site. The new “or” list has only one item, so that item still joins the next with “and”. The sites were [Consent](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpec.tla#L42-L46), [both lists in ListAndRestore](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLine.tla#L47-L53), [Recheck](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLine.tla#L87-L94), [Record](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLine.tla#L97-L101), [RenewRecord](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLine.tla#L112-L114) and [ReadRestore](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLine.tla#L124-L129).
_Avoid_: missed error

**KeepsOwner**:
The [rule for offers](offer-status-line.md#invariants) that protects a different **profile** and a **saved command**. The [Claude tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/uninstall.test.ts#L632-L693) cover a second profile, a cleared setting and a later refusal.
_Avoid_: multiple records per agent

**Consent**:
The [rule for installation](offer-status-line.md#invariants) that requires a yes for the same **setting** setup offered. Setup records what it found before writing. A [first interactive no](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L403-L422) can write `declined` without editing settings. The [order and record checks](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineClients.tla#L16-L23) reject an early settings change, a stale first record or a missing file hash. A **renewal** needs no new yes.
_Avoid_: no writes of any kind on refusal

**Bound**:
The [rule for leaving files and records alone](restore-status-line.md#invariants) without **permission**. Uninstall checks for a live record, then a matching listing, then a settings read error. A dry run can still report what uninstall would change. A [failed check rules out a restore reply](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineClients.tla#L51-L53) even then.
_Avoid_: a file content check alone

**Undo**:
The [rule for restoration](restore-status-line.md#invariants) using the listed **restore record**. With **permission**, uninstall [drops that record](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineClients.tla#L55-L57) even if the person changed the **setting**. It removes the unchanged command setup saved even in that case. A [path in place of a hash](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/uninstall.test.ts#L612-L630) does not authorize removal.
_Avoid_: full rollback

**OwnedChange**:
An [offer for a different command](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L128-L139) where the live **restore record** matches the resolved **profile** and the full **setting**. A copy in B or a change to padding does not qualify.
_Avoid_: same command text

**SavedIntact**:
The [check against `original`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L258-L266). If setup recorded a hash, the **saved command** must be a readable regular file with that hash. Otherwise the path must be empty, with no file or link there.
_Avoid_: no change reported

**Renewing**:
An [offer that renews the line](offer-status-line.md#invariants). It meets **OwnedChange** and **SavedIntact**, runs outside a dry run and does not use `--status-line no`.
_Avoid_: reinstall

**Renew**:
The [rule for renewal](offer-status-line.md#invariants). Setup asks nothing for **OwnedChange**. It honors `--status-line no` first, checks the saved command next and only then previews or writes. On renewal, setup updates `wrote` and `written` before it writes the new **setting**.
_Avoid_: new consent

## Relationships

- One agent has at most one live **restore record** and one **saved command** across both **profiles**. The [setup tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L363-L401) exercise three agents with [separate commands and options](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L593-L640).
- One modeled history has one initial offer, at most one retry after installation, and one restore if it reaches the end.
- One **request** has at most one prompt. Setup rechecks ownership, the resolved path and the **saved command** on either answer. Only a yes triggers another settings read.

## Flagged ambiguities

- “Restored” means the earlier **setting**, not the whole file. After **renewal**, uninstall restores the person's original setting, not `kit1`, if the renewed setting still matches and uninstall has **permission**.
- “No” at the prompt can save a refusal. The [`--status-line no` option](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L171-L180) stops renewal without saving a refusal. Renewal needs no prompt because the person already agreed.
- “Same setting” means [equal after sorting object keys](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L40-L47). Setup can report “already set” for the same command even if the person changed its padding. An offer for a different command then follows the normal consent rules, not renewal.
- “Unchanged file” alone does not justify deletion. Setup must have created the file, `statusLine` must be its only key and the bytes must match the last **file hash**.
- “Windows” in the [command tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L655-L705) means a simulated platform. The [Copilot test](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L741-L751) checks that setup writes no command for a path with `%`. The [PowerShell test](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup-windows.test.ts#L191-L202) requires Windows and did not run here.
- A [working settings link](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L642-L653) has an existing target. Setup [refuses a dangling link](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L719-L739) and leaves it in place. The renewal model covers neither settings links nor Windows command construction.
- “Checked” means that TLC found no violation within these bounds. The fixed cases reached the conditions for all 16 examples and all 13 checks of wrong outcomes. Only the model tried those wrong outcomes, not the TypeScript.
- A mutation score of 100% counts only the selected changes that the checks could judge and that changed the meaning. It excludes seven equivalent changes and 26 changes the checks could not judge. It says nothing about unselected changes or line coverage.

## Trusted Computing Base

**Translation of the calls** *(assumed)*:
The hand-written TLA+ model covers one agent outside Windows, two profiles, at most two offers and one restore. It uses four commands, two settings with edited padding and one theme. Calls do not overlap or crash. Settings can change between calls and during an interactive yes. A saved command can appear during either prompt reply. The model does not require a call to finish. → [`StatusLine.tla:1-145`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLine.tla#L1-L145)

**Settings and prompt** *(assumed)*:
The model assumes no outside change to the profile path or record during a call. The [prompt tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L424-L526) exercise changes to both in temporary homes. Prompt replies reduce to yes or no. The model checks reply categories, not output text, cleanup messages or command execution. → [`status-line.ts:164-249`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L164-L249)

**Saved command identity** *(assumed)*:
Only `mine` matches the recorded command. `changed` can also mean a file appeared where setup saved none. `link` means a link at the saved file, not a linked parent folder. The [renewal tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L753-L849) exercise matching, changed and unexpected files. The model assumes the [file checks](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/programs.ts#L153-L189) distinguish absence from a link and read only a regular file. → [`status-line.ts:258-277`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L258-L277)

**Path and listing comparison** *(assumed)*:
The model takes agreement of the serialized record and resolved path as one input. The [listing tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/uninstall.test.ts#L574-L610) change a link or the record during confirmation. The model does not check identity changes after comparison. → [`status-line.ts:279-312`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L279-L312)

**Equality and cleanup** *(assumed)*:
The model assumes equal file values mean identical bytes and excludes formatting-only edits and hash collisions. The theme stands for all keys besides `statusLine`. The [uninstall tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/uninstall.test.ts#L476-L552) exercise changes to other keys and commands. The model assumes real directories for the data folder and the folder with the saved command. → [`status-line.ts:314-356`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L314-L356)

**File operations** *(assumed)*:
JSON updates retain other settings. Each file operation succeeds separately. The checks exclude partial writes, exceptions and races between the checks and writes. The [setup tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L552-L591), not the model, check permissions and whether setup prints the private command. → [`json-file.ts:5-42`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/json-file.ts#L5-L42)

**Record persistence** *(assumed)*:
[Setup saves the record](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L233-L277) before writing the setting. The model treats the record update and its save as one step. Restore drops the record in memory. Its caller saves later, outside this check. → [`uninstall.ts:347-360`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/uninstall.ts#L347-L360)

</details>
