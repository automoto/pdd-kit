# Intent review

**Matches my intent.** The maintainer confirmed the following scope for [#639](https://github.com/githubnext/pdd-kit/pull/639).

Announce each changed visible line once per project, agent and session, even when two hooks overlap. Other sessions receive their own first announcement.

## Limits

Use the project lock for the comparison and save. A missing history file permits the first announcement. A failed read or save produces no announcement. The model assumes stable input and working storage. It does not guarantee delivery after a crash.
