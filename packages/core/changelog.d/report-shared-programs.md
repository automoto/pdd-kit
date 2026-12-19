### Changed

- `pdd-kit tool lemmascript report` runs faster in a large TypeScript project, with the same report. It loads the project's TypeScript program once for the whole report instead of several times for each file, and asks lsc for each file's typed IR once. On this repository's `step-rules` unit it took 103 s instead of 179 s.
  ([#722](https://github.com/githubnext/pdd-kit/pull/722))
