---
name: pdd-status
description: Show where PDD Kit's verification run stands in this project, as a checklist. Use only when the person invokes pdd-status.
disable-model-invocation: true
---

# PDD status

Show the person the verification checklist, exactly as `pdd-kit` prints it.

1. Pick the command from what the person typed after `pdd-status`:
   - nothing: `pdd-kit tool progress show --format checklist`
   - a number, such as `3`: `pdd-kit tool progress open 3`
   - `links`: `pdd-kit tool progress show --format checklist --links`
2. Run it in the project folder.
3. Reply with its output exactly, in one fenced `text` code block. Add nothing before or after it, and change nothing in it.
4. If the command fails or prints nothing, reply with one plain line that says so, and nothing else.
