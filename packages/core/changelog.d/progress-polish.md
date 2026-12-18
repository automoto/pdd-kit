### Changed

- Opening a step's chat uses less memory when a tool printed a large result.
  ([#711](https://github.com/githubnext/pdd-kit/pull/711) by [@vincentkoc](https://github.com/vincentkoc))
- Failed `trust`, `tlc` and `ready` checks now record the failure without scanning the project again.
  ([#714](https://github.com/githubnext/pdd-kit/pull/714) by [@vincentkoc](https://github.com/vincentkoc))

### Fixed

- When two checks finish together, each result replaces the previous result for its own targets. One failure no longer restores another target’s earlier pass.
- Narrow checklists and chat previews count terminal columns and keep combining marks and emoji together.
- `pdd-kit tool progress show` keeps long labels from pushing status words off the edge of a narrow checklist.
  ([#709](https://github.com/githubnext/pdd-kit/pull/709) by [@vincentkoc](https://github.com/vincentkoc))
- During a quick check, `pdd-kit tool progress show` hides the previous plan’s percentage and decisions. They return when the check ends.
  ([#710](https://github.com/githubnext/pdd-kit/pull/710) by [@vincentkoc](https://github.com/vincentkoc))
- `pdd-kit tool progress open --width` and the status panel now wrap long titles, session IDs and message headings without cutting off the chat.
  ([#713](https://github.com/githubnext/pdd-kit/pull/713) by [@vincentkoc](https://github.com/vincentkoc))
