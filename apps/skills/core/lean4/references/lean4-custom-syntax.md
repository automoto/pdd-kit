# Lean 4 custom syntax

Use this reference when you build custom notation, an embedded domain-specific language (DSL), or a tactic
extension, or when you debug macro expansion. It covers the escalation path from `infixl` to
`declare_syntax_cat` with `elab_rules`. You need it only in projects that define or change custom syntax.

In the code samples, `...` marks code the example leaves out, such as the rest of a proof or a statement; most samples are fragments of a larger proof, not files that compile alone.

> Lean's APIs, options, and messages change between releases: check anything here against the installed Lean with a small probe or its source (`pdd-kit tool lemmascript source`).

## Contents

- [Decision tree](#decision-tree): notation vs macro vs elaborator.
- [Precedence](#precedence): associativity and binding power.
- [Elaborator monads](#elaborator-monads): macroM, TermElabM, CommandElabM, TacticM.
- [API cheat sheet](#api-cheat-sheet): macroM and syntax extraction.
- [MetaM utilities](#metam-utilities): expression building, telescopes, transforms.
- [TacticM utilities](#tacticm-utilities): goals, context, lifting.
- [Break hygiene](#break-hygiene): mkIdent, addMacroScope, user names.
- [Unexpanders](#unexpanders): auto-generated vs manual.
- [Syntax categories](#syntax-categories): declare, bridge, recursion.
- [Repetition and splice syntax](#repetition-and-splice-syntax): `*`, `+`, `?`, antiquotation.
- [Gotchas](#gotchas): hygiene, precedence, TSyntax, MetaM pitfalls.
- [Patterns](#patterns): hierarchical categories, sanitization, multi-pass.
- [Troubleshooting](#troubleshooting): diagnostic workflow, error table, escalation.

## Decision tree

The following table says which mechanism fits each need:

| Need | Use | Complexity |
|------|-----|------------|
| Binary/unary operator | `infixl:65 " ⊕ " => f` | Trivial |
| Fixed pattern | `notation "⦃" a "," b "⦄" => Prod.mk a b` | Low |
| Pattern-matching expansion | `syntax` + `macro_rules` | Medium |
| Type info / env access | `elab_rules` | High |
| New grammar (DSL) | `declare_syntax_cat` | High |

## Docstrings = hover docs

**Add docstrings to syntax/macro_rules** so hovering shows where syntax comes from:

```lean
/-- Assert that condition is true, panic otherwise. -/
syntax "assert!" term : term

/-- Expands assert! to if-then-panic. -/
macro_rules
  | `(assert! $c) => `(if $c then () else panic! "fail")
```

Use `@[inherit_doc]` on notation/operators to copy docs from the target declaration.

## Quick patterns

The following code shows quick patterns:

```lean
-- 1. Operator
infixl:65 " ⊕ " => myAdd

-- 2. Notation
notation "⦃" a ", " b "⦄" => Prod.mk a b

-- 3. Combined macro
macro "dbg!" e:term : term => `(dbg_trace s!"{$e}"; $e)

-- 4. Full DSL
declare_syntax_cat myDSL
syntax num : myDSL
syntax myDSL "+" myDSL : myDSL
syntax "[dsl|" myDSL "]" : term

macro_rules
  | `([dsl| $n:num]) => `($n)
  | `([dsl| $a + $b]) => `([dsl| $a] + [dsl| $b])
```

## Precedence

The following code shows precedence:

```
max=1024  arg=max-1  lead=arg-1  min=10
70: * /    65: + -    50: < > =    35: ∧    30: ∨    25: →

Left-assoc:  syntax:65 term " + " term:66   -- right operand higher
Right-assoc: syntax:25 term:26 " → " term   -- left operand higher
Non-assoc:   syntax:50 term:51 " = " term:51
```

## Elaborator monads

The following table lists the elaborator monads and what each can do:

| Monad | Purpose | Key Functions |
|-------|---------|---------------|
| `MacroM` | Syntax → Syntax | `addMacroScope`, `throwErrorAt`, `hasDecl` |
| `TermElabM` | Syntax → Expr | `elabTerm`, `inferType`, `synthInstance`, `isDefEq` |
| `CommandElabM` | Top-level commands | `getEnv`, `modifyEnv`, `elabCommand` |
| `TacticM` | Proof tactics | `getMainGoal`, `closeMainGoal`, `getLocalHyps` |

**MacroM limitations** (use elaborator if you need these):

- No IO
- No environment modification
- No local context access
- No unification

**Lifting**: `liftMacroM` to use MacroM inside CommandElabM

## API cheat sheet

The following code lists the most used API calls:

```lean
-- MacroM
Macro.addMacroScope `name       -- fresh hygienic name
Macro.throwErrorAt stx "msg"    -- positioned error
Macro.hasDecl `name             -- check if exists
withFreshMacroScope do ...      -- avoid name clashes in loops

-- Syntax extraction
stx.reprint                     -- source spelling, including quotes and escapes
n.getNat                        -- TSyntax `num → Nat
s.getString                     -- TSyntax `str → String
i.getId                         -- TSyntax `ident → Name
xs.getElems                     -- array from $xs,*

-- Elaboration (when macros aren't enough)
elabTerm stx (some expectedTy)  -- elaborate with type hint
goal.withContext do ...         -- REQUIRED for correct lctx in tactics
throwErrorAt stx msg            -- positioned errors
liftMacroM (translateExpr e)    -- lift MacroM into CommandElabM
```

## MetaM utilities

The following code shows MetaM utilities:

```lean
-- Expression building (auto-infers implicits/universes)
mkAppM ``List.cons #[x, xs]          -- better than manual Expr.app
mkAppOptM ``f #[some a, none, some c] -- none = create metavar
mkEq a b / mkEqRefl a / mkEqTrans h₁ h₂

-- Type operations
inferType e                     -- get type (fast, doesn't full-check)
whnf e                          -- weak head normal form (call repeatedly for nested)
isDefEq a b                     -- definitional equality with unification
instantiateMVars e              -- MUST call after assigning mvars

-- Binder telescopes (essential pattern)
forallTelescope ty fun xs body => do  -- decompose ∀ x₁...xₙ, B
  let result ← processBody xs body
  mkForallFVars xs result             -- rebuild with modified body

lambdaTelescope e fun xs body => ...  -- same for λ

-- Local context
withLocalDecl `x BinderInfo.default xTy fun x => do
  let body ← elaborate x
  mkLambdaFVars #[x] body

-- Expression building (literals and constants)
mkNatLit 42                     -- Nat literal
mkStrLit "hello"                -- String literal
.const ``Nat.zero []            -- constant with no levels
Expr.app f x                    -- direct application
mkAppN f #[a, b, c]             -- multi-arg application

-- Expression transformation
transform e (pre := fun e => match e with
  | .const n _ => .visit (mkConst newN)
  | _ => .continue)
```

## TacticM utilities

The following code shows TacticM utilities:

```lean
-- Goal access
getMainGoal                     -- current goal MVarId
getMainTarget                   -- goal type (shortcut)
getGoals / setGoals             -- all goals
replaceMainGoal [g1, g2]        -- replace main with multiple

-- Context
withMainContext do ...          -- REQUIRED for lctx access
getLCtx                         -- local context
lctx.findDeclM? fun d => ...    -- search hypotheses

-- Goal manipulation
closeMainGoal `tac expr         -- close with proof term
mvarId.assign expr              -- assign metavariable
mvarId.define `n ty val         -- new goal whose target starts with a let
mvarId.assert `n ty val         -- new goal whose target starts with an implication

-- Lifting
liftMetaTactic fun g => do      -- run MetaM, return new goals
  let gs ← someMetaOp g
  return gs
liftMetaTactic1 fun g => ...    -- for single goal result

-- Error handling
tryTactic? tac                  -- Option α (no throw)
closeUsingOrAdmit tac           -- try or admit with warning
throwTacticEx `name goal msg    -- formatted tactic error

-- Tactic evaluation
evalTactic (← `(tactic| simp))  -- run tactic syntax
focus do ...                    -- focus on first goal only
```

## Break hygiene

The following code shows how to break hygiene:

```lean
-- Method 1: mkIdent with raw name (captures user's binding)
let x := Lean.mkIdent `x
`(let $x := 42; $body)  -- 'x' visible in body

-- Method 2: Fresh guaranteed-unique name
let fresh ← Macro.addMacroScope `tmp
`(let $fresh := 42; ...)

-- Method 3: User provides name (naturally in their scope)
macro "bind" x:ident ":=" v:term "in" b:term : term =>
  `(let $x := $v; $b)  -- $x is user's, so visible
```

Test hygiene like this:

```lean
let x := "user"
myMacro x  -- should use user's x, not macro's internal x
```

## Unexpanders

Lean can generate an unexpander for one application of a global constant when each notation
variable appears at most once. The variables can appear in a different order:

```lean
notation "⦃" a ", " b "⦄" => Prod.mk a b
notation "swap" a b => Prod.mk b a
```

A notation such as `notation "dup" a => Prod.mk a a` repeats a variable, so use a custom unexpander
if you want Lean to print that shorthand.

A manual unexpander looks like this:

```lean
@[app_unexpander myFunc]
def unexpandMyFunc : Unexpander
  | `($_ $a $b) => `(myNotation $a $b)
  | _ => throw ()
```

## Pretty printing

The following code shows pretty printing:

```lean
-- Delaborator (Expr → Syntax, for #check output)
@[delab app.myFunc]
def delabMyFunc : Delab := do
  let e ← getExpr
  guard $ e.isAppOfArity' `myFunc 2
  let a ← withAppFn (withAppArg delab)
  let b ← withAppArg delab
  `(myNotation $a $b)
```

## Syntax categories

Declare the category:

```lean
declare_syntax_cat myDSL
declare_syntax_cat myDSL (behavior := symbol)  -- treat idents as symbols
```

Then bridge it to `term`, which is required:

```lean
syntax "[myDSL|" myDSL "]" : term
```

For binary operators, precedence sets associativity:

```lean
syntax:65 myDSL:65 " + " myDSL:66 : myDSL  -- left-assoc: 10 + 3 + 2 is (10 + 3) + 2
```

Without precedences, `syntax myDSL " + " myDSL : myDSL` still parses (no loop) but associates to the right: `10 + 3 + 2` is `10 + (3 + 2)`.

## Indentation-sensitive syntax

The following code shows indentation-sensitive syntax:

```lean
syntax withPosition("block" colGt term+) : term
-- terms must be indented past "block"

colGt   -- strictly greater column
colGe   -- greater or equal
colEq   -- exact column
lineEq  -- same line
```

## Repetition and splice syntax

The following code shows repetition and splice syntax:

```lean
-- Repetition
term*      -- zero or more
term+      -- one or more
term?      -- optional
term,*     -- comma-separated
term,+     -- comma-separated, at least one
term,*,?   -- with optional trailing comma

-- Splices (antiquotation)
`($x)           -- single
`($args*)       -- array as separate args
`([$items,*])   -- array with separator
`($opt?)        -- optional element
`($[: $ty]?)    -- optional with prefix literal

-- Access array in macro:
let elems := xs.getElems
for e in elems do ...
```

## MonadQuotation

The following code shows MonadQuotation:

```lean
getRef                          -- current syntax reference
withRef stx do ...              -- set reference for errors
getCurrMacroScope               -- current scope number
withFreshMacroScope do ...      -- fresh scope for loops
```

## Message formatting

The following code shows message formatting:

```lean
-- Use m!"..." for MessageData (pretty-prints Exprs)
logInfo m!"type is {← inferType e}"
throwError m!"expected {expected}, got {actual}"

-- Use f!"..." only for simple strings
dbg_trace f!"count = {n}"
```

## Gotchas

**Hygiene:**
- Macros are hygienic by default (names get scopes like `foo._@.Module._hyg.123`)
- Break hygiene: `let x := Lean.mkIdent `x` (unhygienic ident)
- Fresh unique: `name ← Macro.addMacroScope `tmp`
- Use `withFreshMacroScope` when generating syntax in loops

**Unexpanders:**
- Automatic: One application of a global constant, without repeating a notation variable.
- Manual: `@[app_unexpander myFunc] def unexpand | \`($_ $a $b) => \`(notation $a $b)`

**Precedence:**
- `:66` on RIGHT operand makes left-associative (counterintuitive)
- `:26` on LEFT operand makes right-associative

**TSyntax:**
- Use `.reprint` for source spelling. Use `.getString` for the decoded value of a string literal.
- Pattern match extracts typed syntax: `| \`([dsl| $n:num]) => ...`

**MetaM:**
- `whnf` only reduces head — call repeatedly for nested structures
- `isAssigned` misses delayed assignments — check both `isAssigned` AND `isDelayedAssigned`
- Always `instantiateMVars` after assigning metavariables
- Use `withTransparency .all` to unfold everything (default skips `@[irreducible]`)

## Patterns

Build categories in a hierarchy:

```lean
declare_syntax_cat myId      -- atoms (incl. operators as first-class)
declare_syntax_cat myExpr    -- expressions from atoms
declare_syntax_cat myStmt    -- statements from expressions
```

Declare operators as category members:

```lean
syntax ident : myId
syntax "+" : myId            -- an operator token can be a category member
syntax "-" : myId
```

Sanitize early, and use the sanitized value consistently:

```lean
def getIdStr (stx : Syntax) : String :=
  stx.reprint.getD "" |>.trimAscii.toString

def sanitize (s : String) : Name :=
  s.replace "-" "_" |>.replace "?" "_p" |> Name.mkSimple
```

Keep value translation separate from code translation:

```lean
def translateValue (stx) := ...   -- quoted data → AST constructors
def translateCode (stx) := ...    -- executable → function calls
```

Make several passes over immutable syntax:

```lean
let vars ← collectFreeVars body    -- pass 1: analysis
let code ← translateCode body       -- pass 2: synthesis
```

## Troubleshooting

Diagnose a macro problem in this order:

```
1. Parse error?     → Syntax rule wrong (check precedence, missing bridge)
2. Macro silent?    → set_option trace.Elab.step true (term/tactic macros)
                       set_option trace.Elab.command true (command macros)
3. Wrong output?    → set_option pp.notation false (see actual term)
4. Type error?      → set_option pp.all true (see implicit args)
```

The following table lists common errors with their causes and fixes:

| Error | Cause | Fix |
|-------|-------|-----|
| `unknown identifier 'x'` | Hygiene scoped name away | Use `mkIdent \`x` to break hygiene |
| `expected term` | Macro returned wrong syntax kind | Check antiquotation: `$e` vs `$e:term` |
| `ambiguous, possible interpretations` | Overlapping syntax rules | Add precedence or more specific pattern |
| `maximum recursion depth` | A macro whose expansion reproduces its input (e.g. ``macro_rules \| `(loopy) => `(loopy)``) | Make each rule's output reach a base case |
| `failed to synthesize instance` | Elaborator needs type hint | Use `elabTerm stx (some expectedType)` |

**When macros aren't enough** (escalate to `elab_rules`):

| Need | Why Macro Can't | Elaborator Solution |
|------|-----------------|---------------------|
| Infer types | No `Expr` access | `let ty ← inferType e` |
| Check env | No `Environment` | `let env ← getEnv` |
| Unification | No metavars | `isDefEq a b` |
| Fresh names | Only `addMacroScope` | `mkFreshId` / `mkFreshExprMVar` |

For example, a macro can't inspect types, but an elaborator can:

```lean
-- Escalation example: macro can't inspect types
elab "typeof!" e:term : term => do
  let e ← elabTerm e none
  let ty ← inferType e
  logInfo m!"{ty}"
  return e
```

These commands help you debug:

```lean
set_option trace.Elab.step true      -- elaboration steps, incl. term/tactic macro expansion
set_option trace.Elab.command true   -- command elaboration, incl. command macro expansion
set_option pp.all true               -- see all implicit args
dbg_trace "x = {x}"                  -- runtime printf
logInfo m!"{e}"                      -- permanent, pretty-prints Expr
```

## External

- [Metaprogramming patterns](metaprogramming-patterns.md): metaM/TacticM API patterns, composable blocks, elaborators.
- [Lean 4 Manual: Notations and Macros](https://lean-lang.org/doc/reference/latest/Notations-and-Macros)
- [Metaprogramming in Lean 4](https://leanprover-community.github.io/lean4-metaprogramming-book/)
- [Lean Community Blog](https://leanprover-community.github.io/blog/): simprocs, search.
