# PDD Kit scope and limits

[Module](__research__.md) · [Definitions and assumptions](../plans/glossary.md)

Installs PDD Kit into a person's coding agents, routes each unit of code to a proof backend, runs that backend's pinned tools, and serves structural code search.

```mermaid
flowchart LR
    rel["release.yml: archives, SHA256SUMS, provenance"] --> inst["installers"]
    inst --> copy[("installed copy + record")]
    inst --> setup["pdd-kit setup"] --> agents["agents: extensions and plugins"]
    agents --> env["sessionEnvironment"]
    agents --> mcp["pdd-kit mcp"] --> ag["ast_grep + native search"]
    agents --> tool["pdd-kit tool: backend, plan check, a backend's tool"]
    tool --> tools[("tools folder + marks")]
    un["pdd-kit uninstall"] --> copy
    un --> tools
```

**Caption:** How the entrypoints reach each other: a release feeds the installers, the installers fill the installed copy and set up the agents, each agent session reaches pdd-kit's commands, and uninstall reads what the installers and the tool installs left behind.

The review below describes the original boundary. Separate operation drafts now cover additional public calls. They do not expand the claims of the original proofs.

## Executable models

Follow the links in each operation's model research to the executable files beside the owning source. For example, [the roots model](../packages/core/src/mcp/McpRoots.model/) sits next to [the server](../packages/core/src/mcp/server.ts). Each model folder holds the configurations CI runs. Replay inputs and negative cases live in subfolders.

Source links pinned to earlier commits show the paths at those revisions. Keep those citations for the original results. Before approving a draft against the moved code, pin its formal links to the new revision and rerun the checks. A passing replay covers the traces it ran, not every behavior of the implementation.

## Intent review

**Status:** draft. Not reviewed for intent yet. The plan stays a draft until a maintainer answers "Does this plan match what you meant?"

## Decided

- **Release versions.** The maintainer chose bare version tags, starting with `0.0.1`. The checkout keeps `0.0.0`. CI stamps the tag into the build and archives. GitHub publishes the release after all eight platform installs pass. The installers also accept the exact tag of a historical release with a `v` prefix.
- **Scope.** The plan's entrypoints are pdd-kit's public interfaces as a caller meets them: the installers, the `pdd-kit` command and its `setup`, `uninstall`, `tool` and `mcp` commands, the `ast_grep` tool, the native search, and `pdd-kit tool verus scaffold`. Each tool and each tool's command line has its own entrypoint only where it holds a rule worth proving or testing on its own. The plan leaves out CI's proof jobs, and the backends' tools that check the proofs and their quality, `pdd-kit tool BACKEND trust`, `trust-gate`, `spec-quality` and `mutate`, beyond what the `pdd-kit tool <backend> <tool>` entrypoint says of every tool.
- **Backends.** TypeScript is checked with LemmaScript and Rust with Verus. The MCP roots exchange is a protocol between the client and the server, so a TLA+ model checks it.
- **Proved rules, tested commands.** The pinned `lsc` 0.6.19 judges a whole file, and every entrypoint's file is refused. For example, `pdd-kit tool backend packages/core/src/backends/registry-rules.ts::unitSubjectOf` lists 14 reasons: closures over module state, module-scope tables, and `node:` imports. So:
  - Each decision rule moves, unchanged, into a file of its own that LemmaScript proves.
  - The entrypoint calls that file.
  - The plan states the proof as covering the rule, and states the command's use of the rule as its own invariant, which integration tests check.
  - The refusal message itself prescribes this: "pass any other state in and return the new state instead".
- **The installer's own .git.** The record leaves out only the copy's top-level .git, as today. A change to keep a .git at any depth is proposed separately.
- **The removal plan's report.** The removal plan lists an entry for removal only when it is a file or a link whose SHA-256 or target matches the record. A hand-edited record that names a .git, a pipe or an unread file no longer shows it as removed. It was never removed.
- **A record that changes while uninstall runs.** Before removing anything, uninstall reads the installer's record again from disk, as it always has. If that second read no longer lists a planned file, the file is now kept. Before, uninstall stopped partway with a TypeError.
- **Canceling a call.** A tool call whose cancellation the server reads before the call finishes gets no response on any path, including a cancellation that arrives while the call waits for roots. A cancellation read after the call finished changes nothing. The fix landed on its own, before the model of the roots exchange.
- **A second initialize.** pdd-kit mcp refuses a second initialize with a JSON-RPC error and keeps its state, as MCP's one initialize per session expects. Before, a second initialize left a stale roots state that refused every call.
- **Tool marks.** The proof covers tool and version names in printable ASCII with no quote or backslash, which every pin uses, as a test shows. PDD Kit installs and marks no tool with another name, so the installer and `uninstall --purge` read every mark with the one proved check.
- **Proof tests beside the code.** A rule's proof tests sit in a test file beside it, as `<rule>.test.ts`, and `npm test` runs them. When a contract calls a helper from its own file, lsc cannot carry that contract into a separate test module, so that rule's proved examples sit in the rule's own file, and only its refuted claims stay in the test file. This is how the shell-quoting rule is laid out.
- **Settings read in the old order.** Resolution reads a setting only when the routing rule reaches it, as before. A setting the plan or the unit's own setting makes irrelevant is never read, so an invalid one does not change the result.
- **Proof files stay out of releases.** The Lake packages, the Lean files, the proof tests beside the code, the plans and the models are for CI only. The release archive leaves them out, and a test checks that.
- **Tool installs are pinned.** elan and rustup install only from pinned, checksum-checked releases, and a platform without a pinned digest stops the install. Each of these fixes landed before the CI that copies pdd-kit's install commands.
- **lsc's union-field reads.** LemmaScript's backend refuses code that reads a field several union variants share without first narrowing to one variant, because lsc 0.6.6 translated such a read wrongly. The backend still refuses it with the pinned lsc 0.6.19.
- **A folder named like `..cache`.** The roots rule counts a folder inside a root whose name starts with `..`, such as `..cache`, as inside. A path whose first segment is exactly `..` counts as outside, and so does an absolute one, such as a path on another drive. On POSIX, a name that starts with `..\`, where the backslash is part of the name, also counts as outside, which refuses more than it must. Before, such a folder was refused.
- **Scaffold checks a whole path first.** Before scaffold makes or opens any part of a path below the folder it already holds, it checks every part with the one-name rule, so a refused part leaves no folder behind. Scaffold reads what it decides from, and writes, through folder handles that it holds open until it finishes.
- **Trust accounts decide through one proved rule.** LemmaScript's, pulse-c's, pulse-csharp's and Verus's trust accounts each say `trust account: justified` only when the proved ledger rule holds, in `pdd-kit tool <backend> trust` and in the committed trust gate. The plan shows that rule under `pdd-kit tool <backend> <tool>`.
- **CI checks the proofs.** Every pull request runs the LemmaScript proofs and the Verus proofs of the natives kernel, each through the trust gate committed in `.github/pdd-kit/`, and TLC on every configuration of the MCP model.
- **Paging `ast_grep` end to end.** A TLA+ model checks, for small bounds, that following each skip the limit line names shows every match exactly once, in order, while the pattern, its options, the effective roots and the searched files, and so the ordered matches, are unchanged between calls. A change between calls can repeat or skip a match. The proofs show that each named skip is one the skip rule takes when the total fits a u32; they don't extend the exactly-once check to that range. An integration test pages a real search of 130 matches through `runAstGrep` and through `pdd-kit mcp`.

## Open

- A folder name with a `:` is one sh word, but more than one PATH entry. The plan's PATH invariant promises the order of the folders it is given, not how many entries PATH has.
