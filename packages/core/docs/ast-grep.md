# Structural source search (`ast_grep`)

`ast_grep` finds code by its syntax tree instead of its text. It compares parsed Abstract Syntax Trees (ASTs) in 62 grammars, and ignores whitespace, line breaks, comments, and strings. Use it for every definition, call, or annotation of a kind, or a pattern that spans lines. Use text search for names in comments, strings, or prose.

Atomic, Pi, OpenCode, and Amp get `ast_grep` as a built-in tool of the PDD Kit extension or plugin. Every other agent gets it as a Model Context Protocol (MCP) tool from `pdd-kit mcp`. Both take the same inputs and return the same text.

## Search with a pattern

Give one pattern (`pat`) and one or more files, directories, or globs (`paths`). This input finds TypeScript function declarations:

```json
{
  "pat": "function $NAME($$$) { $$$ }",
  "paths": ["src/**/*.ts"]
}
```

The result starts with the counts, then lists the matches by file:

```text
1 match in 1 file
[src/example.ts]
*10|function checkAmount(amount: number) { return amount > 0; }
meta: NAME=checkAmount
```

The following table shows the inputs:

| Input | Meaning |
| --- | --- |
| `pat` | One structural pattern that parses as code of the target language. |
| `paths` | One or more files, directories, or globs. A relative path starts at the working directory. An absolute path also works. |
| `skip` | Optional. Matches to skip, for paging, from `0` to `4294967295`. Default: `0`. |

## Placeholders

A pattern can use four placeholders:

| Placeholder | Matches |
| --- | --- |
| `$NAME` | One syntax node, such as an identifier, expression, or type, captured as `NAME`. |
| `$_` | One syntax node, not captured. |
| `$$$NAME` | Zero or more nodes, such as arguments or statements, captured as `NAME`. |
| `$$$` | Zero or more nodes, not captured. |

Names are uppercase. A name used two times matches the same code both times: `$X == $X` matches `count == count`, not `count == limit`. A pattern matches only the modifiers, generics, and return types that it spells out, so run one query for each form.

## Patterns for formal languages

The following table shows sample patterns for the formal languages of PDD Kit, and the languages that they verify:

| Language | Extensions | Sample patterns |
| --- | --- | --- |
| **Rust and Verus** | `.rs` | `proof fn $NAME($$$) requires $$$ ensures $$$ { $$$ }`<br/>`pub open spec fn $NAME($$$) -> $RET { $$$ }`<br/>`assert($E) by ($SOLVER)` |
| **Lean 4** | `.lean` | `theorem $NAME $$$`<br/>`instance $$$`<br/>`@[simp] $DECL` |
| **F\*** | `.fst`, `.fsti` | `val $NAME : $TYPE`<br/>`let rec $NAME $$$ = $BODY` |
| **Pulse** | `.fst` (`#lang-pulse`) | `fn $NAME $$$ requires $PRE ensures $POST { $$$ }` |
| **TLA+** | `.tla` | `$NAME == $DEF`<br/>`$NAME($$$) == $DEF`<br/>`Spec == $INIT /\ [][$NEXT]_$VARS` |
| **Dafny** | `.dfy` | `lemma $NAME($$$) ensures $$$ { $$$ }`<br/>`function $NAME($$$): $T { $$$ }` |
| **C** | `.c` | `$RET $NAME($$$) { $$$ }` |
| **C#** | `.cs` | `Pal.Invariant($COND)` |
| **TypeScript** | `.ts` | `export function $NAME($$$): $RET { $$$ }` |

<details>
<summary>Placeholder and pattern edge cases</summary>

- `proof fn $NAME($$$) requires $$$ ensures $$$ { $$$ }` skips `pub proof fn` and generic functions.
- In C#, a standalone method or attribute parses as a top-level function. So search C# by call expressions instead.
- All four placeholder forms work in every formal language.
- In CSS and Nix, `$_` parses as literal text. Use a named placeholder there.
- If a pattern does not parse, narrow `paths` to one language, or make the pattern simpler.

</details>

## Results and limits

Each search has these limits:

- **Totals first:** The result starts with the total, such as `87 matches in 6 files`. Past the last match, it says `55 matches in 1 file; nothing at skip 55`.
- **50 matches for each call:** Results are sorted across all files. When more remain, the last line gives the next `skip`.
- **Parse problems are warnings:** Matches in other files still count. An empty result with warnings does not prove that the code is absent.
- **Local files only:** `ast_grep` refuses a URL, such as `https://` or `file://`, and the project's `.pdd-kit` folder or anything in it.
- **No text fallback:** Without the native module for your platform, `ast_grep` returns an error that names the fix.

<details>
<summary>Paths, ignore files, and supported grammars</summary>

- A directory search obeys `.gitignore`. It skips `node_modules` unless you name `node_modules` in `paths`. To search an ignored file, name it.
- A missing entry in `paths` is skipped while one or more entries exist. A duplicate entry is searched one time.
- Use `src/*.rs` for direct children, and `src/**/*.rs` for every folder below.

`ast_grep` picks a grammar from the extension or the header line of each file, as the following table shows:

| Grammar | Files |
| --- | --- |
| **Rust and Verus** | `.rs`. A Verus grammar that covers ordinary Rust and `verus! { ... }` blocks. |
| **F\* and Pulse** | `.fst` and `.fsti`. A file with a `#lang-pulse` line uses Pulse, which also parses the F\* declarations around it. Older fenced `pulse` blocks are not supported. |
| **Dafny, Lean 4, and TLA+** | `.dfy`, `.lean`, and `.tla`. |
| **56 other grammars** | Astro, Bash, C, C++, C#, CMake, Clojure, CSS, Dart, Diff, Dockerfile, Elixir, Emacs Lisp, Erlang, Fortran, Go, GraphQL, Haskell, HCL, HTML, INI, Java, JavaScript, JSON, Just, Julia, Kotlin, Lua, Make, Markdown, Nix, Objective-C, OCaml, Odin, Perl, PHP, PowerShell, Protobuf, Python, R, Regex, Ruby, Scala, Solidity, SQL, Starlark, Svelte, Swift, TOML, TSX, TypeScript, Verilog, Vue, XML, YAML, and Zig. |

</details>

## Build the native module

In a PDD Kit checkout, build the native module from source. See [Build it from source](../../natives/README.md#build-it-from-source).
