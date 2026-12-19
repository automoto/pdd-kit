# `Gemini CLI /pdd-graph`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/apps/gemini/commands/pdd-graph.md) · [Invariants](../../../../plans/apps/gemini/commands/pdd-graph.md#invariants)

[Current implementation](../../../../apps/gemini/.plugin-root/commands/pdd-graph.toml)

## Evidence

From the former pdd-graph plan's seventh entrypoint, which named the Codex, Copilot and Kiro skill and the Droid and Gemini commands together.

## Proof strategy

A test reads the shipped skill and command files. Nothing checks that a model relays the output unchanged.
