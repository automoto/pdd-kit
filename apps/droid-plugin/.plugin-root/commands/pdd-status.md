# Show where the verification run stands

Show the person PDD Kit's verification checklist, exactly as `pdd-kit` prints it. The person typed this after the command: "$ARGUMENTS"

1. Pick the command from what the person typed:
   - nothing: `pdd-kit tool progress show --format checklist`
   - a number, such as `3`: `pdd-kit tool progress open 3`
   - `links`: `pdd-kit tool progress show --format checklist --links`
2. Run it in the project folder.
3. Reply with its output exactly, in one fenced `text` code block. Add nothing before or after it, and change nothing in it.
4. If the command fails or prints nothing, reply with one plain line that says so, and nothing else.
