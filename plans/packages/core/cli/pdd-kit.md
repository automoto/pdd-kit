Status: draft

# `pdd-kit` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Reads pdd-kit's command line and routes it to tool, mcp, setup, uninstall or help.
- **Entrypoints:**
  - `pdd-kit` → `parseCommandLine`, `routeLeadingWords`, `routeParsed`: Reads pdd-kit's command line and routes it to tool, mcp, setup, uninstall or help.

[Module](__plan__.md) · [Research](../../../../research/packages/core/cli/pdd-kit.md) · [Proof strategy](../../../../research/packages/core/cli/pdd-kit.md#proof-strategy) · [Source](../../../../packages/core/src/cli.ts)

[PDD Kit scope and limits](../../../../research/verification-scope.md)

**Conditions and security:** Parse the supplied words before dispatch. An option such as `--help` must not become a positional command.

## Decisions

[Review: PDD Kit](../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit` → [`parseCommandLine`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli.ts#L84-L104), [`routeLeadingWords`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli-route.ts#L33-L41), `routeParsed`

- **Description:** Reads pdd-kit's command line and routes it to tool, mcp, setup, uninstall or help.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`cli-route.ts:33-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli-route.ts#L33-L41)

```typescript
export function routeLeadingWords(args: string[]): LeadingRoute {
  // The command line rule hands every word after tool to the tool unchanged, options included
  //@ ensures args.length > 0 && args[0] === "tool" ==> \result === { command: "tool", args: args.slice(1) }
  // The command line rule hands every word after setup or uninstall to setup unchanged
  //@ ensures args.length > 0 && args[0] === "setup" ==> \result === { command: "setup", args: args.slice(1) }
  //@ ensures args.length > 0 && args[0] === "uninstall" ==> \result === { command: "uninstall", args: args.slice(1) }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "setup" ==> \result === { command: "setup", args: ["--help"] }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "uninstall" ==> \result === { command: "uninstall", args: ["--help"] }
  //@ ensures (args.length === 0 || (args[0] !== "tool" && args[0] !== "setup" && args[0] !== "uninstall")) && !(args.length === 2 && args[0] === "help" && (args[1] === "setup" || args[1] === "uninstall")) ==> \result === { command: "parse" }
```

[`cli-route.ts:54-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli-route.ts#L54-L71)

```typescript
export function routeParsed(positionals: string[], help: boolean, version: boolean): RoutedRequest {
  // The command line rule makes a first word, or a help topic, that names no pdd-kit command a usage error
  //@ ensures positionals.length > 0 && !isCommandWord(positionals[0]) ==> \result === { command: "usage-error", problem: "pdd-kit has no command \"" + positionals[0] + "\"." }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && !isCommandWord(positionals[1]) ==> \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"" + positionals[1] + "\"." }
  //@ ensures version && positionals.length === 0 ==> \result === { command: "version" }
  //@ ensures version && positionals.length > 0 && isCommandWord(positionals[0]) ==> \result === { command: "usage-error", problem: "--version takes no command." }
  //@ ensures !version && positionals.length === 0 && help ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length === 0 && !help ==> \result === { command: "usage-error", problem: "Name a command." }
  //@ ensures !version && positionals.length === 1 && positionals[0] === "tool" && help ==> \result === { command: "tool", args: ["--help"] }
  //@ ensures !version && positionals.length > 0 && positionals[0] === "tool" && !(positionals.length === 1 && help) ==> \result === { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }
  //@ ensures !version && positionals.length > 0 && positionals[0] === "mcp" && help ==> \result === { command: "help", topic: "mcp" }
  //@ ensures !version && positionals.length === 1 && positionals[0] === "mcp" && !help ==> \result === { command: "mcp" }
  //@ ensures !version && positionals.length > 1 && positionals[0] === "mcp" && !help ==> \result === { command: "usage-error", problem: "pdd-kit mcp takes no arguments, not \"" + positionals.slice(1).join(" ") + "\"." }
  //@ ensures !version && positionals.length === 1 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && positionals[1] === "tool" ==> \result === { command: "tool", args: ["--help"] }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && positionals[1] === "mcp" ==> \result === { command: "help", topic: "mcp" }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && (positionals[1] === "help" || positionals[1] === "setup" || positionals[1] === "uninstall") ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length > 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") ==> \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"" + positionals.slice(1).join(" ") + "\"." }
```

</details>

### Invariants

<details>
<summary>The command line rule hands every word after tool to the tool unchanged, options included</summary>

```mermaid
flowchart LR
    argv["tool verus report --axioms src/lib.rs"] --> route["command line rule"] --> tool["tool gets: verus report --axioms src/lib.rs"]
```

**Caption:** Everything after tool, the option --axioms included, reaches the tool as it was typed. Value domain: cli-route reads no number; its words are proved as Unicode characters, and since the rule only compares whole words with its ASCII command names and copies, joins and quotes them, never reading a word's length or an index into it, the proof holds in Node for every word both readings can hold, astral characters included, while a word with a lone surrogate isn't a Lean string and the committed Node test pins each contract for it as Node runs it. The committed test: [`cli-route.test.ts:1-106`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/cli-route.test.ts#L1-L106).

**Formal spec**

[`cli-route.ts:33-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli-route.ts#L33-L41)

```typescript
export function routeLeadingWords(args: string[]): LeadingRoute {
  // The command line rule hands every word after tool to the tool unchanged, options included
  //@ ensures args.length > 0 && args[0] === "tool" ==> \result === { command: "tool", args: args.slice(1) }
  //@ ensures args.length > 0 && args[0] === "setup" ==> \result === { command: "setup", args: args.slice(1) }
  //@ ensures args.length > 0 && args[0] === "uninstall" ==> \result === { command: "uninstall", args: args.slice(1) }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "setup" ==> \result === { command: "setup", args: ["--help"] }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "uninstall" ==> \result === { command: "uninstall", args: ["--help"] }
  //@ ensures (args.length === 0 || (args[0] !== "tool" && args[0] !== "setup" && args[0] !== "uninstall")) && !(args.length === 2 && args[0] === "help" && (args[1] === "setup" || args[1] === "uninstall")) ==> \result === { command: "parse" }
```

**Tests**

<details>
<summary>Scenario: pdd-kit tool hands the tool its options as they are, --help included</summary>

```gherkin
@test @proved @spotToolKeepsOptions
Scenario: pdd-kit tool hands the tool its options as they are, --help included
  Given the words tool verus --help -x --
  When  the command line rule routes the words before parseArgs
  Then  the request is tool with the words verus --help -x --
```

</details>

<details>
<summary>Scenario: an option before tool leaves the words to parseArgs</summary>

```gherkin
@test @proved @spotOptionFirstParses
Scenario: an option before tool leaves the words to parseArgs
  Given the words --help tool
  When  the command line rule routes the words before parseArgs
  Then  parseArgs reads the words
```

</details>

<details>
<summary>Scenario: tool drops its options</summary>

```gherkin
@test @refuted @refuteToolDropsOptions
Scenario: tool drops its options
  Given the words tool verus --help
  When  the command line rule routes the words before parseArgs
  Then  the request is tool with the word verus alone
```

</details>

<details>
<summary>Scenario: pdd-kit tool with nothing after it hands the tool no words</summary>

```gherkin
@test @proved @spotToolAlone
Scenario: pdd-kit tool with nothing after it hands the tool no words
  Given the words tool
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "tool", args: [] }
```

</details>

<details>
<summary>Scenario: no words at all leave parseArgs to read them</summary>

```gherkin
@test @proved @spotNoWordsParse
Scenario: no words at all leave parseArgs to read them
  Given the words no words
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "parse" }
```

</details>

<details>
<summary>Scenario: help tool leaves parseArgs to read the words</summary>

```gherkin
@test @proved @spotHelpToolParse
Scenario: help tool leaves parseArgs to read the words
  Given the words help tool
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "parse" }
```

</details>

<details>
<summary>Scenario: help alone leaves parseArgs to read it</summary>

```gherkin
@test @proved @spotHelpAloneParse
Scenario: help alone leaves parseArgs to read it
  Given the words help
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "parse" }
```

</details>

<details>
<summary>Scenario: a second word other than setup or uninstall after help leaves parseArgs to read them</summary>

```gherkin
@test @proved @spotSetupHelpWord
Scenario: a second word other than setup or uninstall after help leaves parseArgs to read them
  Given the words help mcp
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "parse" }
```

</details>

</details>

<details>
<summary>The command line rule hands every word after setup or uninstall to setup unchanged</summary>

```mermaid
flowchart LR
    argv["uninstall --purge --yes"] --> route["command line rule"] --> setup["setup package gets: --purge --yes"]
```

**Caption:** uninstall --purge --yes reaches the setup package as --purge --yes. Value domain: cli-route reads no number; its words are proved as Unicode characters, and since the rule only compares whole words with its ASCII command names and copies, joins and quotes them, never reading a word's length or an index into it, the proof holds in Node for every word both readings can hold, astral characters included, while a word with a lone surrogate isn't a Lean string and the committed Node test pins each contract for it as Node runs it. The committed test: [`cli-route.test.ts:1-106`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/cli-route.test.ts#L1-L106).

**Formal spec**

[`cli-route.ts:33-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli-route.ts#L33-L41)

```typescript
export function routeLeadingWords(args: string[]): LeadingRoute {
  //@ ensures args.length > 0 && args[0] === "tool" ==> \result === { command: "tool", args: args.slice(1) }
  // The command line rule hands every word after setup or uninstall to setup unchanged
  //@ ensures args.length > 0 && args[0] === "setup" ==> \result === { command: "setup", args: args.slice(1) }
  //@ ensures args.length > 0 && args[0] === "uninstall" ==> \result === { command: "uninstall", args: args.slice(1) }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "setup" ==> \result === { command: "setup", args: ["--help"] }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "uninstall" ==> \result === { command: "uninstall", args: ["--help"] }
  //@ ensures (args.length === 0 || (args[0] !== "tool" && args[0] !== "setup" && args[0] !== "uninstall")) && !(args.length === 2 && args[0] === "help" && (args[1] === "setup" || args[1] === "uninstall")) ==> \result === { command: "parse" }
```

**Tests**

<details>
<summary>Scenario: pdd-kit setup hands setup every word after it, options it doesn't know included</summary>

```gherkin
@test @proved @spotSetupKeepsWords
Scenario: pdd-kit setup hands setup every word after it, options it doesn't know included
  Given the words setup --dry-run --agents claude --no-such-option
  When  the command line rule routes the words before parseArgs
  Then  the request is setup with the words --dry-run --agents claude --no-such-option
```

</details>

<details>
<summary>Scenario: pdd-kit uninstall hands setup every word after it</summary>

```gherkin
@test @proved @spotUninstallKeepsWords
Scenario: pdd-kit uninstall hands setup every word after it
  Given the words uninstall --yes --purge
  When  the command line rule routes the words before parseArgs
  Then  the request is uninstall with the words --yes --purge
```

</details>

<details>
<summary>Scenario: pdd-kit help uninstall asks uninstall for its own help</summary>

```gherkin
@test @proved @spotHelpUninstall
Scenario: pdd-kit help uninstall asks uninstall for its own help
  Given the words help uninstall
  When  the command line rule routes the words before parseArgs
  Then  the request is uninstall with the word --help
```

</details>

<details>
<summary>Scenario: setup's options are read by parseArgs first</summary>

```gherkin
@test @refuted @refuteSetupParsed
Scenario: setup's options are read by parseArgs first
  Given the words setup --help
  When  the command line rule routes the words before parseArgs
  Then  parseArgs reads the words
```

</details>

<details>
<summary>Scenario: pdd-kit setup alone hands setup no words</summary>

```gherkin
@test @proved @spotSetupAlone
Scenario: pdd-kit setup alone hands setup no words
  Given the words setup
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "setup", args: [] }
```

</details>

<details>
<summary>Scenario: pdd-kit uninstall alone hands setup no words</summary>

```gherkin
@test @proved @spotUninstallAlone
Scenario: pdd-kit uninstall alone hands setup no words
  Given the words uninstall
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "uninstall", args: [] }
```

</details>

<details>
<summary>Scenario: pdd-kit help setup asks setup for its own help</summary>

```gherkin
@test @proved @spotHelpSetup
Scenario: pdd-kit help setup asks setup for its own help
  Given the words help setup
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "setup", args: ["--help"] }
```

</details>

<details>
<summary>Scenario: help setup with a word after it leaves parseArgs to read them</summary>

```gherkin
@test @proved @spotHelpSetupMoreParse
Scenario: help setup with a word after it leaves parseArgs to read them
  Given the words help setup x
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "parse" }
```

</details>

</details>

<details>
<summary>The command line rule makes a first word, or a help topic, that names no pdd-kit command a usage error</summary>

```mermaid
flowchart LR
    argv["pdd-kit instal"] --> known{"tool, mcp, setup, uninstall or help?"}
    known -- no --> err["usage error"]
    known -- yes --> run["routed"]
```

**Caption:** A mistyped command, instal, is a usage error rather than a guess. Value domain: cli-route reads no number; its words are proved as Unicode characters, and since the rule only compares whole words with its ASCII command names and copies, joins and quotes them, never reading a word's length or an index into it, the proof holds in Node for every word both readings can hold, astral characters included, while a word with a lone surrogate isn't a Lean string and the committed Node test pins each contract for it as Node runs it. The committed test: [`cli-route.test.ts:1-106`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/cli-route.test.ts#L1-L106).

**Formal spec**

[`cli-route.ts:54-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli-route.ts#L54-L71)

```typescript
export function routeParsed(positionals: string[], help: boolean, version: boolean): RoutedRequest {
  // The command line rule makes a first word, or a help topic, that names no pdd-kit command a usage error
  //@ ensures positionals.length > 0 && !isCommandWord(positionals[0]) ==> \result === { command: "usage-error", problem: "pdd-kit has no command \"" + positionals[0] + "\"." }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && !isCommandWord(positionals[1]) ==> \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"" + positionals[1] + "\"." }
  //@ ensures version && positionals.length === 0 ==> \result === { command: "version" }
  //@ ensures version && positionals.length > 0 && isCommandWord(positionals[0]) ==> \result === { command: "usage-error", problem: "--version takes no command." }
  //@ ensures !version && positionals.length === 0 && help ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length === 0 && !help ==> \result === { command: "usage-error", problem: "Name a command." }
  //@ ensures !version && positionals.length === 1 && positionals[0] === "tool" && help ==> \result === { command: "tool", args: ["--help"] }
  //@ ensures !version && positionals.length > 0 && positionals[0] === "tool" && !(positionals.length === 1 && help) ==> \result === { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }
  //@ ensures !version && positionals.length > 0 && positionals[0] === "mcp" && help ==> \result === { command: "help", topic: "mcp" }
  //@ ensures !version && positionals.length === 1 && positionals[0] === "mcp" && !help ==> \result === { command: "mcp" }
  //@ ensures !version && positionals.length > 1 && positionals[0] === "mcp" && !help ==> \result === { command: "usage-error", problem: "pdd-kit mcp takes no arguments, not \"" + positionals.slice(1).join(" ") + "\"." }
  //@ ensures !version && positionals.length === 1 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && positionals[1] === "tool" ==> \result === { command: "tool", args: ["--help"] }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && positionals[1] === "mcp" ==> \result === { command: "help", topic: "mcp" }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && (positionals[1] === "help" || positionals[1] === "setup" || positionals[1] === "uninstall") ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length > 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") ==> \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"" + positionals.slice(1).join(" ") + "\"." }
```

[`cli-route.ts:24-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli-route.ts#L24-L25)

```typescript
export function isCommandWord(word: string): boolean {
  //@ ensures \result <==> word === "tool" || word === "mcp" || word === "setup" || word === "uninstall" || word === "help"
```

**Tests**

<details>
<summary>Scenario: a command pdd-kit doesn't have is a usage error that names it</summary>

```gherkin
@test @proved @spotUnknownCommand
Scenario: a command pdd-kit doesn't have is a usage error that names it
  Given the positionals provision
  When  the command line rule routes what parseArgs read
  Then  the request is the usage error pdd-kit has no command "provision".
```

</details>

<details>
<summary>Scenario: an unknown command is a usage error even with --help and --version</summary>

```gherkin
@test @proved @spotUnknownCommandBeatsOptions
Scenario: an unknown command is a usage error even with --help and --version
  Given the positionals provision tool, with --help and --version
  When  the command line rule routes what parseArgs read
  Then  the request is the usage error pdd-kit has no command "provision".
```

</details>

<details>
<summary>Scenario: pdd-kit help with a topic that names no command is a usage error</summary>

```gherkin
@test @proved @spotUnknownHelpTopic
Scenario: pdd-kit help with a topic that names no command is a usage error
  Given the positionals help provision
  When  the command line rule routes what parseArgs read
  Then  the request is the usage error pdd-kit help takes one command, not "provision".
```

</details>

<details>
<summary>Scenario: uninstall names a pdd-kit command, and Uninstall, in another case, names none</summary>

```gherkin
@test @proved @spotCommandWords
Scenario: uninstall names a pdd-kit command, and Uninstall, in another case, names none
  Given the words uninstall and Uninstall
  When  the command line rule checks each
  Then  uninstall names a command and Uninstall names none
```

</details>

<details>
<summary>Scenario: pdd-kit --help tool is the tool's own help</summary>

```gherkin
@test @proved @spotHelpTool
Scenario: pdd-kit --help tool is the tool's own help
  Given the positionals tool, with --help
  When  the command line rule routes what parseArgs read
  Then  the request is tool with the word --help
```

</details>

<details>
<summary>Scenario: pdd-kit help mcp is the mcp help</summary>

```gherkin
@test @proved @spotHelpMcp
Scenario: pdd-kit help mcp is the mcp help
  Given the positionals help mcp
  When  the command line rule routes what parseArgs read
  Then  the request is help with the topic mcp
```

</details>

<details>
<summary>Scenario: pdd-kit mcp --help prints the mcp help, whatever words follow mcp</summary>

```gherkin
@test @proved @spotMcpHelpWithWords
Scenario: pdd-kit mcp --help prints the mcp help, whatever words follow mcp
  Given the positionals mcp provision, with --help
  When  the command line rule routes what parseArgs read
  Then  the request is help with the topic mcp
```

</details>

<details>
<summary>Scenario: pdd-kit mcp with words after it is a usage error that quotes them</summary>

```gherkin
@test @proved @spotMcpWords
Scenario: pdd-kit mcp with words after it is a usage error that quotes them
  Given the positionals mcp a b
  When  the command line rule routes what parseArgs read
  Then  the request is the usage error pdd-kit mcp takes no arguments, not "a b".
```

</details>

<details>
<summary>Scenario: an unknown command with --help prints the help</summary>

```gherkin
@test @refuted @refuteUnknownCommandIsHelp
Scenario: an unknown command with --help prints the help
  Given the positionals provision, with --help
  When  the command line rule routes what parseArgs read
  Then  the request is help
```

</details>

<details>
<summary>Scenario: an unknown help topic prints the help</summary>

```gherkin
@test @refuted @refuteUnknownHelpTopicIsHelp
Scenario: an unknown help topic prints the help
  Given the positionals help provision
  When  the command line rule routes what parseArgs read
  Then  the request is help
```

</details>

<details>
<summary>Scenario: --version alone is the version</summary>

```gherkin
@test @proved @spotVersion
Scenario: --version alone is the version
  Given no positionals, with --version
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "version" }
```

</details>

<details>
<summary>Scenario: --version with a command is a usage error</summary>

```gherkin
@test @proved @spotVersionWithCommand
Scenario: --version with a command is a usage error
  Given the positionals tool, with --version
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "--version takes no command." }
```

</details>

<details>
<summary>Scenario: --help alone is the help</summary>

```gherkin
@test @proved @spotHelpNoCommand
Scenario: --help alone is the help
  Given no positionals, with --help
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: no command at all is a usage error</summary>

```gherkin
@test @proved @spotNameACommand
Scenario: no command at all is a usage error
  Given no positionals
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "Name a command." }
```

</details>

<details>
<summary>Scenario: tool after an option, with no --help, is a usage error</summary>

```gherkin
@test @proved @spotToolNotFirst
Scenario: tool after an option, with no --help, is a usage error
  Given the positionals tool
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }
```

</details>

<details>
<summary>Scenario: tool with --help and words after it is a usage error</summary>

```gherkin
@test @proved @spotToolHelpWords
Scenario: tool with --help and words after it is a usage error
  Given the positionals tool verus, with --help
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }
```

</details>

<details>
<summary>Scenario: mcp --help is the mcp help</summary>

```gherkin
@test @proved @spotMcpHelpAlone
Scenario: mcp --help is the mcp help
  Given the positionals mcp, with --help
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: "mcp" }
```

</details>

<details>
<summary>Scenario: mcp alone serves MCP</summary>

```gherkin
@test @proved @spotMcpAlone
Scenario: mcp alone serves MCP
  Given the positionals mcp
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "mcp" }
```

</details>

<details>
<summary>Scenario: mcp with one word after it is a usage error that quotes it</summary>

```gherkin
@test @proved @spotMcpOneWord
Scenario: mcp with one word after it is a usage error that quotes it
  Given the positionals mcp a
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit mcp takes no arguments, not \"a\"." }
```

</details>

<details>
<summary>Scenario: help alone is the help</summary>

```gherkin
@test @proved @spotHelpAlone
Scenario: help alone is the help
  Given the positionals help
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: setup alone after parseArgs is the help</summary>

```gherkin
@test @proved @spotSetupHelpOnly
Scenario: setup alone after parseArgs is the help
  Given the positionals setup
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: uninstall alone after parseArgs is the help</summary>

```gherkin
@test @proved @spotUninstallHelpOnly
Scenario: uninstall alone after parseArgs is the help
  Given the positionals uninstall
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: setup with tool after it is the tool's help</summary>

```gherkin
@test @proved @spotSetupTopicTool
Scenario: setup with tool after it is the tool's help
  Given the positionals setup tool
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "tool", args: ["--help"] }
```

</details>

<details>
<summary>Scenario: uninstall with tool after it is the tool's help</summary>

```gherkin
@test @proved @spotUninstallTopicTool
Scenario: uninstall with tool after it is the tool's help
  Given the positionals uninstall tool
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "tool", args: ["--help"] }
```

</details>

<details>
<summary>Scenario: help tool after parseArgs is the tool's help</summary>

```gherkin
@test @proved @spotHelpTopicTool
Scenario: help tool after parseArgs is the tool's help
  Given the positionals help tool
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "tool", args: ["--help"] }
```

</details>

<details>
<summary>Scenario: setup with mcp after it is the mcp help</summary>

```gherkin
@test @proved @spotSetupTopicMcp
Scenario: setup with mcp after it is the mcp help
  Given the positionals setup mcp
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: "mcp" }
```

</details>

<details>
<summary>Scenario: uninstall with mcp after it is the mcp help</summary>

```gherkin
@test @proved @spotUninstallTopicMcp
Scenario: uninstall with mcp after it is the mcp help
  Given the positionals uninstall mcp
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: "mcp" }
```

</details>

<details>
<summary>Scenario: help help is the help</summary>

```gherkin
@test @proved @spotHelpTopicHelp
Scenario: help help is the help
  Given the positionals help help
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: help setup after parseArgs is the help</summary>

