### Fixed

- A step's file list keeps the selected file visible when the panel resizes. Pressing a number moves the pointer even if the file has disappeared.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- Pressing Tab several times in quick succession in `/pdd-status` or `/pdd-graph` ends on the plan the last Tab chose, even when an earlier plan finishes loading after it, and the next Tab moves on from that plan.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- In a terminal that uses the Kitty keyboard protocol, `1`–`9` open a step's numbered files in `/pdd-status`, and `o` opens the file shown in VS Code, as they do in other terminals.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
