# Lean language server tool reference

Use this reference for arguments and results when inspecting a Lean proof through Model Context
Protocol (MCP) tools. For setup and the editing loop, see [Check a Lean proof with the language
server](lean-lsp-server.md).

## Find the tools

Your agent lists the `lean-lsp` server's tools under its own names, usually the tool name below with
the server's name as a prefix. Read the schema your agent shows for a tool before you call it: the
server's schema is the authority for its arguments.

## Inspect a file

In the following table, `file_path` is an absolute path or, unless noted, a path relative to the
Lake project root. Line and column numbers start at one.

| Tool | Required arguments | Result |
|---|---|---|
| `lean_goal` | `file_path`, `line` | Goals at a position in a tactic proof |
| `lean_term_goal` | `file_path`, `line` | The expected type for a term |
| `lean_diagnostic_messages` | `file_path` | Errors, warnings, and other diagnostics |
| `lean_code_actions` | Absolute `file_path`, `line` | Suggested edits in `actions`, including “Try this” fixes |
| `lean_hover_info` | `file_path`, `line`, `column` | Type and documentation at the start of an identifier |
| `lean_file_outline` | `file_path` | Declarations in a file |
| `lean_declaration_file` | `file_path`, `symbol` | The declaration's source and location from the context of `file_path` |

For `lean_goal`, omit `column` to get `goals_before` and `goals_after` for the line. With `column`,
the response includes `goals` and a `status`. `complete` means Lean finished the proof at that
position. `no_goal_at_position` means the position has no proof state. `still_elaborating` means
the query timed out before Lean finished; if Lean is still elaborating, query again. An empty
`goals_after` isn't proof of success. Check diagnostics for the tactic and file as well.

To print only errors from a file, call `lean_diagnostic_messages` with these arguments:

```json
{ "file_path": "FILE.lean", "severity": "error" }
```

Replace `FILE.lean` with the file's path relative to the Lake project root. If the call reports an
error, read it in the result's content. Otherwise, read the diagnostics in the result's `items`. For
example, a proof with an open goal on line two reports an `error` whose message starts with
`unsolved goals`.

Omit `severity` to see warnings as well. You can also filter by `start_line`, `end_line`, or
`declaration_name`. If the diagnostic result reports `partial: true`, `still_elaborating_lines`
identifies the pending ranges. Wait for elaboration before relying on an empty result.

## Try tactics or a Lean snippet

For `lean_multi_attempt`, pass `file_path`, `line`, and `snippets`, an array of candidate tactics.
Pass `column` if you need to target a position within the line. The tool doesn't edit your file.
If the call doesn't report an error, read the result's `items`. For each attempt,
check `diagnostics`, `timed_out`, and `goals` together. An attempt can have no goals and still have
an error. Apply a successful candidate, then check the edited file again.

To check an isolated snippet, pass self-contained Lean `code`, including imports, to
`lean_run_code`. If the server hasn't found the project yet, call a file-based tool first.
To profile one proof, pass `file_path` and `line` to `lean_profile_proof` and read the reported line
times. Use `lean_verify` with `file_path` and `theorem_name` to inspect axioms for one theorem.
`lean_verify` doesn't replace the project's build or its axiom audit.

## Find a lemma

Use the following tools to search for a declaration or a proof hint:

| Tool | Required arguments | Use it for |
|---|---|---|
| `lean_local_search` | `query` | Find a declaration name or prefix in the project and its libraries |
| `lean_loogle` | `query` | Find lemmas by a type pattern or constants they mention |
| `lean_leansearch` | `query` | Describe a statement in words |
| `lean_leanfinder` | `query` | Search Mathlib by mathematical meaning or proof-state text |
| `lean_hammer_premise` | `file_path`, `line`, `column` | Find lemmas to try at a goal position |

If the server hasn't identified the project, pass `project_root` to `lean_local_search` or call a
file-based tool first. Remote searches depend on their services and can be rate-limited. Check a
remote result against the project's installed library before using it. Use `lean_hover_info` or
`lean_declaration_file` for details, then try the lemma in the proof.