```gherkin
@test @proved @spotHelpTopicSetup
Scenario: help setup after parseArgs is the help
  Given the positionals help setup
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: setup uninstall after parseArgs is the help</summary>

```gherkin
@test @proved @spotSetupTopicUninstall
Scenario: setup uninstall after parseArgs is the help
  Given the positionals setup uninstall
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: uninstall help after parseArgs is the help</summary>

```gherkin
@test @proved @spotUninstallTopicHelp
Scenario: uninstall help after parseArgs is the help
  Given the positionals uninstall help
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: setup with a word that names no command after it is a usage error</summary>

```gherkin
@test @proved @spotSetupTopicUnknown
Scenario: setup with a word that names no command after it is a usage error
  Given the positionals setup provision
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit help takes one command, not \"provision\"." }
```

</details>

<details>
<summary>Scenario: uninstall with a word that names no command after it is a usage error</summary>

```gherkin
@test @proved @spotUninstallTopicUnknown
Scenario: uninstall with a word that names no command after it is a usage error
  Given the positionals uninstall provision
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit help takes one command, not \"provision\"." }
```

</details>

<details>
<summary>Scenario: help with two words after it is a usage error that quotes both</summary>

```gherkin
@test @proved @spotHelpTwoTopics
Scenario: help with two words after it is a usage error that quotes both
  Given the positionals help tool mcp
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit help takes one command, not \"tool mcp\"." }
```

</details>

<details>
<summary>Scenario: setup with two words after it is a usage error that quotes both</summary>

```gherkin
@test @proved @spotSetupTwoTopics
Scenario: setup with two words after it is a usage error that quotes both
  Given the positionals setup a b
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit help takes one command, not \"a b\"." }
```

</details>

<details>
<summary>Scenario: uninstall with two words after it is a usage error that quotes both</summary>

```gherkin
@test @proved @spotUninstallTwoTopics
Scenario: uninstall with two words after it is a usage error that quotes both
  Given the positionals uninstall a b
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit help takes one command, not \"a b\"." }
```

</details>

<details>
<summary>Scenario: an unknown command with --version names the command</summary>

```gherkin
@test @proved @spotUnknownWithVersion
Scenario: an unknown command with --version names the command
  Given the positionals provision, with --version
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit has no command \"provision\"." }
```

</details>

Still open: pdd-kit mcp --help foo prints the mcp help and ignores foo; the rule claims only the first word and a help topic.

</details>

<details>
<summary>pdd-kit exits 2 on a usage error and says where the commands are listed</summary>

```mermaid
flowchart LR
    err["usage error: no command instal"] --> out["stderr: Run pdd-kit help ..."] --> code["exit 2"]
```

**Caption:** A usage error prints the hint to stderr and exits 2.

**Tests**

<details>
<summary>Scenario: a command pdd-kit doesn't have exits 2 and says where the commands are listed</summary>

```gherkin
@integration @passed
Scenario: a command pdd-kit doesn't have exits 2 and says where the commands are listed
  Given pdd-kit installed
  When  pdd-kit instal runs
  Then  it exits 2
  And   stderr names pdd-kit help
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
