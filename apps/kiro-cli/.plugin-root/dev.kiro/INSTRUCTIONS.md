# PDD Kit

PDD Kit turns plain-English requirements into formally verified code. It plans a spec with the person, proves the code against it with the proof backend that fits the language (Verus, LemmaScript, Pulse for C and C#, TLA+), and reports what is proved, tested, and trusted.

## Where to start

Load the `pdd-kit-manual` skill for any request to verify, prove, or check code. It routes the request to `pdd-setup`, `pdd-plan`, `pdd-prove`, or `pdd-ship`.

## Tools

- `ast_grep` (from the `pdd-kit` server) searches code by its syntax tree, in the proof languages and in common programming languages. Kiro starts this server in the power's folder, so pass absolute paths: a relative path can't name a file in the project here.
- `pldb` searches published programming-languages research papers.
- The skills run `pdd-kit tool …` commands in the shell. Those commands need the `pdd-kit` command on `PATH`.
