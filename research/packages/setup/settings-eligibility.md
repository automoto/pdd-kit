# Status line eligibility scope and limits

[Module](__research__.md) · [Definitions and assumptions](../../../plans/packages/setup/eligibility-glossary.md)

Setup leaves dangling links in place and writes no Copilot status line for a Windows command path containing `%`. A skipped edit need not fail the call. TLC checked a model of one call on stable paths, not the TypeScript.

## What the calls cover

[Issue 645](https://github.com/githubnext/pdd-kit/issues/645) and [the setup change](https://github.com/githubnext/pdd-kit/pull/654) distinguish a missing settings file from a link to a missing target. The model represents the link and the file contents separately. Node's `lstat` and `readlink` distinguish the link itself from its target.

- **Assumed scope:** one offer without an existing line or a live record, or one OpenCode operation. The separate StatusLine model covers renewal and restoration.
- **Outcome:** keeping the files does not necessarily fail the offer. Windows Copilot reports a `%` in the command path before reading settings. Otherwise a no, a remembered no or no terminal without an option can mask a read failure.
- **OpenCode:** installation checks `opencode.json` and `tui.json`. Removal also checks `cli.json`. The first problem in that order prevents all list writes in this call.
- **Assumed environment:** paths stay distinct and stable. The prompt returns yes. File writes succeed. A preview does not write. The model excludes alternative `.jsonc` files and unrelated setup steps.

## Intent review

The model checks the behavior requested in [#645](https://github.com/githubnext/pdd-kit/issues/645). The limits above remain assumptions. The maintainer has not separately reviewed the model.
