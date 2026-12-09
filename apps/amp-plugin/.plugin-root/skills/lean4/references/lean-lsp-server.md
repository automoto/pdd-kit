# Check a Lean proof with the language server

If you're editing a Lean proof and your agent has the Lean language server's tools, use them to
inspect one goal or file before rebuilding the project. Use the [tool reference](lean-lsp-tools-api.md) for call arguments
and result fields.

## Before you begin

The tools come from the `lean-lsp` Model Context Protocol (MCP) server. pdd-kit does not install or
start it: your agent has its tools only when someone added the server to the agent's MCP
configuration. Your agent lists the server's tools under its own names, usually with the server's name
as a prefix; look for `lean_goal` and `lean_diagnostic_messages`.

If your agent has no such tools, or the server is off, check every change with Lake as below: the
build and `lake env lean` need no server.

If imports aren't built, run `lake build` from the Lake project root. If the project documents a
cache command, run it first. For Mathlib projects with a cache executable, use `lake exe cache get`.

## Check a change

Use the following steps to test one proof change:

1. Inspect the target with `lean_goal` at the tactic line. Omit `column` to see goals before and
   after the line.
2. Search for a declaration you know by name with `lean_local_search`. For an unknown lemma, search
   by its type with `lean_loogle` or describe the statement to `lean_leansearch` or `lean_leanfinder`.
3. Try candidate tactics with `lean_multi_attempt`. Check each attempt's goals and diagnostics
   before you apply a tactic. The tool doesn't edit the file.
4. Apply the tactic. If Lean offers a “Try this” suggestion, use `lean_code_actions` to inspect the
   proposed edit before you apply it.
5. Check the edited file with `lean_diagnostic_messages`. If you need to see which goals remain,
   query `lean_goal` again.

If `lean_goal` reports `still_elaborating` or diagnostics report `partial: true`, query again after
elaboration. To check a file without the server, run the following command from the Lake project root:

```bash
lake env lean FILE.lean
```

Replace `FILE.lean` with the file's relative path. The command uses already built imports. If you
edited an imported module, rebuild it first with `lake build MODULE`, replacing `MODULE` with its
Lean module name. Use `lake build` for the full project and review warnings, including `sorry`.

## When search finds nothing

If `lean_local_search` reports a missing `rg`, install ripgrep and check that `rg --version` works
on the server's path. If a remote result isn't in the project, check imports or look for a local
alternative. If remote search is unavailable, use local search, `exact?`, or `apply?` in Lean.
