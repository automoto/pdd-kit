// Copilot CLI starts this extension, with experimental features on, the first time the person runs /pdd-status.
import { joinSession } from "@microsoft/copilot-sdk/extension";
import { pddStatus, runProgress } from "./status.mjs";

const session = await joinSession({
  interaction: {
    commands: [{
      name: "pdd-status",
      description: "Show where PDD Kit's verification run stands",
      handler: ({ args }) => pddStatus(args, {
        run: runProgress,
        log: (text, level) => session.log(text, level === undefined ? {} : { level }),
        ...session.capabilities.ui?.elicitation ? { select: (message, options) => session.ui.select(message, options) } : {},
      }),
    }],
  },
});
