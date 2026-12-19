# Show the verification run as a graph

Show the person PDD Kit's verification graph, exactly as `pdd-kit` prints it. The person typed this after the command: "$ARGUMENTS"

1. Pick the command from what the person typed:
   - nothing: `pdd-kit tool progress show --format graph`
   - `flow`: `pdd-kit tool progress show --format graph --drawing flow`
   - `mermaid`: `pdd-kit tool progress show --format mermaid`
2. Run it in the project folder.
3. Reply with its output exactly, in one fenced code block: `mermaid` for `mermaid`, `text` otherwise. Add nothing before or after it, and change nothing in it.
4. If the command fails or prints nothing, reply with one plain line that says so, and nothing else.
