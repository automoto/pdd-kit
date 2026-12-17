# AstGrepPaging: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../packages/core/src/tools/AstGrepPaging.model/AstGrepPaging.tla) · [Properties](../../packages/core/src/tools/AstGrepPaging.model/AstGrepPagingSpec.tla)

A sequence of keys represents an ordered result set. Each accepted skip extends the displayed prefix. File, pattern or root changes invalidate the fixed-set assumption.

## Trace evidence

The [end-to-end test](../../packages/core/test/ast-grep-paging-end-to-end.test.ts) follows the cursor over 130 matches. A separate migration check replayed 30 traces on unchanged files. For each total from zero through five, the native search ran with limits 0, 1, 2 and 3. The public wrapper ran with its default limit of 50. Each request ran twice at the same offset.

A temporary TLC module extended the [model checker module](../../packages/core/src/tools/AstGrepPaging.model/MCAstGrepPaging.tla). It compared the accumulated line numbers, next offset and completion flag after every Follow step with the observations. All 86 expected states matched, with no states left in the queue. This was a one-time comparison, not an ongoing replay gate or a guarantee about changing files.

## Operations

- [`ast_grep`](core/tools/ast-grep/ast-grep.md#proof-strategy)
- [`astGrep`](natives/ast/ast-grep.md#proof-strategy)
