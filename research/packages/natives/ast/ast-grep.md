# `astGrep`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/ast/ast-grep.md) · [Invariants](../../../../plans/packages/natives/ast/ast-grep.md#invariants)

[Current implementation](../../../../packages/natives/src/ast.rs) · [`ast_grep` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L102-L123)

## Evidence

The original plan singles out this case: no limit set gives a page a capacity of 50.

## Proof strategy

Cross-check byte offsets against the original bytes, including multibyte text. Test empty patterns, inaccessible paths, mixed grammars and a boundary skip against the public wrapper.

Check the [quoted contracts](../../../../plans/packages/natives/ast/ast-grep.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Read the requested paths under any supplied roots. Report parse errors and apply the page limit after ordering.

[PDD Kit scope and limits](../../../verification-scope.md) · [AstGrepPaging correspondence](../../paging-order-model.md) · [PDD Kit terms](../../../../plans/glossary.md)

Related operations: [`ast_grep`](../../core/tools/ast-grep/ast-grep.md).

## Source revisions

- [`ast_grep`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L102-L123) in `packages/natives/src/ast.rs`
- [`page_size`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L21-L29) in `packages/natives/kernel/src/paging.rs`
- [`page`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L33-L53) in `packages/natives/kernel/src/paging.rs`
- [`translate`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/sigils.rs#L105-L143) in `packages/natives/kernel/src/sigils.rs`
- [`special_name`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L213-L241) in `packages/natives/kernel/src/language_rules.rs`
- [`extension_start`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L247-L274) in `packages/natives/kernel/src/language_rules.rs`
- [`classify`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L278-L292) in `packages/natives/kernel/src/language_rules.rs`
- [`pulse_pragma_lines`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L448-L513) in `packages/natives/kernel/src/language_rules.rs`
- [`has_glob`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L54-L76) in `packages/natives/kernel/src/scope.rs`
- [`mentions_node_modules`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L111-L141) in `packages/natives/kernel/src/scope.rs`
- [`glob_free_prefix`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L145-L165) in `packages/natives/kernel/src/scope.rs`
- [`scope_of`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L170-L190) in `packages/natives/kernel/src/scope.rs`
