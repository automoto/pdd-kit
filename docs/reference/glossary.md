# Glossary

This page explains the words in PDD Kit's documentation and in your agent's reports. Each entry is short, and its links go to the page with the details.

## PDD Kit

Proof-Driven Development Kit. It adds formal verification to the coding [agent](#agent) that you already use. To install it, see [Install](../../README.md#install).

## Agent

A coding agent that you work with in a terminal, such as Claude Code or Codex. [Supported agents](../../README.md#supported-agents) lists the agents that PDD Kit works in.

## Integration

The package, plugin, extension or power that adds PDD Kit to one [agent](#agent). [Setup](#setup) installs it.

## Skill

Instructions that an agent loads when your request matches them, in the [Agent Skills](https://agentskills.io) format. PDD Kit's skills include these:

- `pdd-kit-manual`, which picks the path for a request.
- `pdd-plan`, `pdd-prove` and `pdd-ship`, which plan, prove and ship.
- `create-plan-artifact`, which writes the plan file that you read.
- One skill for each [proof backend](#proof-backend).

## Setup

What `pdd-kit setup` does: it finds the agents on your machine and adds PDD Kit's [integration](#integration) to each. [The installer](#the-installer) runs setup for you.

## The installer

The script that installs PDD Kit: `install.sh` on macOS and Linux, and `install.ps1` on Windows. To run it, see [Install](../../README.md#install).

## `pdd-kit` command

The command that [the installer](#the-installer) puts on your `PATH`. The [skills](#skill) run it in your agent's shell. You can run `pdd-kit setup`, `pdd-kit uninstall`, `pdd-kit tool`, `pdd-kit mcp` and `pdd-kit help`.

## MCP server

A program that gives an agent more tools through the Model Context Protocol (MCP). Every agent gets the [`pldb`](#pldb) MCP server. Claude Code, Codex, Copilot CLI, Droid, Gemini CLI and Kiro CLI also get `pdd-kit mcp`, which serves [`ast_grep`](#ast_grep).

## `ast_grep`

A code-search tool that finds code by its structure, not by its text. It knows 62 languages, the proof languages among them. Atomic, Pi, OpenCode and Amp register it as their own tool, and the other agents get it from the `pdd-kit mcp` [MCP server](#mcp-server). It needs PDD Kit's [native module](#native-module).

## Native module

A compiled part of PDD Kit that [`ast_grep`](#ast_grep) runs on. Each release build includes it, so an install from a release needs no compiler. A checkout builds the module with Rust and a C compiler. Without the module, PDD Kit works, but `ast_grep` is not available, and your agent can use its own text search instead. `ast_grep` itself never falls back to a text search. To fix a missing module, see [Structural source search](../../packages/core/docs/ast-grep.md).

## `pldb`

A read-only [MCP server](#mcp-server) that searches research papers about programming languages.

## Unit

A piece of your code that PDD Kit plans and proves as one, such as a function or a file.

## Spec

The contracts that say what your code must do: what a function needs, what it promises, and what always stays true. PDD Kit writes the spec with you, and you approve it before the proof, unless you ask to prove a draft [plan](#plan).

## SPOT

A Small Proof-Oriented Test: a small concrete behavior that the [spec](#spec) must imply. SPOTs catch a spec that says the wrong thing. A refuted SPOT is a wrong behavior, written on purpose, that the spec must reject. SPOTs are most often tests in your own test files.

## Plan

The folder `.pdd-kit/plans/SLUG/` that PDD Kit writes in your project for a request. `SLUG` is the folder name that the agent chooses and reports when it writes the plan. `plan.md` holds the plan. `decisions.md` starts with a `Status:` line, `draft` or `ready to prove`, and then holds the questions and your answers.

The agent sets `ready to prove` when the plan check passes and two [reviewers](#reviewers-and-adversaries) approve the spec. When the plan is `ready to prove`, you approve it when you tell the agent `Prove the plan.` Your reply does not change the status. To read a plan, see [Read a PDD Kit plan](../../packages/core/docs/readable-plan.md).

## Proof backend

The proof system that checks one kind of code:

- Verus checks Rust.
- LemmaScript checks TypeScript.
- Pulse checks C and C#.
- TLA+ checks a [model](#model) of a protocol or a state machine.

Code that no backend takes stays [trusted](#trusted), with tests.

For each backend, see [Proof backends](../../packages/core/docs/proof-backends.md).

## Proof tool

The program that a [proof backend](#proof-backend) uses to check a proof, also called the proof checker. PDD Kit installs each one at a fixed version in `~/.pdd-kit/tools`, the first time that a request needs it.

## In place

A proof about the code that ships, in your own files.

## Model

A separate description of how a protocol or a state machine behaves, written in TLA+. PDD Kit checks a model of a protocol between several actors, and of a state machine that no [in-place](#in-place) backend takes. Tests tie the model to your code. In these docs, "model" never means the AI model that your agent runs.

## Proven

The [proof tool](#proof-tool) ran on the claim and passed. The claim holds for every input that the [spec](#spec) covers.

## Tested

Tests passed for the inputs that they check. The claim is not proven for other inputs.

## Trusted

Assumed without a proof, with its reason in a `// TRUSTED:` comment above it in your code. A library or the operating system is often trusted. Code that no proof backend takes stays a trusted boundary, which tests check.

## Not promised

Outside what a report claims, such as how fast the code runs, or behavior that nobody wrote down.

## Reviewers and adversaries

Separate agents, on other AI model families than your agent's. Two reviewers check the [spec](#spec). When both approve it and the plan check passes, the agent sets the [plan](#plan) to `ready to prove`. Then you approve the plan. After the proof passes, two adversaries test for what it can't show: a spec that doesn't match what you meant, a trusted call that doesn't behave as its spec says, and something the spec doesn't cover, such as performance. Your agent starts them as sub-agents or in separate sessions, or asks you to start one.

## `PDD_KIT_DIR`

A placeholder in the docs for the folder that the installer used: `~/.pdd-kit/app`, or your checkout.
