# Status line setup and removal scope and limits

[Module](__research__.md) · [Definitions and assumptions](../../../../plans/packages/setup/status-line/glossary.md)

Setup can update its own status line for a new PDD Kit path without asking again. An unexpected saved command blocks the update. Uninstall can still restore the person's earlier setting without losing other keys added before the update.

## Intent review

**Matches my intent.** The maintainer confirmed the following scope for [#639](https://github.com/githubnext/pdd-kit/pull/639).

A status line belongs to the profile that accepted the offer. Setup preserves other profiles. Uninstall restores only the matching setting.

## Limits

The model covers one agent outside Windows, two profiles, at most two offers and one restore. The plan also keeps two [issue 645](https://github.com/githubnext/pdd-kit/issues/645) cases outside that model. Setup refuses a dangling settings link and leaves it in place. On Windows, setup writes no Copilot command if the PDD Kit path contains `%`.

The maintainer confirmed that setup renews its own line for another PDD Kit command without asking again. The person agreed when setup first wrote the line. `--status-line no` still prevents renewal. Renewal keeps the earlier setting for uninstall, not the previous PDD Kit command.

## Additional renewal cases (not reviewed)

The plan assumes these rules for [#654](https://github.com/githubnext/pdd-kit/pull/654):

- If setup saved no command and a command file appears before renewal, setup leaves the file, settings and record alone.
- If setup created the settings file, uninstall still keeps other keys the person added before renewal. A matching file hash alone does not authorize deletion.
