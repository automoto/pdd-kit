# Intent review

**Matches my intent.** The maintainer confirmed the following scope for [#639](https://github.com/githubnext/pdd-kit/pull/639).

Retry a read when the list of project roots changes before the final comparison. A change after that comparison does not retract the reply.

## Limits

The model assumes stable filesystem paths. It does not promise that a withdrawal cancels pending file access.
