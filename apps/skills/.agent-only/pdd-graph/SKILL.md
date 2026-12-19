---
name: pdd-graph
description: Show PDD Kit's verification run in this project as a graph of its steps, the path it took and each move back. Use only when the person invokes pdd-graph.
disable-model-invocation: true
---

# PDD graph

Show the person the verification graph, exactly as `pdd-kit` prints it.

1. Pick the command from what the person typed after `pdd-graph`:
   - nothing: `pdd-kit tool progress show --format graph`
   - `flow`: `pdd-kit tool progress show --format graph --drawing flow`
   - `mermaid`: `pdd-kit tool progress show --format mermaid`
2. Run it in the project folder.
3. Reply with its output exactly, in one fenced code block: `mermaid` for `mermaid`, `text` otherwise. Add nothing before or after it, and change nothing in it.
4. If the command fails or prints nothing, reply with one plain line that says so, and nothing else.
