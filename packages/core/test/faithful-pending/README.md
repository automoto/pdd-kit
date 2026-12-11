# Pending LemmaScript units

Each file here is one LemmaScript unit of this repository that the faithful subset doesn't admit yet. `lemmascript-faithful.test.ts` checks the files against the checker. A file's path is the unit's path below `packages/`, plus `.json`: `core/src/backends/verus/derive-rules.ts.json` is `packages/core/src/backends/verus/derive-rules.ts`.

A file holds one JSON object, on one line:

- `count` is how many of the unit's nodes the subset refuses.
- `rows` lists the open subset rows those refusals wait on.
- `clauses` is how many reads in the unit's `//@` clauses the subset refuses, as the pinned `lsc` parses them. Every such refusal waits on LF-C9, clause reads.

`count` comes with `rows`, and a file holds at least `count` or `clauses`:

```json
{"count": 18, "rows": ["LF-C1", "LF-C2", "LF-C3"], "clauses": 2}
```

A unit has one file, so two changes to different units never touch the same file. Two changes to one unit's counts touch the same line, so they conflict in git and neither merges unseen.

`supports()` refuses with the subset once this folder holds no unit. Until then the list only shrinks:

- The test fails for a unit with more refusals than its file says, for a refused unit with no file, and for a file whose count is higher than the unit has now.
- It also fails for a file of a path that isn't a LemmaScript unit, two files for one unit, and anything in this folder other than this README and the units' files.

A unit's counts only go down, with one exception. When a change removes a refusal of a whole function (LF-C5's rename of a name bound twice, say), the check reads a body it skipped before. The unit's count may then rise by the refusals that body shows, each covered by an open row its file names.

A new unit gets a file with the checker's exact count only when an open subset row covers every refusal, and the pull request names those rows. The open rows are LF-C1 to LF-C9, each a construct family the subset will admit with evidence.

The rows:

| Row | What it covers |
| --- | --- |
| LF-C1 | slices at computed bounds |
| LF-C2 | element reads whose bound the check can't read |
| LF-C3 | natural-number names |
| LF-C4 | break and continue; admitted now, so no unit waits on it |
| LF-C5 | names bound twice |
| LF-C6 | bigints |
| LF-C7 | filter, map and library calls; filter, map and Math.trunc are admitted now, so no unit waits on it |
| LF-C8 | one-off rewrites |
| LF-C9 | clause reads, for `clauses` |
