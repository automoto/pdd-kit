# Verso doc comments

Use this reference when you write or fix a Lean doc comment that uses Verso roles. It shows which role
to put on each piece of inline code and how to fix the diagnostics Verso reports.

> Lean's APIs, options, and messages change between releases: check anything here against the installed Lean with a small probe or its source (`pdd-kit tool lemmascript source`).

## When to use it

Load this reference for any of these tasks:

- Fix a `doc.verso` diagnostic about a code element or a role.
- Write a `/-- ... -/` doc comment with inline code.
- Make each hoverable reference point at the right declaration.

Enable Verso docstrings with `set_option doc.verso true`. For `/-! … -/` module documentation,
`doc.verso.module` overrides that setting. Don't mix Verso and Markdown module documentation in one file.

## Choose a role

Try the roles in this order:

1. `{name}` for declarations (constants, structures, theorems) and in-scope variables. A namespace that is not itself a declaration is not a valid target: ``{name}`Foo` `` reports ``Unknown constant `Foo` `` when `Foo` only contains `Foo.bar` (`Nat` works because it is also an inductive type). Use `{lit}` for a namespace-only label and `{module}` for a module.
2. `{lean}` for Lean expressions or snippets.
3. `{lit}` for literal code that should not resolve, as a last resort.

Other built-in roles include `{given}`, `{givenInstance}`, `{tactic}`, `{conv}`, `{attr}`, `{option}`,
`{module}`, `{syntax cat}`, `{syntaxCat}`, `{assert}`, `{manual}`, `{kw}`, `{kw?}`, and `{kw!}`.

## Fix a code element step by step

Apply these small changes in order:

1. Wrap a declared name in `{name}`.
2. Wrap an expression in `{lean}`.
3. Use `{lit}` for pseudocode or undefined variables.
4. To use a variable in an expression, introduce it and its type with `{given}` first.

## Rules for inline code

- Write inline code in backticks and put the role in front of it:
  - ``{name}`TensorLayout.transpose` ``
  - ``{lean}`fun x ↦ x + 1` ``
  - ``{lit}`x[i,j]` ``
- Use double backticks when the code itself contains a backtick: ```{lit}``a`b`` ```
- Use `{given}` to declare variables, with their type, then reference them with `{lean}`:
  - ``{given}`n : Nat` `` or ``{given (type := "Nat")}`n` ``, then ``{lean}`#[n]` ``
  - an untyped ``{given}`n` `` leaves the type unknown; ``{lean}`#[n]`` then fails with "unresolved metavariable in `given`"
- Use `{lit}` for examples with undefined variables or pseudo-code: `{lean}` elaborates its contents, so an undeclared variable is an "Unknown identifier" error

## Fix common diagnostics

- **Warning "Code element could be more specific.":** a bare `` `foo` ``. The hint offers the roles that fit:
  - Replace `` `foo` `` with ``{name}`foo` `` if it is a declared identifier
  - Replace `` `foo x` `` with ``{lean}`foo x` `` if it is an expression
  - Use ``{lit}`foo` `` to mark it as literal text and silence the suggestion
- **Error ``Unknown role `frobnicate` ``:** use one of the built-in roles above (custom roles were not checked for this reference).

## Example

The following doc comment uses `{given}`, `{lean}`, and `{lit}`:

```lean
set_option doc.verso true

def transpose (xs : List Nat) : List Nat := xs.reverse

/--
For {given (type := "Nat")}`n`, returns {lean}`transpose [n]`.
Use {lean}`#[n]` for a rank-1 shape literal.
Prefer {lit}`x[i,j]` when writing pseudo-indexing.
-/
def shape (n : Nat) : List Nat := transpose [n]
```

## Checklist

Before you finish a doc comment, confirm each of these:

- All inline code has an explicit role.
- `{lit}` appears only where resolution should be off.
- Each variable the prose references is introduced with `{given}`, with its type.

## See also

- [Mathlib style](mathlib-style.md): general style conventions.
