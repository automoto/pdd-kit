# PDD Kit for OpenCode

The `@githubnext/pdd-kit-opencode` plugin gives OpenCode skills and tools for formal verification. You describe how your code should behave. OpenCode turns that into rules you can review, writes proofs, and runs a verifier to check them.

The plugin supports OpenCode 1 (`opencode-ai`) and OpenCode 2 (`@opencode/cli`).

## What you get

- **Skills** are instructions OpenCode follows to write a specification (spec), test it against examples, and prove that the code meets it.
- **The [`pdd-kit` command](../../docs/getting-started/installation.md#what-you-install)** checks plans and installs proof tools when OpenCode first needs them. The plugin makes the command and installed tools available in OpenCode's shell.
- **`ast_grep`** searches local code by structure. For example, OpenCode can find calls to `insert` across line breaks without matching comments. The plugin adds it as a tool that OpenCode calls directly. It searches the folder where you run OpenCode.
- **`pldb`** lets OpenCode look up published proof techniques in research papers. It's a remote server that uses the Model Context Protocol (MCP). The plugin adds it unless your settings already have a server named `pldb`.

<details>
<summary>How OpenCode shows verification progress</summary>

- **Verification progress on screen**: one line, such as `⊢ PDD refunds 31% · Reviewers are checking the contracts (try 2 of 5)`.
  - **How it looks**: your theme's muted text color. When the run waits on you, such as for your approval, that phrase is in your theme's warning color and bold. A blocked or failed run's phrase is in its error color, after a `✗` mark. When such a line is cut to fit its place, the whole line takes that color.
  - **Where it shows**: OpenCode 1 shows it under a session's prompt, right of the agent and model, and in a row under the home prompt. OpenCode 2 shows it under a session's prompt, and in the footer of the home screen.
  - **How it fits**: it takes only the room that OpenCode's own words leave. It drops the next step, then the bar, before it cuts words. Under a session's prompt in a narrow terminal, such as 80 columns in OpenCode 2, it shows nothing rather than only the plan's name.
  - **What it reads**: `.pdd-kit/state/progress.json`, the record that the skills update and git ignores. The line changes within a second of each step and disappears five seconds after verification finishes. Progress stays on your machine, and CI's trust gate decides what is proven.
  - **Project renames**: If the progress line asks you to reload after a rename, reopen the session in the new project folder.
  - **The whole checklist**: type `/pdd-status` and press Enter, or choose **PDD Kit: where verification stands** in the command palette (`ctrl+p`). A dialog lists each recorded step of your plan under its stage, with `done` or `now` beside it, and each answered question under Decisions. Choose one to see its card, then the messages around it in the chat where it happened. In OpenCode 1, press Enter on the card to go back to the list. In OpenCode 2, choose **Back** to go back to the list, or **Close**. Esc closes the dialog in both. It runs no model turn, and it lists only the steps recorded so far, not those to do.
  - **In a shell**: `pdd-kit tool progress show --format checklist --links` prints the whole checklist, with the steps still to do, and `pdd-kit tool progress open <number>` prints one step's card. To keep the full panel open beside OpenCode, run `pdd-kit tool progress watch` in a terminal pane of its own.

</details>

<details>
<summary>What each skill does</summary>

| Skill | What it does |
| --- | --- |
| `pdd-kit-manual` | Reads your request and picks the path: a plan, or quick work on one small function. |
| `pdd-plan` | Writes the spec, and two reviewers check it. |
| `pdd-prove` | Proves the code, and two adversaries test for what the proof can't show. |
| `pdd-ship` | Adds the proof to your build and CI. |
| `pdd-setup` | Installs a proof backend. |
| `verus`, `lemmascript-typescript`, `pulse-c`, `pulse-csharp`, `tla` | The rules of each proof backend: Rust, TypeScript, C, C#, and protocols and state machines. |
| `lean4`, `lean-proof`, `lean-mwe` | Help with native Lean projects and the Lean proofs that LemmaScript generates. |
| `fstar-coder`, `fstarverifier`, `krmlextraction`, `pal-proving`, `proofdebugging`, `smtprofiling`, `specreview` | Help with Pulse proofs for C and C#. |
| `pl-research`, `create-plan-artifact`, `pdd-voice` | Search `pldb`, write the readable plan, and keep the writing plain. |

</details>

## Requirements

- OpenCode 1 or 2.
- Node.js 24.20 or later, for the installer. To check, run `node --version`.

## Install

1. Run the PDD Kit installer. On macOS and Linux, run:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash
   ```

   On Windows, run in PowerShell:

   ```powershell
   irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1 | iex
   ```

   If the download fails with a `404` error, use the command in [Install with your GitHub sign-in](../../docs/getting-started/installation.md#install-with-your-github-sign-in). It takes the same options.

   Look for OpenCode in the installer summary. If it's missing, check that `opencode` is on your `PATH`, then run `pdd-kit setup`. Setup keeps your other settings and does not edit `opencode.jsonc`.

   OpenCode 1 reads the plugins that draw on its screen from a second file, `~/.config/opencode/tui.json`, so setup adds the plugin there too, for the progress line. OpenCode 2 needs only `opencode.json`. If you have a `tui.jsonc` instead, setup does not edit it, and prints the address to add to its `plugin` list.

2. Restart OpenCode: quit it, then run `opencode` again.

<details>
<summary>Install by hand</summary>

1. Run the installer with `--minimal`, which adds PDD Kit to no agent:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash -s -- --minimal
   ```

   On Windows, run in PowerShell:

   ```powershell
   & ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1))) -Minimal
   ```

2. Add the plugin to OpenCode's settings by its folder's `file://` address. Replace `PDD_KIT_DIR` with the full path of PDD Kit's folder, such as `/home/you/.pdd-kit/app`.

   - **OpenCode 1:**

     ```sh
     opencode plugin "file://PDD_KIT_DIR/apps/opencode-plugin" -g
     ```

     It adds the plugin to OpenCode's settings and to `~/.config/opencode/tui.json`, which draws the progress line.

   - **OpenCode 2:** add the entry to `~/.config/opencode/opencode.json` yourself, and keep your other settings:

     ```json
     {
       "plugin": ["file://PDD_KIT_DIR/apps/opencode-plugin"]
     }
     ```

     On Windows, the address has the form `file:///C:/path/to/pdd-kit/apps/opencode-plugin`.

</details>

To install from a Git clone of PDD Kit instead, see [Install from a checkout](../../docs/getting-started/installation.md#install-from-a-checkout).

## Check that it works

In your project folder, run the check for your OpenCode:

- **OpenCode 1:** run `opencode debug agent build`. Its `tools` list includes `"ast_grep": true`.
- **OpenCode 2:** run `opencode api GET /api/skill`. The list includes `pdd-kit-manual`, `pdd-plan`, `pdd-prove`, `pdd-ship`, `pdd-setup` and the other PDD Kit skills. The command starts OpenCode's background service if needed. If the first call returns an empty list, run it again a few seconds later. Then stop the service with `opencode service stop`.

## Try it

In your project folder, start OpenCode with `opencode`, and ask:

```text
Prove that inserting an item never makes the cache exceed its capacity.
```

Use your own function and rule, or describe the behavior in plain language.

A cache that discards every new item still satisfies that rule. A verifier can prove the capacity limit without checking whether the cache stores anything. OpenCode can ask what should happen when the cache is full. You might say, “Remove the least recently used item and store the new one.” OpenCode can then add that rule to the spec.

For a task that needs a plan, start at `plans/__plan__.md` and check the rules for each operation. When the plan says `Status: ready to prove` and you agree, say “Prove the plan.” For one small, pure function, OpenCode can work without a separate plan.

The report shows what the verifier checked, what tests covered, and what the proof assumes. See [the verification walkthrough](../../docs/getting-started/demos.md#what-you-see) for the review steps, build and CI changes, and what **pass**, **blocked**, or **fail** means.

## Update

The plugin reads PDD Kit's folder. Run the installer again, then start a new session.

Then the check for your OpenCode in [Check that it works](#check-that-it-works) still passes.

To keep a removed OpenCode out, see [Remove PDD Kit from OpenCode](#remove-pdd-kit-from-opencode).

## Remove PDD Kit from OpenCode

To remove the plugin, open `~/.config/opencode/opencode.json`, and remove the `plugin` entry that ends in `/apps/opencode-plugin`. Remove the same entry from `~/.config/opencode/tui.json`. Then restart OpenCode.

Then the check for your OpenCode in [Check that it works](#check-that-it-works) no longer shows `ast_grep` or the PDD Kit skills.

PDD Kit stays for your other agents. The next installer or `pdd-kit setup` run adds it to OpenCode again, unless you name the agents that you want. `pdd-kit setup --help` lists them.

```bash
pdd-kit setup --agents claude,codex
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash -s -- --agents claude,codex
```

On Windows, run the installer in PowerShell:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1))) -Agents claude,codex
```

To remove PDD Kit everywhere, run `pdd-kit uninstall`.

## Fix common problems

| Problem | Fix |
| --- | --- |
| OpenCode 1 does not show the progress line. | Run `pdd-kit setup`, or add the plugin's `file://` address to the `plugin` list in `~/.config/opencode/tui.json`. Then restart OpenCode. The line shows only in a project with a progress record: run `pdd-kit tool progress show` there to check. |
| OpenCode does not use PDD Kit's `pldb`. | Your settings already have a server named `pldb`, so the plugin keeps yours. To use PDD Kit's, remove `pldb` from the `mcp` settings in `~/.config/opencode/opencode.json`, then restart OpenCode. |

## For contributors

See [OpenCode](../../docs/agent-guides/agent-integrations.md#opencode) in How each agent integration works.
