# Structural source search (`ast_grep`)

`ast_grep` finds code by its syntax tree, the structure that a compiler reads, instead of by its text. So it ignores whitespace, line breaks, and comments. It can match or capture whole strings. Use it to find every definition, call, or annotation of a kind, or a pattern that spans lines. Use text search for substrings in strings or comments, and for prose.

For example, a proof about a shipping fee doesn't tell you whether checkout passes the total before or after discounts. Your agent can compare the arguments in `shipping_fee(subtotal)` and `shipping_fee(subtotal - discount)` to see which callers to check.

The search pattern depends on the language. In TypeScript or Rust, `shipping_fee($TOTAL)` captures the argument. In C, `return shipping_fee($TOTAL);` finds calls that return the fee directly. The search itself doesn't prove that either caller is correct.

## Get `ast_grep`

`ast_grep` comes with PDD Kit's [skills and tools for formal verification](../../../docs/getting-started/installation.md#what-you-install). It runs locally, without a verifier. To install PDD Kit on macOS or Linux, run:

```bash
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash
```

On Windows, run this in PowerShell:

```powershell
irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1 | iex
```

If the download fails or asks for your GitHub sign-in, use the commands in [Install with your GitHub sign-in](../../../docs/getting-started/installation.md#install-with-your-github-sign-in). For the options, see [Installation](../../../docs/getting-started/installation.md). The installer adds `ast_grep` to each agent that it finds. You do not configure anything:

- **Atomic, Pi, OpenCode, and Amp:** `ast_grep` is a built-in tool of the PDD Kit extension or plugin.
- **Claude Code, Codex, Copilot CLI, Droid, Gemini CLI, and Kiro CLI:** `ast_grep` comes from the PDD Kit MCP server, which the agent starts with `pdd-kit mcp`. Each agent shows it under its own name. Claude Code, for example, lists `mcp__plugin_pdd-kit_pdd-kit__ast_grep`.

Start a new agent session after you install. Then ask your agent in plain words, for example: "Use ast_grep to list every function in src/." To check that Claude Code has PDD Kit, run `claude plugin details pdd-kit@pdd-kit`.

## Search with a pattern

Your agent sends one pattern (`pat`) and one or more files, folders, or globs (`paths`). This input finds TypeScript function declarations:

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
| `pat` | One pattern that parses as code of the target language. |
| `paths` | One or more files, folders, or globs. A relative path starts at the first project folder (root) that an MCP agent shares, or else at the working folder. An absolute path also works, but must be inside the shared roots when the agent shares any. Kiro CLI shares no project folder, so give it absolute paths. |
| `skip` | Optional. The number of matches to skip, for the next page. From `0` to `4294967295`. Default: `0`. |

A pattern can use four placeholders:

| Placeholder | Matches |
| --- | --- |
| `$NAME` | One syntax node, such as a name, an expression, or a type, captured as `NAME`. |
| `$_` | One syntax node, not captured. |
| `$$$NAME` | Zero or more nodes, such as arguments or statements, captured as `NAME`. |
| `$$$` | Zero or more nodes, not captured. |

Names are uppercase. A name used two times matches the same code both times: `$X == $X` matches `count == count`, not `count == limit`. A pattern matches only the modifiers that it spells out, such as `pub`, so search each form.

## Patterns for formal languages

For example, to find every Verus proof function, search two patterns:

- `proof fn $NAME $$$` finds each one that is not `pub`, with or without generics, a return value, `requires`, or `ensures`.
- `pub proof fn $NAME $$$` finds each `pub` one, `pub(crate)` included.

<details>
<summary>Sample patterns for each formal language</summary>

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

</details>

<details>
<summary>Pattern edge cases</summary>

- `proof fn $NAME($$$) requires $$$ ensures $$$ { $$$ }` matches only a function with both clauses, and no generics or return value.
- In C#, a standalone method or attribute parses as a top-level function. So search C# by call expressions instead.
- All four placeholder forms work in every formal language.
- In CSS and Nix, `$_` parses as literal text. Use a named placeholder there.
- If a pattern does not parse, narrow `paths` to one language, or make the pattern simpler.

</details>

## Results and limits

Each search has these limits:

- **50 matches for each call:** Results are sorted across all files. When more remain, the last line gives the `skip` for the next page. For example: `Result limit reached: matches 1-50 of 87 shown. Page with skip: 50, or narrow paths.` Search again with the same `pat` and `paths`, and that `skip`. Past the last match, the result says, for example, `55 matches in 1 file; nothing at skip 55`.
- **Ignored files:** A folder search obeys `.gitignore`, and skips `node_modules`. To search an ignored file or folder, or `node_modules`, name it in `paths`.
- **Parse problems are warnings:** Matches in other files still count. An empty result with warnings does not prove that the code is absent.
- **Local files only:** `ast_grep` refuses a URL, such as `https://` or `file://`, and the project's `.pdd-kit` folder or anything in it.

<details>
<summary>More path rules, and every grammar</summary>

- A missing entry in `paths` is skipped while one or more entries exist. A duplicate entry is searched one time.
- An MCP agent that supports shared roots but shares none lets `ast_grep` search nothing.
- Use `src/*.rs` for direct children, and `src/**/*.rs` for every folder below.

`ast_grep` picks a grammar from the extension or the header line of each file, as the following table shows:

| Grammar | Files |
| --- | --- |
| **Rust and Verus** | `.rs`. A Verus grammar that covers ordinary Rust and `verus! { ... }` blocks. |
| **F\* and Pulse** | `.fst` and `.fsti`. A file with a `#lang-pulse` line uses Pulse, which also parses the F\* declarations around it. Older fenced `pulse` blocks are not supported. |
| **Dafny, Lean 4, and TLA+** | `.dfy`, `.lean`, and `.tla`. |
| **56 other grammars** | Astro, Bash, C, C++, C#, CMake, Clojure, CSS, Dart, Diff, Dockerfile, Elixir, Emacs Lisp, Erlang, Fortran, Go, GraphQL, Haskell, HCL, HTML, INI, Java, JavaScript, JSON, Just, Julia, Kotlin, Lua, Make, Markdown, Nix, Objective-C, OCaml, Odin, Perl, PHP, PowerShell, Protobuf, Python, R, Regex, Ruby, Scala, Solidity, SQL, Starlark, Svelte, Swift, TOML, TSX, TypeScript, Verilog, Vue, XML, YAML, and Zig. |

</details>

## Fix a missing native module

`ast_grep` runs in a native module that each PDD Kit release ships for your computer. Without the module, PDD Kit works, but `ast_grep` is not available, and your agent can use its own text search instead. `ast_grep` itself never falls back to a text search. When the module does not load, `ast_grep` returns an error that names the fix. The following table shows each error and its fix:

| The error starts with | Fix |
| --- | --- |
| `PDD Kit can't load its native module for PLATFORM.` | The `Load errors` line gives the error codes. Run the PDD Kit installer again. If the error stays, [open an issue](https://github.com/githubnext/pdd-kit/issues) with the error and the output of `pdd-kit setup --dry-run`. Remove any private path or secret from them first. |
| `This PDD Kit was built for …, not for PLATFORM.` | Run the PDD Kit installer again on this computer. It downloads the release built for your computer. |
| `PDD Kit can't load its native module: … isn't installed.` | Reinstall PDD Kit with its optional dependencies. In the PDD Kit folder, `PDD_KIT_DIR`, run `npm install --include=optional`. |
| `PDD Kit has no prebuilt native module for PLATFORM` | No release has a build for your computer. Install PDD Kit from a Git checkout, and build the module there with `npm run build:native`. It needs Rust and a C compiler. See [Install from a checkout](../../../docs/getting-started/installation.md#install-from-a-checkout). |
| `PDD Kit can't load its native module for PLATFORM: this checkout has no build this host can load.` | In your PDD Kit checkout, run `npm run build:native`. |

`PLATFORM` is the name of your system, such as `linux-x64-gnu`, `darwin-arm64`, or `win32-x64-msvc`. After the fix, start a new agent session.
